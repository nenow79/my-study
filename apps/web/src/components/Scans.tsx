import { CameraView } from "./Camera";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiUrl, request, getBook } from "../lib/api";
import type { Session, Entry, Book } from "../lib/types";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Card } from "./ui/card";

type Cost = { cost: number; known: number; unknown: number };
export type Task = Cost & {
  id: string;
  model: string;
  status: string;
  error: string | null;
  result: Record<string, string | number | null> | null;
};
export function costLabel(tasks: Cost[]) {
  const amount = tasks.reduce((sum, t) => sum + t.cost, 0) / 1e9;
  if (!tasks.some((t) => t.known)) return "Koszt nieznany";
  return (
    (tasks.some((t) => t.unknown) ? "Suma znanych opłat " : "") +
    amount.toFixed(9).replace(/0+$/, "").replace(/\.$/, "") +
    " USD"
  );
}
export function useRemote<T>(path: string) {
  return useQuery({ queryKey: ["scan", path], queryFn: () => request<T>(path), enabled: !!path });
}
export function useAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ path, body, method = "POST" }: { path: string; body?: unknown; method?: string }) =>
      request(path, { method, body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries(),
  });
}
export function Events() {
  const client = useQueryClient();
  const [online, setOnline] = useState(true);
  useEffect(() => {
    function connect() {
      const stream = new EventSource(apiUrl("/events"));
      stream.onmessage = () => {
        setOnline(true);
        void client.invalidateQueries();
      };
      stream.onerror = () => setOnline(false);
      return stream;
    }

    let stream = connect();
    const disconnect = () => stream.close();
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) stream = connect();
    };
    window.addEventListener("pagehide", disconnect);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pagehide", disconnect);
      window.removeEventListener("pageshow", restore);
      disconnect();
    };
  }, [client]);
  return online ? null : (
    <p role="alert" className="bg-amber-100 p-3">
      Utracono połączenie z serwerem. Ponawiam połączenie…
    </p>
  );
}
const labels: Record<string, string> = {
  standard: "Transkrypcja",
  retry: "Trudne strony",
  cover: "Okładka lub strona tytułowa",
  study: "Opracowania",
};
export function Models() {
  const models = useRemote<Record<string, string>>("/models");
  const save = useAction();
  return (
    <Card>
      <h1 className="text-xl font-semibold">Modele OpenRouter</h1>
      {models.data && (
        <form
          className="mt-4 grid max-w-xl gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({
              path: "/models",
              method: "PUT",
              body: Object.fromEntries(new FormData(e.currentTarget)),
            });
          }}
        >
          {Object.entries(labels).map(([name, label]) => (
            <label key={name}>
              {label}
              <Input name={name} defaultValue={models.data[name]} required />
            </label>
          ))}
          <Button type="submit">Zapisz modele</Button>
          {save.isSuccess && "Zapisano"}
        </form>
      )}
      {(save.error ?? models.error)?.message}
    </Card>
  );
}
export function BookScan({ id, compact = false }: { id: string; compact?: boolean }) {
  const info = useRemote<Cost & { cover?: string }>("/books/" + id + "/cost").data;
  return (
    <>
      {info?.cover && (
        <img
          className="mb-3 h-32 rounded"
          alt="Okładka"
          src={apiUrl("/photos/" + info.cover + "/thumb")}
        />
      )}
      {!compact && (
        <div className="my-3 flex flex-wrap items-center gap-3 text-sm">
          <StartScan books={[{ id, title: "" }]} />
          {info && costLabel([info])}
        </div>
      )}
    </>
  );
}
export function DraftLinks({ books }: { books: Book[] }) {
  const remove = useAction();
  const drafts = useRemote<(Session & { bookTitle: string; chapterTitle?: string; total: number; done: number; errors: number })[]>("/drafts");
  if (!drafts.data?.length) return null;
  return (
    <Card>
      <h2 className="font-semibold">Niedokończone sesje</h2>
      {drafts.data.map((s) => {
        const name = [books.find(b => b.id === s.bookId)?.title ?? s.bookTitle, s.chapterTitle,
          new Date(s.createdAt).toLocaleString("pl-PL")].filter(Boolean).join(" · ");
        return (
          <div key={s.id} className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <Link className="text-teal-800 underline" to={"/sessions/" + s.id}>
              Wznów · {name} · {s.done}/{s.total} zdjęć · błędy {s.errors}
            </Link>
            <Button variant="ghost" size="sm" className="text-red-700" disabled={remove.isPending}
              onClick={() => {
                if (window.confirm(`Trwale usunąć sesję „${name}” wraz z tekstem roboczym i tymczasowymi zdjęciami?`))
                  remove.mutate({ path: "/sessions/" + s.id + "/cancel" });
              }}>Usuń sesję</Button>
          </div>
        );
      })}
      {remove.error && <p role="alert" className="text-red-700">{remove.error.message}</p>}
    </Card>
  );
}
export function useSession() {
  const { id } = useParams();
  return useRemote<{ session: Session }>("/sessions/" + id);
}
export function useChapters(id: string) {
  return useQuery({ queryKey: ["book", id], queryFn: () => getBook(id) });
}
export function upload(file: File, id: string, query = "", signal?: AbortSignal) {
  return request<{ id: string }>("/photos/" + id + query, {
    method: "PUT",
    body: file,
    headers: { "Content-Type": "application/octet-stream" },
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(90000)]) : AbortSignal.timeout(90000),
  });
}
const states: Record<string, string> = {
  queued: "W kolejce",
  running: "Rozpoznawanie",
  done: "Gotowe",
  failed: "Błąd",
  unknown: "Sprawdź wynik",
  stopping: "Kończenie",
  cancelled: "Anulowano",
};
export function pending(task: Task) {
  return ["queued", "running", "stopping"].includes(task.status);
}
export function Photo({
  task,
  cover = false,
  remove = false,
}: {
  task: Task;
  cover?: boolean;
  remove?: boolean;
}) {
  const action = useAction();
  const [zoom, setZoom] = useState(false);
  const path = "/photos/" + task.id;
  function run(name: string) {
    if (name === "remove" && !confirm("Usunąć zdjęcie z serwera?")) return;
    if (
      task.unknown &&
      ["retry", "better"].includes(name) &&
      !confirm("Możliwa kolejna opłata. Ponowić?")
    )
      return;
    action.mutate({ path: "/jobs/" + task.id + "/" + name });
  }
  return (
    <div className="my-3 space-y-2 text-sm">
      <button type="button" className="block cursor-zoom-in" onClick={() => setZoom(!zoom)}>
        <img
          alt="Powiększ lub zmniejsz zdjęcie"
          className={zoom ? "w-full" : "h-36 rounded"}
          src={apiUrl(path + (zoom ? "/ai" : "/thumb"))}
        />
      </button>
      <a className="text-teal-800 underline" href={apiUrl(path + "/original")}>
        Pobierz oryginał
      </a>
      <p>
        {states[task.status]} · {task.model} · {costLabel([task])}
      </p>
      {task.error && <p className="text-red-700">{task.error}</p>}
      <div className="flex flex-wrap gap-2">
        {pending(task) ? (
          <Button size="sm" onClick={() => run("stop")}>
            Anuluj zadanie
          </Button>
        ) : (
          <>
            <Button size="sm" variant="outline" onClick={() => run("retry")}>
              Ponów
            </Button>
            {!cover && (
              <Button size="sm" variant="outline" onClick={() => run("better")}>
                Model awaryjny
              </Button>
            )}
          </>
        )}
        {remove && (
          <Button size="sm" variant="ghost" onClick={() => run("remove")}>
            Usuń zdjęcie
          </Button>
        )}
      </div>
      {action.error?.message}
    </div>
  );
}
export function Covers({ select, selected }: { select: (task?: Task) => void; selected?: string }) {
  const [camera, setCamera] = useState(false);
  const covers = useRemote<Task[]>("/covers");
  const add = useMutation({
    mutationFn: ({ file, id }: { file: File; id: string }) => upload(file, id),
    onSuccess: () => covers.refetch(),
  });
  return (
    <div className="mt-4">
      <label>
        Okładka lub strona tytułowa
        <Input
          type="file"
          accept="image/*"
          disabled={add.isPending}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) add.mutate({ file: f, id: crypto.randomUUID() });
          }}
        />
      </label>
      <Button
        className="mt-2"
        variant="outline"
        disabled={add.isPending}
        onClick={() => setCamera(true)}
      >
        Sfotografuj okładkę
      </Button>
      {camera && (
        <CameraView
          disabled={add.isPending}
          status=""
          onClose={() => setCamera(false)}
          onPhoto={(file) => {
            setCamera(false);
            add.mutate({ file, id: crypto.randomUUID() });
          }}
        />
      )}
      {add.error && (
        <div role="alert">
          {add.error.message} · Zamknięcie widoku grozi utratą zdjęcia.
          <Button onClick={() => add.mutate(add.variables)}>Ponów wysyłanie</Button>
        </div>
      )}
      {covers.data?.map((t) => (
        <div key={t.id}>
          <Photo task={t} cover remove />
          <Button disabled={pending(t)} onClick={() => select(selected === t.id ? undefined : t)}>
            {selected === t.id ? "Odłącz okładkę" : "Użyj okładki i uzupełnij formularz"}
          </Button>
        </div>
      ))}
    </div>
  );
}
export function Pages({ entries, chapterId, version }: {
  entries: Entry[]; chapterId: string; version: number;
}) {
  const change = useAction();
  function move(from: number, to: number) {
    if (from < 0 || from === to || to < 0 || to >= entries.length || change.isPending) return;
    const order = entries.map(e => e.id);
    order.splice(to, 0, order.splice(from, 1)[0]!);
    change.mutate({ path: "/chapters/" + chapterId + "/order", method: "PUT", body: { version, order } });
  }
  return (
    <div>
      <p className="my-3 text-sm">Przeciągnij uchwyt lub użyj strzałek. Zmiana kolejności zapisuje się od razu.</p>
      {change.error && <p role="alert" className="text-red-700">{change.error.message}</p>}
      {entries.map((entry, index) => (
        <div key={entry.id} className="border-t py-3"
          onDragOver={e => e.preventDefault()}
          onDrop={e => {
            e.preventDefault();
            const id = e.dataTransfer.getData("application/x-study-entry");
            move(entries.findIndex(item => item.id === id), index);
          }}>
          <div className="flex flex-wrap items-center gap-2">
            <span draggable className="cursor-grab px-2 text-xl" title="Przeciągnij"
              onDragStart={e => e.dataTransfer.setData("application/x-study-entry", entry.id)}>⠿</span>
            <span className="text-sm">{index + 1} / {entries.length}</span>
            {entry.imagePath && <img className="h-14 w-12 object-contain" loading="lazy"
              alt="" src={apiUrl("/photos/" + entry.imagePath + "/thumb")} />}
            <Button variant="outline" aria-label="Przenieś wyżej" disabled={!index || change.isPending}
              onClick={() => move(index, index - 1)}>↑</Button>
            <Button variant="outline" aria-label="Przenieś niżej" disabled={index === entries.length - 1 || change.isPending}
              onClick={() => move(index, index + 1)}>↓</Button>
            <Button variant="ghost" className="ml-auto text-red-700" disabled={change.isPending}
              onClick={() => {
                if (window.confirm("Trwale usunąć ujęcie " + (index + 1) + " (strona " +
                  (entry.pageNumber ?? "bez numeru") + ") wraz z tekstem i zdjęciami? Tej operacji nie można cofnąć."))
                  change.mutate({ path: "/entries/" + entry.id, method: "DELETE", body: { version } });
              }}>Usuń ujęcie</Button>
          </div>
          <EntryEditor key={entry.updatedAt} entry={entry} version={version} />
        </div>
      ))}
    </div>
  );
}

