import { loadConfig } from "../config.js";
import { openDb, runMigrations } from "./client.js";

export function migrateDatabase(overrides: { dbPath?: string; migrationsDir?: string } = {}) {
  const config = loadConfig(overrides);
  const { sqlite, db } = openDb(config.dbPath);
  try {
    runMigrations(db, config.migrationsDir);
  } finally {
    sqlite.close();
  }
  return config.dbPath;
}

const isCli = process.argv[1]?.endsWith("migrate-cli.ts") || process.argv[1]?.endsWith("migrate-cli.js");
if (isCli) {
  const path = migrateDatabase();
  console.log(`Migracje zakończone: ${path}`);
}
