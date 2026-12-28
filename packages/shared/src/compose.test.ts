import { test } from "node:test";
import assert from "node:assert/strict";
import {
  composeBookSource,
  composeChapterSource,
  composeChapterBody,
  formatPageRange,
  countPages,
  normalizeMarkdown,
  markdownToText,
} from "./compose.ts";

const book = {
  title: "Psychologia uczenia się",
  authors: "Jan Kowalski",
  publisher: "Wydawnictwo Test",
  year: 2020,
  isbn: "978-83-000-0000-0",
};

test("composes metadata and chapter with page marker", () => {
  const text = composeChapterSource(book, {
    number: "6",
    title: "Warunkowanie",
    entries: [{ kind: "text", pageNumber: 181, markdown: "Treść strony." }],
  });
  assert.match(text, /^# Psychologia uczenia się/);
  assert.match(text, /Autor: Jan Kowalski/);
  assert.match(text, /Wydawnictwo: Wydawnictwo Test/);
  assert.match(text, /Rok wydania: 2020/);
  assert.match(text, /Zakres stron: 181/);
  assert.match(text, /## 6\. Warunkowanie/);
  assert.match(text, /\[Strona 181\]\n\nTreść strony\./);
});

test("inserts gap marker and keeps page markers from splitting words", () => {
  const body = composeChapterBody([
    { kind: "page", pageNumber: 181, markdown: "Badał sprze-" },
    { kind: "page", pageNumber: 182, markdown: "dzeniem dźwigni." },
  ]);
  assert.equal(body, "[Strona 181]\n\nBadał sprzedzeniem [Strona 182] dźwigni.");
  const withGap = composeChapterBody([
    { kind: "page", pageNumber: 181, markdown: "Badał sprze-" },
    { kind: "page", pageNumber: 183, markdown: "dzeniem dźwigni." },
  ]);
  assert.match(withGap, /\[Pominięto stronę 182\]/);
  assert.match(withGap, /sprze-\n\n\[Pominięto/);
  const wideGap = composeChapterBody([
    { kind: "page", pageNumber: 181, markdown: "Początek." },
    { kind: "page", pageNumber: 185, markdown: "Koniec." },
  ]);
  assert.match(wideGap, /\[Pominięto strony 182–184\]/);
});

test("merges entries on the same page and preserves AI description label", () => {
  const body = composeChapterBody([
    { kind: "text", pageNumber: 184, markdown: "Pierwszy fragment." },
    { kind: "text", pageNumber: 184, markdown: "> Opis AI: diagram.\n\nDrugi fragment." },
  ]);
  assert.match(body, /Pierwszy fragment\.\n\n> Opis AI: diagram\.\n\nDrugi fragment\./);
  assert.equal((body.match(/\[Strona 184\]/g) ?? []).length, 1);
});

test("composes whole book source from approved entries in order", () => {
  const text = composeBookSource(book, [
    {
      number: "6",
      title: "Pierwszy",
      entries: [{ kind: "text", pageNumber: 181, markdown: "Zatwierdzony." }],
    },
    {
      number: "7",
      title: "Drugi",
      entries: [{ kind: "text", pageNumber: 182, markdown: "Kolejny." }],
    },
  ]);
  assert.match(text, /## 6\. Pierwszy/);
  assert.match(text, /## 7\. Drugi/);
  assert.match(text, /\[Strona 182\]\n\nKolejny\./);
  assert.ok(text.indexOf("Pierwszy") < text.indexOf("Drugi"));
});

test("page helpers and normalization", () => {
  const entries = [
    { kind: "text", pageNumber: 185, markdown: "a" },
    { kind: "text", pageNumber: 181, markdown: "b" },
    { kind: "text", pageNumber: 181, markdown: "c" },
    { kind: "text", pageNumber: null, markdown: "d" },
  ];
  assert.deepEqual(formatPageRange(entries), "181–185");
  assert.equal(countPages(entries), 2);
  assert.equal(normalizeMarkdown(" a  \r\n\r\n\r\nb \n"), "a\n\nb");
});

test("renders readable plain text export without Markdown syntax", () => {
  const text = markdownToText(
    "# Tytuł\n\n**Pogrubienie** i [link](https://example.com).\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n> Opis AI: *schemat*",
  );
  assert.match(text, /^Tytuł\n/);
  assert.match(text, /Pogrubienie i link\./);
  assert.match(text, /A {2}B/);
  assert.match(text, /Opis AI: schemat/);
  assert.doesNotMatch(text, /[#*|>]/);
});

test("unnumbered fragments do not imply a page count", () => {
  const entries = ["A", "B"].map((markdown) => ({ kind: "text", pageNumber: null, markdown }));
  assert.equal(countPages(entries), 0);
});

test("TXT preserves literal symbols in prose, cell values and code", () => {
  const input = "a_b_c oraz |x| i _tekst_\n\n| A | B |\n|---|---|\n| a_b_c | a\\|b |\n\n`**a** | b`";
  assert.equal(markdownToText(input), "a_b_c oraz |x| i tekst\n\nA  B\na_b_c  a|b\n\n**a** | b\n");
});

test("separate fragments require explicit continuity", () => {
  const text = composeChapterBody([
    { kind: "fragment", pageNumber: 12, markdown: "biało-" },
    { kind: "fragment", pageNumber: 12, markdown: "czerwony" },
  ]);
  assert.match(text, /biało-\n\nczerwony/);
});

test("finishes a split paragraph before a leading chart and keeps its caption separate", () => {
  const figure = [
    "> **Początek ilustracji**", ">", "> **Wykres**", ">", "> Podpis autora.",
    ">", "> Opis AI: Słupki.", ">", "> **Koniec ilustracji**",
  ].join("\n");
  const first = { kind: "page", pageNumber: 186, markdown: "oraz (w przy-" };
  const second = { kind: "page", pageNumber: 187, markdown: figure + "\n\npadku mężczyzn) tekst.\n\nDalej." };
  const body = composeChapterBody([first, second]);
  assert.equal(body, "[Strona 186]\n\noraz (w przypadku mężczyzn) tekst.\n\n[Strona 187]\n\n" + figure + "\n\nDalej.");
  assert.match(markdownToText(body), /Początek ilustracji[^]*Podpis autora[^]*Opis AI[^]*Koniec ilustracji[^]*Dalej/);
  for (const other of [
    { ...second, kind: "fragment" },
    { ...second, pageNumber: 188 },
    { ...second, markdown: second.markdown.replace("padku", "Nowy") },
    { ...second, markdown: second.markdown.replace("> **Koniec ilustracji**", "") },
    { ...second, markdown: second.markdown.replace("> Podpis autora.", "Podpis autora.") },
  ]) assert.ok(composeChapterBody([first, other]).includes("przy-"));
  const uncertain = { ...first, markdown: first.markdown + " [nieczytelne])" };
  assert.ok(composeChapterBody([uncertain, second]).includes(uncertain.markdown));
});
