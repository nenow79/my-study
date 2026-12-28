import type { FastifyInstance } from "fastify";
import type { ServerResponse } from "node:http";
import { createReadStream } from "node:fs";
import { z } from "zod";
import { eq, and, isNull } from "drizzle-orm";
import { bookInputSchema, sessionItemInputSchema } from "@my-study/shared";
import { books, jobs, sessions, settings, chapterEntries, chapters, sessionItems } from "./db/schema.js";
import type { Db } from "./db/client.js";
import { HttpError } from "./errors.js";
import { Queue, models } from "./queue.js";
import type { StudyService } from "./service.js";
import type { AppConfig } from "./config.js";

const changes = z.object({
  keepOriginals: z.boolean().optional(),
  order: z.array(z.uuid()).optional(),
  item: z.uuid().optional(),
  following: z.boolean().optional(),
  unassigned: z.boolean().optional(),
  target: z
    .union([
      z.uuid(),
      z
        .string()
        .regex(/^new:.+/)
        .max(304),
    ])
    .optional(),
  decision: z
    .object({
      key: z.string().regex(/^[a-f0-9]{64}$/),
      action: z.enum(["both", "replace", "merge"]),
      markdown: z.string().trim().min(1).max(200000).optional(),
    })
    .optional(),
});
const idSchema = z.object({ id: z.uuid() });
export function registerScans(api: FastifyInstance, db: Db, config: AppConfig, service: StudyService) {
  const clients = new Set<ServerResponse>();
  function notify() {
    for (const client of clients) client.write("data: change\n\n");
  }
  const queue = new Queue(db, config, notify);
  function checkEntry(id: string) {
    const entry = db.select().from(chapterEntries).where(eq(chapterEntries.id, id)).get();
    if (!entry) throw new HttpError(404, "Brak wpisu");
    service.getChapterRow(entry.chapterId);
    return entry;
  }
  function visibleJob(id: string) {
    const job = queue.get(id);
    if (job?.bookId) service.getBookRow(job.bookId);
    if (job?.entryId && job.path) checkEntry(job.entryId);
    return job;
  }
  const heartbeat = setInterval(() => {
    for (const client of clients) client.write(": alive\n\n");
  }, 15000);
  heartbeat.unref();
  api.addHook("preClose", async () => {
    clearInterval(heartbeat);
    for (const client of clients) client.end();
    queue.close();
  });
  api.get("/events", async (req, reply) => {
    reply.hijack();
    reply.raw.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      "X-Accel-Buffering": "no",
    });
    clients.add(reply.raw);
    reply.raw.on("close", () => clients.delete(reply.raw));
    reply.raw.write("data: ready\n\n");
  });
  api.addHook("onSend", async (req, reply, payload) => {
    if (req.method !== "GET" && reply.statusCode < 400) notify();
    return payload;
  });
  api.get("/models", async () => queue.models());
  api.put("/models", async (req) => {
    const value = JSON.stringify(models.parse(req.body));
    db.insert(settings)
      .values({ name: "models", value })
      .onConflictDoUpdate({ target: settings.name, set: { value } })
      .run();
    return queue.models();
  });
  api.get("/drafts", async () =>
    db
      .select()
      .from(sessions)
      .where(eq(sessions.status, "draft"))
      .all()
      .map((row) => {
        const tasks = db
          .select()
          .from(jobs)
          .where(eq(jobs.sessionId, row.id))
          .all()
          .filter((t) => t.path);
        return {
          id: row.id,
          bookId: row.bookId,
          bookTitle: service.getBookRow(row.bookId).title,
          chapterId: row.chapterId,
          createdAt: row.createdAt,
          chapterTitle: row.chapterId ? service.getChapterRow(row.chapterId).title : undefined,
          total: tasks.length,
          done: tasks.filter((t) => t.status === "done").length,
          errors: tasks.filter((t) => t.error).length,
        };
      }),
  );
  api.post("/books/:id/sessions", async (req) =>
    service.startBookSession(idSchema.parse(req.params).id),
  );
  api.get("/sessions/:id/preview", async (req) => service.preview(idSchema.parse(req.params).id));
  api.patch("/sessions/:id", async (req) => {
    const { id } = idSchema.parse(req.params);
    const input = changes.parse(req.body);
    const { review, sections, automatic } = service.preview(id);
    if (input.order) review.order = input.order;
    if (input.unassigned && input.target) {
      const session = service.getSessionDetail(id);
      review.targets ??= {};
      for (const row of session.items) {
        if (!session.chapterId && !review.targets[row.id] && !automatic[row.id])
          review.targets[row.id] = input.target;
      }
    } else if (input.item && input.target) {
      if (!service.getSessionDetail(id).items.some((i) => i.id === input.item))
        throw new HttpError(404, "Brak ujęcia");
      const items = service.getSessionDetail(id).items;
      const start = items.findIndex((i) => i.id === input.item);
      review.targets ??= {};
      for (const row of items.slice(start, input.following ? undefined : start + 1))
        review.targets[row.id] = input.target;
    }
    if (input.decision) {
      const { key, action, markdown } = input.decision;
      const conflict = sections.flatMap((s) => s.conflicts).find((c) => c.key === key);
      if (!conflict || (action === "merge" && (!markdown || !conflict.merged)))
        throw new HttpError(409, "Odśwież podgląd.");
      review.decisions = { ...review.decisions, [key]: { action, markdown } };
    }
    return db.transaction((tx) => {
      tx.update(sessions)
        .set({ review, keepOriginals: input.keepOriginals, updatedAt: new Date().toISOString() })
        .where(eq(sessions.id, id))
        .run();
      return service.preview(id);
    });
  });
  api.addContentTypeParser(
    "application/octet-stream",
    { parseAs: "buffer", bodyLimit: 32 * 1024 * 1024 },
    (_req, body, done) => done(null, body),
  );
  api.put("/photos/:id", async (req) => {
    const { id } = idSchema.parse(req.params);
    const { sessionId, kind } = z
      .object({ sessionId: z.uuid().optional(), kind: z.enum(["page", "fragment"]).default("page") })
      .parse(req.query);
    if (!Buffer.isBuffer(req.body)) throw new HttpError(400, "Brak pliku");
    if (sessionId) service.preview(sessionId);
    await queue.upload(id, req.body, kind, sessionId);
    return { id };
  });
  api.get("/photos/:id/:variant", async (req, reply) => {
    const { id, variant } = idSchema
      .extend({ variant: z.enum(["original", "thumb", "ai"]) })
      .parse(req.params);
    visibleJob(id);
    const path = queue.file(id, variant);
    reply.header("Cache-Control", "private, no-store");
    if (variant === "original") reply.header("Content-Disposition", "attachment");
    return reply
      .type(variant === "original" ? "application/octet-stream" : "image/jpeg")
      .send(createReadStream(path));
  });
  api.get("/books/:id/cost", async (req) => {
    service.getBookRow(idSchema.parse(req.params).id);
    const tasks = db
      .select()
      .from(jobs)
      .where(eq(jobs.bookId, idSchema.parse(req.params).id))
      .all();
    return {
      cover: tasks.find((t) => t.mode === "cover")?.id,
      ...tasks.reduce(
        (sum, t) => ({
          cost: sum.cost + t.cost,
          known: sum.known + t.known,
          unknown: sum.unknown + t.unknown,
        }),
        { cost: 0, known: 0, unknown: 0 },
      ),
    };
  });
  api.get("/covers", async () =>
    db
      .select()
      .from(jobs)
      .where(and(eq(jobs.mode, "cover"), isNull(jobs.bookId)))
      .all()
      .filter((t) => t.path),
  );
  api.post("/covers/:id/book", async (req) => {
    const { id } = idSchema.parse(req.params);
    const job = queue.get(id);
    if (
      job?.mode !== "cover" ||
      job.bookId ||
      !job.path ||
      ["running", "queued", "stopping"].includes(job.status)
    )
      throw new HttpError(409, "Okładka niedostępna");
    const book = db.transaction(() => {
      const book = service.createBook(bookInputSchema.parse(req.body));
      queue.patch(id, { bookId: book.id, result: null });
      return book;
    });
    queue.clean();
    return { book };
  });
  api.get("/entries/:id/photos", async (req) => {
    checkEntry(idSchema.parse(req.params).id);
    return db
      .select()
      .from(jobs)
      .where(eq(jobs.entryId, idSchema.parse(req.params).id))
      .all()
      .filter((t) => t.path);
  });
  api.get("/jobs/:id", async (req) => visibleJob(idSchema.parse(req.params).id) ?? null);
  api.post("/jobs/:id/:action", async (req) => {
    const { id, action } = idSchema
      .extend({ action: z.enum(["retry", "better", "stop", "remove", "accept", "reject"]) })
      .parse(req.params);
    const job = visibleJob(id);
    if (!job) throw new HttpError(404, "Brak zadania");
    if (action === "stop") queue.stop(job);
    else if (action === "remove") {
      if (job.sessionId && service.getSessionDetail(job.sessionId).status === "draft")
        throw new HttpError(409, "Usuń ujęcie w sesji");
      queue.stop(job);
      db.transaction((tx) => {
        queue.patch(id, { path: null, result: null, entryId: null });
        if (job.entryId) {
          const other = tx.select().from(jobs).where(eq(jobs.entryId, job.entryId)).get();
          tx.update(chapterEntries)
            .set({ imagePath: other?.id ?? null })
            .where(eq(chapterEntries.id, job.entryId))
            .run();
        }
      });
      queue.clean();
    } else if (action === "reject") queue.patch(id, { result: null });
    else if (action === "accept") {
      if (!job.sessionId || !job.result?.markdown) throw new HttpError(409, "Brak propozycji");
      service.updateSessionItem(job.sessionId, id, {
        markdown: String(job.result.markdown),
        pageNumber: job.result.page as number | null,
      });
      queue.patch(id, { result: null });
    } else queue.retry(job, action === "better");
    return { ok: true };
  });
  function bumpVersion(tx: Db, chapterId: string, version: number, ts: string) {
    const chapter = service.getChapterRow(chapterId);
    const changed = tx.update(chapters)
      .set({ updatedAt: ts, contentVersion: version + 1 })
      .where(and(eq(chapters.id, chapterId), eq(chapters.contentVersion, version))).run();
    if (!changed.changes) throw new HttpError(409, "Rozdział się zmienił. Odśwież widok.");
    tx.update(books).set({ lastActivityAt: ts }).where(eq(books.id, chapter.bookId)).run();
  }
  const versioned = z.object({ version: z.number().int().nonnegative() });
  api.delete("/entries/:id", async req => {
    const { id } = idSchema.parse(req.params);
    const { version } = versioned.parse(req.body);
    const entry = checkEntry(id);
    db.transaction(tx => {
      bumpVersion(tx, entry.chapterId, version, new Date().toISOString());
      const sources = tx.select().from(jobs).where(eq(jobs.entryId, id)).all();
      for (const source of new Set([id, ...sources.map(j => j.id)])) {
        tx.delete(sessionItems).where(eq(sessionItems.id, source)).run();
      }
      tx.delete(chapterEntries).where(eq(chapterEntries.id, id)).run();
    });
    queue.clean();
    return { deleted: true };
  });
  api.put("/chapters/:id/order", async req => {
    const { id } = idSchema.parse(req.params);
    const { version, order } = versioned.extend({ order: z.array(z.uuid()).min(1) }).parse(req.body);
    db.transaction(tx => {
      bumpVersion(tx, id, version, new Date().toISOString());
      const rows = tx.select({ id: chapterEntries.id }).from(chapterEntries)
        .where(eq(chapterEntries.chapterId, id)).all();
      const ids = new Set(order);
      if (ids.size !== order.length || rows.length !== ids.size || rows.some(r => !ids.has(r.id)))
        throw new HttpError(400, "Lista musi obejmować wszystkie ujęcia tego rozdziału dokładnie raz.");
      order.forEach((entryId, position) => {
        tx.update(chapterEntries).set({ position }).where(eq(chapterEntries.id, entryId)).run();
      });
    });
    return { ok: true };
  });
  api.patch("/entries/:id", async (req) => {
    const { id } = idSchema.parse(req.params);
    const input = sessionItemInputSchema.extend({ version: z.number().int() }).parse(req.body);
    const entry = checkEntry(id);
    const ts = new Date().toISOString();
    db.transaction((tx) => {
      bumpVersion(tx, entry.chapterId, input.version, ts);
      tx.update(chapterEntries)
        .set({ markdown: input.markdown, pageNumber: input.pageNumber, updatedAt: ts })
        .where(eq(chapterEntries.id, id))
        .run();
      const sources = tx.select().from(jobs).where(eq(jobs.entryId, id)).all();
      if (sources.length <= 1)
        tx.update(sessionItems)
          .set({ markdown: input.markdown, pageNumber: input.pageNumber, updatedAt: ts })
          .where(eq(sessionItems.id, id))
          .run();
      tx.update(jobs).set({ result: null }).where(eq(jobs.entryId, id)).run();
    });
    return { ok: true };
  });
  return queue;
}
