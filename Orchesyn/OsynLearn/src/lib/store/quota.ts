/**
 * U9 — Storage quota guard (SYSTEM-DESIGN.md v2).
 *
 * localStorage is ~5MB and fails LOUDLY only at the moment of writing — which
 * is exactly when the learner finishes a session. The guard watches usage and
 * prunes DIAGNOSTIC data first (obs rings, analytics) so learner data never
 * competes with telemetry for space. Learner-owned keys are never pruned.
 */
import type { KV } from '@/lib/store/migrations';
import type { EnumerableKV } from './portability';

/** conservative budget: the 5MB floor most engines guarantee */
export const QUOTA_BUDGET_BYTES = 5_000_000;
export const WARN_RATIO = 0.8;

/** prunable = diagnostics, in sacrifice order; learner data is NOT listed */
const PRUNE_ORDER: { key: string; keep: number }[] = [
  { key: 'osyn:obs:vitals', keep: 50 },
  { key: 'osyn:analytics', keep: 100 },
  { key: 'osyn:obs:errors', keep: 15 },
  { key: 'osyn:ledger:fallback', keep: 100 },
  { key: 'stim:ai-usage', keep: 60 },
];

export interface QuotaReport {
  usedBytes: number;
  ratio: number;
  warn: boolean;
  topKeys: { key: string; bytes: number }[];
}

export function quotaReport(storage: EnumerableKV): QuotaReport {
  const sizes: { key: string; bytes: number }[] = [];
  let used = 0;
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (!k) continue;
    const v = storage.getItem(k) ?? '';
    const bytes = (k.length + v.length) * 2; // UTF-16 storage cost
    used += bytes;
    sizes.push({ key: k, bytes });
  }
  const ratio = used / QUOTA_BUDGET_BYTES;
  return {
    usedBytes: used,
    ratio: Math.round(ratio * 1000) / 1000,
    warn: ratio >= WARN_RATIO,
    topKeys: sizes.sort((a, b) => b.bytes - a.bytes).slice(0, 5),
  };
}

/** trim diagnostic rings to their emergency sizes; returns keys touched */
export function pruneDiagnostics(storage: KV): string[] {
  const touched: string[] = [];
  for (const { key, keep } of PRUNE_ORDER) {
    try {
      const raw = storage.getItem(key);
      if (!raw) continue;
      const arr = JSON.parse(raw) as unknown[];
      if (!Array.isArray(arr) || arr.length <= keep) continue;
      storage.setItem(key, JSON.stringify(arr.slice(0, keep)));
      touched.push(key);
    } catch { /* a corrupt ring is dropped entirely — it is only diagnostics */
      try { storage.removeItem(key); touched.push(key); } catch { /* give up on this key */ }
    }
  }
  return touched;
}

/** boot hook: prune only when the budget is actually threatened */
export function guardQuota(storage: EnumerableKV): QuotaReport {
  const report = quotaReport(storage);
  if (report.warn) pruneDiagnostics(storage);
  return report;
}
