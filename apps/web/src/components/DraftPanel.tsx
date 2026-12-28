import { useNavigate } from "react-router-dom";
import { useRemote, useAction, useSession, pending } from "./Scans";
import { Import, Review, Assignment, AssignmentSummary, type Preview } from "./Review";
import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import type { ChapterDetail, Session, SessionItem } from "../lib/types";
import {
  addSessionItem,
  approveSession,
  cancelSession,
  deleteSessionItem,
  updateSessionItem,
} from "../lib/api";
import { Button } from "./ui/button";
import { Card, CardDescription, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import { MarkdownView } from "./MarkdownView";

type DraftPanelProps = {
  detail?: ChapterDetail;
  session: Session;
};

export function DraftPanel({ detail, session }: DraftPanelProps) {
  const queryClient = useQueryClient();
  const chapterId = session.chapterId;
  const bookId = session.bookId;
  const navigate = useNavigate();
  const [blocked, block] = useState(false);
  const preview = useRemote<Preview>("/sessions/" + session.id + "/preview");
  const change = useAction();
  const update = (body: unknown) =>
    change.mutate({ path: "/sessions/" + session.id, method: "PATCH", body });
  const [markdown, setMarkdown] = useState("");
  const [pageNumber, setPageNumber] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editMarkdown, setEditMarkdown] = useState("");
  const [editPage, setEditPage] = useState("");

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["chapter", chapterId] }),
      queryClient.invalidateQueries({ queryKey: ["book", bookId] }),
      queryClient.invalidateQueries({ queryKey: ["books"] }),
      queryClient.invalidateQueries({ queryKey: ["book-source", bookId] }),
    ]);
  };

  const addMutation = useMutation({
    mutationFn: () =>
      addSessionItem(session.id, {
        markdown: markdown.trim(),
        ...(pageNumber.trim() ? { pageNumber: Number(pageNumber.trim()) } : {}),
      }),
    onSuccess: async () => {
      setMarkdown("");
      setPageNumber("");
      await refresh();
    },
  });

  const updateMutation = useMutation({
    mutationFn: (item: SessionItem) =>
      updateSessionItem(session.id, item.id, {
        markdown: editMarkdown.trim(),
        pageNumber: editPage.trim() ? Number(editPage.trim()) : null,
      }),
    onSuccess: async () => {
      setEditingId(null);
      await refresh();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (itemId: string) => deleteSessionItem(session.id, itemId),
    onSuccess: refresh,
  });

  const approveMutation = useMutation({
    mutationFn: () => approveSession(session.id, detail?.chapter.contentVersion, preview.data?.revision),
    onSuccess: async (result) => {
      await refresh();
      const current = result.chapter.chapter.id;
      queryClient.setQueryData(["chapter", current], result.chapter);
      navigate("/chapters/" + current, { state: { approved: result.ids } });
      window.scrollTo(0, 0);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => cancelSession(session.id),
    onSuccess: async () => {
      await refresh();
      if (!detail) navigate("/books/" + bookId);
    },
  });

  const validatePage = (value: string): number | null => {
    if (!value.trim()) return null;
    const parsed = Number(value.trim());
    if (!Number.isInteger(parsed) || parsed < 1) {
      setFormError("Numer strony musi być dodatnią liczbą całkowitą.");
      return null;
    }
    return parsed;
  };

  const onAdd = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!markdown.trim()) {
      setFormError("Wpisz tekst fragmentu.");
      return;
    }
    const page = validatePage(pageNumber);
    if (pageNumber.trim() && page == null) return;
    addMutation.mutate();
  };

  const startEdit = (item: SessionItem) => {
    setEditingId(item.id);
    setEditMarkdown(item.markdown);
    setEditPage(item.pageNumber != null ? String(item.pageNumber) : "");
  };

  const onCancel = () => {
    if (!window.confirm("Trwale usunąć sesję wraz z tekstem roboczym i tymczasowymi zdjęciami?")) {
      return;
    }
    cancelMutation.mutate();
  };

  return (
    <Card id="draft-panel" className="border-amber-200 bg-amber-50/40">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            Wersja robocza sesji
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
              Niezatwierdzona
            </span>
          </CardTitle>
          <CardDescription>
            Te zmiany nie są widoczne w rozdziale ani w kopiowanym źródle, dopóki ich nie zatwierdzisz.
          </CardDescription>
        </div>
      </div>

      {preview.data && (
        <Import
          key={session.id}
          preview={preview.data}
          session={session}
          update={update}
          block={block}
        />
      )}
      {preview.data && <AssignmentSummary session={session} preview={preview.data} update={update} />}
      <p role="alert">
        {(preview.error ?? change.error ?? updateMutation.error ?? deleteMutation.error)?.message}
      </p>
      <div className="mt-5 space-y-3">
        {session.items.length === 0 && (
          <p className="rounded-xl border border-dashed border-amber-300 bg-white/70 p-4 text-sm text-stone-500">
            Sesja jest jeszcze pusta. Dodaj tekst poniżej.
          </p>
        )}

        {session.items.map((item, index) => (
          <div
            key={item.id}
            className={
              "rounded-xl border border-stone-200 bg-white p-4 " +
              (item.kind === "text" ? "" : "lg:grid lg:grid-cols-2 lg:gap-4")
            }
          >
            {preview.data && (
              <Assignment session={session} preview={preview.data} item={item} update={update} />
            )}
            <div className="min-w-0 max-h-[75vh] overflow-auto">
              {editingId === item.id ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="w-28">
                      <Label htmlFor={`edit-page-${item.id}`}>Numer strony</Label>
                      <Input
                        id={`edit-page-${item.id}`}
                        inputMode="numeric"
                        value={editPage}
                        onChange={(event) => setEditPage(event.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor={`edit-md-${item.id}`}>Tekst (Markdown)</Label>
                    <Textarea
                      id={`edit-md-${item.id}`}
                      rows={6}
                      value={editMarkdown}
                      onChange={(event) => setEditMarkdown(event.target.value)}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={updateMutation.isPending || !editMarkdown.trim()}
                      onClick={() => {
                        setFormError(null);
                        const page = validatePage(editPage);
                        if (editPage.trim() && page == null) return;
                        updateMutation.mutate(item);
                      }}
                    >
                      <Check className="h-4 w-4" /> Zapisz
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                      <X className="h-4 w-4" /> Anuluj
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium uppercase tracking-wide text-stone-500">
                      {item.kind === "page" ? "Strona" : "Fragment"} {index + 1}
                      {item.pageNumber != null ? ` · strona ${item.pageNumber}` : " · bez numeru strony"}
                    </span>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => startEdit(item)}
                        aria-label="Edytuj fragment"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edytuj
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={deleteMutation.isPending}
                        onClick={() => {
                          if (window.confirm("Usunąć ten fragment z wersji roboczej?")) {
                            deleteMutation.mutate(item.id);
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Usuń
                      </Button>
                    </div>
                  </div>
                  <MarkdownView markdown={item.markdown} className="reader text-sm" />
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {preview.data && !!session.items.length && (
        <Review preview={preview.data} update={update} discard={(id) => deleteMutation.mutate(id)} />
      )}
      <form onSubmit={onAdd} className="mt-6 space-y-3 border-t border-amber-200 pt-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-32">
            <Label htmlFor="new-page">Numer strony</Label>
            <Input
              id="new-page"
              inputMode="numeric"
              value={pageNumber}
              onChange={(event) => setPageNumber(event.target.value)}
              placeholder="opcjonalnie"
            />
          </div>
          <p className="pb-2 text-xs text-stone-500">
            Numer strony pomaga uporządkować materiał i oznaczyć luki.
          </p>
        </div>
        <div>
          <Label htmlFor="new-markdown">Tekst (Markdown)</Label>
          <Textarea
            id="new-markdown"
            rows={8}
            value={markdown}
            onChange={(event) => setMarkdown(event.target.value)}
            placeholder="Wpisz lub wklej tekst strony…"
          />
        </div>
        {markdown && <MarkdownView markdown={markdown} />}
        {(formError || addMutation.error) && (
          <p className="text-sm text-red-700">{formError ?? addMutation.error?.message}</p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="submit" disabled={addMutation.isPending || !markdown.trim()}>
            <Plus className="h-4 w-4" />
            {addMutation.isPending ? "Dodawanie…" : "Dodaj tekst"}
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={onCancel} disabled={blocked || cancelMutation.isPending}>
              Anuluj sesję
            </Button>
            <Button
              onClick={() => {
                const sections = preview.data?.sections ?? [];
                if (sections.length > 1 && !window.confirm(
                  "Zapisać ujęcia w kilku rozdziałach?\n" + sections.map(s => s.title).join("\n")
                )) return;
                approveMutation.mutate();
              }}
              disabled={
                blocked ||
                !!editingId ||
                change.isPending ||
                approveMutation.isPending ||
                !preview.data ||
                preview.data.tasks.some(pending) ||
                preview.data.sections.some((s) => !s.target || s.conflicts.length) ||
                !session.items.length ||
                session.items.some((i) => !i.markdown)
              }
            >
              <Check className="h-4 w-4" />
              {approveMutation.isPending ? "Zatwierdzanie…" : "Zatwierdź zmiany"}
            </Button>
          </div>
        </div>
        {(approveMutation.error || cancelMutation.error) && (
          <p className="text-sm text-red-700">
            {(approveMutation.error ?? cancelMutation.error)?.message}
          </p>
        )}
      </form>
    </Card>
  );
}

export function SessionPage() {
  const { data, error } = useSession();
  if (!data) return <p>{error?.message ?? "Wczytywanie…"}</p>;
  if (data.session.status !== "draft") return <p>Sesja zakończona.</p>;
  return <DraftPanel key={data.session.id} session={data.session} />;
}
