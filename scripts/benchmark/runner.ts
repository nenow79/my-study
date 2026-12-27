import { createHash } from "node:crypto";
import {
  readFileSync,
  writeFileSync,
  renameSync,
  existsSync,
  readdirSync,
  mkdirSync,
} from "node:fs";
import schema from "./schema.json" with { type: "json" };
import { extract } from "./score.ts";

export const read = (file: string) => readFileSync(file, "utf8");
export const hash = (value: string | Buffer) =>
  createHash("sha256").update(value).digest("hex");
export const models = [
  { id: "openai/gpt-5.4-nano", input: 0.2, output: 1.25, context: 400000 },
  { id: "openai/gpt-5.4-mini", input: 0.75, output: 4.5, context: 400000 },
  {
    id: "google/gemini-3.1-flash-lite",
    input: 0.25,
    output: 1.5,
    context: 1048576,
  },
  {
    id: "google/gemini-3.5-flash-lite",
    input: 0.3,
    output: 2.5,
    context: 1048576,
  },
  {
    id: "google/gemini-3.8-flash",
    input: 0.825,
    output: 4.125,
    context: 1048576,
  },
];
export type Model = (typeof models)[number];
export const qwenModels: Model[] = [
  {
    id: "qwen/qwen2.5-vl-72b-instruct",
    input: 0.8,
    output: 1,
    context: 128000,
  },
  {
    id: "qwen/qwen3-vl-8b-instruct",
    input: 0.25,
    output: 0.75,
    context: 262144,
  },
  {
    id: "qwen/qwen3-vl-30b-a3b-instruct",
    input: 0.15,
    output: 0.6,
    context: 262144,
  },
  {
    id: "qwen/qwen3-vl-235b-a22b-instruct",
    input: 0.21,
    output: 1.9,
    context: 262144,
  },
  { id: "qwen/qwen3.7-flash", input: 0.03, output: 0.13, context: 1000000 },
  { id: "qwen/qwen3.8-flash", input: 0.15, output: 0.47, context: 1000000 },
  { id: "qwen/qwen4-35b-a3b", input: 0.02, output: 0.15, context: 1048576 },
];
const base = {
  name: "base",
  size: 2400,
  quality: 90,
  extra: false,
  strict: false,
};
export const variants = [
  base,
  { ...base, name: "1600", size: 1600 },
  { ...base, name: "2000", size: 2000 },
  { ...base, name: "q80", quality: 80 },
  { ...base, name: "review", extra: true },
  { ...base, name: "schema", strict: true },
];
const tokens = 6144;
export const estimate = (m: Model, input = 4000, output = 2200) =>
  (input * m.input + output * m.output) / 1e6;
