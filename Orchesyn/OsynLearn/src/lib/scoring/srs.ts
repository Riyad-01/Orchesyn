/**
 * Spaced-repetition engine v2 — SM-2 with the modern corrections, still
 * honest and boring. Pure functions — the page layer persists to localStorage.
 *
 * v2 upgrades (backwards compatible — v1 cards load unchanged):
 *  - per-card EASE FACTOR (SM-2): easy material accelerates, leechy material
 *    decelerates, instead of one global doubling curve;
 *  - third grade 'easy' for material the learner over-knows;
 *  - PARTIAL lapse: a forgotten mature card restarts at half its interval,
 *    not zero — total resets are demotivating and evidence-poor;
 *  - deterministic ±5% interval fuzz (hash of card id) so reviews learned
 *    together don't pile up due on the same day forever;
 *  - RETRIEVABILITY r = exp(-t/S): the queue surfaces what you're closest
 *    to forgetting first, instead of oldest-due-first;
 *  - retentionStats(): the honest number — how much you actually remember.
 */

export interface SrsCard {
  id: string;
  /** epoch ms when the card is due again */
  due: number;
  /** current interval in days (0 = learning step) */
  interval: number;
  reps: number;
  lapses: number;
  /** SM-2 ease factor; v1 cards have none → DEFAULT_EASE */
  ease?: number;
}

export type SrsGrade = 'again' | 'good' | 'easy';

export const DAY = 86_400_000;
export const LEARN_STEP = 10 * 60_000; // 10 minutes
export const DEFAULT_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MAX_EASE = 3.0;
export const MAX_INTERVAL = 120; // days — beyond this, scheduling is noise

export function newCard(id: string, now: number): SrsCard {
  return { id, due: now, interval: 0, reps: 0, lapses: 0, ease: DEFAULT_EASE };
}

/** deterministic ±5% fuzz from the card id — stable across devices, no RNG in tests */
export function fuzzFactor(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 0.95 + ((h >>> 0) % 1001) / 10000; // 0.95 … 1.0501
}

export function gradeCard(card: SrsCard, grade: SrsGrade, now: number): SrsCard {
  const ease = card.ease ?? DEFAULT_EASE;
  if (grade === 'again') {
    // partial lapse: mature cards keep half their footing; ease takes a hit
    const interval = card.interval >= 2 ? Math.max(1, Math.round(card.interval / 2)) : 0;
    return {
      ...card,
      interval,
      reps: 0,
      lapses: card.lapses + 1,
      ease: Math.max(MIN_EASE, ease - 0.2),
      due: now + (interval === 0 ? LEARN_STEP : interval * DAY * fuzzFactor(card.id)),
    };
  }
  const nextEase = grade === 'easy' ? Math.min(MAX_EASE, ease + 0.15) : ease;
  const base = card.interval === 0 ? (grade === 'easy' ? 3 : 1) : card.interval * nextEase * (grade === 'easy' ? 1.3 : 1);
  const interval = Math.min(MAX_INTERVAL, Math.max(1, Math.round(base)));
  return {
    ...card,
    interval,
    reps: card.reps + 1,
    ease: nextEase,
    due: now + interval * DAY * fuzzFactor(card.id),
  };
}

export function dueCards(cards: SrsCard[], now: number): SrsCard[] {
  return cards.filter((c) => c.due <= now);
}

/**
 * Memory-model urgency: r = exp(-overdueTime / stability). Lower r = closer
 * to forgotten. Learning-step cards (interval 0) rank most urgent of all.
 */
export function retrievability(card: SrsCard, now: number): number {
  if (card.due > now) return 1;
  if (card.interval === 0) return 0;
  const stability = card.interval * DAY;
  return Math.exp(-(now - card.due) / stability);
}

/** due cards, weakest memory first — review what you're about to lose */
export function reviewQueue(cards: SrsCard[], now: number): SrsCard[] {
  return dueCards(cards, now).sort((a, b) => retrievability(a, now) - retrievability(b, now));
}

export function streakOf(cards: SrsCard[]): number {
  return cards.reduce((n, c) => n + c.reps, 0);
}

export interface RetentionStats {
  /** cards with at least one successful rep */
  learned: number;
  /** learned cards currently above the forgetting threshold (r ≥ 0.5) */
  retained: number;
  /** retained/learned, 0–1; null until something is learned */
  retentionRate: number | null;
  /** cards with 3+ lapses — need a different fix than repetition */
  leeches: number;
}

export function retentionStats(cards: SrsCard[], now: number): RetentionStats {
  const learnedCards = cards.filter((c) => c.reps > 0 || c.lapses > 0);
  const retained = learnedCards.filter((c) => retrievability(c, now) >= 0.5 && c.reps > 0).length;
  const learned = learnedCards.length;
  return {
    learned,
    retained,
    retentionRate: learned ? Math.round((retained / learned) * 100) / 100 : null,
    leeches: cards.filter((c) => c.lapses >= 3).length,
  };
}

/* ------------------------------------------------------------------ */
/* Band goal planner                                                    */
/* ------------------------------------------------------------------ */

export interface PlanWeek {
  week: number;
  focus: string;
  action: string;
}

const FOCUS_CYCLE: { focus: string; action: string }[] = [
  { focus: 'Fluency & pacing', action: '2 speaking reps/day · keep fillers under 2 per minute' },
  { focus: 'Lexical resource', action: '10 Word Bank cards/day · use 3 new words in reps' },
  { focus: 'Grammar under pressure', action: '1 rep focused on tense accuracy · log errors same day' },
  { focus: 'Pronunciation & rhythm', action: '10 min shadowing with listening scripts' },
  { focus: 'Listening precision', action: '1 listening set · study the transcript after checking' },
  { focus: 'Reading speed', action: '1 passage timed · review every Not Given mistake' },
  { focus: 'Writing structure', action: '1 Task report · apply the examiner\'s top fix next time' },
  { focus: 'Mock & review', action: 'full mock or writing Task 2 · review Insights on Sunday' },
];

export function buildPlan(current: number, target: number, weeks: number): PlanWeek[] {
  const gap = Math.max(0.5, target - current);
  const perWeek = gap / Math.max(1, weeks);
  const out: PlanWeek[] = [];
  for (let w = 1; w <= weeks; w++) {
    const slot = FOCUS_CYCLE[(w - 1) % FOCUS_CYCLE.length];
    out.push({
      week: w,
      focus: slot.focus,
      action: `${slot.action} · aim +${(perWeek).toFixed(1).replace(/\.0$/, '')} band by week ${w}`,
    });
  }
  return out;
}

export function planFeasible(current: number, target: number, weeks: number): { ok: boolean; note: string } {
  const gap = target - current;
  if (gap <= 0) return { ok: true, note: 'You are already at (or above) your target — switch to maintenance mode.' };
  const perMonth = (gap / Math.max(1, weeks)) * 4;
  if (perMonth > 1) {
    return { ok: false, note: `+${gap.toFixed(1)} in ${weeks} weeks is very aggressive (realistic pace is ~0.5-1 band per 2-3 months). Extend the timeline or lower the target.` };
  }
  return { ok: true, note: `Realistic: ~${perMonth.toFixed(1)} band/month with daily practice. Trust the cycle.` };
}
