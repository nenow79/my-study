import { existsSync, writeFileSync, unlinkSync, mkdirSync } from "node:fs";
import { parseEnv } from "node:util";
import { shots, prepare } from "./photos.ts";
import {
  models,
  qwenModels,
  variants,
  trial,
  read,
  ledger,
  run,
  request,
  totals,
  api,
  estimate,
  reserve,
  type Model,
} from "./runner.ts";
import { report } from "./report.ts";
import { score } from "./score.ts";

const [command = "dry", ...ids] = process.argv.slice(2);
const qwen = command === "qwen";
const upright = qwen && ids[0] === "upright";
if (qwen && ids.length && (!upright || ids.length > 1))
  throw Error("Expected qwen or qwen upright");
const candidates = upright
  ? qwenModels.filter((m) =>
      [
        "qwen/qwen2.5-vl-72b-instruct",
        "qwen/qwen3.8-flash",
        "qwen/qwen4-35b-a3b",
      ].includes(m.id),
    )
  : qwenModels;
const inputs = upright
  ? shots.filter((s) => [182, 185].includes(s.page))
  : shots;
const fallback = command === "fallback";
const paid = ["round1", "round2", "fallback", "qwen"].includes(command);
const dir = "local/results";
mkdirSync("local", { recursive: true });
const price = models.map((m) => estimate(m));
const first = price.reduce((a, b) => a + b) * shots.length;
const second =
  price
    .toSorted((a, b) => b - a)
    .slice(0, 2)
    .reduce((a, b) => a + b) *
  shots.length *
  (variants.length - 1);
console.table(
  (qwen ? candidates : models).map((m) => ({
    model: m.id,
    USD100: estimate(m) * 100,
    reserve: reserve(m),
  })),
);
if (qwen)
  console.log(
    "Estimated Qwen USD",
    inputs.length * candidates.reduce((s, m) => s + estimate(m), 0),
  );
else console.log("Estimated USD", { first, second, total: first + second });

// Allow one floating-point rounding step in the per-million conversion.
function withinRate(value: string | number, perMillion: number) {
  const price = Number(value);
  return (
    Number.isFinite(price) &&
    price >= 0 &&
    price <= (perMillion / 1e6) * (1 + Number.EPSILON)
  );
}

