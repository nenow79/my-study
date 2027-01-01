import { memo, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { searchKey } from "@my-study/shared/compose";
import { MarkdownView } from "./MarkdownView";
import { Button } from "./ui/button";

const Body = memo(MarkdownView);
function read(key: string) {
  try { return localStorage.getItem("study:" + key); } catch { return null; }
}
function store(key: string, value: string) {
  try { localStorage.setItem("study:" + key, value); } catch { /* Private browsing */ }
}

// Map visible text to DOM ranges, including phrases split by inline Markdown.
function findRanges(root: HTMLElement, query: string) {
  const ranges: Range[] = [];
  if (!query) return ranges;
  const key = searchKey(query);
  for (const block of root.querySelectorAll("p,li,h1,h2,h3,h4,h5,h6,td,th,pre")) {
    if (block.matches("li") && block.querySelector("p")) continue;
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    const nodes: { node: Node; start: number; end: number }[] = [];
    let raw = "";
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const start = raw.length;
      raw += node.textContent;
      nodes.push({ node, start, end: raw.length });
    }
    const text = searchKey(raw);
    if (!text.includes(key)) continue;
    const offsets = Array.from(raw.matchAll(/\s+|\S/g), m => m.index);
    for (let at = text.indexOf(key); at >= 0; at = text.indexOf(key, at + key.length)) {
      const start = offsets[at]!;
      const end = offsets[at + key.length] ?? raw.length;
      const a = nodes.find(n => n.end > start)!;
      const b = nodes.find(n => n.end >= end)!;
      const range = new Range();
      range.setStart(a.node, start - a.start);
      range.setEnd(b.node, end - b.start);
      ranges.push(range);
    }
  }
  return ranges;
}

export function Reader({ id, markdown }: { id: string; markdown: string }) {
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [params] = useSearchParams();
  const query = params.get("find")?.trim() ?? "";
  const [dark, setDark] = useState(() => read("dark") === "true");
  const [sans, setSans] = useState(() => read("sans") === "true");
  const [size, setSize] = useState(() => Number(read("size")) || 17);
  const [full, setFull] = useState(false);
  const [toc, setToc] = useState<HTMLElement[]>([]);
  function toggleFull() {
    const body = root.current!;
    const container = panel.current!;
    const offset = Math.max(0, -body.getBoundingClientRect().top + 100);
    setFull(!full);
    requestAnimationFrame(() => {
      if (full) container.scrollTop = 0;
      const delta = body.getBoundingClientRect().top + offset - 100;
      if (full) window.scrollBy(0, delta);
      else container.scrollBy(0, delta);
    });
  }
  const positionKey = "position:" + id;
  useEffect(() => {
    store("dark", String(dark));
    store("sans", String(sans));
    store("size", String(size));
  }, [dark, sans, size]);

  useEffect(() => {
    const body = root.current!;
    const container = panel.current!;
    const frame = requestAnimationFrame(() => {
      setToc(Array.from(body.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6")));
      const ranges = findRanges(body, query);
      if (ranges.length && CSS.highlights) CSS.highlights.set("study-hit", new Highlight(...ranges));
      const first = ranges[0];
      if (first) {
        window.scrollBy(0, first.getBoundingClientRect().top - window.innerHeight * 0.35);
      } else if (!query && Number(read(positionKey)) > 0) {
        window.scrollBy(0, body.getBoundingClientRect().top + Number(read(positionKey)) * body.offsetHeight - 100);
      }
    });
    let timer: number | undefined;
    function remember() {
      const ratio = (100 - body.getBoundingClientRect().top) / body.offsetHeight;
      if (ratio >= 0 && ratio < 1) store(positionKey, String(ratio));
    }
    function scroll() {
      clearTimeout(timer);
      timer = window.setTimeout(remember, 250);
    }
    window.addEventListener("scroll", scroll);
    container.addEventListener("scroll", scroll);
    window.addEventListener("pagehide", remember);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      window.removeEventListener("scroll", scroll);
      container.removeEventListener("scroll", scroll);
      window.removeEventListener("pagehide", remember);
      CSS.highlights?.delete("study-hit");
    };
  }, [markdown, positionKey, query]);

  useEffect(() => {
    if (!full) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") setFull(false);
    }
    document.addEventListener("keydown", escape);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", escape);
    };
  }, [full]);

  return (
    <div ref={panel} className={"reading rounded-xl p-3 " + (full ? "fixed inset-0 z-40 overflow-auto " : "") +
      (dark ? "night bg-stone-900 text-stone-100" : "bg-white text-stone-900")}>
      <div className={"flex flex-wrap gap-2 bg-inherit py-2 " + (full ? "sticky top-0" : "")}>
        <Button size="sm" variant="outline" disabled={size <= 14} onClick={() => setSize(size - 1)}>A−</Button>
        <Button size="sm" variant="outline" disabled={size >= 30} onClick={() => setSize(size + 1)}>A+</Button>
        <Button size="sm" variant="outline" onClick={() => setSans(!sans)}>{sans ? "Szeryfowa" : "Bezszeryfowa"}</Button>
        <Button size="sm" variant="outline" onClick={() => setDark(!dark)}>{dark ? "Jasny" : "Ciemny"}</Button>
        <Button size="sm" onClick={toggleFull}>{full ? "Zamknij pełny ekran" : "Pełny ekran"}</Button>
        {!!toc.length && <select className="max-w-full rounded-lg border bg-white px-2 text-sm text-stone-900"
          value="" aria-label="Spis treści" onChange={e => toc[Number(e.target.value)]?.scrollIntoView()}>
          <option value="" disabled>Spis treści</option>
          {toc.map((h, i) => <option key={i} value={i}>
            {"— ".repeat(Math.max(0, Number(h.tagName[1]) - 2))}{h.textContent}
          </option>)}
        </select>}
      </div>
      <div ref={root} style={{ fontSize: size }} className={sans ? "font-sans" : "font-serif"}>
        <Body markdown={markdown} className="reader mx-auto" />
      </div>
    </div>
  );
}
