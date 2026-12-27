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
