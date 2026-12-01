/**
 * Sound Lab pure core — HVPT-style identification training.
 *
 * Research recipe (docs/RESEARCH-BANDUP.md): identification tasks on real
 * words with immediate feedback; VARIABILITY in the stimulus (different
 * carrier sentences, alternating voices, slight rate changes) is what makes
 * the learning generalise; perception gains transfer to production.
 *
 * Deterministic and browser-free: the page supplies randomness as a seed and
 * does the actual speaking; this module decides what to play and tracks
 * mastery per pair.
 */

import type { MinimalPair } from '@/lib/data/minimal-pairs';

/* ------------------------------------------------------------------ */
/* Drill plan                                                          */
/* ------------------------------------------------------------------ */

export interface DrillRound {
  pair: MinimalPair;
  /** which member of the pair the voice will say */
  play: 'a' | 'b';
  /** speak the bare word or the carrier sentence — variability by design */
  carrier: 'word' | 'sentence';
  /** alternate voices between rounds (multi-talker effect) */
  voice: 'female' | 'male';
  /** small rate jitter, again for variability */
  rate: number;
}

export const ROUNDS_PER_DRILL = 6;

function lcg(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/**
 * Build one drill for a family: ROUNDS_PER_DRILL rounds over its pairs with
 * guaranteed coverage of both pair members and shuffled order.
 */
export function buildDrill(pairs: MinimalPair[], familyId: string, seed: number): DrillRound[] {
  const familyPairs = pairs.filter((p) => p.family === familyId);
  if (familyPairs.length === 0) return [];
  const rnd = lcg(seed);
  const rounds: DrillRound[] = [];
  for (let i = 0; i < ROUNDS_PER_DRILL; i++) {
    const pair = familyPairs[i % familyPairs.length];
    rounds.push({
      pair,
      // first two rounds fix one direction each so both members always appear
      play: i === 0 ? 'a' : i === 1 ? 'b' : rnd() < 0.5 ? 'a' : 'b',
      carrier: rnd() < 0.45 ? 'word' : 'sentence',
      voice: i % 2 === 0 ? 'female' : 'male',
      rate: 0.9 + Math.round(rnd() * 2) * 0.08, // 0.9 | 0.98 | 1.06
    });
  }
  // shuffle round order (keeps the a/b coverage, varies the sequence)
  for (let i = rounds.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [rounds[i], rounds[j]] = [rounds[j], rounds[i]];
  }
  return rounds;
}

/** What the voice should actually say for a round. */
export function stimulusText(r: DrillRound): string {
  const word = r.play === 'a' ? r.pair.a : r.pair.b;
  if (r.carrier === 'word') return word;
  return r.play === 'a' ? r.pair.sentA : r.pair.sentB;
}

/* ------------------------------------------------------------------ */
/* Mastery model                                                       */
/* ------------------------------------------------------------------ */

export interface SoundLabState {
  version: 1;
  /** per-pair identification record */
  answers: Record<string, { n: number; c: number }>;
}

export const SOUND_LAB_KEY = 'osyn:sound-lab';
export const MASTERY_MIN_ATTEMPTS = 10;
export const MASTERY_MIN_ACCURACY = 0.8;

export function emptyState(): SoundLabState {
  return { version: 1, answers: {} };
}

export function parseState(raw: string | null): SoundLabState {
  if (!raw) return emptyState();
  try {
    const o = JSON.parse(raw) as SoundLabState;
    if (!o || o.version !== 1 || typeof o.answers !== 'object' || o.answers === null) return emptyState();
    const answers: SoundLabState['answers'] = {};
    for (const [k, v] of Object.entries(o.answers)) {
      if (v && Number.isFinite(v.n) && Number.isFinite(v.c) && v.n >= 0 && v.c >= 0 && v.c <= v.n) {
        answers[k] = { n: v.n, c: v.c };
      }
    }
    return { version: 1, answers };
  } catch {
    return emptyState();
  }
}

export function recordAnswer(state: SoundLabState, pairId: string, correct: boolean): SoundLabState {
  const prev = state.answers[pairId] ?? { n: 0, c: 0 };
  return {
    version: 1,
    answers: { ...state.answers, [pairId]: { n: prev.n + 1, c: prev.c + (correct ? 1 : 0) } },
  };
}

export interface FamilyProgress {
  attempts: number;
  correct: number;
  /** 0..1, or null before any attempt */
  accuracy: number | null;
  mastered: boolean;
}

export function familyProgress(state: SoundLabState, familyId: string, pairs: MinimalPair[]): FamilyProgress {
  const ids = pairs.filter((p) => p.family === familyId).map((p) => p.id);
  let attempts = 0;
  let correct = 0;
  for (const id of ids) {
    const a = state.answers[id];
    if (a) {
      attempts += a.n;
      correct += a.c;
    }
  }
  const accuracy = attempts > 0 ? correct / attempts : null;
  return {
    attempts,
    correct,
    accuracy,
    mastered: attempts >= MASTERY_MIN_ATTEMPTS && (accuracy ?? 0) >= MASTERY_MIN_ACCURACY,
  };
}

/** Which family needs work most — drives the "train next" suggestion. */
export function weakestFamily(state: SoundLabState, familyIds: string[], pairs: MinimalPair[]): string {
  let worst = familyIds[0];
  let worstScore = Infinity;
  for (const f of familyIds) {
    const p = familyProgress(state, f, pairs);
    // untouched families sort first (score 0.5 baseline), then by accuracy
    const score = p.accuracy === null ? 0.5 : p.mastered ? 2 + p.accuracy : p.accuracy;
    if (score < worstScore) {
      worstScore = score;
      worst = f;
    }
  }
  return worst;
}

/* ------------------------------------------------------------------ */
/* Production check (transcript-based, honest about its limits)        */
/* ------------------------------------------------------------------ */

/**
 * After the listening rounds the learner SAYS the words; we check the
 * transcript for the target words. A transcript match is evidence the
 * contrast landed; a miss is shown as "not detected", never as "wrong" —
 * ASR itself is imperfect and we say so in the UI.
 */
export function productionCheck(transcript: string, pairs: MinimalPair[], familyId: string): { word: string; found: boolean }[] {
  const words = new Set<string>();
  for (const p of pairs.filter((x) => x.family === familyId).slice(0, 3)) {
    words.add(p.a);
    words.add(p.b);
  }
  const t = ` ${transcript.toLowerCase().replace(/[^a-z' ]+/g, ' ')} `;
  return [...words].map((w) => ({ word: w, found: t.includes(` ${w.toLowerCase()} `) }));
}
