import type { Session } from '@/types';
import { bandTrend, type BandTrend } from './trend';
import { retentionStats, type SrsCard } from '@/lib/scoring/srs';

/**
 * Weekly Report Card (FUTURE-OPTIONS #1) — the Sunday ritual.
 *
 * One pure fold over the learner's own week: minutes, sessions, best band,
 * trend verdict, vocab retention, and exactly ONE focus for next week.
 * Pure + deterministic → unit-tested; the page renders it and the existing
 * share-card canvas turns it into the brag artifact.
 */

export interface WeeklyReportCard {
  /** ISO date of the Monday this card covers */
  weekOf: string;
  sessions: number;
  minutes: number;
  activeDays: number;
  bestBand: number | null;
  trend: BandTrend;
  /** vocab retention 0–1, null when nothing studied */
  retention: number | null;
  /** exactly one focus sentence for next week — never a list */
  focus: string;
  /** honest flag: a card with < 2 sessions is a nudge, not a report */
  thin: boolean;
}

const DAY = 86_400_000;

export function mondayOf(now: Date): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = (d.getDay() + 6) % 7; // Mon=0
  d.setDate(d.getDate() - dow);
  return d;
}

export function buildWeeklyReportCard(sessions: Session[], cards: SrsCard[], now = new Date()): WeeklyReportCard {
  const start = mondayOf(now).getTime();
  const end = start + 7 * DAY;
  const week = sessions.filter((s) => {
    const t = Date.parse(s.startedAt);
    return s.status === 'completed' && t >= start && t < end;
  });
  const minutes = Math.round(week.reduce((a, s) => a + (s.spokenSec ?? 0) / 60, 0));
  const days = new Set(week.map((s) => new Date(s.startedAt).toDateString()));
  const bands = week.map((s) => s.band).filter((b) => typeof b === 'number' && b > 0);
  const trend = bandTrend(sessions); // trend uses full history — a week is too little
  const ret = retentionStats(cards, now.getTime());

  // one focus, priority-ordered: dip > plateau > leeches > consistency > keep going
  let focus: string;
  if (trend.verdict === 'dipping') focus = 'One easy, confident rep on day 1 — re-anchor before pushing difficulty again.';
  else if (trend.verdict === 'plateau') focus = 'Change the stimulus: harder prompts or an unfamiliar topic twice this week.';
  else if (ret.leeches > 0) focus = `Use your ${ret.leeches} stubborn word${ret.leeches === 1 ? '' : 's'} inside speaking reps — repetition alone has stopped working for them.`;
  else if (days.size < 4) focus = `You practised ${days.size} day${days.size === 1 ? '' : 's'} this week — daily beats double-length. Aim for 5 days.`;
  else focus = 'The routine is working. Same again, one notch harder.';

  return {
    weekOf: new Date(start).toISOString().slice(0, 10),
    sessions: week.length,
    minutes,
    activeDays: days.size,
    bestBand: bands.length ? Math.max(...bands) : null,
    trend,
    retention: ret.retentionRate,
    focus,
    thin: week.length < 2,
  };
}
