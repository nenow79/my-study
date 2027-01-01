import { BookSettings } from "../components/BookSettings";
import { MoveToTrash } from "./TrashPage";
import { BookScan } from "../components/Scans";
import { formatFragments } from "../lib/utils";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, FileText, Plus } from "lucide-react";
import { markdownToText } from "@my-study/shared/compose";
import { createChapter, getBook, getBookSource } from "../lib/api";
import { downloadText, safeFilename } from "../lib/download";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Card, CardDescription, CardTitle } from "../components/ui/card";
import { CopyPanel } from "../components/CopyPanel";

export function BookPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [chapterTitle, setChapterTitle] = useState("");
  const [chapterNumber, setChapterNumber] = useState("");

  const bookQuery = useQuery({
    queryKey: ["book", id],
    queryFn: () => getBook(id),
    enabled: Boolean(id),
  });
  const sourceQuery = useQuery({
    queryKey: ["book-source", id],
    queryFn: () => getBookSource(id),
    enabled: Boolean(id),
  });

  const chapterMutation = useMutation({
    mutationFn: () =>
      createChapter(id, {
        title: chapterTitle.trim(),
        number: chapterNumber.trim() || undefined,
      }),
    onSuccess: async ({ chapter }) => {
      setChapterTitle("");
      setChapterNumber("");
      await queryClient.invalidateQueries({ queryKey: ["book", id] });
      await queryClient.invalidateQueries({ queryKey: ["books"] });
      await queryClient.invalidateQueries({ queryKey: ["book-source", id] });
      navigate(`/chapters/${chapter.id}`);
    },
  });

  const onAddChapter = (event: FormEvent) => {
    event.preventDefault();
    if (!chapterTitle.trim()) return;
    chapterMutation.mutate();
  };

  if (bookQuery.isLoading) {
    return <p className="text-stone-500">Wczytywanie książki…</p>;
  }
  if (bookQuery.error) {
    return (
      <div className="space-y-4">
        <Link to="/" className="inline-flex items-center gap-1 text-sm text-teal-700">
          <ArrowLeft className="h-4 w-4" /> Biblioteka
        </Link>
        <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {bookQuery.error.message}
        </p>
      </div>
    );
  }
  if (!bookQuery.data) return null;

  const { book, chapters } = bookQuery.data;
  const source = sourceQuery.data;
  const filename = safeFilename(book.title);

  return (
    <div className="space-y-8">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-teal-700 hover:text-teal-800">
        <ArrowLeft className="h-4 w-4" /> Biblioteka
      </Link>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-3xl font-semibold tracking-tight text-stone-900">{book.title}</h1>
            <BookScan id={book.id} />
            <p className="text-sm text-teal-700">{book.tags.join(" · ")}</p>
            <BookSettings key={book.id} book={book} />
            {book.subtitle && <p className="mt-1 text-lg text-stone-600">{book.subtitle}</p>}
            <p className="mt-2 text-sm text-stone-500">
              {[book.authors, book.publisher, book.year].filter(Boolean).join(" · ") ||
                "Brak danych bibliograficznych"}
            </p>
            {book.description && (
              <p className="mt-3 max-w-2xl text-sm text-stone-600">{book.description}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <MoveToTrash id={book.id} title={book.title} />
            <Button
              variant="outline"
              size="sm"
              disabled={!source}
              onClick={() =>
                source && downloadText(`${filename}.md`, source.markdown, "text/markdown;charset=utf-8")
              }
            >
              <Download className="h-4 w-4" /> Markdown
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!source}
              onClick={() =>
                source &&
                downloadText(
                  `${filename}.txt`,
                  markdownToText(source.markdown),
                  "text/plain;charset=utf-8",
                )
              }
            >
              <FileText className="h-4 w-4" /> TXT
            </Button>
          </div>
        </div>
        <div className="mt-6 border-t border-stone-100 pt-5">
          {sourceQuery.isLoading && <p className="text-sm text-stone-500">Przygotowywanie źródła…</p>}
          {sourceQuery.error && <p className="text-sm text-red-700">{sourceQuery.error.message}</p>}
          {source && (
            <CopyPanel
              text={source.markdown}
              pageCount={source.pageCount}
              entryCount={source.entryCount}
            />
          )}
          <p className="mt-2 text-xs text-stone-500">
            Kopia obejmuje wyłącznie zatwierdzoną treść wszystkich rozdziałów wraz z metadanymi.
          </p>
        </div>
      </Card>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-stone-900">Rozdziały</h2>
          <span className="text-sm text-stone-500">{chapters.length}</span>
        </div>

        {chapters.length === 0 && (
          <Card>
            <CardDescription>Brak rozdziałów. Dodaj pierwszy, aby wprowadzić treść.</CardDescription>
          </Card>
        )}

        <div className="space-y-3">
          {chapters.map((chapter) => (
            <Link key={chapter.id} to={`/chapters/${chapter.id}`} className="group block">
              <Card className="flex flex-wrap items-center justify-between gap-3 py-4 transition-shadow group-hover:shadow-md">
                <div className="min-w-0">
                  <p className="font-medium text-stone-900 group-hover:text-teal-800">
                    {chapter.number ? `${chapter.number}. ` : ""}
                    {chapter.title}
                  </p>
                  <p className="mt-0.5 text-sm text-stone-500">
                    {chapter.pageCount > 0 && `${chapter.pageCount} str. · `}
                    {formatFragments(chapter.entryCount)}
                  </p>
                </div>
              </Card>
            </Link>
          ))}
        </div>

        <Card>
          <CardTitle className="text-base">Dodaj rozdział</CardTitle>
          <form onSubmit={onAddChapter} className="mt-4 flex flex-wrap items-end gap-3">
            <div className="w-24">
              <Label htmlFor="chapter-number">Numer</Label>
              <Input
                id="chapter-number"
                value={chapterNumber}
                onChange={(event) => setChapterNumber(event.target.value)}
                placeholder="np. 6"
              />
            </div>
            <div className="min-w-48 flex-1">
              <Label htmlFor="chapter-title">Tytuł rozdziału</Label>
              <Input
                id="chapter-title"
                value={chapterTitle}
                onChange={(event) => setChapterTitle(event.target.value)}
                required
              />
            </div>
            <Button type="submit" disabled={chapterMutation.isPending || !chapterTitle.trim()}>
              <Plus className="h-4 w-4" />
              {chapterMutation.isPending ? "Dodawanie…" : "Dodaj rozdział"}
            </Button>
          </form>
          {chapterMutation.error && (
            <p className="mt-2 text-sm text-red-700">{chapterMutation.error.message}</p>
          )}
        </Card>
      </section>
    </div>
  );
}
