/**
 * Voice-note diary — pure core (FUTURE-OPTIONS #6).
 *
 * 30 seconds of free talk a day, kept on this device. The payoff is the
 * "Then vs Now" moment: once the diary is old enough, the app plays your
 * earliest note next to your latest one — the most convincing progress
 * proof that exists, because it is literally you.
 *
 * Everything here is deterministic and storage-free; the IndexedDB layer
 * lives in store.ts and the UI in app/(tabs)/diary.
 */

export interface DiaryMeta {
  id: string;
  /** calendar day, YYYY-MM-DD (one entry per day) */
  day: string;
  createdAt: string;
  durationSec: number;
  words: number;
  transcript: string;
}

/* ------------------------------------------------------------------ */
/* Daily prompt                                                        */
/* ------------------------------------------------------------------ */

export const DIARY_PROMPTS: readonly string[] = [
  'What made today different from yesterday?',
  'Describe the best thing you ate today.',
  'What did you see on your way somewhere today?',
  'Talk about something that annoyed you today — and why.',
  'What are you looking forward to tomorrow?',
  'Describe the weather today and how it changed your plans.',
  'Who did you talk to most today? What about?',
  'What small thing went right today?',
  'Describe a sound you heard today.',
  'What would you redo about today if you could?',
  'Talk about something you learned today — any size.',
  'Describe the most crowded place you were in today.',
  'What did you spend money on today? Worth it?',
  'Talk about a message or call you received today.',
  'What was the laziest moment of your day?',
  'Describe today in exactly three scenes.',
] as const;

export function dayKey(dateISO: string): string {
  return dateISO.slice(0, 10);
}

/** Same prompt for everyone on a given day — a tiny shared ritual. */
export function promptOfTheDay(dateISO: string): string {
  const d = new Date(dateISO + 'T00:00:00Z');
  const days = Math.floor(d.getTime() / 86400000);
  return DIARY_PROMPTS[((days % DIARY_PROMPTS.length) + DIARY_PROMPTS.length) % DIARY_PROMPTS.length];
}

/* ------------------------------------------------------------------ */
/* Streak & stats                                                      */
/* ------------------------------------------------------------------ */

/** Consecutive diary days ending today or yesterday (yesterday keeps hope alive). */
export function diaryStreak(metas: DiaryMeta[], todayISO: string): number {
  const days = new Set(metas.map((m) => m.day));
  const today = dayKey(todayISO);
  const start = days.has(today) ? today : prevDay(today);
  if (!days.has(start)) return 0;
  let streak = 0;
  let cursor = start;
  while (days.has(cursor)) {
    streak++;
    cursor = prevDay(cursor);
  }
  return streak;
}

function prevDay(day: string): string {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function wpm(meta: Pick<DiaryMeta, 'words' | 'durationSec'>): number | null {
  if (meta.durationSec < 5 || meta.words === 0) return null; // too short to mean anything
  return Math.round((meta.words / meta.durationSec) * 60);
}

/**
 * Honest pace trend: average wpm of the first 3 measurable entries vs the
 * last 3. Needs at least 6 measurable entries spanning 14+ days, else null —
 * we do not conjure trends from noise.
 */
export function paceTrend(metas: DiaryMeta[]): { early: number; late: number; delta: number } | null {
  const sorted = [...metas].sort((a, b) => a.day.localeCompare(b.day));
  const measurable = sorted.filter((m) => wpm(m) !== null);
  if (measurable.length < 6) return null;
  const spanDays = (new Date(measurable[measurable.length - 1].day).getTime() - new Date(measurable[0].day).getTime()) / 86400000;
  if (spanDays < 14) return null;
  const avg = (xs: DiaryMeta[]) => Math.round(xs.reduce((a, m) => a + (wpm(m) ?? 0), 0) / xs.length);
  const early = avg(measurable.slice(0, 3));
  const late = avg(measurable.slice(-3));
  return { early, late, delta: late - early };
}

/* ------------------------------------------------------------------ */
/* Then vs Now                                                         */
/* ------------------------------------------------------------------ */

export const COMPARE_MIN_GAP_DAYS = 14;

/** The payoff moment: earliest vs latest entry, once they are 14+ days apart. */
export function comparePick(metas: DiaryMeta[]): { then: DiaryMeta; now: DiaryMeta } | null {
  if (metas.length < 2) return null;
  const sorted = [...metas].sort((a, b) => a.day.localeCompare(b.day));
  const then = sorted[0];
  const now = sorted[sorted.length - 1];
  const gap = (new Date(now.day).getTime() - new Date(then.day).getTime()) / 86400000;
  return gap >= COMPARE_MIN_GAP_DAYS ? { then, now } : null;
}

/* ------------------------------------------------------------------ */
/* Prune policy (storage honesty)                                      */
/* ------------------------------------------------------------------ */

export const MAX_ENTRIES = 90;
export const KEEP_NEWEST = 30;

/**
 * Which entries to delete when over the cap. Milestones are sacred:
 * the first entry ever and the first entry of every month are never
 * auto-deleted (they are the "then" in Then vs Now), and the newest
 * KEEP_NEWEST are always kept. Oldest unprotected go first.
 */
export function prunePlan(metas: DiaryMeta[], maxEntries = MAX_ENTRIES): string[] {
  if (metas.length <= maxEntries) return [];
  const sorted = [...metas].sort((a, b) => a.day.localeCompare(b.day));
  const protectedIds = new Set<string>();
  protectedIds.add(sorted[0].id); // first ever
  const seenMonths = new Set<string>();
  for (const m of sorted) {
    const month = m.day.slice(0, 7);
    if (!seenMonths.has(month)) {
      seenMonths.add(month);
      protectedIds.add(m.id); // first of each month
    }
  }
  for (const m of sorted.slice(-KEEP_NEWEST)) protectedIds.add(m.id);
  const removable = sorted.filter((m) => !protectedIds.has(m.id));
  const excess = metas.length - maxEntries;
  return removable.slice(0, Math.max(0, excess)).map((m) => m.id);
}
