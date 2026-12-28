import { parseTags } from "../components/BookSettings";
import { StartScan, Covers, BookScan, DraftLinks } from "../components/Scans";
import { request } from "../lib/api";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookPlus, Library } from "lucide-react";
import { createBook, listBooks } from "../lib/api";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Card, CardDescription, CardTitle } from "../components/ui/card";

const emptyForm = {
  title: "",
  authors: "",
  publisher: "",
  year: "",
  isbn: "",
  language: "",
  subtitle: "",
  description: "",
  tags: "",
};

export function LibraryPage() {
  const [cover, setCover] = useState<string>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);

  const booksQuery = useQuery({ queryKey: ["books"], queryFn: () => listBooks().then((r) => r.books) });

  const createMutation = useMutation({
    mutationFn: (input: Parameters<typeof createBook>[0]) =>
      cover
        ? request<Awaited<ReturnType<typeof createBook>>>("/covers/" + cover + "/book", {
            method: "POST",
            body: JSON.stringify(input),
          })
        : createBook(input),
    onSuccess: async ({ book }) => {
      await queryClient.invalidateQueries({ queryKey: ["books"] });
      navigate(`/books/${book.id}`);
    },
  });

  const setField = (key: keyof typeof emptyForm, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!form.title.trim()) {
      setFormError("Podaj tytuł książki.");
      return;
    }
    let year: number | undefined;
    if (form.year.trim()) {
      const parsed = Number(form.year.trim());
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 9999) {
        setFormError("Rok wydania musi być liczbą z zakresu 1–9999.");
        return;
      }
      year = parsed;
    }
    createMutation.mutate({
      title: form.title.trim(),
      authors: form.authors.trim() || undefined,
      publisher: form.publisher.trim() || undefined,
      year,
      isbn: form.isbn.trim() || undefined,
      language: form.language.trim() || undefined,
      subtitle: form.subtitle.trim() || undefined,
      description: form.description.trim() || undefined,
      tags: parseTags(form.tags),
    });
  };

  const books = booksQuery.data ?? [];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-stone-900">Biblioteka</h1>
          <p className="mt-1 text-stone-500">Twoje książki i przygotowane rozdziały do NotebookLM.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="self-center px-2 text-sm text-teal-700 underline" to="/search">Szukaj</Link>
          <Link className="self-center px-2 text-sm text-teal-700 underline" to="/search?scope=archive">Archiwum</Link>
          <Link className="self-center px-2 text-sm text-teal-700 underline" to="/trash">Kosz</Link>
          <StartScan books={books} />
          <Button onClick={() => setShowForm((value) => !value)}>
            <BookPlus className="h-4 w-4" />
            {showForm ? "Zamknij formularz" : "Dodaj książkę"}
          </Button>
        </div>
      </div>

      <DraftLinks books={books} />
      {showForm && (
        <Card>
          <CardTitle>Nowa książka</CardTitle>
          <CardDescription>
            Wymagany jest tylko tytuł. Pozostałe dane możesz uzupełnić później.
          </CardDescription>
          <Covers
            selected={cover}
            select={(task) => {
              setCover(task?.id);
              if (task?.result)
                setForm((prev) => ({
                  ...prev,
                  ...Object.fromEntries(
                    Object.entries(task.result!)
                      .filter(([, v]) => v != null)
                      .map(([k, v]) => [k, String(v)]),
                  ),
                }));
            }}
          />
          <form onSubmit={onSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="book-title">Tytuł</Label>
              <Input
                id="book-title"
                value={form.title}
                onChange={(event) => setField("title", event.target.value)}
                required
                autoFocus
              />
            </div>
            <div>
              <Label htmlFor="book-authors">Autorzy</Label>
              <Input
                id="book-authors"
                value={form.authors}
                onChange={(event) => setField("authors", event.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="book-publisher">Wydawnictwo</Label>
              <Input
                id="book-publisher"
                value={form.publisher}
                onChange={(event) => setField("publisher", event.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="book-year">Rok wydania</Label>
              <Input
                id="book-year"
                inputMode="numeric"
                value={form.year}
                onChange={(event) => setField("year", event.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="book-isbn">ISBN</Label>
              <Input
                id="book-isbn"
                value={form.isbn}
                onChange={(event) => setField("isbn", event.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="book-language">Język</Label>
              <Input
                id="book-language"
                value={form.language}
                onChange={(event) => setField("language", event.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="book-subtitle">Podtytuł</Label>
              <Input
                id="book-subtitle"
                value={form.subtitle}
                onChange={(event) => setField("subtitle", event.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="book-description">Opis</Label>
              <Textarea
                id="book-description"
                value={form.description}
                onChange={(event) => setField("description", event.target.value)}
                rows={3}
              />
            </div>
            <label className="sm:col-span-2">Tagi oddzielone przecinkami
              <Input value={form.tags} onChange={event => setField("tags", event.target.value)} />
            </label>
            {(formError || createMutation.error) && (
              <p className="text-sm text-red-700 sm:col-span-2">
                {formError ?? createMutation.error?.message}
              </p>
            )}
            <div className="sm:col-span-2">
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Zapisywanie…" : "Zapisz książkę"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {booksQuery.isLoading && <p className="text-stone-500">Wczytywanie biblioteki…</p>}
      {booksQuery.error && (
        <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {booksQuery.error.message}
        </p>
      )}

      {!booksQuery.isLoading && !booksQuery.error && books.length === 0 && (
        <Card className="flex flex-col items-center gap-3 py-14 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
            <Library className="h-7 w-7" />
          </span>
          <CardTitle>Biblioteka jest pusta</CardTitle>
          <CardDescription>
            Dodaj pierwszą książkę, aby zacząć porządkować rozdziały i tworzyć źródło do NotebookLM.
          </CardDescription>
          <Button className="mt-2" onClick={() => setShowForm(true)}>
            <BookPlus className="h-4 w-4" />
            Dodaj książkę
          </Button>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {books.map((book) => (
          <Link key={book.id} to={`/books/${book.id}`} className="group block">
            <Card className="h-full transition-shadow group-hover:shadow-md">
              <BookScan id={book.id} compact />
              <p className="text-sm text-teal-700">{book.tags.join(" · ")}</p>
              <CardTitle className="line-clamp-2 group-hover:text-teal-800">{book.title}</CardTitle>
              <CardDescription className="line-clamp-2">
                {[book.authors, book.publisher, book.year].filter(Boolean).join(" · ") ||
                  "Brak danych bibliograficznych"}
              </CardDescription>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
