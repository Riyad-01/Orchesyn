/**
 * U4 — AI cost control: content-hash assessment cache + monthly meter
 * (SYSTEM-DESIGN.md). Gate G-A says AI cost <= 35% of revenue; this module is
 * the engineering half of that promise.
 *
 *  - Identical submission (same kind + same payload) => the cached assessment,
 *    zero tokens, works offline. Honest: results carry `cached: true` and the
 *    UI may say "assessed earlier".
 *  - The monthly meter counts only REAL model calls (cache hits are free), so
 *    plans.ts allowances become arithmetic, not vibes.
 *
 * Storage is injected for tests; browser code uses localStorage. Entries are
 * LRU-capped — this is a cost valve, not an archive (the ledger is U3's job).
 */
import type { KV } from '@/lib/store/migrations';

export const CACHE_KEY = 'osyn:ai-cache:v1';
const MAX_ENTRIES = 40;
const MAX_PAYLOAD_CHARS = 32_000; // don't cache monster payloads

/** Deterministic JSON: stable key order at every depth. */
export function stableStringify(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`).join(',')}}`;
}

/** FNV-1a 64-bit — fast, sync, no WebCrypto dependency; collisions are harmless (worst case: a cache miss-match returns a cached assessment for identical-hash content, mitigated by storing the full key). */
export function contentHash(s: string): string {
  let h1 = 0xcbf29ce4, h2 = 0x84222325;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 ^= c; h1 = (h1 * 0x01000193) >>> 0;
    h2 ^= c; h2 = (h2 * 0x01000193) >>> 0;
  }
  return h1.toString(36) + h2.toString(36);
}

interface CacheEntry {
  k: string;      // full key (kind + stable payload) — guards against hash collision
  h: string;
  result: unknown;
  at: number;
  hits: number;
}

function load(storage: KV): CacheEntry[] {
  try { return JSON.parse(storage.getItem(CACHE_KEY) ?? '[]') as CacheEntry[]; } catch { return []; }
}
function save(storage: KV, entries: CacheEntry[]): void {
  try { storage.setItem(CACHE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES))); } catch { /* quota — drop */ }
}

export function cacheKeyFor(kind: string, payload: unknown): string | null {
  const body = stableStringify(payload);
  if (body.length > MAX_PAYLOAD_CHARS) return null;
  return `${kind}|${body}`;
}

export function cachedAssessment<T>(storage: KV, kind: string, payload: unknown): T | null {
  const key = cacheKeyFor(kind, payload);
  if (!key) return null;
  const h = contentHash(key);
  const entries = load(storage);
  const hit = entries.find((e) => e.h === h && e.k === key);
  if (!hit) return null;
  hit.hits += 1; hit.at = Date.now();
  save(storage, [hit, ...entries.filter((e) => e !== hit)]); // LRU bump
  return hit.result as T;
}

export function storeAssessment(storage: KV, kind: string, payload: unknown, result: unknown): void {
  const key = cacheKeyFor(kind, payload);
  if (!key) return;
  const h = contentHash(key);
  const entries = load(storage).filter((e) => !(e.h === h && e.k === key));
  save(storage, [{ k: key, h, result, at: Date.now(), hits: 0 }, ...entries]);
}

export function cacheStats(storage: KV): { entries: number; totalHits: number } {
  const entries = load(storage);
  return { entries: entries.length, totalHits: entries.reduce((a, e) => a + e.hits, 0) };
}

/* ------------------------- monthly allowance meter ------------------------ */

export interface UsageLike { at?: string | number; costUsd?: number | null; cached?: boolean }

export function monthKey(d = new Date()): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Real (non-cached) calls + cost for one month, from any usage ledger shape. */
export function monthlyUsage(ledger: UsageLike[], month = monthKey()): { calls: number; costUsd: number } {
  let calls = 0, cost = 0;
  for (const m of ledger) {
    if (m.cached) continue;
    const at = m.at === undefined ? null : new Date(m.at);
    if (!at || Number.isNaN(at.getTime()) || monthKey(at) !== month) continue;
    calls += 1; cost += m.costUsd ?? 0;
  }
  return { calls, costUsd: Math.round(cost * 1e6) / 1e6 };
}

export function remainingAllowance(ledger: UsageLike[], allowancePerMonth: number): number {
  return Math.max(0, allowancePerMonth - monthlyUsage(ledger).calls);
}
