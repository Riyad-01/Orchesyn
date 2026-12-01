/**
 * Weekly digest — pure core (FUTURE-OPTIONS #14).
 *
 * One honest week-in-review: how much you spoke, how the band moved, what
 * the ears and mouth earned. Rendered into the existing share-card pipeline
 * so it travels as an image.
 *
 * Honesty rules:
 * - Band trend needs ≥3 sessions in BOTH weeks, else "not enough data to
 *   call a trend" — two lucky Tuesdays are not a trajectory.
 * - Averages over zero sessions are null, never zero.
 * - The headline never invents momentum; every branch is earned by data.
 */

export interface SessionLite {
  /** ISO datetime the session started */
  startedAt: string;
  /** seconds actually spoken */
  spokenSec: number;
  /** IELTS-style band for the session */
  band: number;
}

export const TREND_MIN_SESSIONS = 3;

export function dayOf(iso: string): string {
  return iso.slice(0, 10);
}

/** rolling 7-day window ending today: [today-6 … today] as day keys */
export function weekDays(nowISO: string, offsetWeeks = 0): string[] {
  const now = new Date(nowISO);
  const days: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - i - offsetWeeks * 7);
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

export interface WeekStats {
  days: string[];
  sessions: number;
  activeDays: number;
  minutes: number;
  /** null when the week had no sessions */
  avgBand: number | null;
}

export function weekStats(sessions: SessionLite[], nowISO: string, offsetWeeks = 0): WeekStats {
  const days = weekDays(nowISO, offsetWeeks);
  const set = new Set(days);
  const inWeek = sessions.filter((s) => set.has(dayOf(s.startedAt)));
  const minutes = Math.round(inWeek.reduce((a, s) => a + s.spokenSec, 0) / 60);
  const banded = inWeek.filter((s) => s.band > 0);
  const avgBand = banded.length === 0 ? null : Math.round((banded.reduce((a, s) => a + s.band, 0) / banded.length) * 10) / 10;
  return {
    days,
    sessions: inWeek.length,
    activeDays: new Set(inWeek.map((s) => dayOf(s.startedAt))).size,
    minutes,
    avgBand,
  };
}

export interface Digest {
  week: WeekStats;
  prev: WeekStats;
  /** this-week avg − last-week avg; null unless both weeks have ≥3 sessions */
  bandDelta: number | null;
  trendLine: string;
  headline: string;
}

export function buildDigest(sessions: SessionLite[], nowISO: string): Digest {
  const week = weekStats(sessions, nowISO, 0);
  const prev = weekStats(sessions, nowISO, 1);

  let bandDelta: number | null = null;
  let trendLine: string;
  if (week.sessions >= TREND_MIN_SESSIONS && prev.sessions >= TREND_MIN_SESSIONS && week.avgBand !== null && prev.avgBand !== null) {
    bandDelta = Math.round((week.avgBand - prev.avgBand) * 10) / 10;
    trendLine =
      bandDelta > 0
        ? `Up ${bandDelta.toFixed(1)} bands on last week — the work is landing.`
        : bandDelta < 0
          ? `Down ${Math.abs(bandDelta).toFixed(1)} on last week. Normal. Bands wobble; habits win.`
          : 'Dead level with last week — consistency is its own trophy.';
  } else {
    trendLine = `Not enough data to call a trend (needs ${TREND_MIN_SESSIONS}+ sessions in both weeks).`;
  }

  return { week, prev, bandDelta, trendLine, headline: headlineFor(week, bandDelta) };
}

export function headlineFor(week: WeekStats, bandDelta: number | null): string {
  if (week.sessions === 0) return 'A quiet week — the mic missed you.';
  if (bandDelta !== null && bandDelta >= 0.5) return `Band ${week.avgBand?.toFixed(1)} avg — up ${bandDelta.toFixed(1)} in a week`;
  if (week.activeDays >= 6) return `${week.activeDays}/7 days — a nearly perfect week`;
  if (week.minutes >= 60) return `${week.minutes} minutes spoken this week`;
  if (week.avgBand !== null) return `Band ${week.avgBand.toFixed(1)} average across ${week.sessions} session${week.sessions > 1 ? 's' : ''}`;
  return `${week.sessions} session${week.sessions > 1 ? 's' : ''} this week`;
}

/** bars for the share card, all honestly 0..100 with the scale named */
export function digestDims(week: WeekStats, extras: { listenBest: number | null; shadowBest: number | null }): { label: string; value: number }[] {
  const dims: { label: string; value: number }[] = [
    { label: 'Active days (of 7)', value: Math.round((week.activeDays / 7) * 100) },
    { label: 'Speaking minutes (of 60)', value: Math.min(100, Math.round((week.minutes / 60) * 100)) },
  ];
  if (extras.listenBest !== null) dims.push({ label: 'Listening best', value: Math.round(extras.listenBest * 100) });
  if (extras.shadowBest !== null) dims.push({ label: 'Shadowing best', value: Math.round(extras.shadowBest * 100) });
  return dims;
}
