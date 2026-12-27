import { formatFragments } from "../lib/utils";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Copy, ExternalLink } from "lucide-react";
import { copyToClipboard } from "../lib/clipboard";
import { Button } from "./ui/button";

const NOTEBOOKLM_URL = "https://notebooklm.google.com/";

type CopyPanelProps = {
  text: string;
  pageCount: number;
  entryCount: number;
  disabled?: boolean;
};

export function CopyPanel({ text, pageCount, entryCount, disabled = false }: CopyPanelProps) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setState("idle");
  }, [text]);

  useEffect(() => {
    if (state === "manual" && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
    }
  }, [state]);

  const onCopy = async () => {
    const ok = await copyToClipboard(
      text,
      typeof navigator !== "undefined" ? navigator.clipboard : undefined,
    );
    setState(ok ? "copied" : "manual");
  };

  return (
    <div className="space-y-3">
      <Button onClick={onCopy} disabled={disabled || !text.trim()}>
        <Copy className="h-4 w-4" />
        Kopiuj do NotebookLM
      </Button>
      {state === "copied" && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-medium">
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-4 w-4" />
              Skopiowano do schowka
            </span>
            <span className="font-normal text-teal-800">
              {pageCount > 0 ? `${pageCount} str.` : formatFragments(entryCount)} •{" "}
              {text.length} znaków
            </span>
            <a
              href={NOTEBOOKLM_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 underline underline-offset-4"
            >
              Otwórz NotebookLM
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      )}
      {state === "manual" && (
        <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <div className="flex items-start gap-2 font-medium">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Przeglądarka odmówiła dostępu do schowka. Zaznacz i skopiuj tekst ręcznie.
            </span>
          </div>
          <textarea
            ref={textareaRef}
            readOnly
            value={text}
            rows={10}
            className="w-full rounded-lg border border-amber-300 bg-white p-3 font-mono text-xs text-stone-800"
            aria-label="Tekst do ręcznego skopiowania"
          />
        </div>
      )}
    </div>
  );
}
