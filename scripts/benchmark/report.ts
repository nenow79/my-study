import { writeFileSync } from "node:fs";
import { score } from "./score.ts";
import { read, totals, type Result } from "./runner.ts";

export function report(rows: Result[], dir: string) {
  const spent = totals(rows);
  const lines = [
    "# Porównanie prób",
    "",
    "Znane opłaty " +
      spent.known.toFixed(7) +
      " USD. Brak kosztu dla " +
      spent.unknown +
      " prób.",
    "",
    "| Model | Wariant | Ujęcia | OK | Odmowy | Błędy lub przerwane | Znane koszty (n) | USD/ujęcie | USD/100 |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|",
  ];
  const groups = Object.groupBy(
    rows,
    (r) => r.params.model + " | " + r.variant.name,
  );
  for (const [name, group] of Object.entries(groups)) {
    const g = group!,
      t = totals(g),
      n = g.length - t.unknown;
    const ok = g.filter((r) => r.status === "ok").length,
      refused = g.filter((r) => r.status === "refusal").length;
    lines.push(
      [
        "",
        name,
        g.length,
        ok,
        refused,
        g.length - ok - refused,
        n,
        n ? (t.known / n).toFixed(7) : "?",
        n ? ((100 * t.known) / n).toFixed(5) : "?",
        "",
      ].join("|"),
    );
  }
  lines.push(
    "",
    "Wskaźniki CER i WER podano w procentach. H, B, A i T oznaczają zgodność nagłówków, bloków, długości akapitów w słowach i tabel.",
    "",
    "| Plik | Model | Wariant | Stan | ms | USD | Strona | CER | WER | H/B/A/T | Szczegóły |",
    "|---|---|---|---|---:|---:|---|---:|---:|---|---|",
  );
  for (const r of rows) {
    const s =
      r.status === "ok" && r.data
        ? score(read("references/" + r.page + ".md"), r.data.markdown)
        : null;
    const file = r.key + ".detail.json";
    writeFileSync(
      dir + "/" + file,
      JSON.stringify({ ...r, score: s }, null, 2),
    );
    lines.push(
      [
        "",
        r.file,
        r.params.model,
        r.variant.name,
        r.status,
        r.ms,
        r.cost ?? "?",
        r.data?.page ?? "–",
        s ? (100 * s.cer).toFixed(3) : "–",
        s ? (100 * s.wer).toFixed(3) : "–",
        s
          ? [s.headings, s.blocks, s.paragraphs, s.tables]
              .map((x) => (x ? "✓" : "×"))
              .join("/")
          : "–",
        "[JSON](" + file + ")",
        "",
      ].join("|"),
    );
  }
  lines.push(
    "",
    "## Fragmenty do sprawdzenia",
    "",
    "Różnice obejmują też słowa zastąpione i przeniesione. Pełne porównanie i opisy AI zawierają pliki JSON.",
  );
  for (const r of rows)
    if (r.data) {
      const { removed } = JSON.parse(
        read(dir + "/" + r.key + ".detail.json"),
      ).score;
      if (removed.length)
        lines.push(
          "",
          "### " + [r.file, r.params.model, r.variant.name].join(" "),
          "",
          ...removed.map((s: string) => "    " + s),
        );
    }
  writeFileSync(dir + "/report.md", lines.join("\n") + "\n");
}
