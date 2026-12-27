import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";
import { buildApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { openDb } from "../src/db/client.js";
import { plan } from "../src/review.js";

test("restart resumes only queued photos, preserves originals and charges once", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "scan-"));
  const config = loadConfig({ dataDir: dir, dbPath: join(dir, "test.db"), openrouterApiKey: "test" });
  let app = await buildApp(config);
  t.after(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const api = config.publicPrefix + "api";
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return Response.json({
      usage: { cost: 0.001 },
      choices: [
        {
          finish_reason: "stop",
          message: {
            content: JSON.stringify({
              page: 181,
              chapterTitle: null,
              chapterNumber: null,
              markdown: "Tekst strony.",
            }),
          },
        },
      ],
    });
  });
  const book = (
    await app.inject({ method: "POST", url: api + "/books", payload: { title: "Test" } })
  ).json().book;
  const chapter = (
    await app.inject({
      method: "POST",
      url: api + "/books/" + book.id + "/chapters",
      payload: { title: "A" },
    })
  ).json().chapter;
  const session = (
    await app.inject({ method: "POST", url: api + "/chapters/" + chapter.id + "/sessions" })
  ).json().session;
  const base = api + "/sessions/" + session.id;
  const photo = await sharp({ create: { width: 180, height: 240, channels: 3, background: "white" } })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer();
  const first = randomUUID(),
    second = randomUUID();
  for (const id of [first, first, second]) {
    const res = await app.inject({
      method: "PUT",
      url: api + "/photos/" + id + "?sessionId=" + session.id,
      headers: { "content-type": "application/octet-stream" },
      payload: photo,
    });
    assert.equal(res.statusCode, 200, res.body);
  }
  await app.close();
  const { sqlite } = openDb(config.dbPath);
  sqlite.prepare("UPDATE jobs SET status = CASE WHEN id=? THEN 'running' ELSE 'queued' END").run(first);
  sqlite.close();
  calls = 0;
  app = await buildApp(config);
  for (let i = 0; i < 60; i++) {
    const task = (await app.inject(api + "/jobs/" + second)).json();
    if (task.status === "done") break;
    await delay(50);
  }
  assert.equal(calls, 1);
  assert.equal((await app.inject(api + "/jobs/" + first)).json().status, "unknown");
  assert.equal((await app.inject(base)).json().session.items.length, 2);
  for (const variant of ["thumb", "ai"]) {
    const metadata = await sharp(
      (await app.inject(api + "/photos/" + second + "/" + variant)).rawPayload,
    ).metadata();
    assert.equal(metadata.width, 240);
    assert.equal(metadata.height, 180);
    assert.equal(metadata.exif, undefined);
  }
  await app.inject({ method: "DELETE", url: base + "/items/" + first });
  await app.inject({ method: "PATCH", url: base, payload: { keepOriginals: true } });
  const approved = await app.inject({ method: "POST", url: base + "/approve", payload: {} });
  assert.equal(approved.statusCode, 200, approved.body);
  assert.deepEqual((await app.inject(api + "/photos/" + second + "/original")).rawPayload, photo);
  await app.inject({ method: "POST", url: api + "/jobs/" + second + "/remove" });
  assert.equal((await app.inject(api + "/photos/" + second + "/original")).statusCode, 404);
  assert.match(
    (await app.inject(api + "/chapters/" + chapter.id + "/source")).json().markdown,
    /Tekst strony/,
  );
  const total = (await app.inject(api + "/books/" + book.id + "/cost")).json();
  assert.equal(total.unknown, 1);
  assert.equal(total.cost, 1000000);
});

test("inserts missing pages and merges overlapping fragments only after review", () => {
  function piece(pageNumber: number, markdown: string) {
    return { id: randomUUID(), pageNumber, markdown, kind: "fragment", imagePath: null, fresh: true };
  }
  const before = piece(181, "Wstęp"),
    after = piece(185, "Koniec");
  const first = piece(183, "Akapit pierwszy.\n\nTo jest wcześniej poprawiony fragment tekstu.");
  const second = piece(183, "To jest wcześniej poprawionyy fragment tekstu.\n\nDalsza część.");
  const preview = plan([before, after], [first, second], {});
  assert.equal(preview.entries.length, 4);
  const pair = preview.conflicts[0]!;
  assert.equal(pair.merged, first.markdown + "\n\nDalsza część.");
  const result = plan([before, after], [first, second], {
    decisions: { [pair.key]: { action: "merge", markdown: pair.merged! } },
  });
  assert.deepEqual(
    result.entries.map((e) => e.pageNumber),
    [181, 183, 185],
  );
  assert.equal(result.entries[1]?.markdown, pair.merged);
});

test("cover uses saved model, handles unpaid throttling and retains only thumbnail after confirmation", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "cover-"));
  const config = loadConfig({ dataDir: dir, dbPath: join(dir, "test.db"), openrouterApiKey: "test" });
  let app = await buildApp(config);
  t.after(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const api = config.publicPrefix + "api";
  const settings = { cover: "a/b", standard: "c/d", retry: "e/f", study: "g/h" };
  await app.inject({ method: "PUT", url: api + "/models", payload: settings });
  await app.close();
  app = await buildApp(config);
  assert.deepEqual((await app.inject(api + "/models")).json(), settings);
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (_url: string, init: { body: string }) => {
    calls++;
    assert.equal(JSON.parse(init.body).model, settings.cover);
    if (calls === 1) return Response.json({ error: { code: 429 } }, { status: 429 });
    return Response.json({
      usage: { cost: 0.002 },
      choices: [
        { finish_reason: "stop", message: { content: JSON.stringify({ title: "AI", year: 2026 }) } },
      ],
    });
  });
  const id = randomUUID();
  const photo = await sharp({ create: { width: 800, height: 640, channels: 3, background: "white" } })
    .jpeg()
    .toBuffer();
  await app.inject({
    method: "PUT",
    url: api + "/photos/" + id,
    headers: { "content-type": "application/octet-stream" },
    payload: photo,
  });
  const job = async () => (await app.inject(api + "/jobs/" + id)).json();
  for (let i = 0; i < 60 && !(await job()).error; i++) await delay(50);
  const retry = await job();
  assert.equal(retry.status, "queued");
  assert.ok(retry.due > Date.now() + 8000);
  const { sqlite } = openDb(config.dbPath);
  sqlite.prepare("UPDATE jobs SET due=0 WHERE id=?").run(id);
  sqlite.close();
  for (let i = 0; i < 60 && (await job()).status !== "done"; i++) await delay(50);
  assert.equal((await job()).result.title, "AI");
  assert.equal(calls, 2);
  const result = await app.inject({
    method: "POST",
    url: api + "/covers/" + id + "/book",
    payload: { title: "Poprawione" },
  });
  assert.equal(result.json().book.title, "Poprawione");
  const thumb = await app.inject(api + "/photos/" + id + "/thumb");
  assert.equal((await sharp(thumb.rawPayload).metadata()).width, 400);
  assert.equal((await app.inject(api + "/photos/" + id + "/original")).statusCode, 404);
  assert.equal(
    (await app.inject(api + "/books/" + result.json().book.id + "/cost")).json().cost,
    2000000,
  );
});
