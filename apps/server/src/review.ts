import { createHash } from "node:crypto";
import type { Review } from "./db/schema.js";

type Piece = {
  id: string;
  markdown: string;
  kind: string;
  pageNumber: number | null;
  imagePath: string | null;
  fresh: boolean;
  sources?: string[];
};
function tokens(text: string) {
  return Array.from(text.matchAll(/[\p{L}\d]+/gu), (m) => ({
    word: m[0].toLowerCase(),
    index: m.index,
  }));
}
function similarity(a: string[], b: string[]) {
  const other = new Set(b);
  return new Set(a.filter((word) => other.has(word))).size / Math.max(new Set(a).size, other.size, 1);
}

export function compare(first: Piece, second: Piece) {
  const same = first.pageNumber !== null && first.pageNumber === second.pageNumber;
  const pages = first.kind === "page" && second.kind === "page";
  const a = tokens(first.markdown),
    b = tokens(second.markdown);
  if (!a.length || !b.length) return;
  const left = a.map((t) => t.word),
    right = b.map((t) => t.word);
  if (!pages && same) {
    for (let n = Math.min(left.length, right.length, 500); n >= 3; n--) {
      const end = left.slice(-n),
        start = right.slice(0, n);
      const errors = end.filter((word, i) => word !== start[i]).length;
      if (errors > Math.floor(n / 5)) continue;
      const split = a[a.length - n]!.index;
      const suffix = second.markdown.slice(b[n - 1]!.index + b[n - 1]!.word.length);
      const tail = suffix.replace(/^[.,;:!?]+/, "");
      return {
        firstOverlap: first.markdown.slice(split),
        secondOverlap: second.markdown.slice(0, second.markdown.length - tail.length),
        merged: first.markdown + tail,
      };
    }
  }
  if ((same && pages) || similarity(left, right) >= 0.8) return { merged: null };
}

export function plan(existing: Piece[], additions: Piece[], review: Review) {
  const entries = [...existing];
  const conflicts = [];
  let previous: Piece | undefined;
  for (const addition of additions) {
    const item = { ...addition };
    let insertion = entries.length;
    for (const earlier of [...entries]) {
      const match = compare(earlier, item);
      if (!match) continue;
      const key = createHash("sha256")
        .update(JSON.stringify([earlier, item].map((e) => [e.id, e.kind, e.pageNumber, e.markdown])))
        .digest("hex");
      const decision = review.decisions?.[key];
      if (!decision) {
        conflicts.push({ key, earlier, item, ...match });
      } else if (decision.action === "replace" || (decision.action === "merge" && decision.markdown)) {
        insertion = entries.indexOf(earlier);
        entries.splice(insertion, 1);
        if (decision.action === "merge") {
          item.markdown = decision.markdown!;
          item.sources = [...(earlier.sources ?? [earlier.id]), ...(item.sources ?? [item.id])];
        }
      }
    }
    if (insertion === entries.length && item.pageNumber !== null) {
      const next = entries.findIndex((e) => e.pageNumber !== null && e.pageNumber > item.pageNumber!);
      if (next >= 0) insertion = next;
    }
    if (item.pageNumber === null && previous && entries.includes(previous))
      insertion = entries.indexOf(previous) + 1;
    entries.splice(insertion, 0, item);
    previous = item;
  }
  if (review.order) {
    const rank = new Map(review.order.map((id, i) => [id, i]));
    const ordered = entries
      .filter((e) => rank.has(e.id))
      .sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
    let i = 0;
    for (const [index, item] of entries.entries()) if (rank.has(item.id)) entries[index] = ordered[i++]!;
  }
  return { entries, conflicts };
}
