/**
 * U3 — pure folds over the practice ledger. The log is the truth; these are
 * views. Every consumer (streak chip, band chart, teacher digest, cost meter)
 * is a fold here — tested without a browser.
 */
import type { LedgerEvent } from './store';

const dayKey = (iso: string): string => iso.slice(0, 10);

/** minutes practised per day (UTC days) */
export function foldDailyMinutes(events: LedgerEvent[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of events) {
    if (e.type === 'ai.usage') continue;
    const min = Number(e.payload.minutes ?? 0);
    if (!Number.isFinite(min) || min <= 0) continue;
    out[dayKey(e.at)] = (out[dayKey(e.at)] ?? 0) + min;
  }
  return out;
}

/** current streak of consecutive days meeting the goal, ending today or yesterday */
export function foldStreak(events: LedgerEvent[], goalMin: number, today = new Date()): number {
  const daily = foldDailyMinutes(events);
  const met = new Set(Object.entries(daily).filter(([, m]) => m >= goalMin).map(([d]) => d));
  let streak = 0;
  const cursor = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  // a streak may end "yesterday" without being broken (today not practised yet)
  if (!met.has(cursor.toISOString().slice(0, 10))) cursor.setUTCDate(cursor.getUTCDate() - 1);
  while (met.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

/** chronological band estimates from completed assessments */
export function foldBandHistory(events: LedgerEvent[]): { at: string; band: number }[] {
  return events
    .filter((e) => e.type !== 'ai.usage')
    .map((e) => ({ at: e.at, band: Number(e.payload.band) }))
    .filter((x) => Number.isFinite(x.band) && x.band > 0)
    .sort((a, b) => a.at.localeCompare(b.at));
}

/** teacher digest: struggle counts by skill over the last N days */
export function foldTeacherDigest(events: LedgerEvent[], days = 7, now = Date.now()): Record<string, number> {
  const cutoff = now - days * 24 * 3600 * 1000;
  const out: Record<string, number> = {};
  for (const e of events) {
    if (e.type === 'ai.usage') continue;
    if (new Date(e.at).getTime() < cutoff) continue;
    const struggles = e.payload.struggles;
    if (!Array.isArray(struggles)) continue;
    for (const s of struggles) if (typeof s === 'string') out[s] = (out[s] ?? 0) + 1;
  }
  return out;
}

/** AI usage fold — the U4 meter, derivable from the log alone */
export function foldAiCalls(events: LedgerEvent[], month: string): { calls: number; costUsd: number } {
  let calls = 0, cost = 0;
  for (const e of events) {
    if (e.type !== 'ai.usage' || e.at.slice(0, 7) !== month) continue;
    if (e.payload.cached === true) continue;
    calls += 1;
    cost += Number(e.payload.costUsd ?? 0) || 0;
  }
  return { calls, costUsd: Math.round(cost * 1e6) / 1e6 };
}
