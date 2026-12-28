import test from "node:test";
import assert from "node:assert/strict";
import { suggestChapters } from "../src/assignment.js";

const chapters = [
  { id: "a", number: "6", title: "Uczenie się" },
  { id: "b", number: "7", title: "Pamięć" },
];
const blank = { id: "first", result: { chapterNumber: null, chapterTitle: null } };
const match = { id: "second", result: { chapterNumber: "Rozdział 6.", chapterTitle: " UCZENIE  SIĘ " } };

test("a later heading fills missing headers without overriding manual assignments", () => {
  assert.deepEqual(suggestChapters(chapters, [blank, match]), { first: "a", second: "a" });
  assert.deepEqual(suggestChapters(chapters, [blank, match], { first: "b" }), { second: "a" });
  assert.deepEqual(suggestChapters(chapters, [blank, match], { second: "b" }), {});
});

test("ambiguous headers, contradictory numbers and chapter boundaries prevent propagation", () => {
  const other = { id: "third", result: { chapterNumber: "7" } };
  assert.deepEqual(suggestChapters(chapters, [match, blank, other]), { second: "a", third: "b" });
  assert.deepEqual(suggestChapters(chapters, [blank, match,
    { id: "third", result: { chapterTitle: "Pamięć", chapterNumber: "6" } },
  ]), { second: "a" });
  assert.deepEqual(suggestChapters([...chapters, { ...chapters[0]!, id: "c" }], [match]), {});
});
