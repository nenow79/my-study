import { useState } from "react";
import type { Book } from "../lib/types";
import { useAction } from "./Scans";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";

export function parseTags(tags: string) {
  return [...new Set(tags.split(",").map(tag => tag.trim()).filter(Boolean))];
}

const fields = [
  ["title", "Tytuł", 300], ["authors", "Autorzy", 500], ["subtitle", "Podtytuł", 500],
  ["publisher", "Wydawnictwo", 300], ["year", "Rok wydania", 4], ["isbn", "ISBN", 64],
  ["language", "Język", 64], ["tags", "Tagi oddzielone przecinkami", 3300],
] as const;

export function BookSettings({ book }: { book: Book }) {
  const [editing, setEditing] = useState(false);
  const action = useAction();
  const path = "/books/" + book.id;
  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap gap-2">
        {book.archivedAt && <strong className="self-center text-amber-800">Archiwum</strong>}
        {!editing && <Button variant="outline" size="sm" onClick={() => setEditing(true)}>Edytuj książkę</Button>}
        <Button size="sm" variant="outline" disabled={action.isPending || editing}
          onClick={() => action.mutate({
            method: "PUT", path: path + "/archive", body: { archived: !book.archivedAt },
          })}>
          {book.archivedAt ? "Przywróć do biblioteki" : "Przenieś do archiwum"}
        </Button>
      </div>
      {editing && <form className="grid gap-3 text-sm sm:grid-cols-2" onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const body = Object.fromEntries([...data].map(([key, value]) => [key, String(value).trim()]));
        action.mutate({ method: "PATCH", path, body: {
          ...body, year: Number(body.year) || null, tags: parseTags(body.tags ?? ""),
        } }, { onSuccess: () => setEditing(false) });
      }}>
        {fields.map(([name, label, limit]) => (
          <label key={name}>{label}
            <Input name={name} defaultValue={name === "tags" ? book.tags.join(", ") : book[name] ?? ""}
              required={name === "title"} maxLength={limit} type={name === "year" ? "number" : "text"}
              min={1} max={9999} />
          </label>
        ))}
        <label className="sm:col-span-2">Opis
          <Textarea name="description" rows={4} maxLength={5000} defaultValue={book.description ?? ""} />
        </label>
        <div className="flex gap-2">
          <Button type="submit" disabled={action.isPending}>Zapisz</Button>
          <Button variant="outline" disabled={action.isPending} onClick={() => {
            action.reset();
            setEditing(false);
          }}>Anuluj</Button>
        </div>
      </form>}
      {action.error && <p role="alert" className="text-red-700">{action.error.message}</p>}
    </div>
  );
}
