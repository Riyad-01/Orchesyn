/**
 * U2 — Versioned client schema + migration registry (SYSTEM-DESIGN.md).
 *
 * The device is the primary database, so it gets database discipline: one
 * schema integer (`osyn:schema`), an ordered list of pure migrations, each
 * applied exactly once on boot. Every future rename/restructure of client
 * state is a small tested entry here — never a scattered special case again.
 *
 * Rules:
 *  - migrations NEVER delete learner data; they move/rewrite it;
 *  - a migration that throws is skipped this boot and retried next boot
 *    (schema version only advances past migrations that succeeded);
 *  - storage is injected for tests.
 */

export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Migration {
  id: number;
  description: string;
  up(storage: KV): void;
}

export const SCHEMA_KEY = 'osyn:schema';

export const MIGRATIONS: Migration[] = [
  {
    id: 1,
    description: 'coach rename: sarah -> mira (Stimuler collision fix, 2026-09)',
    up(s) {
      if (s.getItem('osyn:coach:character') === 'sarah') s.setItem('osyn:coach:character', 'mira');
    },
  },
  // id 2, 3, … — append only; never reorder, never edit a shipped migration.
];

export function schemaVersion(storage: KV): number {
  const raw = storage.getItem(SCHEMA_KEY);
  const n = raw === null ? 0 : Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

export interface MigrateResult {
  from: number;
  to: number;
  applied: number[];
  failed?: { id: number; error: string };
}

/** Run every pending migration in order. Stops at the first failure. */
export function runMigrations(storage: KV, migrations: Migration[] = MIGRATIONS): MigrateResult {
  const from = schemaVersion(storage);
  let to = from;
  const applied: number[] = [];
  for (const m of [...migrations].sort((a, b) => a.id - b.id)) {
    if (m.id <= to) continue;
    try {
      m.up(storage);
      to = m.id;
      applied.push(m.id);
      storage.setItem(SCHEMA_KEY, String(to));
    } catch (e) {
      return { from, to, applied, failed: { id: m.id, error: e instanceof Error ? e.message : String(e) } };
    }
  }
  return { from, to, applied };
}

/** Boot hook — safe in any environment (SSR/private mode no-ops). */
export function migrateOnBoot(): MigrateResult | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return runMigrations(window.localStorage);
  } catch {
    return null;
  }
}
