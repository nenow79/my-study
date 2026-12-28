import { registerSearch } from "./search.js";
import { registerTrash } from "./trash.js";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance } from "fastify";
import { registerScans } from "./scans.js";
import { z } from "zod";
import {
  approveSessionInputSchema,
  bookInputSchema,
  bookUpdateSchema,
  chapterInputSchema,
  chapterUpdateSchema,
  sessionItemInputSchema,
  sessionItemUpdateSchema,
} from "@my-study/shared";
import type { AppConfig } from "./config.js";
import { openDb, runMigrations } from "./db/client.js";
import { HttpError } from "./errors.js";
import { StudyService } from "./service.js";

function parseBody<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body ?? {});
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new HttpError(400, issue?.message ?? "Nieprawidłowe dane");
  }
  return result.data;
}

function idParam(params: unknown, key = "id"): string {
  const value = (params as Record<string, unknown> | null)?.[key];
  if (typeof value !== "string" || !value) {
    throw new HttpError(400, "Brak identyfikatora");
  }
  return value;
}

export async function buildApp(config: AppConfig): Promise<FastifyInstance> {
  const { sqlite, db } = openDb(config.dbPath);
  runMigrations(db, config.migrationsDir);
  const service = new StudyService(db);
  const app = Fastify({ logger: false });
  app.addHook("onClose", async () => {
    sqlite.close();
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof z.ZodError) return reply.code(400).send({ error: "Nieprawidłowe dane" });
    if (error instanceof HttpError) {
      return reply.code(error.statusCode).send({ error: error.message });
    }
    const err = error as { code?: string; statusCode?: number; message?: string };
    if (err.code === "FST_ERR_CTP_INVALID_JSON_BODY") {
      return reply.code(400).send({ error: "Nieprawidłowy format JSON" });
    }
    if (typeof err.statusCode === "number" && err.statusCode >= 400 && err.statusCode < 500) {
      return reply.code(err.statusCode).send({ error: err.message ?? "Nieprawidłowe żądanie" });
    }
    console.error(error);
    return reply.code(500).send({ error: "Błąd serwera" });
  });

  const prefix = config.publicPrefix;
  const apiPrefix = prefix === "/" ? "/api" : `${prefix.replace(/\/$/, "")}/api`;

  await app.register(
    async (api) => {
      api.addHook("onRequest", async (_request, reply) => {
        reply.header("Cache-Control", "private, no-store");
      });
      const queue = registerScans(api, db, config, service);
      registerTrash(api, db, service, queue);
      registerSearch(api, sqlite);
      api.get("/health", async () => ({ ok: true }));

      api.get("/books", async () => ({ books: service.listBooks() }));

      api.post("/books", async (request, reply) => {
        const input = parseBody(bookInputSchema, request.body);
        const book = service.createBook(input);
        return reply.code(201).send({ book });
      });

      api.get("/books/:id", async (request) => {
        return service.getBookDetail(idParam(request.params));
      });

      api.put("/books/:id/archive", async (req) => {
        const { archived } = z.object({ archived: z.boolean() }).parse(req.body);
        return service.archiveBook(idParam(req.params), archived);
      });

      api.patch("/books/:id", async (request) => {
        const input = parseBody(bookUpdateSchema, request.body);
        const book = service.updateBook(idParam(request.params), input);
        return { book };
      });

      api.get("/books/:id/source", async (request) => {
        return service.getBookSource(idParam(request.params));
      });

      api.post("/books/:id/chapters", async (request, reply) => {
        const input = parseBody(chapterInputSchema, request.body);
        const chapter = service.createChapter(idParam(request.params), input);
        return reply.code(201).send({ chapter });
      });

      api.get("/chapters/:id", async (request) => {
        return service.getChapterDetail(idParam(request.params));
      });

      api.get("/chapters/:id/source", async (request) => {
        return service.getChapterSource(idParam(request.params));
      });

      api.patch("/chapters/:id", async (request) => {
        const input = parseBody(chapterUpdateSchema, request.body);
        const chapter = service.updateChapter(idParam(request.params), input);
        return { chapter };
      });

      api.post("/chapters/:id/sessions", async (request, reply) => {
        const session = service.createSession(idParam(request.params));
        return reply.code(201).send({ session });
      });

      api.get("/sessions/:id", async (request) => {
        return { session: service.getSessionDetail(idParam(request.params)) };
      });

      api.post("/sessions/:id/items", async (request, reply) => {
        const input = parseBody(sessionItemInputSchema, request.body);
        const item = service.addSessionItem(idParam(request.params), input);
        return reply.code(201).send({ item });
      });

      api.patch("/sessions/:id/items/:itemId", async (request) => {
        const input = parseBody(sessionItemUpdateSchema, request.body);
        const item = service.updateSessionItem(
          idParam(request.params, "id"),
          idParam(request.params, "itemId"),
          input,
        );
        return { item };
      });

      api.delete("/sessions/:id/items/:itemId", async (request) => {
        const result = service.deleteSessionItem(
          idParam(request.params, "id"),
          idParam(request.params, "itemId"),
        );
        queue.clean();
        return result;
      });

      api.post("/sessions/:id/approve", async (request) => {
        const input = parseBody(approveSessionInputSchema, request.body);
        const result = service.approveSession(idParam(request.params), input);
        queue.clean();
        return result;
      });

      api.post("/sessions/:id/cancel", async (request) => {
        const session = service.cancelSession(idParam(request.params));
        queue.clean();
        return { session };
      });
    },
    { prefix: apiPrefix },
  );

  const webIndex = join(config.webDist, "index.html");
  if (existsSync(config.webDist)) {
    await app.register(fastifyStatic, {
      root: config.webDist,
      prefix,
      wildcard: false,
      decorateReply: true,
    });
  }

  if (prefix !== "/") {
    const bare = prefix.replace(/\/$/, "");
    app.get(bare, async (_request, reply) => reply.redirect(prefix));
  }

  app.setNotFoundHandler((request, reply) => {
    const url = (request.url.split("?")[0] ?? "").replace(/\/+/g, "/");
    const inPrefix = prefix === "/" ? url.startsWith("/") : url.startsWith(prefix);
    const isApi = url === apiPrefix || url.startsWith(`${apiPrefix}/`);
    if (request.method === "GET" && inPrefix && !isApi && existsSync(webIndex)) {
      return reply.type("text/html; charset=utf-8").send(readFileSync(webIndex, "utf8"));
    }
    return reply.code(404).send({ error: "Nie znaleziono" });
  });

  return app;
}
