export type Book = {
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

export type ChapterSummary = {
  id: string;
  bookId: string;
  number: string | null;
  title: string;
  position: number;
  contentVersion: number;
  createdAt: string;
  updatedAt: string;
  pageCount: number;
  entryCount: number;
};

export type Entry = {
  id: string;
  kind: string;
  pageNumber: number | null;
  position: number;
  markdown: string;
  imagePath: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SessionItem = {
  id: string;
  sessionId: string;
  kind: string;
  pageNumber: number | null;
  position: number;
  markdown: string;
  createdAt: string;
  updatedAt: string;
};

export type Session = {
  id: string;
  bookId: string;
  chapterId: string | null;
  status: string;
  keepOriginals: boolean;
  baseContentVersion: number;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  items: SessionItem[];
};

export type BookDetail = {
  book: Book;
  chapters: ChapterSummary[];
};

export type ChapterDetail = {
  book: Book;
  chapter: ChapterSummary;
  entries: Entry[];
  draftSession: Session | null;
};

export type Source = {
  markdown: string;
  chars: number;
  entryCount: number;
  pageCount: number;
  pageRange: string | null;
};

export type BookInput = {
  title: string;
  authors?: string;
  subtitle?: string;
  publisher?: string;
  year?: number;
  isbn?: string;
  language?: string;
  description?: string;
  tags?: string[];
};
