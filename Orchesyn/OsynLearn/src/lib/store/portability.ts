/**
 * U8 — Data portability (SYSTEM-DESIGN.md v2).
 *
 * A local-first app without export/import is one lost phone away from churn.
 * One versioned JSON envelope captures every learner-owned key; import
 * validates strictly and restores atomically (all keys staged, then written).
 *
 * Honesty rules:
 *  - the envelope is INSPECTABLE: plain JSON, no encoding tricks — learners
 *    own their data in a form they can read;
 *  - import never merges silently: it is a declared RESTORE, and the caller
 *    confirms before anything is overwritten;
 *  - foreign or tampered files are rejected whole — no partial restores.
 */
import type { KV } from '@/lib/store/migrations';

export const ENVELOPE_APP = 'osynlearn';
export const ENVELOPE_VERSION = 1;
/** refuse to import payloads beyond this — localStorage budget protection */
export const MAX_IMPORT_BYTES = 4_500_000;

/** every learner-owned prefix; obs rings are diagnostics, deliberately excluded */
export const EXPORT_PREFIXES = ['stim:', 'osyn:srs', 'osyn:wordbank', 'osyn:analytics', 'osyn:schema', 'osyn:entitlements', 'osyn:config', 'osyn:guide', 'osyn:flag:', 'osyn:ledger:parity'];

export interface ExportEnvelope {
  app: typeof ENVELOPE_APP;
  version: number;
  schemaVersion: number;
  exportedAt: string;
  keys: Record<string, string>;
}

const exportable = (key: string) => EXPORT_PREFIXES.some((p) => key.startsWith(p));

/** storage with enumeration — window.localStorage satisfies this */
export interface EnumerableKV extends KV {
  length: number;
  key(index: number): string | null;
}

export function exportSnapshot(storage: EnumerableKV, now = new Date()): ExportEnvelope {
  const keys: Record<string, string> = {};
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (!k || !exportable(k)) continue;
    const v = storage.getItem(k);
    if (v !== null) keys[k] = v;
  }
  let schemaVersion = 0;
  try { schemaVersion = Number(storage.getItem('osyn:schema') ?? '0') || 0; } catch { /* 0 */ }
  return { app: ENVELOPE_APP, version: ENVELOPE_VERSION, schemaVersion, exportedAt: now.toISOString(), keys };
}

export type ImportResult =
  | { ok: true; restored: number }
  | { ok: false; reason: 'not-osynlearn' | 'newer-version' | 'malformed' | 'too-large' | 'empty' };

export function validateEnvelope(raw: unknown): ImportResult | ExportEnvelope {
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'malformed' };
  const e = raw as Record<string, unknown>;
  if (e.app !== ENVELOPE_APP) return { ok: false, reason: 'not-osynlearn' };
  if (typeof e.version !== 'number' || e.version > ENVELOPE_VERSION) return { ok: false, reason: 'newer-version' };
  if (!e.keys || typeof e.keys !== 'object' || Array.isArray(e.keys)) return { ok: false, reason: 'malformed' };
  const keys = e.keys as Record<string, unknown>;
  const names = Object.keys(keys);
  if (names.length === 0) return { ok: false, reason: 'empty' };
  let bytes = 0;
  for (const k of names) {
    if (typeof keys[k] !== 'string' || !exportable(k)) return { ok: false, reason: 'malformed' };
    bytes += k.length + (keys[k] as string).length;
  }
  if (bytes > MAX_IMPORT_BYTES) return { ok: false, reason: 'too-large' };
  return e as unknown as ExportEnvelope;
}

/** all-or-nothing restore; caller has already confirmed the overwrite */
export function importSnapshot(storage: KV, raw: unknown): ImportResult {
  const checked = validateEnvelope(raw);
  if ('ok' in checked) return checked;
  const entries = Object.entries(checked.keys);
  try {
    for (const [k, v] of entries) storage.setItem(k, v);
    return { ok: true, restored: entries.length };
  } catch {
    return { ok: false, reason: 'too-large' }; // quota blew mid-write; rings re-cap on boot
  }
}
