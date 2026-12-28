import { suggestChapters } from "./assignment.js";
import { plan } from "./review.js";
import { jobs } from "./db/schema.js";
import { createHash, randomUUID } from "node:crypto";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { composeBookSource, composeChapterSource, countPages, formatPageRange } from "@my-study/shared";
import type {
  BookInput,
  BookUpdate,
  ChapterInput,
  ChapterUpdate,
  SessionItemInput,
  SessionItemUpdate,
  ApproveSessionInput,
} from "@my-study/shared";
import type { Db } from "./db/client.js";
import { books, chapters, chapterEntries, sessionItems, sessions } from "./db/schema.js";
import { HttpError } from "./errors.js";

type BookRow = typeof books.$inferSelect;
type ChapterRow = typeof chapters.$inferSelect;
type SessionRow = typeof sessions.$inferSelect;
type SessionItemRow = typeof sessionItems.$inferSelect;
type EntryRow = typeof chapterEntries.$inferSelect;

const nowIso = () => new Date().toISOString();

function trimmedOrNull(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function parseTags(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : [];
    } catch {
      return [];
    }
  }
  return [];
}

export type BookDto = {
  id: string;
  title: string;
  authors: string | null;
  subtitle: string | null;
  publisher: string | null;
  year: number | null;
  isbn: string | null;
  language: string | null;
  description: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  lastActivityAt: string;
  archivedAt: string | null;
};

function mapBook(row: BookRow): BookDto {
  return {
    id: row.id,
    title: row.title,
    authors: row.authors,
    subtitle: row.subtitle,
    publisher: row.publisher,
    year: row.year,
    isbn: row.isbn,
    language: row.language,
    description: row.description,
    tags: parseTags(row.tags),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    lastActivityAt: row.lastActivityAt,
    archivedAt: row.archivedAt,
  };
}

export type ChapterDto = {
  id: string;
  bookId: string;
  number: string | null;
  title: string;
  position: number;
  contentVersion: number;
  createdAt: string;
  updatedAt: string;
};

export type ChapterSummaryDto = ChapterDto & {
  pageCount: number;
  entryCount: number;
};

