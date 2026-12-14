import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Minimal `.env` loader for the standalone Node server.
 *
 * Astro/Vite inlines `import.meta.env` at build time, but the built
 * standalone server never reads `.env` at runtime. This loads it once into
 * `process.env` so `ADMIN_PASSWORD_HASH` / `SESSION_SECRET` work in
 * production. Zero dependencies; never overrides already-set vars.
 */

let loaded = false;

function parseEnvLine(line: string): [string, string] | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;

  const eq = trimmed.indexOf('=');
  if (eq === -1) return null;

  const key = trimmed.slice(0, eq).trim();
  let value = trimmed.slice(eq + 1).trim();
  if (!key) return null;

  // Strip matching surrounding quotes.
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  return [key, value];
}

export function loadEnv(): void {
  if (loaded) return;
  loaded = true;

  const envPath = resolve(process.env.ENV_FILE ?? '.env');
  if (!existsSync(envPath)) return;

  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const parsed = parseEnvLine(line);
    if (!parsed) continue;
    const [key, value] = parsed;
    // Respect variables already provided by the real environment.
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

/** Read a required env var, throwing a clear error when absent. */
export function requireEnv(name: string): string {
  loadEnv();
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable "${name}". See .env.example.`,
    );
  }
  return value;
}

/** Read an optional env var. */
export function optionalEnv(name: string): string | undefined {
  loadEnv();
  return process.env[name];
}

// Load immediately on first import so any consumer gets the values.
loadEnv();
