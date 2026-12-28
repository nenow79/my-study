import { Trash2 } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAction, useRemote } from "../components/Scans";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { request } from "../lib/api";

type Removed = {
  kind: "books" | "chapters";
  id: string;
  title: string;
  book?: string;
  blocked?: boolean;
  expiresAt: string;
};

export function MoveToTrash({ id, title, bookId }: { id: string; title: string; bookId?: string }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const label = bookId ? "rozdział" : "książkę";
  const move = useMutation({
    mutationFn: () => request((bookId ? "/chapters/" : "/books/") + id, { method: "DELETE" }),
    onSuccess: () => {
      navigate(bookId ? "/books/" + bookId : "/", { replace: true });
      void client.invalidateQueries();
    },
  });
  return (
    <div>
      <Button variant="ghost" size="sm" className="text-red-700" disabled={move.isPending}
        onClick={() => {
          if (window.confirm(`Przenieść ${label} „${title}” wraz z zawartością do kosza? Masz 30 dni na przywrócenie.`))
            move.mutate();
        }}>
        <Trash2 className="h-4 w-4" /> Usuń {label}
      </Button>
      {move.error && <p role="alert" className="max-w-xs text-sm text-red-700">{move.error.message}</p>}
    </div>
  );
}

export function TrashPage() {
  const trash = useRemote<Removed[]>("/trash");
  const action = useAction();
  const error = trash.error ?? action.error;
  return (
    <div className="space-y-5">
      <Link to="/" className="text-teal-700">← Biblioteka</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">Kosz</h1>
        <Button variant="destructive" disabled={!trash.data?.length || action.isPending}
          onClick={() => {
            if (window.confirm("Trwale usunąć wszystkie książki i rozdziały z kosza wraz ze zdjęciami? Tej operacji nie można cofnąć."))
              action.mutate({ method: "DELETE", path: "/trash" });
          }}>Opróżnij kosz</Button>
      </div>
      <p>Po 30 dniach aplikacja trwale usuwa zawartość wraz ze zdjęciami.</p>
      {error && <p role="alert" className="text-red-700">{error.message}</p>}
      {trash.isPending && <p>Wczytywanie…</p>}
      {trash.data?.length === 0 && <p>Kosz jest pusty.</p>}
      {trash.data?.map(item => (
        <Card key={item.id} className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 break-words">
            <p className="text-sm text-stone-600">{item.book ? "Rozdział · " + item.book : "Książka"}</p>
            <h2 className="font-semibold">{item.title}</h2>
            <p className="text-sm">Trwałe usunięcie {new Date(item.expiresAt).toLocaleString("pl-PL")}</p>
          </div>
          {item.blocked ? <p>Najpierw przywróć książkę.</p> :
            <Button variant="outline" disabled={action.isPending}
              onClick={() => action.mutate({ path: "/" + item.kind + "/" + item.id + "/restore" })}>
              Przywróć
            </Button>}
        </Card>
      ))}
    </div>
  );
}