function EntryEditor({ entry, version }: { entry: Entry; version: number }) {
  const photos = useRemote<Task[]>(entry.imagePath ? "/entries/" + entry.id + "/photos" : "").data;
  const [text, setText] = useState(entry.markdown);
  const [number, setNumber] = useState(String(entry.pageNumber ?? ""));
  const pageNumber = number ? Number(number) : null;
  const edit = useAction();
  return (
    <details className="my-3 border-t pt-2">
      <summary className="cursor-pointer">
        Strona {entry.pageNumber ?? "bez numeru"} · {entry.markdown.slice(0, 55)}…
      </summary>
      {photos?.map((task) => (
        <div key={task.id}>
          <Photo task={task} remove />
          {task.result?.markdown && task.result.markdown !== entry.markdown && (
            <Button onClick={() => setText(String(task.result?.markdown))}>
              Porównaj nową transkrypcję
            </Button>
          )}
        </div>
      ))}
      <label className="mt-3 block max-w-48 text-sm">Numer strony
        <Input type="number" min={1} max={100000} value={number} onChange={e => setNumber(e.target.value)} />
      </label>
      <div className="my-3 grid gap-3 md:grid-cols-2">
        <pre className="whitespace-pre-wrap">{entry.markdown}</pre>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <Button
        disabled={edit.isPending || !text.trim() || (text === entry.markdown && pageNumber === entry.pageNumber) ||
          (pageNumber !== null && (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > 100000))}
        onClick={() =>
          edit.mutate({
            path: "/entries/" + entry.id,
            method: "PATCH",
            body: { version, markdown: text, pageNumber },
          })
        }
      >
        Zapisz zmiany
      </Button>
      <Button
        variant="ghost"
        onClick={() => {
          setText(entry.markdown);
          setNumber(String(entry.pageNumber ?? ""));
          for (const task of photos ?? []) edit.mutate({ path: "/jobs/" + task.id + "/reject" });
        }}
      >
        Odrzuć
      </Button>
      {edit.error?.message}
    </details>
  );
}

