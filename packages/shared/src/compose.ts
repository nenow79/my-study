import type { Nodes } from "mdast";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

export type BookInfo = {
  title: string;
  authors?: string | null;
  subtitle?: string | null;
  publisher?: string | null;
  year?: number | null;
  isbn?: string | null;
  language?: string | null;
  description?: string | null;
};

export type SourceEntry = {
  kind: string;
  pageNumber: number | null;
  markdown: string;
};

export type ChapterInfo = {
  number?: string | null;
  title: string;
  entries: SourceEntry[];
};

const LOWER_START = /^\p{Ll}/u;
const LEADING_WORD = /^(\p{L}[\p{L}\p{M}]*)/u;
const TRAILING_HYPHEN_WORD = /(\p{L}[\p{L}\p{M}]*)-$/u;

export function normalizeMarkdown(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function knownPages(entries: SourceEntry[]): number[] {
  const pages = new Set<number>();
  for (const entry of entries) {
    if (entry.pageNumber != null) pages.add(entry.pageNumber);
  }
  return [...pages].sort((a, b) => a - b);
}

export function countPages(entries: SourceEntry[]): number {
  return knownPages(entries).length;
}

export function formatPageRange(entries: SourceEntry[]): string | null {
  const pages = knownPages(entries);
  if (pages.length === 0) return null;
  const first = pages[0]!;
  const last = pages[pages.length - 1]!;
  return first === last ? String(first) : `${first}–${last}`;
}

function gapMarker(from: number, to: number): string {
  const missing: number[] = [];
  for (let page = from + 1; page < to; page++) missing.push(page);
  if (missing.length === 1) return `[Pominięto stronę ${missing[0]}]`;
  const first = missing[0]!;
  const last = missing[missing.length - 1]!;
  if (missing.length === 2) return `[Pominięto strony ${first} i ${last}]`;
  return `[Pominięto strony ${first}–${last}]`;
}

function appendBlock(out: string, block: string): string {
  return out ? `${out}\n\n${block}` : block;
}

// Only move explicitly delimited figures. A caption can span several paragraphs.
function afterLeadingFigures(content: string) {
  const lines = content.split("\n");
  let i = 0;
  while (lines[i] === "> **Początek ilustracji**") {
    i++;
    while (lines[i]?.startsWith(">") && lines[i] !== "> **Koniec ilustracji**") {
      if (lines[i] === "> **Początek ilustracji**") return;
      i++;
    }
    if (lines[i] !== "> **Koniec ilustracji**" || lines[i + 1] !== "") return;
    i += 2;
  }
  if (!i || !LOWER_START.test(lines[i] ?? "")) return;
  const end = lines.indexOf("", i);
  return {
    figures: lines.slice(0, i - 1).join("\n"),
    paragraph: lines.slice(i, end < 0 ? undefined : end).join("\n"),
    rest: end < 0 ? "" : lines.slice(end + 1).join("\n"),
  };
}

export function composeChapterBody(entries: SourceEntry[]): string {
  let out = "";
  let currentPage: number | null = null;
  let previous: SourceEntry | undefined;
  for (const entry of entries) {
    const content = normalizeMarkdown(entry.markdown);
    if (!content) continue;
    const page = entry.pageNumber ?? null;
    const continuous =
      previous?.kind === "page" &&
      entry.kind === "page" &&
      previous.pageNumber != null &&
      page === previous.pageNumber + 1;
    previous = entry;
    if (page == null) {
      out = appendBlock(out, content);
      continue;
    }
    if (currentPage != null && page > currentPage + 1) {
      out = appendBlock(out, gapMarker(currentPage, page));
    }
    if (page === currentPage) {
      out = appendBlock(out, content);
      continue;
    }
    const marker = `[Strona ${page}]`;
    if (!out) {
      out = `${marker}\n\n${content}`;
    } else {
      const trailing = out.match(TRAILING_HYPHEN_WORD);
      const leading = content.match(LEADING_WORD);
      const continuation = continuous && trailing && content.startsWith(">")
        ? afterLeadingFigures(content)
        : undefined;
      if (continuation) {
        const merged = out.slice(0, -1) + continuation.paragraph;
        out = appendBlock(appendBlock(merged, marker), continuation.figures);
        if (continuation.rest) out = appendBlock(out, continuation.rest);
      } else if (continuous && trailing && leading && LOWER_START.test(content)) {
        const rest = content.slice(leading[1]!.length);
        const merged = out.slice(0, -1) + leading[1]!;
        out = rest ? `${merged} ${marker} ${rest.trimStart()}` : `${merged} ${marker}`;
      } else {
        out = appendBlock(appendBlock(out, marker), content);
      }
    }
    currentPage = page;
  }
  return out;
}

export function chapterHeading(chapter: Pick<ChapterInfo, "number" | "title">): string {
  const number = chapter.number?.trim();
  const title = chapter.title.trim();
  if (number && title) return `${number}. ${title}`;
  if (number) return `Rozdział ${number}`;
  return title || "Rozdział";
}

export function composeMetadata(book: BookInfo): string {
  const lines: string[] = [];
  const authors = book.authors?.trim();
  if (authors) {
    const plural = /[,;]|\bi\b/i.test(authors);
    lines.push(`${plural ? "Autorzy" : "Autor"}: ${authors}`);
  }
  if (book.subtitle?.trim()) lines.push(`Podtytuł: ${book.subtitle.trim()}`);
  if (book.publisher?.trim()) lines.push(`Wydawnictwo: ${book.publisher.trim()}`);
  if (book.year != null) lines.push(`Rok wydania: ${book.year}`);
  if (book.isbn?.trim()) lines.push(`ISBN: ${book.isbn.trim()}`);
  if (book.language?.trim()) lines.push(`Język: ${book.language.trim()}`);
  if (book.description?.trim()) lines.push(`Opis: ${book.description.trim()}`);
  return lines.join("\n");
}

function composeHeader(book: BookInfo, entries: SourceEntry[]): string {
  const parts: string[] = [`# ${book.title.trim()}`];
  const metadata = composeMetadata(book);
  if (metadata) parts.push(metadata);
  const range = formatPageRange(entries);
  if (range) parts.push(`Zakres stron: ${range}`);
  return parts.join("\n\n");
}

function composeSection(chapter: ChapterInfo): string {
  const body = composeChapterBody(chapter.entries);
  const heading = `## ${chapterHeading(chapter)}`;
  return body ? `${heading}\n\n${body}` : heading;
}

export function composeChapterSource(book: BookInfo, chapter: ChapterInfo): string {
  const parts = [composeHeader(book, chapter.entries), composeSection(chapter)];
  return parts.join("\n\n").trim() + "\n";
}

export function composeBookSource(book: BookInfo, chapters: ChapterInfo[]): string {
  const allEntries = chapters.flatMap((chapter) => chapter.entries);
  const sections = chapters.map(composeSection);
  const parts = [composeHeader(book, allEntries), ...sections];
  return parts.join("\n\n").trim() + "\n";
}

const markdownParser = unified().use(remarkParse).use(remarkGfm);

function plainText(node: Nodes): string {
  switch (node.type) {
    case "root":
    case "blockquote":
    case "listItem":
      return node.children.map(plainText).join("\n\n");
    case "list":
      return node.children
        .map((item, index) => {
          const marker = node.ordered ? (node.start ?? 1) + index + "." : "•";
          const checkbox = item.checked == null ? "" : item.checked ? "[x] " : "[ ] ";
          return marker + " " + checkbox + plainText(item);
        })
        .join("\n");
    case "table":
      return node.children.map(plainText).join("\n");
    case "tableRow":
      return node.children.map(plainText).join("  ");
    case "break":
      return "\n";
    case "image":
    case "imageReference":
      return node.alt ?? "";
    case "footnoteReference":
      return "[^" + node.identifier + "]";
    case "footnoteDefinition":
      return "[^" + node.identifier + "]: " + node.children.map(plainText).join("\n");
    default:
      if ("value" in node) return node.value;
      if ("children" in node) return node.children.map(plainText).join("");
      return "";
  }
}

export function markdownToText(markdown: string): string {
  return plainText(markdownParser.parse(markdown)).trim() + "\n";
}

// Keep character offsets aligned with the original text for highlighting.
export function searchKey(text: string) {
  return text.replace(/\p{Lu}/gu, letter => {
    const lower = letter.toLowerCase();
    return lower.length === letter.length ? lower : letter;
  }).replace(/[ąćęłńóśźż]/g, letter =>
    letter.replace("ł", "l").normalize("NFD")[0]!
  ).replace(/\s+/g, " ");
}
