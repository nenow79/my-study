import { unified } from "unified";
import parse from "remark-parse";
import gfm from "remark-gfm";
import type { Nodes } from "mdast";
import { diffArrays } from "diff";

const parser = unified().use(parse).use(gfm);
function plain(n: Nodes): string {
  if ("children" in n)
    return n.children
      .map(plain)
      .join(
        [
          "paragraph",
          "heading",
          "emphasis",
          "strong",
          "link",
          "delete",
          "tableCell",
        ].includes(n.type)
          ? ""
          : " ",
      );
  if (n.type === "break") return " ";
  if (n.type === "image") return n.alt ?? "";
  return "value" in n ? n.value : "";
}
const clean = (s: string) => s.normalize("NFC").replace(/\s+/gu, " ").trim();
export function extract(md: string) {
  const descriptions: string[] = [],
    blocks: string[] = [],
    headings: string[] = [],
    paragraphs: string[] = [];
  const tables: string[][][] = [];
  // The prompt reserves a single line for each generated description.
  // Some providers wrap it as a heading or attach synthetic image alt text.
  // Keep author labels and captions even when put inside an image link.
  const source = md
    .replace(
      /^!\[(Dźwignia, [^\]]+)\]\((.*)\)$/gmu,
      (_, labels: string, target: string) =>
        target.startsWith("Rycina ") ? labels + "\n\n" + target : labels,
    )
    .split(/\r?\n/)
    .filter((line) => {
      if (
        !/^\s*(?:[#>*_]+\s*)*Opis AI\s*:/iu.test(line) &&
        !/^\s*!\[.*?\]\(.*?\)\s*$/.test(line)
      )
        return true;
      descriptions.push(line);
      return false;
    });
  const tree = parser.parse(source.join("\n"));
  function visit(n: Nodes) {
    if (n.type === "heading") headings.push(n.depth + " " + clean(plain(n)));
    if (n.type === "paragraph") paragraphs.push(clean(plain(n)));
    if (n.type === "table")
      tables.push(
        n.children.map((row) => row.children.map((c) => clean(plain(c)))),
      );
    if (
      ["heading", "paragraph", "blockquote", "listItem", "table"].includes(
        n.type,
      )
    )
      blocks.push(n.type);
    if ("children" in n) n.children.forEach(visit);
  }
  visit(tree);
  return {
    text: clean(plain(tree)),
    headings,
    blocks,
    paragraphs,
    tables,
    descriptions,
  };
}

function rate(a: string[], b: string[]) {
  const row = Uint32Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const prev = row[j];
      row[j] = Math.min(
        prev + 1,
        row[j - 1] + 1,
        diagonal + Number(a[i - 1] !== b[j - 1]),
      );
      diagonal = prev;
    }
  }
  return row[b.length] / a.length;
}

export function score(reference: string, output: string) {
  const a = extract(reference),
    b = extract(output);
  if (!a.text || !b.text) throw Error("Missing author text");
  const words = a.text.split(" "),
    candidate = b.text.split(" ");
  const same = (x: unknown, y: unknown) =>
    JSON.stringify(x) === JSON.stringify(y);
  const removed = diffArrays(words, candidate)
    .filter((d) => d.removed)
    .map((d) => d.value.join(" "));
  const boundaries = (p: string[]) => p.map((t) => t.split(" ").length);
  return {
    cer: rate([...a.text], [...b.text]),
    wer: rate(words, candidate),
    removed,
    headings: same(a.headings, b.headings),
    blocks: same(a.blocks, b.blocks),
    paragraphs: same(boundaries(a.paragraphs), boundaries(b.paragraphs)),
    tables: same(a.tables, b.tables),
    expected: a,
    actual: b,
  };
}