export function StartScan({ books }: { books: Pick<Book, "id" | "title">[] }) {
  const [open, setOpen] = useState(false);
  const [book, setBook] = useState("");
  const [chapter, setChapter] = useState("");
  const id = book || books[0]?.id || "";
  const detail = useQuery({ queryKey: ["book", id], queryFn: () => getBook(id), enabled: open && !!id });
  const navigate = useNavigate();
  const start = useMutation({
    mutationFn: async () => {
      if (chapter)
        return (
          await request<{ session: Session }>("/chapters/" + chapter + "/sessions", { method: "POST" })
        ).session;
      return request<Session>("/books/" + id + "/sessions", { method: "POST" });
    },
    onSuccess: (s) => navigate("/sessions/" + s.id),
  });
  if (!books.length) return null;
  return (
    <>
      <Button onClick={() => setOpen(true)}>Skanuj</Button>
      {open && (
        <dialog
          open
          className="fixed inset-0 z-30 m-auto w-96 max-w-full rounded-xl border bg-white p-5 shadow-xl"
        >
          <h2 className="text-lg font-semibold">Nowa sesja</h2>
          {books[0]?.title && (
            <select
              className="my-2 w-full rounded border p-2"
              aria-label="Książka"
              value={id}
              onChange={(e) => {
                setBook(e.target.value);
                setChapter("");
              }}
            >
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
          )}
          <select
            className="my-3 w-full rounded border p-2"
            aria-label="Rozdział"
            value={chapter}
            onChange={(e) => setChapter(e.target.value)}
          >
            <option value="">Rozpoznaj rozdziały ze zdjęć</option>
            {detail.data?.chapters.map((c) => (
              <option value={c.id} key={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          <Button disabled={start.isPending} onClick={() => start.mutate()}>
            Rozpocznij
          </Button>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Anuluj
          </Button>
          {start.error?.message}
        </dialog>
      )}
    </>
  );
}
