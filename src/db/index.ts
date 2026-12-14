import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import * as schema from './schema';
// Load .env before reading DATA_DIR (the standalone server has no env inlining).
import '../lib/env';

/**
 * Resolve the persistent data directory. Defaults to `./data` relative to
 * the project root. Created on boot so the very first run works with no setup.
 */
const DATA_DIR = resolve(process.env.DATA_DIR ?? './data');
const UPLOADS_DIR = resolve(DATA_DIR, 'uploads');
const DB_PATH = resolve(DATA_DIR, 'app.db');

mkdirSync(UPLOADS_DIR, { recursive: true });

/**
 * Singleton better-sqlite3 connection. Kept on `globalThis` to survive
 * Astro's dev-mode module reloads and avoid leaking file handles.
 */
const globalForDb = globalThis as unknown as {
  __sqlite?: Database.Database;
  __drizzle?: ReturnType<typeof drizzle<typeof schema>>;
};

function createConnection(): Database.Database {
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  return db;
}

const sqlite = globalForDb.__sqlite ?? createConnection();
const db =
  globalForDb.__drizzle ??
  drizzle(sqlite, {
    schema,
    casing: 'snake_case',
  });

if (!globalForDb.__sqlite) {
  // Apply any pending migrations once per process boot.
  migrate(db, { migrationsFolder: resolve('./drizzle') });
  globalForDb.__sqlite = sqlite;
  globalForDb.__drizzle = db;
}

export { db, sqlite, DATA_DIR, UPLOADS_DIR, DB_PATH };
export * from './schema';
