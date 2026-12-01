/**
 * Pronunciation passport — pure core (FUTURE-OPTIONS #12).
 *
 * One map that answers "what should my mouth practise today?" by fusing two
 * evidence streams that already exist on-device:
 *   1. Sound Lab discrimination attempts (perception) — per pair-family
 *   2. pronunciationFlags from real speaking reports (production) — per word
 *
 * Honesty rules:
 * - Perception and production are reported separately; a family is only
 *   "stamped" when the Sound Lab mastery gate is met (≥10 attempts, ≥80%).
 * - Words that don't map to a known contrast family still show up in the
 *   personal hit list — the passport never silently drops evidence.
 * - With no data at all, the recommendation says so instead of inventing
 *   a weakness.
 */

import type { MinimalPair, PairFamily } from '@/lib/data/minimal-pairs';
import {
  familyProgress,
  MASTERY_MIN_ATTEMPTS,
  type SoundLabState,
} from '@/lib/lab/sound-pure';

export interface FlaggedWord {
  word: string;
  /** 0..100, lower = worse */
  score: number;
}

export interface PassportFamily {
  id: string;
  label: string;
  contrast: string;
  tipId: string;
  /** perception (Sound Lab) */
  attempts: number;
  accuracy: number | null; // null until any attempt exists
  mastered: boolean;
  /** production: words flagged in real speech that belong to this contrast */
  flaggedWords: string[];
}

export interface HitWord {
  word: string;
  times: number;
  worstScore: number;
  familyId: string | null;
}

export interface Passport {
  families: PassportFamily[];
  stamps: number; // mastered families
  totalFamilies: number;
  hitList: HitWord[];
  focus: { familyId: string | null; reason: string };
}

/** strip to a comparable token: lowercase, letters/apostrophes only */
function norm(w: string): string {
  return w.toLowerCase().replace(/[^a-z']/g, '');
}

/** map a spoken word to the contrast family it exercises, if any */
export function wordToFamily(word: string, pairs: MinimalPair[]): string | null {
  const w = norm(word);
  if (!w) return null;
  for (const p of pairs) {
    if (norm(p.a) === w || norm(p.b) === w) return p.family;
  }
  return null;
}

/** aggregate raw report flags into a deduplicated, worst-first hit list */
export function buildHitList(flags: FlaggedWord[], pairs: MinimalPair[], limit = 12): HitWord[] {
  const byWord = new Map<string, HitWord>();
  for (const f of flags) {
    const w = norm(f.word);
    if (!w || w.length < 2) continue;
    const cur = byWord.get(w);
    if (cur) {
      cur.times += 1;
      cur.worstScore = Math.min(cur.worstScore, f.score);
    } else {
      byWord.set(w, { word: w, times: 1, worstScore: f.score, familyId: wordToFamily(w, pairs) });
    }
  }
  return [...byWord.values()]
    .sort((a, b) => b.times - a.times || a.worstScore - b.worstScore || a.word.localeCompare(b.word))
    .slice(0, limit);
}

export function buildPassport(
  state: SoundLabState,
  flags: FlaggedWord[],
  families: PairFamily[],
  pairs: MinimalPair[],
): Passport {
  const hitList = buildHitList(flags, pairs);
  const flaggedByFamily = new Map<string, Set<string>>();
  for (const h of hitList) {
    if (!h.familyId) continue;
    if (!flaggedByFamily.has(h.familyId)) flaggedByFamily.set(h.familyId, new Set());
    flaggedByFamily.get(h.familyId)!.add(h.word);
  }

  const out: PassportFamily[] = families.map((f) => {
    const prog = familyProgress(state, f.id, pairs);
    return {
      id: f.id,
      label: f.label,
      contrast: f.contrast,
      tipId: f.tipId,
      attempts: prog.attempts,
      accuracy: prog.attempts > 0 ? Math.round((prog.correct / prog.attempts) * 100) / 100 : null,
      mastered: prog.mastered,
      flaggedWords: [...(flaggedByFamily.get(f.id) ?? [])].sort(),
    };
  });

  return {
    families: out,
    stamps: out.filter((f) => f.mastered).length,
    totalFamilies: out.length,
    hitList,
    focus: pickFocus(out),
  };
}

/**
 * One honest recommendation.
 * Priority: (1) family flagged in real speech AND not mastered — production
 * evidence beats everything; (2) started-but-weak family (worst accuracy,
 * min 4 attempts so one unlucky tap doesn't condemn it); (3) untouched
 * family; (4) everything mastered → say so.
 */
export function pickFocus(families: PassportFamily[]): { familyId: string | null; reason: string } {
  const flagged = families
    .filter((f) => !f.mastered && f.flaggedWords.length > 0)
    .sort((a, b) => b.flaggedWords.length - a.flaggedWords.length);
  if (flagged[0]) {
    return {
      familyId: flagged[0].id,
      reason: `Real speech evidence: ${flagged[0].flaggedWords.slice(0, 3).join(', ')} got flagged in your reports.`,
    };
  }

  const weak = families
    .filter((f) => !f.mastered && f.attempts >= 4 && f.accuracy !== null)
    .sort((a, b) => (a.accuracy ?? 1) - (b.accuracy ?? 1));
  if (weak[0]) {
    return {
      familyId: weak[0].id,
      reason: `Your weakest trained contrast so far (${Math.round((weak[0].accuracy ?? 0) * 100)}% in the Sound Lab).`,
    };
  }

  const untouched = families.find((f) => f.attempts === 0 && !f.mastered);
  if (untouched) {
    const anyData = families.some((f) => f.attempts > 0);
    return {
      familyId: untouched.id,
      reason: anyData
        ? 'Unexplored territory — no attempts on this contrast yet.'
        : 'No data yet — this is a starting point, not a diagnosis. Speak or train and the passport fills in.',
    };
  }

  const nearlyThere = families.filter((f) => !f.mastered).sort((a, b) => (a.accuracy ?? 1) - (b.accuracy ?? 1));
  if (nearlyThere[0]) {
    const f = nearlyThere[0];
    const need = Math.max(0, MASTERY_MIN_ATTEMPTS - f.attempts);
    return {
      familyId: f.id,
      reason: need > 0 ? `${need} more attempts to qualify for the mastery stamp.` : 'Accuracy just under the stamp line — one good drill does it.',
    };
  }

  return { familyId: null, reason: 'Every contrast is stamped. Your ears are weapons-grade — keep them sharp with real speaking.' };
}
