import { z } from "zod";

export const bookInputSchema = z.object({
  title: z.string().trim().min(1, "Tytuł jest wymagany").max(300),
  authors: z.string().trim().max(500).nullish(),
  subtitle: z.string().trim().max(500).nullish(),
  publisher: z.string().trim().max(300).nullish(),
  year: z.number().int().min(1).max(9999).nullish(),
  isbn: z.string().trim().max(64).nullish(),
  language: z.string().trim().max(64).nullish(),
  description: z.string().trim().max(5000).nullish(),
  tags: z.array(z.string().trim().min(1).max(64)).max(50).optional(),
});

export const bookUpdateSchema = bookInputSchema.partial();

export const chapterInputSchema = z.object({
  title: z.string().trim().min(1, "Tytuł rozdziału jest wymagany").max(300),
  number: z.string().trim().max(32).nullish(),
});

export const chapterUpdateSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  number: z.string().trim().max(32).nullish(),
  position: z.number().int().min(0).optional(),
});

export const sessionItemInputSchema = z.object({
  markdown: z.string().trim().min(1, "Tekst jest wymagany").max(200000),
  pageNumber: z.number().int().min(1).max(100000).nullish(),
});

export const sessionItemUpdateSchema = z.object({
  markdown: z.string().trim().min(1).max(200000).optional(),
  pageNumber: z.number().int().min(1).max(100000).nullish(),
});

export const approveSessionInputSchema = z.object({
  revision: z.string().optional(),
  expectedContentVersion: z.number().int().min(0).optional(),
});

export type BookInput = z.infer<typeof bookInputSchema>;
export type BookUpdate = z.infer<typeof bookUpdateSchema>;
export type ChapterInput = z.infer<typeof chapterInputSchema>;
export type ChapterUpdate = z.infer<typeof chapterUpdateSchema>;
export type SessionItemInput = z.infer<typeof sessionItemInputSchema>;
export type SessionItemUpdate = z.infer<typeof sessionItemUpdateSchema>;
export type ApproveSessionInput = z.infer<typeof approveSessionInputSchema>;
