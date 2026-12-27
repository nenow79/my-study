import type {
  Book,
  BookDetail,
  BookInput,
  ChapterDetail,
  ChapterSummary,
  Session,
  SessionItem,
  Source,
} from "./types";

const base = import.meta.env.BASE_URL.replace(/\/$/, "");

export function apiUrl(path: string): string {
  return `${base}/api${path}`;
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(apiUrl(path), { ...init, headers });
  if (!response.ok) {
    let message = `Błąd serwera (${response.status})`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      // keep default message
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export function listBooks(): Promise<{ books: Book[] }> {
  return request("/books");
}

export function createBook(input: BookInput): Promise<{ book: Book }> {
  return request("/books", { method: "POST", body: JSON.stringify(input) });
}

export function getBook(id: string): Promise<BookDetail> {
  return request(`/books/${id}`);
}

export function getBookSource(id: string): Promise<Source> {
  return request(`/books/${id}/source`);
}

export function createChapter(
  bookId: string,
  input: { title: string; number?: string },
): Promise<{ chapter: ChapterSummary }> {
  return request(`/books/${bookId}/chapters`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function getChapter(id: string): Promise<ChapterDetail> {
  return request(`/chapters/${id}`);
}

export function createSession(chapterId: string): Promise<{ session: Session }> {
  return request(`/chapters/${chapterId}/sessions`, { method: "POST" });
}

export function addSessionItem(
  sessionId: string,
  input: { markdown: string; pageNumber?: number },
): Promise<{ item: SessionItem }> {
  return request(`/sessions/${sessionId}/items`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateSessionItem(
  sessionId: string,
  itemId: string,
  input: { markdown?: string; pageNumber?: number | null },
): Promise<{ item: SessionItem }> {
  return request(`/sessions/${sessionId}/items/${itemId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteSessionItem(sessionId: string, itemId: string): Promise<{ deleted: true }> {
  return request(`/sessions/${sessionId}/items/${itemId}`, { method: "DELETE" });
}

export function approveSession(
  sessionId: string,
  expectedContentVersion: number | undefined,
  revision?: string,
): Promise<{ session: Session; chapter: ChapterDetail; ids: string[] }> {
  return request(`/sessions/${sessionId}/approve`, {
    method: "POST",
    body: JSON.stringify({ expectedContentVersion, revision }),
  });
}

export function cancelSession(sessionId: string): Promise<{ session: Session }> {
  return request(`/sessions/${sessionId}/cancel`, { method: "POST" });
}
