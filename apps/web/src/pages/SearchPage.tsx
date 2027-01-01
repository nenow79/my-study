import { Link, useSearchParams } from "react-router-dom";
import { searchKey } from "@my-study/shared/compose";
import { useRemote } from "../components/Scans";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import type { Book } from "../lib/types";

type Results = {
  books: Pick<Book, "id" | "title" | "authors" | "archivedAt" | "tags">[];
  chapters: { id: string; title: string; book: string; archived: boolean; snippet: string }[];
  tags: string[];
};

function highlight(text: string, query: string) {
  const clean = text.replace(/\s+/g, " ");
  const key = searchKey(query);
  const at = searchKey(clean).indexOf(key);
  if (!key || at < 0) return text;
  return <>{clean.slice(0, at)}<mark>{clean.slice(at, at + key.length)}</mark>{clean.slice(at + key.length)}</>;
}

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q")?.trim() ?? "";
  const scope = params.get("scope") ?? "all";
  const { data, error, isPending } = useRemote<Results>("/search?" + params);
  return (
    <div className="space-y-5">
      <Link to="/" className="text-teal-700">← Biblioteka</Link>
      <h1 className="text-3xl font-semibold">{scope === "archive" ? "Archiwum" : "Szukaj w bibliotece"}</h1>
      <form className="flex flex-wrap gap-2" key={params.toString()} onSubmit={event => {
        event.preventDefault();
        const values = new URLSearchParams();
        new FormData(event.currentTarget).forEach((value, key) => values.set(key, String(value)));
        setParams(values);
      }}>
        <Input type="search" autoFocus className="min-w-48 flex-1" maxLength={200} name="q" defaultValue={q}
          aria-label="Szukana fraza" placeholder="Tytuł, autor lub fragment tekstu" />
        <select className="rounded-lg border bg-white p-2" name="scope" aria-label="Zakres" defaultValue={scope}>
          <option value="all">Wszystkie książki</option>
          <option value="active">Tylko aktywne</option>
          <option value="archive">Tylko archiwum</option>
        </select>
        <select className="max-w-full rounded-lg border bg-white p-2" name="tag" aria-label="Tag"
          key={data ? "ready" : "loading"} defaultValue={params.get("tag") ?? ""}>
          <option value="">Wszystkie tagi</option>
          {data?.tags.map(tag => <option key={tag}>{tag}</option>)}
        </select>
        <Button type="submit">Szukaj</Button>
      </form>
      {error && <p role="alert">{error.message}</p>}
      {isPending && <p>Wyszukiwanie…</p>}
      {data && <>
        <p role="status">Książki ({data.books.length}) · Rozdziały ({data.chapters.length})</p>
        {data.books.map(b => (
          <Link className="block" key={b.id} to={"/books/" + b.id}>
            <Card>
              <h2 className="font-semibold">{highlight(b.title, q)}</h2>
              {highlight(b.authors ?? "", q)}
              <p className="text-sm text-teal-700">{b.archivedAt && "Archiwum · "}{b.tags.join(" · ")}</p>
            </Card>
          </Link>
        ))}
        {data.chapters.map(c => (
          <Link className="block" key={c.id} to={"/chapters/" + c.id + "?find=" + encodeURIComponent(q)}>
            <Card>
              <p className="text-sm text-teal-700">{c.archived && "Archiwum · "}{c.book}</p>
              <h2 className="font-semibold">{highlight(c.title, q)}</h2>
              <p className="mt-2 break-words">{highlight(c.snippet, q)}</p>
            </Card>
          </Link>
        ))}
      </>}
    </div>
  );
}