function mapChapter(row: ChapterRow): ChapterDto {
  return {
    id: row.id,
    bookId: row.bookId,
    number: row.number,
    title: row.title,
    position: row.position,
    contentVersion: row.contentVersion,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export type EntryDto = {
  id: string;
  kind: string;
  pageNumber: number | null;
  position: number;
  markdown: string;
  imagePath: string | null;
  createdAt: string;
  updatedAt: string;
};

function mapEntry(row: EntryRow): EntryDto {
  return {
    id: row.id,
    kind: row.kind,
    pageNumber: row.pageNumber,
    position: row.position,
    markdown: row.markdown,
    imagePath: row.imagePath,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export type SessionItemDto = {
  id: string;
  sessionId: string;
  kind: string;
  pageNumber: number | null;
  position: number;
  markdown: string;
  createdAt: string;
  updatedAt: string;
};

function mapSessionItem(row: SessionItemRow): SessionItemDto {
  return {
    id: row.id,
    sessionId: row.sessionId,
    kind: row.kind,
    pageNumber: row.pageNumber,
    position: row.position,
    markdown: row.markdown,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export type SessionDto = {
  id: string;
  bookId: string;
  chapterId: string | null;
  status: string;
  keepOriginals: boolean;
  baseContentVersion: number;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  items: SessionItemDto[];
};

export class StudyService {
  constructor(private readonly db: Db) {}

  private touchBook(bookId: string, tx: Db = this.db) {
    const ts = nowIso();
    tx.update(books).set({ lastActivityAt: ts, updatedAt: ts }).where(eq(books.id, bookId)).run();
  }

  getBookRow(id: string): BookRow {
    const row = this.db
      .select()
      .from(books)
      .where(and(eq(books.id, id), isNull(books.deletedAt)))
      .get();
    if (!row) throw new HttpError(404, "Nie znaleziono książki");
    return row;
  }

  getChapterRow(id: string): ChapterRow {
    const row = this.db
      .select()
      .from(chapters)
      .where(and(eq(chapters.id, id), isNull(chapters.deletedAt)))
      .get();
    if (!row) throw new HttpError(404, "Nie znaleziono rozdziału");
    this.getBookRow(row.bookId);
    return row;
  }

  private getSessionRow(id: string): SessionRow {
    const row = this.db.select().from(sessions).where(eq(sessions.id, id)).get();
    if (!row) throw new HttpError(404, "Nie znaleziono sesji");
    this.getBookRow(row.bookId);
    if (row.chapterId) this.getChapterRow(row.chapterId);
    return row;
  }

  private assertDraft(session: SessionRow) {
    if (session.status !== "draft") {
      throw new HttpError(409, "Sesja nie jest wersją roboczą");
    }
  }

  private getChapterEntries(chapterId: string): EntryRow[] {
    return this.db
      .select()
      .from(chapterEntries)
      .where(eq(chapterEntries.chapterId, chapterId))
      .orderBy(asc(chapterEntries.position), asc(chapterEntries.createdAt))
      .all();
  }

  private getSessionItems(sessionId: string): SessionItemRow[] {
    return this.db
      .select()
      .from(sessionItems)
      .where(eq(sessionItems.sessionId, sessionId))
      .orderBy(asc(sessionItems.position), asc(sessionItems.createdAt))
      .all();
  }

  private summarizeChapter(row: ChapterRow): ChapterSummaryDto {
    const entries = this.getChapterEntries(row.id);
    return {
      ...mapChapter(row),
      pageCount: countPages(
        entries.map((entry) => ({
          kind: entry.kind,
          pageNumber: entry.pageNumber,
          markdown: entry.markdown,
        })),
      ),
      entryCount: entries.length,
    };
  }

  listBooks(): BookDto[] {
    return this.db
      .select()
      .from(books)
      .where(and(isNull(books.deletedAt), isNull(books.archivedAt)))
      .orderBy(desc(books.lastActivityAt))
      .all()
      .map(mapBook);
  }

  createBook(input: BookInput): BookDto {
    const id = randomUUID();
    const ts = nowIso();
    this.db
      .insert(books)
      .values({
        id,
        title: input.title.trim(),
        authors: trimmedOrNull(input.authors),
        subtitle: trimmedOrNull(input.subtitle),
        publisher: trimmedOrNull(input.publisher),
        year: input.year ?? null,
        isbn: trimmedOrNull(input.isbn),
        language: trimmedOrNull(input.language),
        description: trimmedOrNull(input.description),
        tags: input.tags ?? [],
        createdAt: ts,
        updatedAt: ts,
        lastActivityAt: ts,
      })
      .run();
    return mapBook(this.getBookRow(id));
  }

  archiveBook(id: string, archived: boolean) {
    this.getBookRow(id);
    this.db.update(books).set({ archivedAt: archived ? nowIso() : null }).where(eq(books.id, id)).run();
    return mapBook(this.getBookRow(id));
  }

  updateBook(id: string, input: BookUpdate): BookDto {
    this.getBookRow(id);
    const updates: Partial<typeof books.$inferInsert> = { updatedAt: nowIso() };
    if (input.title !== undefined) updates.title = input.title.trim();
    if (input.authors !== undefined) updates.authors = trimmedOrNull(input.authors);
    if (input.subtitle !== undefined) updates.subtitle = trimmedOrNull(input.subtitle);
    if (input.publisher !== undefined) updates.publisher = trimmedOrNull(input.publisher);
    if (input.year !== undefined) updates.year = input.year ?? null;
    if (input.isbn !== undefined) updates.isbn = trimmedOrNull(input.isbn);
    if (input.language !== undefined) updates.language = trimmedOrNull(input.language);
    if (input.description !== undefined) updates.description = trimmedOrNull(input.description);
    if (input.tags !== undefined) updates.tags = input.tags;
    this.db.update(books).set(updates).where(eq(books.id, id)).run();
    this.touchBook(id);
    return mapBook(this.getBookRow(id));
  }

  getBookDetail(id: string): {
    book: BookDto;
    chapters: ChapterSummaryDto[];
  } {
    const book = mapBook(this.getBookRow(id));
    const rows = this.db
      .select()
      .from(chapters)
      .where(and(eq(chapters.bookId, id), isNull(chapters.deletedAt)))
      .orderBy(asc(chapters.position), asc(chapters.createdAt))
      .all();
    return { book, chapters: rows.map((row) => this.summarizeChapter(row)) };
  }

  createChapter(bookId: string, input: ChapterInput): ChapterSummaryDto {
    this.getBookRow(bookId);
    const last = this.db
      .select({ position: chapters.position })
      .from(chapters)
      .where(eq(chapters.bookId, bookId))
      .orderBy(desc(chapters.position))
      .limit(1)
      .get();
    const position = (last?.position ?? -1) + 1;
    const id = randomUUID();
    const ts = nowIso();
    this.db
      .insert(chapters)
      .values({
        id,
        bookId,
        number: trimmedOrNull(input.number),
        title: input.title.trim(),
        position,
        contentVersion: 0,
        createdAt: ts,
        updatedAt: ts,
      })
      .run();
    this.touchBook(bookId);
    return this.summarizeChapter(this.getChapterRow(id));
  }

  updateChapter(id: string, input: ChapterUpdate): ChapterSummaryDto {
    const chapter = this.getChapterRow(id);
    const updates: Partial<typeof chapters.$inferInsert> = { updatedAt: nowIso() };
    if (input.title !== undefined) updates.title = input.title.trim();
    if (input.number !== undefined) updates.number = trimmedOrNull(input.number);
    if (input.position !== undefined) updates.position = input.position;
    this.db.update(chapters).set(updates).where(eq(chapters.id, id)).run();
    this.touchBook(chapter.bookId);
    return this.summarizeChapter(this.getChapterRow(id));
  }

  getChapterDetail(id: string): {
    book: BookDto;
    chapter: ChapterSummaryDto;
    entries: EntryDto[];
    draftSession: SessionDto | null;
  } {
    const chapterRow = this.getChapterRow(id);
    const book = mapBook(this.getBookRow(chapterRow.bookId));
    const entries = this.getChapterEntries(id).map(mapEntry);
    const draft = this.db
      .select()
      .from(sessions)
      .where(and(eq(sessions.chapterId, id), eq(sessions.status, "draft")))
      .orderBy(desc(sessions.createdAt))
      .limit(1)
      .get();
    return {
      book,
      chapter: this.summarizeChapter(chapterRow),
      entries,
      draftSession: draft ? this.sessionDto(draft) : null,
    };
  }

  getChapterSource(id: string): {
    markdown: string;
    chars: number;
    pageCount: number;
    entryCount: number;
    pageRange: string | null;
  } {
    const detail = this.getChapterDetail(id);
    const entries = detail.entries.map((entry) => ({
      kind: entry.kind,
      pageNumber: entry.pageNumber,
      markdown: entry.markdown,
    }));
    const markdown = composeChapterSource(detail.book, {
      number: detail.chapter.number,
      title: detail.chapter.title,
      entries,
    });
    return {
      markdown,
      chars: markdown.length,
      pageCount: countPages(entries),
      entryCount: entries.length,
      pageRange: formatPageRange(entries),
    };
  }

  getBookSource(id: string): {
    markdown: string;
    chars: number;
    pageCount: number;
    entryCount: number;
    pageRange: string | null;
  } {
    const detail = this.getBookDetail(id);
    const chapters = detail.chapters.map((chapter) => ({
      number: chapter.number,
      title: chapter.title,
      entries: this.getChapterEntries(chapter.id).map((entry) => ({
        kind: entry.kind,
        pageNumber: entry.pageNumber,
        markdown: entry.markdown,
      })),
    }));
    const entries = chapters.flatMap((chapter) => chapter.entries);
    const markdown = composeBookSource(detail.book, chapters);
    return {
      markdown,
      chars: markdown.length,
      pageCount: countPages(entries),
      entryCount: entries.length,
      pageRange: formatPageRange(entries),
    };
  }

  private sessionDto(row: SessionRow): SessionDto {
    return {
      id: row.id,
      bookId: row.bookId,
      chapterId: row.chapterId,
      status: row.status,
      keepOriginals: row.keepOriginals,
      baseContentVersion: row.baseContentVersion,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      approvedAt: row.approvedAt,
      items: this.getSessionItems(row.id).map(mapSessionItem),
    };
  }

  getSessionDetail(id: string): SessionDto {
    return this.sessionDto(this.getSessionRow(id));
  }

  createSession(chapterId: string): SessionDto {
    const chapter = this.getChapterRow(chapterId);
    const existing = this.db
      .select()
      .from(sessions)
      .where(and(eq(sessions.chapterId, chapterId), eq(sessions.status, "draft")))
      .orderBy(desc(sessions.createdAt))
      .limit(1)
      .get();
    if (existing) return this.sessionDto(existing);
    const id = randomUUID();
    const ts = nowIso();
    this.db
      .insert(sessions)
      .values({
        id,
        bookId: chapter.bookId,
        chapterId,
        status: "draft",
        keepOriginals: false,
        baseContentVersion: chapter.contentVersion,
        createdAt: ts,
        updatedAt: ts,
      })
      .run();
    this.touchBook(chapter.bookId);
    return this.getSessionDetail(id);
  }

  addSessionItem(sessionId: string, input: SessionItemInput): SessionItemDto {
    const session = this.getSessionRow(sessionId);
    this.assertDraft(session);
    const last = this.db
      .select({ position: sessionItems.position })
      .from(sessionItems)
      .where(eq(sessionItems.sessionId, sessionId))
      .orderBy(desc(sessionItems.position))
      .limit(1)
      .get();
    const id = randomUUID();
    const ts = nowIso();
    this.db
      .insert(sessionItems)
      .values({
        id,
        sessionId,
        kind: "text",
        pageNumber: input.pageNumber ?? null,
        position: (last?.position ?? -1) + 1,
        markdown: input.markdown.trim(),
        createdAt: ts,
        updatedAt: ts,
      })
      .run();
    this.db.update(sessions).set({ updatedAt: ts }).where(eq(sessions.id, sessionId)).run();
    this.touchBook(session.bookId);
    const row = this.db.select().from(sessionItems).where(eq(sessionItems.id, id)).get();
    if (!row) throw new HttpError(500, "Nie udało się zapisać elementu sesji");
    return mapSessionItem(row);
  }

  updateSessionItem(sessionId: string, itemId: string, input: SessionItemUpdate): SessionItemDto {
    const session = this.getSessionRow(sessionId);
    this.assertDraft(session);
    const existing = this.db
      .select()
      .from(sessionItems)
      .where(and(eq(sessionItems.id, itemId), eq(sessionItems.sessionId, sessionId)))
      .get();
    if (!existing) throw new HttpError(404, "Nie znaleziono elementu sesji");
    const updates: Partial<typeof sessionItems.$inferInsert> = { updatedAt: nowIso() };
    if (input.markdown !== undefined) updates.markdown = input.markdown.trim();
    if (input.pageNumber !== undefined) updates.pageNumber = input.pageNumber ?? null;
    this.db.update(sessionItems).set(updates).where(eq(sessionItems.id, itemId)).run();
    const ts = nowIso();
    this.db.update(sessions).set({ updatedAt: ts }).where(eq(sessions.id, sessionId)).run();
    this.touchBook(session.bookId);
    const row = this.db.select().from(sessionItems).where(eq(sessionItems.id, itemId)).get();
    if (!row) throw new HttpError(500, "Nie udało się zapisać elementu sesji");
    return mapSessionItem(row);
  }

  deleteSessionItem(sessionId: string, itemId: string): { deleted: true } {
    const session = this.getSessionRow(sessionId);
    this.assertDraft(session);
    const existing = this.db
      .select()
      .from(sessionItems)
      .where(and(eq(sessionItems.id, itemId), eq(sessionItems.sessionId, sessionId)))
      .get();
    if (!existing) throw new HttpError(404, "Nie znaleziono elementu sesji");
    this.db.delete(sessionItems).where(eq(sessionItems.id, itemId)).run();
    const ts = nowIso();
    this.db.update(sessions).set({ updatedAt: ts }).where(eq(sessions.id, sessionId)).run();
    this.touchBook(session.bookId);
    return { deleted: true };
  }

  cancelSession(sessionId: string): SessionDto {
    const session = this.getSessionRow(sessionId);
    if (session.status === "approved") {
      throw new HttpError(409, "Nie można anulować zatwierdzonej sesji");
    }
    if (session.status === "draft") {
      const ts = nowIso();
      this.db.transaction((tx) => {
        tx.delete(sessionItems).where(eq(sessionItems.sessionId, sessionId)).run();
        tx.update(sessions)
          .set({ status: "cancelled", review: {}, updatedAt: ts })
          .where(eq(sessions.id, sessionId))
          .run();
        this.touchBook(session.bookId, tx);
      });
    }
    return this.getSessionDetail(sessionId);
  }

  startBookSession(bookId: string) {
    this.getBookRow(bookId);
    const id = randomUUID();
    const ts = nowIso();
    this.db.insert(sessions).values({ id, bookId, createdAt: ts, updatedAt: ts }).run();
    return this.getSessionDetail(id);
  }

  preview(id: string) {
    const session = this.getSessionRow(id);
    this.assertDraft(session);
    const items = this.getSessionItems(id);
    const tasks = this.db.select().from(jobs).where(eq(jobs.sessionId, id)).all();
    const costs = tasks.map(({ cost, known, unknown }) => ({ cost, known, unknown }));
    const automatic = session.chapterId ? {} : suggestChapters(
      this.db.select().from(chapters)
        .where(and(eq(chapters.bookId, session.bookId), isNull(chapters.deletedAt))).all(),
      tasks.filter(t => t.path && t.status === "done" && t.result && !t.result.markdown),
      session.review.targets,
    );
    const groups = new Map<string, SessionItemRow[]>();
    for (const item of items) {
      const target = session.review.targets?.[item.id] ?? session.chapterId ?? automatic[item.id] ?? "";
      const list = groups.get(target) ?? [];
      list.push(item);
      groups.set(target, list);
    }
    const sections = Array.from(groups, ([target, rows]) => {
      const chapter = target && !target.startsWith("new:") ? this.getChapterRow(target) : null;
      if (chapter && chapter.bookId !== session.bookId) throw new HttpError(400, "Inna książka");
      const existing = chapter
        ? this.getChapterEntries(target).map((e) => ({ ...e, fresh: false }))
        : [];
      const additions = rows.map((item) => ({
        ...item,
        fresh: true,
        imagePath:
          session.keepOriginals && tasks.some((t) => t.id === item.id && t.path) ? item.id : null,
      }));
      return {
        target,
        title: chapter?.title ?? target.slice(4),
        version: chapter?.contentVersion,
        ...plan(existing, additions, session.review),
      };
    });
    const revision = createHash("sha256")
      .update(JSON.stringify([sections, tasks, session.review, session.keepOriginals]))
      .digest("hex");
    return { sections, automatic, revision, costs, review: session.review, tasks: tasks.filter((t) => t.path) };
  }

  approveSession(sessionId: string, input: ApproveSessionInput) {
    const session = this.getSessionRow(sessionId);
    const { sections, tasks, revision, automatic } = this.preview(sessionId);
    if (input.revision && revision !== input.revision)
      throw new HttpError(409, "Podgląd zmienił się. Odśwież sesję.");
    if (
      session.chapterId &&
      this.getChapterRow(session.chapterId).contentVersion !==
        (input.expectedContentVersion ?? session.baseContentVersion)
    )
      throw new HttpError(409, "Rozdział zmienił się. Odśwież widok.");
    if (!sections.length) throw new HttpError(400, "Sesja nie zawiera żadnych elementów");
    if (tasks.some((t) => ["running", "queued", "stopping"].includes(t.status)))
      throw new HttpError(409, "Poczekaj na zakończenie zadań.");
    const ts = nowIso();
    const ids = this.db.transaction((tx) => {
      const targets = { ...automatic, ...session.review.targets };
      const changed = sections.map((section) => {
        if (!section.title.trim()) throw new HttpError(409, "Wybierz rozdział");
        if (section.conflicts.length) throw new HttpError(409, "Rozstrzygnij duplikaty");
        const chapter = section.target.startsWith("new:")
          ? this.createChapter(session.bookId, { title: section.title })
          : this.getChapterRow(section.target);
        // Keep the actual destination for cleanup of multi-chapter sessions.
        for (const [itemId, target] of Object.entries(targets)) {
          if (target === section.target) targets[itemId] = chapter.id;
        }
        const previous = this.getChapterEntries(chapter.id);
        for (const entry of previous) {
          if (!section.entries.some((e) => e.id === entry.id))
            tx.delete(chapterEntries).where(eq(chapterEntries.id, entry.id)).run();
        }
        section.entries.forEach((item, position) => {
          if (!item.markdown.trim()) throw new HttpError(409, "Brak transkrypcji");
          if (!item.fresh) {
            tx.update(chapterEntries).set({ position }).where(eq(chapterEntries.id, item.id)).run();
            return;
          }
          const photos = (item.sources ?? [item.id]).filter((id) => {
            const job = tx.select().from(jobs).where(eq(jobs.id, id)).get();
            return job?.path && (job.sessionId !== sessionId || session.keepOriginals);
          });
          for (const id of photos)
            tx.update(jobs).set({ entryId: item.id, result: null }).where(eq(jobs.id, id)).run();
          if (item.sources) {
            for (const source of item.sources)
              tx.update(jobs).set({ entryId: item.id }).where(eq(jobs.entryId, source)).run();
          }
          tx.insert(chapterEntries)
            .values({
              id: item.id,
              chapterId: chapter.id,
              sessionId,
              kind: item.kind,
              pageNumber: item.pageNumber,
              position,
              markdown: item.markdown,
              imagePath: photos[0] ?? null,
              createdAt: ts,
              updatedAt: ts,
            })
            .run();
        });
        tx.update(chapters)
          .set({ contentVersion: chapter.contentVersion + 1, updatedAt: ts })
          .where(eq(chapters.id, chapter.id))
          .run();
        return chapter.id;
      });
      tx.update(sessions)
        .set({ status: "approved", approvedAt: ts, updatedAt: ts, review: { targets } })
        .where(eq(sessions.id, sessionId))
        .run();
      this.touchBook(session.bookId, tx);
      return changed;
    });
    return { session: this.getSessionDetail(sessionId), chapter: this.getChapterDetail(ids[0]!), ids };
  }
}
