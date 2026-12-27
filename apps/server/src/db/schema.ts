import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const books = sqliteTable("books", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  authors: text("authors"),
  subtitle: text("subtitle"),
  publisher: text("publisher"),
  year: integer("year"),
  isbn: text("isbn"),
  language: text("language"),
  description: text("description"),
  tags: text("tags", { mode: "json" }).$type<string[]>().notNull().default([]),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  lastActivityAt: text("last_activity_at").notNull(),
  archivedAt: text("archived_at"),
  deletedAt: text("deleted_at"),
});

export const chapters = sqliteTable("chapters", {
  id: text("id").primaryKey(),
  bookId: text("book_id")
    .notNull()
    .references(() => books.id, { onDelete: "cascade" }),
  number: text("number"),
  title: text("title").notNull(),
  position: integer("position").notNull().default(0),
  contentVersion: integer("content_version").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  deletedAt: text("deleted_at"),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  bookId: text("book_id")
    .notNull()
    .references(() => books.id, { onDelete: "cascade" }),
  chapterId: text("chapter_id").references(() => chapters.id, {
    onDelete: "set null",
  }),
  status: text("status").notNull().default("draft"),
  review: text("review", { mode: "json" }).$type<Review>().notNull().default({}),
  keepOriginals: integer("keep_originals", { mode: "boolean" }).notNull().default(false),
  baseContentVersion: integer("base_content_version").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  approvedAt: text("approved_at"),
});

export const sessionItems = sqliteTable("session_items", {
  id: text("id").primaryKey(),
  sessionId: text("session_id")
    .notNull()
    .references(() => sessions.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("text"),
  pageNumber: integer("page_number"),
  position: integer("position").notNull().default(0),
  markdown: text("markdown").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const chapterEntries = sqliteTable("chapter_entries", {
  id: text("id").primaryKey(),
  chapterId: text("chapter_id")
    .notNull()
    .references(() => chapters.id, { onDelete: "cascade" }),
  sessionId: text("session_id").references(() => sessions.id, {
    onDelete: "set null",
  }),
  kind: text("kind").notNull().default("text"),
  pageNumber: integer("page_number"),
  position: integer("position").notNull().default(0),
  markdown: text("markdown").notNull(),
  imagePath: text("image_path"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type Review = {
  order?: string[];
  targets?: Record<string, string>;
  decisions?: Record<string, { action: "both" | "replace" | "merge"; markdown?: string }>;
};

export const settings = sqliteTable("settings", {
  name: text("name").primaryKey(),
  value: text("value").notNull(),
});

export const jobs = sqliteTable("jobs", {
  id: text("id").primaryKey(),
  bookId: text("book_id"),
  sessionId: text("session_id"),
  path: text("path"),
  entryId: text("entry_id"),
  model: text("model").notNull(),
  mode: text("mode").notNull(),
  status: text("status").notNull().default("queued"),
  attempts: integer("attempts").notNull().default(0),
  due: integer("due").notNull(),
  error: text("error"),
  result: text("result", { mode: "json" }).$type<Record<string, string | number | null>>(),
  cost: integer("cost").notNull().default(0),
  known: integer("known").notNull().default(0),
  unknown: integer("unknown").notNull().default(0),
});
