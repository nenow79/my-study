import { CameraView } from "./Camera";
import { Camera, Images, PenLine } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { deleteSessionItem } from "../lib/api";
import { useEffect, useState } from "react";
import type { Session, SessionItem } from "../lib/types";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { Photo, costLabel, pending, upload, useAction, useChapters, type Task } from "./Scans";
import { apiUrl } from "../lib/api";

type Piece = { id: string; markdown: string; pageNumber: number | null; fresh: boolean };
type Conflict = {
  key: string;
  earlier: Piece;
  item: Piece;
  merged: string | null;
  firstOverlap?: string;
  secondOverlap?: string;
};
export type Preview = {
  revision: string;
  automatic: Record<string, string>;
  costs: Pick<Task, "known" | "unknown" | "cost">[];
  tasks: Task[];
  review: { targets?: Record<string, string> };
  sections: { target: string; title: string; entries: Piece[]; conflicts: Conflict[] }[];
};
type Update = (body: unknown) => void;
type Upload = { file: File; id: string; kind: string };
export function Import({
  session,
  preview,
  update,
  block,
}: {
  session: Session;
  preview: Preview;
  update: Update;
  block: (v: boolean) => void;
}) {
  const [kind, setKind] = useState("page");
  const [waiting, setWaiting] = useState<Upload[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const check = () =>
      fetch(apiUrl("/health"), { cache: "no-store", signal: AbortSignal.timeout(4000) })
        .then((r) => setOnline(r.ok))
        .catch(() => setOnline(false));
    void check();
    const timer = setInterval(check, 5000);
    const offline = () => {
      setOnline(false);
      setSending(false);
    };
    window.addEventListener("offline", offline);
    window.addEventListener("online", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", check);
    };
  }, []);
  useEffect(() => {
    if (!waiting.length) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    function warnOnNavigation(e: MouseEvent) {
      if (
        e.target instanceof Element &&
        e.target.closest("a[href]") &&
        !window.confirm("Przerwać wysyłanie? Niepotwierdzone zdjęcia mogą zostać utracone.")
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    document.addEventListener("click", warnOnNavigation, true);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", warnOnNavigation, true);
    };
  }, [waiting]);
  const [camera, setCamera] = useState(false);
  const [thumbnail, setThumbnail] = useState("");
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState("");
  const client = useQueryClient();
  const next = waiting[0];
  const newest = waiting.at(-1);
  const confirmed = session.items.filter((item) => item.kind === "page" || item.kind === "fragment");
  const last = confirmed.at(-1);
  const count =
    confirmed.length + waiting.filter((job) => !confirmed.some((item) => item.id === job.id)).length;

  useEffect(() => {
    if (!newest) {
      setThumbnail("");
      return;
    }
    const url = URL.createObjectURL(newest.file);
    setThumbnail(url);
    return () => URL.revokeObjectURL(url);
  }, [newest]);

  useEffect(() => {
    if (!next || error || !online) return;
    let active = true;
    const controller = new AbortController();
    setSending(true);
    upload(next.file, next.id, "?sessionId=" + session.id + "&kind=" + next.kind, controller.signal)
      .then(async () => {
        if (!active) return;
        await Promise.all([
          client.invalidateQueries({ queryKey: ["scan", "/sessions/" + session.id] }),
          client.invalidateQueries({ queryKey: ["chapter", session.chapterId] }),
          client.invalidateQueries({ queryKey: ["scan", "/sessions/" + session.id + "/preview"] }),
        ]);
        if (!active) return;
        setWaiting((list) => list.filter((j) => j.id !== next.id));
      })
      .catch((reason) => {
        if (active) setError(String(reason));
      })
      .finally(() => {
        if (active) setSending(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [next, session.id, session.chapterId, client, error, online]);

  useEffect(() => {
    block(!!waiting.length || undoing);
  }, [waiting, undoing, block]);

  function enqueue(files: File[]) {
    block(true);
    const jobs = files.map((file) => ({ id: crypto.randomUUID(), file, kind }));
    setWaiting((list) => [...list, ...jobs]);
  }

  async function undo() {
    if (waiting.length > 1) {
      setWaiting((list) => list.slice(0, -1));
      return;
    }
    if (!last || waiting.length || undoing) return;
    setUndoing(true);
    setUndoError("");
    try {
      await deleteSessionItem(session.id, last.id);
      await client.invalidateQueries();
    } catch {
      setUndoError("Nie udało się cofnąć ujęcia. Sprawdź sesję.");
    } finally {
      setUndoing(false);
    }
  }
  const status = !online
    ? "Brak połączenia. Fotografowanie wstrzymane."
    : error
      ? "Wysyłanie przerwane. Zamknij aparat i ponów wysyłanie."
      : undoError || (waiting.length ? "Do wysłania · " + waiting.length : "");
  const canUndo = online && !undoing && (waiting.length > 1 || (!waiting.length && last));

  return (
    <div className="my-4 space-y-3 rounded-xl bg-white p-4 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <select className="rounded border p-2" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="page">Całe strony</option>
          <option value="fragment">Fragmenty</option>
        </select>
        <Button disabled={!online || !!error} onClick={() => setCamera(true)}>
          <Camera size={18} />
          Aparat
        </Button>
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-stone-300 px-3 font-medium focus-within:ring-2 has-disabled:opacity-50">
          <Images size={18} />
          Galeria
          <input
            className="sr-only"
            multiple
            type="file"
            accept="image/*"
            disabled={!online || !!error}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (files.length) enqueue(files);
            }}
          />
        </label>
        <Button variant="outline" onClick={() => document.getElementById("new-markdown")?.focus()}>
          <PenLine size={18} />
          Wpisz tekst
        </Button>
        {camera && (
          <CameraView
            onClose={() => setCamera(false)}
            onPhoto={(file) => enqueue([file])}
            count={count}
            last={thumbnail || (last ? apiUrl("/photos/" + last.id + "/thumb") : undefined)}
            disabled={!online || !!error || undoing}
            status={status}
            undo={canUndo ? undo : undefined}
          />
        )}
        <label>
          <input
            type="checkbox"
            checked={session.keepOriginals}
            onChange={(e) => update({ keepOriginals: e.target.checked })}
          />{" "}
          Zachowaj oryginały
        </label>
      </div>
      {!online && <p>Brak połączenia. Import wstrzymany.</p>}
      {waiting.length > 0 ? (
        <div role="alert">
          {sending ? "Wysyłanie" : "Niepotwierdzone"} · {waiting.length} · {waiting[0]?.file.name}.
          Zamknięcie widoku grozi utratą niewysłanych zdjęć. {error}
          {!sending && !!error && (
            <>
              <Button disabled={!online} onClick={() => setError("")}>
                Ponów wysyłanie
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  const rest = waiting.slice(1);
                  setWaiting(rest);
                  setError("");
                }}
              >
                Pomiń plik
              </Button>
            </>
          )}
        </div>
      ) : (
        preview.tasks.length > 0 && <p>Zdjęcia zapisane na serwerze. Możesz zamknąć przeglądarkę.</p>
      )}
      {!!preview.costs.length && (
        <p>
          Przetwarzanie · {preview.tasks.filter((t) => !pending(t)).length}/{preview.tasks.length} ·{" "}
          {costLabel(preview.costs)}
        </p>
      )}
    </div>
  );
}
function ChapterSelect({ bookId, preview, target, hint, label, onAssign }: {
  bookId: string;
  preview: Preview;
  target: string;
  hint: unknown;
  label: string;
  onAssign: (value: string) => void;
}) {
  const chapters = useChapters(bookId).data?.chapters;
  const options = preview.sections.filter((s) => s.target.startsWith("new:"));
  function assign(value: string) {
    if (value === "new") {
      const name = prompt("Tytuł nowego rozdziału", String(hint ?? ""))?.trim();
      if (!name) return;
      value = "new:" + name;
    }
    onAssign(value);
  }
  return (
      <select
        aria-label={label}
        className="max-w-full rounded-lg border p-2"
        value={target}
        onChange={(e) => assign(e.target.value)}
      >
        <option value="" disabled>
          Wybierz rozdział
        </option>
        {chapters?.map((c) => (
          <option key={c.id} value={c.id}>
            {c.number && c.number + ". "}{c.title}
          </option>
        ))}
        {options.map((s) => (
          <option key={s.target} value={s.target}>
            {s.title}
          </option>
        ))}
        <option value="new">+ Utwórz rozdział…</option>
      </select>
  );
}

