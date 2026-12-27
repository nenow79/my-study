import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

function findRepoRoot(start: string): string {
  let dir = start;
  while (true) {
    const pkgPath = join(dir, "package.json");
    if (existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as {
          workspaces?: unknown;
        };
        if (pkg.workspaces) return dir;
      } catch {
        // ignore malformed package.json while walking up
      }
    }
    const parent = dirname(dir);
    if (parent === dir) return process.cwd();
    dir = parent;
  }
}

function loadEnvFile(path: string) {
  if (!existsSync(path)) return;
  const parsed = parseEnv(readFileSync(path, "utf8"));
  for (const [key, value] of Object.entries(parsed)) {
    if (value !== undefined && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export function normalizePublicPrefix(value: string | undefined): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return "/my-study/";
  let prefix = trimmed.split(/[?#]/)[0] ?? "";
  prefix = prefix.replace(/\/+/g, "/");
  if (!prefix.startsWith("/")) prefix = `/${prefix}`;
  if (!prefix.endsWith("/")) prefix = `${prefix}/`;
  return prefix;
}

export type AppConfig = {
  rootDir: string;
  port: number;
  host: string;
  publicPrefix: string;
  dataDir: string;
  dbPath: string;
  webDist: string;
  migrationsDir: string;
  openrouterApiKey: string | null;
};

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const moduleDir = dirname(fileURLToPath(import.meta.url));
  const rootDir = findRepoRoot(moduleDir);
  loadEnvFile(join(rootDir, ".env"));
  loadEnvFile(join(rootDir, "apps", "server", ".env"));
  const dataDir = process.env.MY_STUDY_DATA_DIR?.trim()
    ? process.env.MY_STUDY_DATA_DIR.trim()
    : join(rootDir, "data");
  const defaults: AppConfig = {
    rootDir,
    port: Number(process.env.MY_STUDY_PORT || 3000),
    host: process.env.MY_STUDY_HOST?.trim() || "127.0.0.1",
    publicPrefix: normalizePublicPrefix(process.env.MY_STUDY_PUBLIC_PREFIX),
    dataDir,
    dbPath: join(dataDir, "my-study.sqlite"),
    webDist: join(rootDir, "apps", "web", "dist"),
    migrationsDir: join(rootDir, "apps", "server", "drizzle"),
    openrouterApiKey: process.env.OPENROUTER_API_KEY?.trim() || null,
  };
  return { ...defaults, ...overrides };
}
