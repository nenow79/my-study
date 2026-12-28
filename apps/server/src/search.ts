import { composeChapterBody, markdownToText, searchKey, type SourceEntry } from "@my-study/shared";
import type { FastifyInstance } from "fastify";
import type { DatabaseHandle } from "./db/client.js";
import { z } from "zod";

export function registerSearch(api: FastifyInstance, sqlite: DatabaseHandle["sqlite"]) {
  const missing = sqlite.prepare(`
    SELECT id FROM chapters WHERE deleted_at IS NULL
    AND id NOT IN (SELECT chapter_id FROM chapter_search)`);
  const entries = sqlite.prepare(`
    SELECT kind, page_number AS pageNumber, markdown FROM chapter_entries
    WHERE chapter_id = ? ORDER BY position, created_at`);
  const insert = sqlite.prepare("INSERT INTO chapter_search VALUES (?, ?, ?)");
  // Edits invalidate the affected chapter in the same transaction as the write.
  const refresh = sqlite.transaction(() => {
    for (const { id } of missing.all() as { id: string }[]) {
      const body = composeChapterBody(entries.all(id) as SourceEntry[]);
      const text = markdownToText(body).replace(/\s+/g, " ").trim();
      insert.run(id, text, searchKey(text));
    }
  });

  api.get("/search", async req => {
    const { q, tag, scope } = z.object({
      q: z.string().trim().max(200).default(""),
      tag: z.string().max(64).default(""),
      scope: z.enum(["all", "active", "archive"]).default("all"),
    }).parse(req.query);
    const key = searchKey(q);
    const rows = sqlite.prepare(`
      SELECT id, title, authors, tags, archived_at AS archivedAt FROM books
      WHERE deleted_at IS NULL ORDER BY last_activity_at DESC`).all() as {
        id: string; title: string; authors: string | null; tags: string; archivedAt: string | null;
      }[];
    const books = rows.map(b => ({ ...b, tags: JSON.parse(b.tags) as string[] }));
    const tags = [...new Set(books.flatMap(b => b.tags))].sort((a,b) => a.localeCompare(b, "pl"));
    const selected = books.filter(b =>
      (scope === "all" || !!b.archivedAt === (scope === "archive")) &&
      (!tag || b.tags.includes(tag))
    );
    const matches = selected.filter(b => !key || searchKey(b.title).includes(key) ||
      searchKey(b.authors ?? "").includes(key));
    if (!key) return { books: matches, chapters: [], tags };
    refresh();
    const byId = new Map(selected.map(b => [b.id, b]));
    const hits = new Map<string, string>();
    const trigram = Array.from(key).length >= 3;
    const search = sqlite.prepare(`SELECT chapter_id, original, instr(folded, ?) AS pos
      FROM chapter_search WHERE ${trigram ? "folded MATCH ?" : "instr(folded, ?) > 0"}`);
    for (const hit of search.iterate(key, trigram ? '"' + key.replaceAll('"', '""') + '"' : key) as
      Iterable<{ chapter_id: string; original: string; pos: number }>) {
      const chars = Array.from(hit.original);
      const start = Math.max(0, hit.pos - 71);
      hits.set(hit.chapter_id, (start ? "…" : "") +
        chars.slice(start, hit.pos + key.length + 100).join("") +
        (chars.length > hit.pos + key.length + 100 ? "…" : ""));
    }
    const parts = sqlite.prepare(`SELECT id, title, book_id FROM chapters
      WHERE deleted_at IS NULL ORDER BY book_id, position`).all() as {id:string; title:string; book_id:string}[];
    const chapters = parts.flatMap(c => {
      const book = byId.get(c.book_id);
      if (!book || (!hits.has(c.id) && !searchKey(c.title).includes(key))) return [];
      return [{ id: c.id, title: c.title, book: book.title, archived: !!book.archivedAt,
        snippet: hits.get(c.id) ?? "" }];
    });
    return { books: matches, chapters, tags };
  });
}
