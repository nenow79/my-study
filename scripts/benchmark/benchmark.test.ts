import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { score, extract } from "./score.ts";
import {
  run,
  ledger,
  trial,
  models,
  variants,
  totals,
  decode,
  read,
  estimate,
} from "./runner.ts";
import { report } from "./report.ts";

const answer = (content: string, cost: number | null = 0.003) =>
  decode({ usage: { cost }, choices: [{ message: { content } }] });
const transcript = (markdown: string) =>
  JSON.stringify({
    page: 181,
    chapterTitle: null,
    chapterNumber: null,
    markdown,
  });
const sample = (i: number) =>
  trial(models[0], variants[i], "test.jpg", 181, Buffer.from("test"));
test("Polish text, whitespace and isolated descriptions", () => {
  const s = score("## Łódź\n\n**Żółć!**", "## Łódź\n\nOpis AI: coś\n\n Żółć!");
  assert.equal(s.cer, 0);
  assert.equal(s.wer, 0);
  assert.equal(s.actual.descriptions.length, 1);
  assert.equal(score("a b", "a c").cer, 1 / 3);
  assert.equal(score("a b", "a c").wer, 0.5);
  assert.equal(score("ż", "z").cer, 1);
  assert.equal(score("a", "ab").cer, 1);
});
test("Omitted paragraph, headings and cells", () => {
  const s = score("## A\n\nB C\n\nD", "### A\n\nD");
  assert.deepEqual(s.removed, ["B C"]);
  assert.equal(s.wer, 0.5);
  assert.equal(s.cer, 4 / 7);
  assert.ok(!s.headings && !s.paragraphs && !s.blocks);
  const table = "| A | B |\n|---|---|\n| C | D |";
  assert.ok(!score(table, table.replace("C", "X")).tables);
  assert.equal(extract(table).text, "A B C D");
  assert.equal(extract(read("references/184.md")).tables[0].flat().length, 20);
});
test("Empty, invalid, refused and truncated answers", () => {
  assert.equal(answer("").status, "empty");
  assert.equal(answer(transcript(" ")).status, "empty");
  assert.equal(answer("Nie mogę przepisać strony").status, "refusal");
  assert.equal(answer(transcript("I cannot transcribe")).status, "refusal");
  assert.equal(
    decode({ choices: [{ message: { refusal: "no" } }] }).status,
    "refusal",
  );
  assert.equal(answer("{}").status, "invalid");
  assert.equal(
    decode({ choices: [{ finish_reason: "length" }] }).status,
    "error",
  );
  assert.equal(answer(transcript("Tekst"), null).cost, null);
});
test("Budget, resume, lost connection and local report", async (t) => {
  const dir = mkdtempSync(tmpdir() + "/study-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const send = async () => answer(transcript(read("references/181.md")));
  assert.equal(await run(dir, sample(0), send), "ok");
  assert.equal(await run(dir, sample(0), async () => assert.fail()), "skipped");
  assert.equal(
    await run(dir, sample(1), async () => answer("Sorry")),
    "refusal",
  );
  assert.equal(
    await run(dir, sample(2), async () => {
      throw Error("offline");
    }),
    "interrupted",
  );
  assert.equal(await run(dir, sample(2), send), "skipped");
  assert.equal(await run(dir, sample(3), send), "blocked");
  const rows = ledger(dir);
  assert.equal(totals(rows).known, 0.006);
  assert.equal(totals(rows).unknown, 1);
  report(rows, dir);
  assert.match(read(dir + "/report.md"), /refusal\|\d+\|0.003\|–\|–\|–/);
  assert.match(read(dir + "/report.md"), /0.000\|0.000/);
  assert.equal(
    await run(dir + "/limit", sample(0), async () => answer("Sorry", 4.99)),
    "refusal",
  );
  assert.equal(await run(dir + "/limit", sample(1), send), "blocked");
  assert.ok(Math.abs(estimate(models[0]) - 0.00355) < 1e-10);
});
test("Generated descriptions and alt text never replace the caption", () => {
  const s = score(
    "Podpis",
    "## Opis AI: opis\n![obraz](x)\n**Opis AI:** opis\nPodpis",
  );
  assert.equal(s.cer, 0);
  assert.equal(s.actual.descriptions.length, 3);
});
test("Concurrent attempts reserve their combined maximum cost", async (t) => {
  const dir = mkdtempSync(tmpdir() + "/study-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const a = run(dir, { ...sample(0), reserve: 4.99 }, async () =>
    answer("Sorry"),
  );
  assert.equal(await run(dir, sample(1), async () => assert.fail()), "blocked");
  await a;
});
test("An interrupted trial is never repeated and its reserve still counts", async (t) => {
  const dir = mkdtempSync(tmpdir() + "/study-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const failed = { ...sample(0), reserve: 4.95 };
  assert.equal(
    await run(dir, failed, async () => {
      throw Error("timeout");
    }),
    "interrupted",
  );
  assert.equal(
    await run(dir, failed, async () => assert.fail(), true),
    "skipped",
  );
  assert.equal(
    await run(dir, sample(1), async () => assert.fail(), true),
    "blocked",
  );
  assert.equal(
    await run(
      dir,
      { ...sample(2), reserve: 0.02 },
      async () => answer("Sorry"),
      true,
    ),
    "refusal",
  );
  assert.deepEqual(totals(ledger(dir)), {
    unknown: 1,
    held: 4.95,
    known: 0.003,
  });
});
