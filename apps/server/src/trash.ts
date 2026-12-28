import type { FastifyInstance } from "fastify";
import { and, eq, isNotNull, lte } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "./db/client.js";
import { books, chapterEntries, chapters, jobs, sessions, sessionItems } from "./db/schema.js";
import { HttpError } from "./errors.js";
import type { Queue } from "./queue.js";
import type { StudyService } from "./service.js";

const retention = 30 * 86400000;
const params = z.object({ id: z.uuid() });

export function registerTrash(api: FastifyInstance, db: Db, service: StudyService, queue: Queue) {
  function purge(all = false) {
    const cutoff = new Date(Date.now() - retention).toISOString();
    const count = db.transaction((tx) => {
      const expiredBooks = tx.select().from(books)
        .where(all ? isNotNull(books.deletedAt) : lte(books.deletedAt, cutoff)).all();
      for (const book of expiredBooks) {
        tx.delete(jobs).where(eq(jobs.bookId, book.id)).run();
        tx.delete(books).where(eq(books.id, book.id)).run();
      }
      const expired = tx.select().from(chapters)
        .where(all ? isNotNull(chapters.deletedAt) : lte(chapters.deletedAt, cutoff)).all();
      for (const chapter of expired) {
        // A single approved session may have supplied several chapters.
        const entries = tx.select({ id: chapterEntries.id }).from(chapterEntries)
          .where(eq(chapterEntries.chapterId, chapter.id)).all();
        const entryIds = new Set(entries.map(e => e.id));
        const history = tx.select().from(sessions).where(and(
          eq(sessions.bookId, chapter.bookId), eq(sessions.status, "approved")
        )).all();
        for (const session of history) {
          const targets = session.review.targets ?? {};
          const items = tx.select().from(sessionItems).where(eq(sessionItems.sessionId, session.id)).all();
          let changed = false;
          for (const item of items) {
            if (!entryIds.has(item.id) && (targets[item.id] ?? session.chapterId) !== chapter.id) continue;
            changed = true;
            tx.delete(sessionItems).where(eq(sessionItems.id, item.id)).run();
            delete targets[item.id];
          }
          if (changed) tx.update(sessions).set({ review: { targets } }).where(eq(sessions.id, session.id)).run();
        }
        tx.delete(chapters).where(eq(chapters.id, chapter.id)).run();
      }
      return expiredBooks.length + expired.length;
    });
    if (count) queue.clean();
    return { count };
  }

  purge();
  const timer = setInterval(() => {
    try { purge(); } catch (error) { api.log.error(error); }
  }, 3600000);
  timer.unref();
  api.addHook("preClose", async () => clearInterval(timer));

  api.get("/trash", async () => {
    const removed = db.select().from(books).where(isNotNull(books.deletedAt)).all();
    const parts = db.select().from(chapters).innerJoin(books, eq(books.id, chapters.bookId))
      .where(isNotNull(chapters.deletedAt)).all();
    return [
      ...removed.map(b => ({ kind: "books", id: b.id, title: b.title, deletedAt: b.deletedAt! })),
      ...parts.map(({ chapters: c, books: b }) => ({
        kind: "chapters", id: c.id, title: c.title, deletedAt: c.deletedAt!,
        book: b.title, blocked: !!b.deletedAt,
      })),
    ].map(item => ({ ...item, expiresAt: new Date(Date.parse(item.deletedAt) + retention).toISOString() }));
  });
  api.delete("/trash", async () => purge(true));

  for (const kind of ["books", "chapters"] as const) {
    const table = kind === "books" ? books : chapters;
    api.delete("/" + kind + "/:id", async (req) => {
      const { id } = params.parse(req.params);
      const bookId = kind === "books" ? service.getBookRow(id).id : service.getChapterRow(id).bookId;
      const drafts = db.select().from(sessions)
        .where(and(eq(sessions.bookId, bookId), eq(sessions.status, "draft"))).all();
      if (drafts.some(s => kind === "books" || s.chapterId === id ||
        Object.values(s.review.targets ?? {}).includes(id))) {
        throw new HttpError(409, "Najpierw zatwierdź lub usuń powiązaną sesję w bibliotece.");
      }
      db.update(table).set({ deletedAt: new Date().toISOString() }).where(eq(table.id, id)).run();
      return { deleted: true };
    });
    api.post("/" + kind + "/:id/restore", async (req) => {
      const { id } = params.parse(req.params);
      purge();
      if (kind === "chapters") {
        const chapter = db.select().from(chapters).where(eq(chapters.id, id)).get();
        if (chapter) service.getBookRow(chapter.bookId);
      }
      const result = db.update(table).set({ deletedAt: null })
        .where(and(eq(table.id, id), isNotNull(table.deletedAt))).run();
      if (!result.changes) throw new HttpError(404, "Brak elementu w koszu");
      return { restored: true };
    });
  }
}