async function checkCatalog(selected: Model[]) {
  const response = await fetch(api + "/models", {
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw Error("Catalog unavailable");
  const { data } = (await response.json()) as { data: any[] };
  for (const m of selected) {
    const item = data.find((x) => x.id === m.id);
    const p = item?.pricing;
    if (
      !item?.architecture?.input_modalities.includes("image") ||
      !(item.context_length >= 16384 && item.context_length <= m.context) ||
      !(item.top_provider?.max_completion_tokens >= 6144) ||
      !(withinRate(p.prompt, m.input) && withinRate(p.completion, m.output)) ||
      Number(p.request ?? 0) !== 0 ||
      !withinRate(p.image ?? 0, m.input)
    )
      throw Error("Review model limits and pricing for " + m.id);
    writeFileSync(
      "local/" + m.id.replace("/", "-") + ".json",
      JSON.stringify(item, null, 2),
    );
  }
}

async function main() {
  if (command === "report") {
    report(ledger(dir), "local");
    return;
  }
  if (
    !["dry", "prepare", "round1", "round2", "fallback", "qwen"].includes(
      command,
    )
  )
    throw Error(
      "Expected dry, prepare, round1, round2, fallback, qwen or report",
    );

  const selected = qwen
    ? candidates
    : fallback
      ? models.filter((m) => m.id === "google/gemini-3.8-flash")
      : command === "round2"
        ? models.filter((m) => ids.includes(m.id))
        : models;
  if (fallback)
    console.log(
      "Additional fallback estimate USD",
      shots.length * estimate(selected[0]),
    );
  const plans = qwen
    ? variants
        .filter((v) => v.name === "review")
        .map((v) => (upright ? { ...v, name: "review-upright" } : v))
    : fallback
      ? [
          ids[0] === "review"
            ? { ...variants[0], name: "low-review", extra: true }
            : { ...variants[0], name: "low" },
        ]
      : command === "round1"
        ? variants.slice(0, 1)
        : command === "round2"
          ? variants.slice(1)
          : variants;
  for (const { page } of shots) {
    const ref = read("references/" + page + ".md");
    if (score(ref, ref).wer !== 0) throw Error("Invalid reference");
  }
  let key = "";
  if (paid) {
    key =
      process.env.OPENROUTER_API_KEY ||
      [".env", "../../.env"]
        .flatMap((f) =>
          existsSync(f) ? [parseEnv(read(f)).OPENROUTER_API_KEY] : [],
        )
        .find(Boolean) ||
      "";
    if (!key.trim()) throw Error("Missing OPENROUTER_API_KEY");
    if (command === "round2" && (selected.length !== 2 || ids.length !== 2))
      throw Error("Specify two round 1 model IDs");
    if (command === "round2" || fallback) {
      for (const { file, page } of shots) {
        const copy = await prepare(file, 2400, 90);
        for (const m of models) {
          const baseline = trial(m, variants[0], file, page, copy);
          if (!existsSync(dir + "/" + baseline.key + ".json"))
            throw Error("Missing baseline " + file + " " + m.id);
        }
      }
    }
    await checkCatalog(selected);
  }
  const keys = new Set<string>();
  type Job = () => Promise<boolean>;
  const queues = new Map<string, Job[]>();
  for (const { file, page } of inputs) {
    const copies = new Map<string, Buffer>();
    for (const v of plans) {
      const label = v.size + "-" + v.quality;
      const copy =
        copies.get(label) ?? (await prepare(file, v.size, v.quality, upright));
      copies.set(label, copy);
      for (const m of selected) {
        const t = trial(m, v, file, page, copy);
        keys.add(t.key);
        if (!paid || existsSync(dir + "/" + t.key + ".json")) continue;
        // Keep the two Parasail-only models in one queue to avoid rate limits.
        const group = !qwen
          ? "shared"
          : m.id.includes("2.5-vl") || m.id.includes("vl-8b")
            ? "parasail"
            : m.id;
        const queue = queues.get(group) ?? [];
        queues.set(group, queue);
        queue.push(async () => {
          const status = await run(dir, t, () => request(t, copy, key), qwen);
          console.log(file, m.id, v.name, status, totals(ledger(dir)));
          const result = ledger(dir).find((r) => r.key === t.key);
          if (qwen && result?.status === "interrupted") return true;
          if (qwen && result?.error?.startsWith("HTTP 429 /")) {
            await new Promise((resolve) => setTimeout(resolve, 30000));
            return true;
          }
          if (!result || result.cost === null) return false;
          if (result.error === "HTTP 200 / length") return true;
          return !["blocked", "error", "interrupted"].includes(status);
        });
      }
    }
  }
  let stopped = false;
  async function worker(queue: Job[]) {
    while (!stopped) {
      const job = queue.shift();
      if (!job) return;
      try {
        if (!(await job())) stopped = true;
      } catch (error) {
        stopped = true;
        throw error;
      }
    }
  }
  const workers = await Promise.allSettled(
    qwen
      ? [...queues.values()].map((queue) => worker(queue))
      : Array.from({ length: 3 }, () => worker(queues.get("shared") ?? [])),
  );
  for (const w of workers) if (w.status === "rejected") throw w.reason;
  console.log("Unique configurations", keys.size);
}
if (paid) {
  const lock = "local/run.lock";
  writeFileSync(lock, String(process.pid), { flag: "wx" });
  try {
    await main();
  } finally {
    try {
      report(ledger(dir), "local");
    } finally {
      unlinkSync(lock);
    }
  }
} else await main();
