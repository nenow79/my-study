import { MoveToTrash } from "./TrashPage";
import { EntryEditor } from "../components/Scans";
import { formatFragments } from "../lib/utils";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, FileText, PenLine } from "lucide-react";
import {
  composeChapterBody,
  composeChapterSource,
  countPages,
  formatPageRange,
  markdownToText,
} from "@my-study/shared";
import { createSession, getChapter } from "../lib/api";
import { downloadText, safeFilename } from "../lib/download";
import { Button } from "../components/ui/button";
import { Card, CardDescription, CardTitle } from "../components/ui/card";
import { CopyPanel } from "../components/CopyPanel";
import { MarkdownView } from "../components/MarkdownView";
import { DraftPanel } from "../components/DraftPanel";

export function ChapterPage() {
  const approved: string[] = useLocation().state?.approved ?? [];
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const [scrollToDraft, setScrollToDraft] = useState(false);

  const detailQuery = useQuery({
    queryKey: ["chapter", id],
    queryFn: () => getChapter(id),
    enabled: Boolean(id),
  });

  const startDraft = useMutation({
    mutationFn: () => createSession(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["chapter", id] });
    },
  });

  const detail = detailQuery.data;
  const draftSession = detail?.draftSession ?? null;

  useEffect(() => {
    if (scrollToDraft && draftSession) {
      document.getElementById("draft-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
      setScrollToDraft(false);
    }
  }, [scrollToDraft, draftSession]);

  const composed = useMemo(() => {
    if (!detail) return null;
    const entries = detail.entries.map((entry) => ({
      kind: entry.kind,
      pageNumber: entry.pageNumber,
      markdown: entry.markdown,
    }));
    const chapter = {
      number: detail.chapter.number,
      title: detail.chapter.title,
      entries,
    };
    const source = composeChapterSource(detail.book, chapter);
    return {
      source,
      body: composeChapterBody(entries),
      pageCount: countPages(entries),
      pageRange: formatPageRange(entries),
    };
  }, [detail]);

  if (detailQuery.isLoading) {
    return <p className="text-stone-500">Wczytywanie rozdziału…</p>;
  }
  if (detailQuery.error && !detailQuery.data) {
    return (
      <div className="space-y-4">
        <Link to="/" className="inline-flex items-center gap-1 text-sm text-teal-700">
          <ArrowLeft className="h-4 w-4" /> Biblioteka
        </Link>
        <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {detailQuery.error.message}
        </p>
      </div>
    );
  }
  if (!detail || !composed) return null;

  const { book, chapter, entries } = detail;
  const titleLabel = chapter.number ? `${chapter.number}. ${chapter.title}` : chapter.title;
  const filename = safeFilename(`${book.title} - ${titleLabel}`);

  return (
    <div className="space-y-8">
      <Link
        to={`/books/${book.id}`}
        className="inline-flex items-center gap-1 text-sm text-teal-700 hover:text-teal-800"
      >
        <ArrowLeft className="h-4 w-4" /> {book.title}
      </Link>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-3xl font-semibold tracking-tight text-stone-900">{titleLabel}</h1>
            <p className="mt-2 text-sm text-stone-500">
              {chapter.pageCount > 0 && `${chapter.pageCount} str. · `}
              {formatFragments(entries.length)}
              {composed.pageRange ? ` · zakres ${composed.pageRange}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <MoveToTrash id={chapter.id} title={titleLabel} bookId={book.id} />
            <Button
              variant="outline"
              size="sm"
              disabled={!composed}
              onClick={() =>
                downloadText(`${filename}.md`, composed.source, "text/markdown;charset=utf-8")
              }
            >
              <Download className="h-4 w-4" /> Markdown
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!composed}
              onClick={() =>
                downloadText(
                  `${filename}.txt`,
                  markdownToText(composed.source),
                  "text/plain;charset=utf-8",
                )
              }
            >
              <FileText className="h-4 w-4" /> TXT
            </Button>
            <Button
              onClick={() => {
                if (draftSession) {
                  document
                    .getElementById("draft-panel")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                } else {
                  setScrollToDraft(true);
                  startDraft.mutate();
                }
              }}
              disabled={startDraft.isPending}
            >
              <PenLine className="h-4 w-4" />
              {startDraft.isPending ? "Otwieranie…" : "Dodaj treść"}
            </Button>
          </div>
        </div>
        {startDraft.error && <p className="mt-2 text-sm text-red-700">{startDraft.error.message}</p>}
        <div className="mt-6 border-t border-stone-100 pt-5">
          <CopyPanel text={composed.source} pageCount={composed.pageCount} entryCount={entries.length} />
          <p className="mt-2 text-xs text-stone-500">
            Kopia obejmuje zatwierdzoną treść tego rozdziału oraz metadane książki. Wersje robocze i
            opracowania nie są dołączane.
          </p>
        </div>
      </Card>

      {approved
        .filter((other) => other !== id)
        .map((other) => (
          <OtherChapter key={other} id={other} />
        ))}
      <Card>
        <CardTitle>Treść rozdziału</CardTitle>
        {entries.length === 0 ? (
          <CardDescription className="mt-2">
            Brak zatwierdzonej treści. Użyj „Dodaj treść”, aby wprowadzić pierwszy tekst do wersji
            roboczej i zatwierdzić zmiany.
          </CardDescription>
        ) : (
          <div className="mt-4">
            <MarkdownView markdown={composed.body} />
            <details className="mt-5">
              <summary className="cursor-pointer">Ujęcia i poprawki</summary>
              {entries.map((entry) => (
                <EntryEditor
                  key={entry.id + entry.updatedAt}
                  entry={entry}
                  version={chapter.contentVersion}
                />
              ))}
            </details>
          </div>
        )}
      </Card>

      {draftSession && <DraftPanel detail={detail} session={draftSession} />}
    </div>
  );
}

function OtherChapter({ id }: { id: string }) {
  const { data, error } = useQuery({ queryKey: ["chapter", id], queryFn: () => getChapter(id) });
  if (!data) return <p>{error?.message ?? "Wczytywanie rozdziału…"}</p>;
  const { chapter, book, entries } = data;
  const text = composeChapterSource(book, { ...chapter, entries });
  return (
    <Card className="space-y-3">
      <Link className="font-semibold text-teal-800 underline" to={"/chapters/" + id}>
        {chapter.title}
      </Link>
      <p>
        Cały rozdział · {formatFragments(entries.length)} {formatPageRange(entries)}
      </p>
      <CopyPanel text={text} pageCount={chapter.pageCount} entryCount={entries.length} />
    </Card>
  );
}