export function AssignmentSummary({ session, preview, update }: {
  session: Session;
  preview: Preview;
  update: Update;
}) {
  const count = session.items.filter(i =>
    !session.chapterId && !preview.review.targets?.[i.id] && !preview.automatic?.[i.id]
  ).length;
  const hints = new Set(preview.tasks.map(t => t.result?.chapterTitle).filter(Boolean));
  if (session.chapterId || !session.items.length) return null;
  return (
    <div className="my-3 space-y-2 rounded-xl bg-white p-3 text-sm">
      {preview.sections.filter(s => s.target).map(s => (
        <p key={s.target}>{s.title} · ujęcia: {session.items.filter(i =>
          (preview.review.targets?.[i.id] ?? preview.automatic?.[i.id]) === s.target
        ).length}</p>
      ))}
      {!!count && (
        <div className="flex flex-wrap items-center gap-2">
          <span>Przypisz wszystkie bez rozdziału ({count})</span>
          <ChapterSelect bookId={session.bookId} preview={preview} target=""
            hint={hints.size === 1 ? [...hints][0] : null} label="Rozdział dla nieprzypisanych ujęć"
            onAssign={target => update({ unassigned: true, target })} />
        </div>
      )}
    </div>
  );
}

export function Assignment({
  session,
  item,
  preview,
  update,
}: {
  session: Session;
  item: SessionItem;
  preview: Preview;
  update: Update;
}) {

  const task = preview.tasks.find((t) => t.id === item.id);
  const action = useAction();
  const hints = session.items.map(
    (row) => preview.tasks.find((t) => t.id === row.id)?.result?.chapterTitle,
  );
  const index = session.items.findIndex((row) => row.id === item.id);
  const previous = hints.slice(0, index).reverse().find(Boolean);
  const hint = hints[index] || previous || hints.find(Boolean);
  const auto = preview.automatic?.[item.id];
  const target = preview.review.targets?.[item.id] ?? session.chapterId ?? auto ?? "";
  return (
    <div className="mb-3 space-y-2 text-sm">
      {task && <Photo task={task} />}
      {previous && hints[index] && previous !== hint && (
        <p className="font-semibold text-amber-800">Możliwa zmiana rozdziału</p>
      )}
      {hint && (
        <p>
          Proponowany rozdział · {task?.result?.chapterNumber} {hint}
        </p>
      )}
      {auto && <p className="text-teal-700">Dopasowano automatycznie</p>}
      <ChapterSelect bookId={session.bookId} preview={preview} target={target} hint={hint}
        label="Przypisanie rozdziału" onAssign={value => update({ item: item.id, target: value })} />
      {target && index < session.items.length - 1 && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => update({ item: item.id, target, following: true })}
        >
          Przypisz też kolejne ujęcia
        </Button>
      )}
      {task?.result?.markdown && task.result.markdown !== item.markdown && (
        <div>
          <p>Propozycja zastąpienia</p>
          <pre className="whitespace-pre-wrap">{task.result.markdown}</pre>
          {["accept", "reject"].map((name) => (
            <Button key={name} onClick={() => action.mutate({ path: "/jobs/" + task.id + "/" + name })}>
              {name === "accept" ? "Zastąp" : "Odrzuć propozycję"}
            </Button>
          ))}
        </div>
      )}
      {action.error?.message}
    </div>
  );
}
function Resolve({
  pair,
  update,
  discard,
}: {
  pair: Conflict;
  update: Update;
  discard: (id: string) => void;
}) {
  const [markdown, setMarkdown] = useState(pair.merged ?? "");
  function decide(action: string) {
    update({ decision: { key: pair.key, action, markdown: action === "merge" ? markdown : undefined } });
  }
  return (
    <div className="my-3 space-y-3 rounded-xl border border-amber-400 bg-white p-4">
      <h3 className="font-semibold">Możliwy duplikat · strona {pair.item.pageNumber ?? "bez numeru"}</h3>
      <div className="grid gap-3 md:grid-cols-2">
        {[pair.earlier, pair.item].map((e, i) => {
          const overlap = i ? pair.secondOverlap : pair.firstOverlap;
          return (
            <div key={e.id} className="max-h-60 overflow-auto whitespace-pre-wrap text-sm">
              {overlap ? (
                <>
                  {!i && e.markdown.slice(0, -overlap.length)}
                  <mark>{overlap}</mark>
                  {!!i && e.markdown.slice(overlap.length)}
                </>
              ) : (
                e.markdown
              )}
            </div>
          );
        })}
      </div>
      {pair.merged && (
        <label>
          Proponowane scalenie
          <Textarea rows={6} value={markdown} onChange={(e) => setMarkdown(e.target.value)} />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {pair.merged && <Button onClick={() => decide("merge")}>Scal</Button>}
        <Button onClick={() => decide("both")}>Zachowaj oba</Button>
        <Button variant="outline" onClick={() => decide("replace")}>
          Zastąp poprzednie
        </Button>
        <Button variant="ghost" onClick={() => discard(pair.item.id)}>
          Odrzuć nowe
        </Button>
      </div>
    </div>
  );
}
export function Review({
  preview,
  update,
  discard,
}: {
  preview: Preview;
  update: Update;
  discard: (id: string) => void;
}) {
  return (
    <div className="mt-5 space-y-3">
      <h2 className="font-semibold">Podgląd zmian</h2>
      {preview.sections.map((s) => (
        <div key={s.target}>
          <h3>{s.title || "Bez przypisania"}</h3>
          {s.conflicts.map((pair) => (
            <Resolve key={pair.key} pair={pair} update={update} discard={discard} />
          ))}
          {s.entries.map((entry, i) => (
            <div key={entry.id} className="flex items-center gap-2 border-b py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">
                {entry.fresh ? "Nowe" : "Zapisane"} · {entry.pageNumber ?? "?"} · {entry.markdown}
              </span>
              {[-1, 1].map((delta) => (
                <Button
                  key={delta}
                  variant="outline"
                  size="sm"
                  disabled={!s.entries[i + delta]}
                  onClick={() => {
                    const order = s.entries.map((e) => e.id);
                    order.splice(i, 1);
                    order.splice(i + delta, 0, entry.id);
                    update({
                      order: preview.sections.flatMap((section) =>
                        section === s ? order : section.entries.map((e) => e.id),
                      ),
                    });
                  }}
                >
                  {delta < 0 ? "↑" : "↓"}
                </Button>
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
