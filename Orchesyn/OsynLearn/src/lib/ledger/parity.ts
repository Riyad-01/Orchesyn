'use client';

/**
 * U3 parity mode — how shadow writes earn the right to become reads.
 *
 * Every boot (fire-and-forget) we compute the SAME views twice:
 *   legacy : computeStreak(sessions)              — today's source of truth
 *   ledger : foldStreak(events) / foldDailyMinutes — the candidate
 * and store a comparison report under 'osyn:ledger:parity'.
 *
 * The report is honest about COVERAGE: the ledger only holds events written
 * since U3 shipped, so streak parity is only meaningful once the ledger spans
 * the whole streak window. We never auto-promote — the admin scoreboard shows
 * the parity history and a human flips the flag when it has been green long
 * enough. Divergence is a finding, not a failure: it either reveals a bug in
 * the folds or an undocumented rule in the legacy code. Both are wins.
 */
import type { Session } from '@/types';
import { computeStreak } from '@/lib/store/repository';
import { practiceLedger, type LedgerEvent } from './store';
import { foldStreak, foldDailyMinutes } from './folds';

export const PARITY_KEY = 'osyn:ledger:parity';
const HISTORY_CAP = 30;

export interface ParityReport {
  at: string;
  /** events in the ledger; 0 means nothing to compare yet */
  events: number;
  earliestEventAt: string | null;
  /** days of double-writes the ledger covers */
  coverageDays: number;
  legacyStreak: number;
  /** session-events-only fold — the like-for-like parity value */
  ledgerStreak: number;
  /** coach-inclusive fold — the candidate new behaviour, shown for comparison */
  ledgerStreakWithCoach: number;
  /** minutes recorded for today, both ways */
  legacyMinutesToday: number;
  ledgerMinutesToday: number;
  /** true only when coverage is sufficient AND values agree */
  streakParity: boolean | null; // null = insufficient coverage, not comparable
  minutesParity: boolean;
}

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Pure comparison — exported for tests. */
export function compareParity(
  events: LedgerEvent[],
  sessions: Session[],
  dailyGoalMin: number,
  now = new Date(),
): ParityReport {
  const legacy = computeStreak(sessions, dailyGoalMin);
  // like-for-like: legacy streaks count speaking sessions only, so parity
  // compares against session events only. The coach-inclusive fold is reported
  // separately — it is the CANDIDATE behaviour, not a bug.
  const sessionEvents = events.filter((e) => e.type === 'session.completed');
  const ledgerStreak = foldStreak(sessionEvents, dailyGoalMin, now);
  const ledgerStreakWithCoach = foldStreak(events, dailyGoalMin, now);
  const daily = foldDailyMinutes(sessionEvents);
  const today = dayKey(now);
  const ledgerMinutesToday = Math.round((daily[today] ?? 0) * 100) / 100;
  const legacyMinutesToday =
    Math.round(
      sessions
        .filter((s) => s.status === 'completed' && dayKey(new Date(s.startedAt)) === today)
        .reduce((a, s) => a + Math.round(((s.spokenSec ?? 0) / 60) * 100) / 100, 0) * 100,
    ) / 100;
  const earliest = events.length ? events.map((e) => e.at).sort()[0] : null;
  // calendar days spanned (inclusive), NOT 24h windows — an event at 10:00 two
  // days ago still covers 3 calendar days at 06:00 today
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const coverageDays = earliest ? Math.round((startOfDay(now) - startOfDay(new Date(earliest))) / 86_400_000) + 1 : 0;
  // a streak of N needs at least N days of ledger coverage to be comparable
  const comparable = events.length > 0 && coverageDays >= Math.max(1, legacy.current);
  return {
    at: now.toISOString(),
    events: events.length,
    earliestEventAt: earliest,
    coverageDays,
    legacyStreak: legacy.current,
    ledgerStreak,
    ledgerStreakWithCoach,
    legacyMinutesToday,
    ledgerMinutesToday,
    streakParity: comparable ? legacy.current === ledgerStreak : null,
    minutesParity: legacyMinutesToday === ledgerMinutesToday,
  };
}

export function readParityHistory(storage: Pick<Storage, 'getItem'> = window.localStorage): ParityReport[] {
  try {
    return JSON.parse(storage.getItem(PARITY_KEY) ?? '[]') as ParityReport[];
  } catch {
    return [];
  }
}

/** Boot hook: compute + persist one parity report. Never throws, never blocks. */
export async function runParityCheck(sessions: Session[], dailyGoalMin: number): Promise<ParityReport | null> {
  try {
    const ledger = practiceLedger();
    if (!ledger) return null;
    const events = await ledger.list();
    const report = compareParity([...events], sessions, dailyGoalMin);
    const history = readParityHistory().filter((r) => r.at.slice(0, 10) !== report.at.slice(0, 10));
    window.localStorage.setItem(PARITY_KEY, JSON.stringify([report, ...history].slice(0, HISTORY_CAP)));
    return report;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ *
 * Promotion criteria (U3, codified — SYSTEM-DESIGN.md v2)
 * ------------------------------------------------------------------ */

export const PROMOTION_MIN_GREEN = 5;

export interface PromotionVerdict {
  ready: boolean;
  greenRuns: number;
  needed: number;
  reason: string;
}

/**
 * The ledger earns reads only by evidence: the last PROMOTION_MIN_GREEN
 * parity reports must all be comparable AND green on both streak and
 * minutes. One red report resets the clock. A human still flips the flag —
 * this verdict just makes "when" a fact instead of a feeling.
 */
export function promotionVerdict(history: ParityReport[]): PromotionVerdict {
  let green = 0;
  for (const r of history) { // history is newest-first
    if (r.streakParity === true && r.minutesParity) green += 1;
    else break;
  }
  if (history.length === 0) return { ready: false, greenRuns: 0, needed: PROMOTION_MIN_GREEN, reason: 'No parity reports yet — they accrue one per boot-day.' };
  const latest = history[0];
  if (latest.streakParity === false || !latest.minutesParity) {
    return { ready: false, greenRuns: 0, needed: PROMOTION_MIN_GREEN, reason: 'Latest report diverged — investigate before promotion.' };
  }
  if (latest.streakParity === null) {
    return { ready: false, greenRuns: green, needed: PROMOTION_MIN_GREEN, reason: `Coverage still building (${latest.coverageDays}d) — not yet comparable.` };
  }
  if (green >= PROMOTION_MIN_GREEN) {
    return { ready: true, greenRuns: green, needed: PROMOTION_MIN_GREEN, reason: `${green} consecutive green reports — the folds have earned reads.` };
  }
  return { ready: false, greenRuns: green, needed: PROMOTION_MIN_GREEN, reason: `${green}/${PROMOTION_MIN_GREEN} consecutive green reports.` };
}
