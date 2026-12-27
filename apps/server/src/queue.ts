import { readFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import { eq, and, lte, asc, inArray, isNotNull } from "drizzle-orm";
import { bookInputSchema } from "@my-study/shared";
import { jobs, sessionItems, settings, sessions, chapterEntries } from "./db/schema.js";
import type { Db } from "./db/client.js";
import type { AppConfig } from "./config.js";
import { HttpError } from "./errors.js";

const model = z.string().trim().min(1).max(200);
export const models = z.object({ cover: model, standard: model, retry: model, study: model });
const transcription = z.object({
  page: z.number().int().min(1).max(100000).nullable(),
  chapterNumber: z.string().nullable(),
  chapterTitle: z.string().nullable(),
  markdown: z.string().trim().min(1).max(200000),
});
const cover = bookInputSchema.omit({ tags: true, description: true }).partial();
type Job = typeof jobs.$inferSelect;
const uncertain = "Wynik nieznany. Ponowienie może spowodować kolejną opłatę.";
const busy = ["queued", "running", "stopping"];
const defaultModel = "google/gemini-3.1-flash-lite";

export class Queue {
  private folder: string;
  private prompt: string;
  private timer: NodeJS.Timeout;
  private active = new Map<string, AbortController>();
  private closed = false;
  private limit = z.coerce.number().int().positive().catch(3).parse(process.env.MY_STUDY_CONCURRENCY);
  private quality = z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .catch(90)
    .parse(process.env.MY_STUDY_JPEG_QUALITY);

  constructor(
    private db: Db,
    private config: AppConfig,
    private notify: () => void,
  ) {
    this.folder = join(config.dataDir, "photos");
    mkdirSync(this.folder, { recursive: true });
    this.prompt = readFileSync(join(config.rootDir, "scripts/benchmark/prompt-final.txt"), "utf8");
    for (const job of db
      .select()
      .from(jobs)
      .where(inArray(jobs.status, ["running", "stopping"]))
      .all()) {
      this.patch(job.id, { status: "unknown", error: uncertain, unknown: job.unknown + 1 });
    }
    this.clean();
    this.timer = setInterval(() => this.tick(), 400);
    this.timer.unref();
  }

  close() {
    this.closed = true;
    clearInterval(this.timer);
    for (const controller of this.active.values()) controller.abort();
  }

  models() {
    const saved = this.db.select().from(settings).where(eq(settings.name, "models")).get();
    if (saved) return models.parse(JSON.parse(saved.value));
    return {
      standard: process.env.MY_STUDY_MODEL_TRANSCRIBE || defaultModel,
      retry: process.env.MY_STUDY_MODEL_RETRY || "google/gemini-3.8-flash",
      cover: process.env.MY_STUDY_MODEL_COVER || defaultModel,
      study: process.env.MY_STUDY_MODEL_STUDY || defaultModel,
    };
  }

  get(id: string) {
    return this.db.select().from(jobs).where(eq(jobs.id, id)).get();
  }

  patch(id: string, values: Partial<Job>) {
    this.db.update(jobs).set(values).where(eq(jobs.id, id)).run();
  }

  file(id: string, variant: "original" | "thumb" | "ai") {
    const job = this.get(id);
    if (!job?.path || (job.mode === "cover" && job.bookId && variant !== "thumb"))
      throw new HttpError(404, "Brak zdjęcia");
    return join(this.folder, job.path, variant);
  }

  // Also completes interrupted post-commit cleanup after restart.
  clean() {
    const paths = new Set<string>();
    for (const job of this.db.select().from(jobs).where(isNotNull(jobs.path)).all()) {
      if (!job.path) continue;
      if (job.sessionId) {
        const session = this.db.select().from(sessions).where(eq(sessions.id, job.sessionId)).get();
        const draft =
          session?.status === "draft" &&
          this.db.select().from(sessionItems).where(eq(sessionItems.id, job.id)).get();
        const retained = this.db
          .select()
          .from(chapterEntries)
          .where(eq(chapterEntries.id, job.entryId ?? job.id))
          .get();
        if (!draft && !(job.entryId && retained)) {
          this.stop(job);
          this.patch(job.id, { path: null, result: null });
          continue;
        }
      } else if (job.bookId) {
        for (const name of ["ai", "original"])
          rmSync(join(this.folder, job.path, name), { force: true });
      }
      paths.add(job.path);
    }
    for (const path of readdirSync(this.folder)) {
      if (z.uuid().safeParse(path).success && !paths.has(path) && !this.writing.has(path))
        rmSync(join(this.folder, path), { recursive: true, force: true });
    }
  }

  private writing = new Set<string>();

  async upload(id: string, bytes: Buffer, kind: string, sessionId?: string) {
    const previous = this.get(id);
    if (previous) {
      if (previous.sessionId !== (sessionId ?? null)) throw new HttpError(409, "Zajęty identyfikator");
      return;
    }
    const path = randomUUID();
    const dir = join(this.folder, path);
    this.writing.add(path);
    try {
      mkdirSync(dir);
      const photo = sharp(bytes, { limitInputPixels: 80_000_000 });
      const meta = await photo.metadata().catch(() => null);
      if (!meta || !["jpeg", "png", "webp", "heif", "avif"].includes(meta.format))
        throw new HttpError(400, "Nieobsługiwane zdjęcie. Wybierz JPEG, PNG, WebP lub AVIF.");
      await writeFile(join(dir, "original"), bytes);
      for (const [name, size] of [
        ["ai", 2400],
        ["thumb", 400],
      ] as const) {
        await photo
          .clone()
          .autoOrient()
          .resize(size, size, { fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: this.quality })
          .toFile(join(dir, name));
      }
      this.db.transaction((tx) => {
        if (this.get(id)) return;
        const mode = sessionId ? "standard" : "cover";
        const session = sessionId
          ? tx.select().from(sessions).where(eq(sessions.id, sessionId)).get()
          : null;
        if (sessionId && session?.status !== "draft") throw new HttpError(409, "Sesja zamknięta");
        if (sessionId) {
          const ts = new Date().toISOString();
          const items = tx
            .select({ position: sessionItems.position })
            .from(sessionItems)
            .where(eq(sessionItems.sessionId, sessionId))
            .all();
          tx.insert(sessionItems)
            .values({
              id,
              sessionId,
              kind,
              markdown: "",
              position: Math.max(-1, ...items.map((i) => i.position)) + 1,
              createdAt: ts,
              updatedAt: ts,
            })
            .run();
          tx.update(sessions).set({ updatedAt: ts }).where(eq(sessions.id, sessionId)).run();
        }
        tx.insert(jobs)
          .values({
            id,
            sessionId,
            bookId: session?.bookId,
            mode,
            path,
            model: this.models()[mode],
            due: Date.now(),
          })
          .run();
      });
      this.notify();
    } finally {
      this.writing.delete(path);
      if (this.get(id)?.path !== path) rmSync(dir, { recursive: true, force: true });
    }
  }

  stop(job: Job) {
    if (job.status === "running") this.patch(job.id, { status: "stopping" });
    else if (job.status !== "stopping" && job.status !== "done")
      this.patch(job.id, { status: "cancelled" });
  }

  retry(job: Job, better: boolean) {
    if (busy.includes(job.status) || !job.path || (job.mode === "cover" && job.bookId))
      throw new HttpError(409, "Nie można ponowić zadania");
    const fallback = better && job.mode !== "cover";
    this.patch(job.id, {
      status: "queued",
      due: Date.now(),
      attempts: 0,
      error: null,
      result: null,
      model: fallback ? this.models().retry : job.model,
      mode: fallback ? "retry" : job.mode,
    });
  }

  private tick() {
    while (this.active.size < this.limit) {
      const job = this.db
        .select()
        .from(jobs)
        .where(and(eq(jobs.status, "queued"), lte(jobs.due, Date.now())))
        .orderBy(asc(jobs.due))
        .limit(1)
        .get();
      if (!job) break;
      const controller = new AbortController();
      this.active.set(job.id, controller);
      this.patch(job.id, { status: "running", attempts: job.attempts + 1 });
      this.notify();
      void this.run(job, controller)
        .catch((error) => console.error("Błąd zapisu zadania", error))
        .finally(() => this.active.delete(job.id));
    }
  }

  private async run(job: Job, controller: AbortController) {
    let sent = false;
    let cost: number | undefined;
    let status = "failed";
    let error: string | null = null;
    let due = Date.now();
    let result: Job["result"] = null;
    const timeout = setTimeout(() => controller.abort(), 120000);
    try {
      if (!this.config.openrouterApiKey) throw new Error("Brak klucza OpenRouter na serwerze.");
      const photo = await readFile(this.file(job.id, "ai"));
      if (this.closed || this.get(job.id)?.status !== "running") return;
      const prompt =
        job.mode === "cover"
          ? "Odczytaj tylko widoczne dane książki. JSON z polami title, subtitle, authors (tekst), publisher, year (liczba), isbn, language. Brakujące pola pomiń."
          : this.prompt;
      sent = true;
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + this.config.openrouterApiKey,
        },
        body: JSON.stringify({
          model: job.model,
          max_tokens: 6144,
          response_format: { type: "json_object" },
          reasoning: job.mode === "retry" ? { effort: "low" } : undefined,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                {
                  type: "image_url",
                  image_url: { url: "data:image/jpeg;base64," + photo.toString("base64") },
                },
              ],
            },
          ],
        }),
      });
      const data = z
        .object({
          id: z.string().optional(),
          error: z.object({ code: z.number() }).nullish().catch(null),
          usage: z.object({ cost: z.number().nullish() }).nullish(),
          choices: z
            .array(
              z.object({
                finish_reason: z.string().nullish(),
                message: z.object({ content: z.string().nullish() }),
              }),
            )
            .optional()
            .catch(undefined),
        })
        .catch({})
        .parse(await response.json().catch(() => null));
      const charge = data?.usage?.cost;
      if (typeof charge === "number" && charge >= 0) cost = Math.round(charge * 1e9);
      if (!response.ok || data?.error) {
        const code = data?.error?.code ?? response.status;
        error = "OpenRouter HTTP " + code;
        const refused =
          !data.id &&
          cost === undefined &&
          (code === 429 || code === 402 || (code === 503 && data.error?.code === 503));
        if (refused) sent = false;
        if ((code === 429 || code === 503) && (refused || cost === 0) && job.attempts < 2) {
          status = "queued";
          due = Date.now() + (job.attempts === 0 ? 10000 : 30000);
        } else if (!refused && code >= 500 && cost === undefined) {
          status = "unknown";
          error = uncertain;
        }
      } else {
        const choice = data?.choices?.[0];
        if (choice?.finish_reason !== "stop") throw new Error();
        const raw = JSON.parse(choice.message.content ?? "");
        if (job.mode === "cover") result = cover.parse(raw);
        else {
          const parsed = transcription.parse(raw);
          parsed.markdown = parsed.markdown
            .replace(/!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])|<img\b[^>]*>/gi, "")
            .trim();
          result = transcription.parse(parsed);
        }
        status = "done";
      }
    } catch (reason) {
      if (!sent)
        error =
          reason instanceof Error && !this.config.openrouterApiKey
            ? reason.message
            : "Błąd odczytu zdjęcia";
      else if (cost === undefined) {
        status = "unknown";
        error = uncertain;
      } else error = "Niepełna lub niepoprawna odpowiedź AI.";
    } finally {
      clearTimeout(timeout);
      if (!this.closed) {
        this.db.transaction((tx) => {
          const cancelled = this.get(job.id)?.status === "stopping";
          if (cancelled) {
            status = "cancelled";
            result = null;
          }
          const item = tx.select().from(sessionItems).where(eq(sessionItems.id, job.id)).get();
          if (result && item && !item.markdown) {
            tx.update(sessionItems)
              .set({
                markdown: String(result.markdown),
                pageNumber: result.page as number | null,
                updatedAt: new Date().toISOString(),
              })
              .where(eq(sessionItems.id, job.id))
              .run();
          }
          if (result && item && !item.markdown) {
            result = {
              chapterTitle: result.chapterTitle ?? null,
              chapterNumber: result.chapterNumber ?? null,
            };
          }
          this.patch(job.id, {
            status,
            result,
            error,
            due,
            cost: job.cost + (cost ?? 0),
            known: job.known + Number(cost !== undefined),
            unknown: job.unknown + Number(sent && cost === undefined),
          });
        });
        this.notify();
      }
    }
  }
}