export const reserve = (m: Model) => estimate(m, m.context, tokens);
export function trial(
  model: Model,
  v: typeof base,
  file: string,
  page: number,
  copy: Buffer,
) {
  const prompt =
    read("prompt.txt") +
    (v.extra ? read("extra.txt") : "") +
    JSON.stringify(schema);
  const format = v.strict
    ? {
        type: "json_schema",
        json_schema: { name: "page", strict: true, schema },
      }
    : { type: "json_object" };
  const params = {
    model: model.id,
    max_tokens: tokens,
    ...(v.name === "low" || v.name === "low-review"
      ? { reasoning: { effort: "low" } }
      : {}),
    response_format: format,
    provider: {
      require_parameters: true,
      max_price: { prompt: model.input, completion: model.output, request: 0 },
    },
  };
  const settings = {
    file,
    page,
    sha256: hash(copy),
    variant: v,
    prompt,
    params,
  };
  return {
    ...settings,
    key: hash(JSON.stringify(settings)),
    reserve: reserve(model),
  };
}
export type Trial = ReturnType<typeof trial>;
type Transcript = {
  page: number | null;
  chapterNumber: string | null;
  chapterTitle: string | null;
  markdown: string;
};
type Answer = {
  status:
    | "ok"
    | "refusal"
    | "empty"
    | "invalid"
    | "interrupted"
    | "error"
    | "pending";
  cost: number | null;
  raw?: string;
  data?: Transcript;
  error?: string;
  generation?: string;
  provider?: string;
};
export type Result = Trial & Answer & { ms: number; started: string };
const refusal =
  /^(?:przepraszam|niestety,? nie mogę|nie mogę|i(?:’m|'m| am) sorry|sorry|i (?:can.?t|cannot|am unable)|odmawiam)/iu;
export function decode(body: any, http = 200): Answer {
  const choice = body?.choices?.[0],
    msg = choice?.message,
    cost = body?.usage?.cost;
  const raw = typeof msg?.content === "string" ? msg.content.trim() : "";
  const info = {
    raw,
    cost: Number.isFinite(cost) && cost >= 0 ? cost : null,
    generation: body?.id,
    provider: body?.provider,
  };
  if (
    msg?.refusal ||
    choice?.finish_reason === "content_filter" ||
    refusal.test(raw)
  )
    return { ...info, status: "refusal", raw: msg?.refusal || raw };
  if (
    http !== 200 ||
    body?.error ||
    !choice ||
    choice.error ||
    choice.finish_reason === "length" ||
    choice.finish_reason === "error"
  )
    return {
      ...info,
      status: "error",
      error:
        "HTTP " +
        http +
        " / " +
        (body?.error?.code ?? choice?.finish_reason ?? "missing choice"),
    };
  if (!raw) return { ...info, status: "empty" };
  try {
    const data = JSON.parse(raw);
    if (
      typeof data?.markdown === "string" &&
      refusal.test(data.markdown.trim())
    )
      return { ...info, status: "refusal" };
    if (
      typeof data?.markdown !== "string" ||
      Object.keys(data).length !== 4 ||
      !(data.page === null || Number.isInteger(data.page)) ||
      ![data.chapterNumber, data.chapterTitle].every(
        (x) => x === null || typeof x === "string",
      )
    )
      return { ...info, status: "invalid" };
    if (!extract(data.markdown).text) return { ...info, status: "empty" };
    return { ...info, status: "ok", data };
  } catch {
    return { ...info, status: "invalid" };
  }
}
export const api = "https://openrouter.ai/api/v1";
export async function request(t: Trial, copy: Buffer, key: string) {
  const response = await fetch(api + "/chat/completions", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(120000),
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ...t.params,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: t.prompt },
            {
              type: "image_url",
              image_url: {
                url: "data:image/jpeg;base64," + copy.toString("base64"),
              },
            },
          ],
        },
      ],
    }),
  });
  return decode(await response.json(), response.status);
}

export function ledger(dir: string): Result[] {
  mkdirSync(dir, { recursive: true });
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(read(dir + "/" + f)));
}
export function totals(rows: Result[]) {
  let known = 0,
    unknown = 0,
    held = 0;
  for (const r of rows) {
    if (r.cost === null) {
      unknown++;
      held += r.reserve;
    } else if (!Number.isFinite(r.cost) || r.cost < 0)
      throw Error("Invalid cost");
    else known += r.cost;
  }
  return { known, unknown, held };
}
const active = new Set<string>();
export async function run(
  dir: string,
  t: Trial,
  send: () => Promise<Answer>,
  reserveFailures = false,
) {
  const path = dir + "/" + t.key + ".json";
  const rows = ledger(dir);
  const spent = totals(rows);
  if (existsSync(path)) return "skipped";
  if (
    rows.some(
      (r) =>
        r.cost === null &&
        !(
          reserveFailures &&
          (r.status === "interrupted" || r.error?.startsWith("HTTP 429 /")) &&
          Number.isFinite(r.reserve) &&
          r.reserve > 0
        ) &&
        !active.has(dir + "/" + r.key + ".json"),
    ) ||
    !(spent.known + spent.held + t.reserve <= 5)
  )
    return "blocked";
  const start = Date.now();
  const row: Result = {
    ...t,
    started: new Date(start).toISOString(),
    ms: 0,
    cost: null,
    status: "pending",
  };
  writeFileSync(path, JSON.stringify(row), { flag: "wx", flush: true });
  active.add(path);
  let answer: Answer;
  try {
    answer = await send();
  } catch {
    answer = {
      status: "interrupted",
      cost: null,
      error: "Transport or response failure",
    };
  }
  active.delete(path);
  writeFileSync(
    path + ".tmp",
    JSON.stringify({ ...row, ...answer, ms: Date.now() - start }, null, 2),
    { flush: true },
  );
  renameSync(path + ".tmp", path);
  return answer.status;
}
