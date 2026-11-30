import type { Session } from '@/types';

/**
 * Band trend engine — honest statistics over the learner's own history.
 *
 * Least-squares slope over the last WINDOW completed sessions, with the two
 * honesty rules every "AI progress insight" feature skips:
 *  1. below MIN_N sessions we say "not enough data" instead of hallucinating
 *     a trend from noise;
 *  2. the verdict carries its own fit quality (R²) — a slope with R² 0.05 is
 *     reported as "noisy", never as a confident trend.
 *
 * Pure + synchronous; UI renders the verdict, never invents one.
 */

export const MIN_N = 5;
export const WINDOW = 12;

export type TrendVerdict = 'improving' | 'plateau' | 'dipping' | 'noisy' | 'insufficient';

export interface BandTrend {
  verdict: TrendVerdict;
  /** band points per session (slope), 3 dp — only meaningful when not insufficient */
  slopePerSession: number;
  /** fit quality 0–1 */
  r2: number;
  n: number;
  /** most recent measured band in the window */
  latestBand: number | null;
  /** one honest sentence for the UI */
  note: string;
}

/** least-squares fit over (index, band); pure */
export function fitSlope(values: number[]): { slope: number; r2: number } {
  const n = values.length;
  if (n < 2) return { slope: 0, r2: 0 };
  const xs = values.map((_, i) => i);
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = values.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (values[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (values[i] - my) ** 2;
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const r2 = sxx === 0 || syy === 0 ? 0 : (sxy * sxy) / (sxx * syy);
  return { slope, r2 };
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

export function bandTrend(sessions: Session[], window = WINDOW): BandTrend {
  // chronological bands from completed sessions with a real measurement
  const bands = sessions
    .filter((s) => s.status === 'completed' && typeof s.band === 'number' && s.band > 0)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .slice(-window)
    .map((s) => s.band);
  const n = bands.length;
  const latestBand = n ? bands[n - 1] : null;
  if (n < MIN_N) {
    return {
      verdict: 'insufficient', slopePerSession: 0, r2: 0, n, latestBand,
      note: n === 0 ? 'Complete a few sessions and the trend line starts here.' : `Trend needs ${MIN_N} measured sessions — ${MIN_N - n} to go.`,
    };
  }
  const { slope, r2 } = fitSlope(bands);
  const perSession = round3(slope);
  // thresholds: ±0.03 band/session ≈ ±0.3 band across a 10-session window
  if (r2 < 0.15 && Math.abs(perSession) >= 0.03) {
    return { verdict: 'noisy', slopePerSession: perSession, r2: round3(r2), n, latestBand,
      note: 'Scores are swinging too much to call a trend — consistency first, then speed.' };
  }
  if (perSession >= 0.03) {
    const perTen = Math.round(perSession * 10 * 10) / 10;
    return { verdict: 'improving', slopePerSession: perSession, r2: round3(r2), n, latestBand,
      note: `Climbing ≈ +${perTen} band per 10 sessions across your last ${n}. Keep the same routine.` };
  }
  if (perSession <= -0.03) {
    return { verdict: 'dipping', slopePerSession: perSession, r2: round3(r2), n, latestBand,
      note: `Last ${n} sessions drifted down. Usually fatigue or harder material — one easy rep re-anchors.` };
  }
  return { verdict: 'plateau', slopePerSession: perSession, r2: round3(r2), n, latestBand,
    note: `Flat across ${n} sessions. Plateaus break with NEW difficulty, not more repetition.` };
}
