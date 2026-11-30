import type { Session } from '@/types';
import { bandTrend, type BandTrend } from './trend';

/**
 * Flow-channel difficulty adapter.
 *
 * Learning science is unambiguous: progress is fastest when success sits
 * around 70–85% ("desirable difficulty"). Above that band the material is
 * comfort-zone revision; below it, frustration. This adapter looks at the
 * learner's recent overall scores (0–100) and recommends shifting difficulty
 * up, holding, or stepping down — with the evidence attached.
 *
 * It also consumes the trend engine: a confident PLATEAU overrides a
 * comfortable success rate, because flat-at-85% is exactly how plateaus look.
 */

export type DifficultyMove = 'harder' | 'hold' | 'easier';

export interface DifficultyAdvice {
  move: DifficultyMove;
  /** average overall score across the window (0–100), null when no data */
  successRate: number | null;
  n: number;
  why: string;
}

export const FLOW_HIGH = 85;
export const FLOW_LOW = 70;
export const DIFF_WINDOW = 6;
export const DIFF_MIN_N = 3;

export function difficultyAdvice(sessions: Session[], trend?: BandTrend): DifficultyAdvice {
  const recent = sessions
    .filter((s) => s.status === 'completed' && typeof s.overall === 'number' && s.overall > 0)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, DIFF_WINDOW);
  const n = recent.length;
  if (n < DIFF_MIN_N) {
    return { move: 'hold', successRate: null, n, why: 'Not enough recent sessions to tune difficulty — keep practising at this level.' };
  }
  const successRate = Math.round(recent.reduce((a, s) => a + s.overall, 0) / n);
  const t = trend ?? bandTrend(sessions);
  if (t.verdict === 'plateau' && successRate >= FLOW_LOW) {
    return { move: 'harder', successRate, n,
      why: `Scores are flat at ${successRate}% comfort — a plateau. Harder prompts (longer turns, unfamiliar topics) restart progress.` };
  }
  if (successRate > FLOW_HIGH) {
    return { move: 'harder', successRate, n,
      why: `Averaging ${successRate}% over ${n} sessions — above the 70–85% learning zone. This is revision, not growth.` };
  }
  if (successRate < FLOW_LOW) {
    return { move: 'easier', successRate, n,
      why: `Averaging ${successRate}% over ${n} sessions — below the learning zone. One level down rebuilds speed and confidence.` };
  }
  return { move: 'hold', successRate, n,
    why: `Averaging ${successRate}% — right in the 70–85% learning zone. This difficulty is working.` };
}
