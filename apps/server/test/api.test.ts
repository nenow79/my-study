import { openDb } from "../src/db/client.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { composeChapterSource, composeBookSource } from "@my-study/shared";
import { buildApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";

function makeConfig() {
  const dir = mkdtempSync(join(tmpdir(), "my-study-test-"));
  const webDist = join(dir, "web");
  mkdirSync(webDist, { recursive: true });
  writeFileSync(join(webDist, "index.html"), "<!doctype html><title>My Study</title>");
  const config = loadConfig({
    dataDir: dir,
    dbPath: join(dir, "test.sqlite"),
    webDist,
    publicPrefix: "/my-study/",
  });
  return { dir, config };
}

async function json(response: { body: string; statusCode: number }) {
  return { status: response.statusCode, body: JSON.parse(response.body) };
}

test("flow from book to approved source survives restart", async () => {
  const { dir, config } = makeConfig();
  try {
    let app = await buildApp(config);
    const bookRes = await json(
      await app.inject({
        method: "POST",
        url: "/my-study/api/books",
        payload: {
          title: "Psychologia uczenia się",
          authors: "Jan Kowalski",
          publisher: "Test",
          year: 2020,
        },
      }),
    );
    assert.equal(bookRes.status, 201);
    const book = bookRes.body.book;

    const chapterRes = await json(
      await app.inject({
        method: "POST",
        url: `/my-study/api/books/${book.id}/chapters`,
        payload: { number: "6", title: "Warunkowanie" },
      }),
    );
    assert.equal(chapterRes.status, 201);
    const chapter = chapterRes.body.chapter;

    const sessionRes = await json(
      await app.inject({
        method: "POST",
        url: `/my-study/api/chapters/${chapter.id}/sessions`,
      }),
    );
    assert.equal(sessionRes.status, 201);
    const session = sessionRes.body.session;

    // Add out of order to verify approval sorts by page number.
    for (const payload of [
      { markdown: "Treść strony 182.", pageNumber: 182 },
      { markdown: "Treść strony 181.", pageNumber: 181 },
    ]) {
      const item = await app.inject({
        method: "POST",
        url: `/my-study/api/sessions/${session.id}/items`,
        payload,
      });
      assert.equal(item.statusCode, 201);
    }

    const draftDetail = await json(
      await app.inject({ method: "GET", url: `/my-study/api/chapters/${chapter.id}` }),
    );
    assert.equal(draftDetail.body.entries.length, 0);
    assert.equal(draftDetail.body.draftSession.items.length, 2);
    const draftSource = composeChapterSource(draftDetail.body.book, {
      ...draftDetail.body.chapter,
      entries: draftDetail.body.entries,
    });
    assert.doesNotMatch(draftSource, /Treść strony/);

    const approve = await json(
      await app.inject({
        method: "POST",
        url: `/my-study/api/sessions/${session.id}/approve`,
        payload: { expectedContentVersion: 0 },
      }),
    );
    assert.equal(approve.status, 200);
    assert.equal(approve.body.session.status, "approved");
    assert.equal(approve.body.chapter.chapter.contentVersion, 1);
    assert.deepEqual(
      approve.body.chapter.entries.map((e: { pageNumber: number }) => e.pageNumber),
      [181, 182],
    );

    const afterApprove = approve.body.chapter;
    const source = composeChapterSource(afterApprove.book, {
      ...afterApprove.chapter,
      entries: afterApprove.entries,
    });
    assert.match(source, /Autor: Jan Kowalski/);
    assert.match(source, /\[Strona 181\]\n\nTreść strony 181\./);
    assert.match(source, /\[Strona 182\]\n\nTreść strony 182\./);
    assert.ok(source.indexOf("Treść strony 181.") < source.indexOf("Treść strony 182."));

    // Unapproved and cancelled sessions never change the source.
    const s2 = await json(
      await app.inject({ method: "POST", url: `/my-study/api/chapters/${chapter.id}/sessions` }),
    );
    await app.inject({
      method: "POST",
      url: `/my-study/api/sessions/${s2.body.session.id}/items`,
      payload: { markdown: "Niezatwierdzona treść.", pageNumber: 185 },
    });
    const cancel = await json(
      await app.inject({ method: "POST", url: `/my-study/api/sessions/${s2.body.session.id}/cancel` }),
    );
    assert.equal(cancel.body.session.status, "cancelled");

    // Leave a fresh draft open and restart the server.
    const s3 = await json(
      await app.inject({ method: "POST", url: `/my-study/api/chapters/${chapter.id}/sessions` }),
    );
    await app.inject({
      method: "POST",
      url: `/my-study/api/sessions/${s3.body.session.id}/items`,
      payload: { markdown: "Szkic po restarcie.", pageNumber: 183 },
    });
    await app.close();

    app = await buildApp(config);
    const restarted = await json(
      await app.inject({ method: "GET", url: `/my-study/api/chapters/${chapter.id}` }),
    );
    assert.equal(restarted.status, 200);
    assert.equal(restarted.body.entries.length, 2);
    assert.equal(restarted.body.draftSession.items[0].markdown, "Szkic po restarcie.");
    const restoredSource = composeChapterSource(restarted.body.book, {
      ...restarted.body.chapter,
      entries: restarted.body.entries,
    });
    assert.doesNotMatch(restoredSource, /Niezatwierdzona treść/);
    assert.doesNotMatch(restoredSource, /Szkic po restarcie/);

    const bookDetail = await json(
      await app.inject({ method: "GET", url: `/my-study/api/books/${book.id}` }),
    );
    assert.equal(bookDetail.body.chapters.length, 1);
    assert.equal(bookDetail.body.chapters[0].entryCount, 2);
    const bookSource = composeBookSource(bookDetail.body.book, [
      { ...bookDetail.body.chapters[0], entries: restarted.body.entries },
    ]);
    assert.match(bookSource, /Treść strony 181\./);
    assert.doesNotMatch(bookSource, /Niezatwierdzona treść/);

    const url = "/my-study/api/chapters/" + chapter.id;
    const bookUrl = "/my-study/api/books/" + book.id;
    const rename = (title: string, number: string | null) =>
      app.inject({ method: "PATCH", url, payload: { title, number } });
    assert.equal((await rename("  ", "7")).statusCode, 400);
    assert.equal((await rename(" Uczenie się ", "7")).statusCode, 200);
    const updated = (await app.inject(url)).json();
    assert.deepEqual(updated.entries, restarted.body.entries);
    assert.deepEqual(updated.draftSession, restarted.body.draftSession);
    assert.equal((await app.inject(bookUrl)).json().chapters[0].title, "Uczenie się");
    for (const path of [url, bookUrl]) {
      assert.match((await app.inject(path + "/source")).json().markdown, /## 7\. Uczenie się/);
    }
    assert.equal((await rename("Uczenie się", null)).json().chapter.number, null);
    assert.match((await app.inject(url + "/source")).json().markdown, /## Uczenie się/);
    await app.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("rejects stale approval and invalid input", async () => {
  const { dir, config } = makeConfig();
  try {
    const app = await buildApp(config);
    const badBook = await json(
      await app.inject({ method: "POST", url: "/my-study/api/books", payload: { title: "  " } }),
    );
    assert.equal(badBook.status, 400);

    const missing = await json(
      await app.inject({ method: "GET", url: "/my-study/api/books/00000000-0000-0000-0000-000000000000" }),
    );
    assert.equal(missing.status, 404);

    const book = (
      await json(
        await app.inject({ method: "POST", url: "/my-study/api/books", payload: { title: "Książka" } }),
      )
    ).body.book;
    const chapter = (
      await json(
        await app.inject({
          method: "POST",
          url: `/my-study/api/books/${book.id}/chapters`,
          payload: { title: "Rozdział 1" },
        }),
      )
    ).body.chapter;
    const session = (
      await json(await app.inject({ method: "POST", url: `/my-study/api/chapters/${chapter.id}/sessions` }))
    ).body.session;
    await app.inject({
      method: "POST",
      url: `/my-study/api/sessions/${session.id}/items`,
      payload: { markdown: "Tekst." },
    });
    const conflict = await json(
      await app.inject({
        method: "POST",
        url: `/my-study/api/sessions/${session.id}/approve`,
        payload: { expectedContentVersion: 5 },
      }),
    );
    assert.equal(conflict.status, 409);
    assert.match(conflict.body.error, /Rozdział zmienił się/);
    await app.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("serves SPA fallback under configured public prefix", async () => {
  const { dir, config } = makeConfig();
  try {
    const app = await buildApp(config);
    const redirect = await app.inject({ method: "GET", url: "/my-study" });
    assert.equal(redirect.statusCode, 302);
    assert.equal(redirect.headers.location, "/my-study/");

    const deepLink = await app.inject({ method: "GET", url: "/my-study/books/abc" });
    assert.equal(deepLink.statusCode, 200);
    assert.match(deepLink.body, /My Study/);

    const api404 = await app.inject({ method: "GET", url: "/my-study/api/unknown" });
    assert.equal(api404.statusCode, 404);
    await app.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("trash respects drafts, separate deletions, expiry and permanent removal", async (t) => {
  const { dir, config } = makeConfig();
  let app = await buildApp(config);
  t.after(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const call = (method: "GET" | "POST" | "DELETE", path: string, payload?: object) =>
    app.inject({ method, url: "/my-study/api" + path, payload });
  const book = "/books/" + (await call("POST", "/books", { title: "Test" })).json().book.id;
  const create = async (title: string) => "/chapters/" +
    (await call("POST", book + "/chapters", { title })).json().chapter.id;
  const a = await create("A");
  const b = await create("B");
  const session = "/sessions/" + (await call("POST", a + "/sessions")).json().session.id;
  assert.equal((await call("DELETE", a)).statusCode, 409);
  assert.equal((await call("DELETE", book)).statusCode, 409);
  await call("POST", session + "/items", { kind: "text", markdown: "Szkic" });
  assert.equal((await call("GET", session)).json().session.items.length, 1);
  assert.deepEqual((await call("POST", session + "/cancel")).json().session.items, []);
  assert.deepEqual((await call("GET", "/drafts")).json(), []);
  assert.equal((await call("DELETE", a)).statusCode, 200);
  assert.equal((await call("GET", book)).json().chapters.length, 1);
  assert.equal((await call("DELETE", book)).statusCode, 200);
  assert.equal((await call("GET", b + "/source")).statusCode, 404);
  assert.equal((await call("GET", "/trash")).json().length, 2);
  assert.equal((await call("POST", a + "/restore")).statusCode, 404);
  assert.equal((await call("POST", book + "/restore")).statusCode, 200);
  assert.equal((await call("GET", a)).statusCode, 404);
  assert.equal((await call("POST", a + "/restore")).statusCode, 200);
  assert.equal((await call("GET", book)).json().chapters.length, 2);
  await call("DELETE", a);
  await app.close();
  const { sqlite } = openDb(config.dbPath);
  sqlite.exec("UPDATE chapters SET deleted_at='2000-01-01' WHERE deleted_at IS NOT NULL");
  sqlite.close();
  app = await buildApp(config);
  assert.deepEqual((await call("GET", "/trash")).json(), []);
  assert.equal((await call("POST", a + "/restore")).statusCode, 404);
  assert.equal((await call("GET", b)).statusCode, 200);
  await call("DELETE", book);
  assert.equal((await call("DELETE", "/trash")).json().count, 1);
  assert.equal((await call("POST", book + "/restore")).statusCode, 404);
});

test("search, archive, tags and versioned page management stay consistent", async t => {
  const { dir, config } = makeConfig();
  const app = await buildApp(config);
  t.after(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const call = (method: "POST" | "GET" | "PATCH" | "PUT" | "DELETE", path: string, payload?: object) =>
    app.inject({ method, url: "/my-study/api" + path, payload });
  const book = "/books/" + (await call("POST", "/books", { title: "Test" })).json().book.id;
  await call("PATCH", book, { title: "Świat", authors: "Łukasz", tags: ["nauka"] });
  const chapter = "/chapters/" + (await call("POST", book + "/chapters", { title: "Opis" })).json().chapter.id;
  const draft = "/sessions/" + (await call("POST", chapter + "/sessions")).json().session.id;
  for (const markdown of ["Źródło i **pamięć**", "Osobny tekst"]) {
    await call("POST", draft + "/items", { markdown });
  }
  const search = async (q: string, extra = "") => {
    const res = await call("GET", "/search?q=" + encodeURIComponent(q) + extra);
    assert.equal(res.statusCode, 200, res.body);
    return res.json();
  };
  assert.equal((await search("zrodlo")).chapters.length, 0);
  assert.equal((await search("swiat")).books.length, 1);
  assert.equal((await search("lukasz")).books.length, 1);
  await call("POST", draft + "/approve", {});
  for (const q of ["zrodlo", "PAMIĘĆ", "pamiec", "Źródło i pamięć", "źr"]) {
    assert.equal((await search(q, "&tag=nauka")).chapters[0].snippet.includes("Źródło"), true);
  }
  assert.equal((await search("zrodlo", "&tag=inny")).chapters.length, 0);
  await call("PUT", book + "/archive", { archived: true });
  assert.equal((await call("GET", "/books")).json().books.length, 0);
  assert.equal((await search("pamiec", "&scope=active")).chapters.length, 0);
  assert.equal((await search("pamiec")).chapters.length, 1);
  await call("PUT", book + "/archive", { archived: false });
  await call("DELETE", chapter);
  assert.equal((await search("pamiec")).chapters.length, 0);
  await call("POST", chapter + "/restore");
  assert.equal((await search("pamiec")).chapters.length, 1);
  const [a, b] = (await call("GET", chapter)).json().entries;
  const order = chapter + "/order";
  assert.equal((await call("PUT", order, { version: 1, order: [a.id, a.id] })).statusCode, 400);
  assert.equal((await call("PUT", order, { version: 1, order: [b.id, a.id] })).statusCode, 200);
  assert.equal((await call("GET", chapter)).json().entries[0].id, b.id);
  const entry = "/entries/" + a.id;
  assert.equal((await call("DELETE", entry, { version: 1 })).statusCode, 409);
  await call("PATCH", entry, { version: 2, markdown: "Żółty", pageNumber: 8 });
  assert.equal((await search("pamiec")).chapters.length, 0);
  assert.equal((await search("zolty")).chapters.length, 1);
  assert.match((await call("GET", chapter + "/source")).json().markdown, /Osobny tekst[^]*Strona 8[^]*Żółty/);
  assert.equal((await call("DELETE", entry, { version: 3 })).statusCode, 200);
  assert.equal((await search("zolty")).chapters.length, 0);
  assert.equal((await call("GET", chapter)).json().entries[0].id, b.id);
});
