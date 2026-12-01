/**
 * Listening lab — pure core (FUTURE-OPTIONS #13).
 *
 * The receptive half of speaking practice: dictation (type what you hear)
 * and gap-fill (catch the missing words). Audio comes from speechSynthesis
 * reading the band-7 sampleAnswers every topic already ships — zero new
 * content cost, and the same vocabulary the learner is being nudged to use.
 *
 * Honesty rules:
 * - Dictation is scored by word-level edit distance (real WER), so both
 *   missing AND invented words cost — unlike shadowing, hearing is exact.
 * - Replays are unlimited but counted and shown; the learner sees the
 *   honest cost of each listen.
 * - Deterministic gaps: same sentence + same seed = same blanks, so a
 *   retry is a retry, not a reshuffle.
 */

import { splitSentences } from '@/lib/scoring/text';

/* ------------------------------ material ------------------------------ */

export interface ListenSentence {
  topicId: string;
  text: string;
}

const MIN_WORDS = 6;
const MAX_WORDS = 22;
export const ROUNDS_PER_RUN = 5;

/** sentences a human can reasonably hold in the ear — 6..22 words */
export function listenableSentences(topic: { id: string; sampleAnswer: string }): ListenSentence[] {
  return splitSentences(topic.sampleAnswer)
    .map((s) => s.trim())
    .filter((s) => {
      const n = normWords(s).length;
      return n >= MIN_WORDS && n <= MAX_WORDS;
    })
    .map((text) => ({ topicId: topic.id, text }));
}

function lcg(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** seeded sample of ROUNDS_PER_RUN sentences across the whole bank */
export function buildRun(all: ListenSentence[], seed: number): ListenSentence[] {
  const rnd = lcg(seed);
  const pool = [...all];
  const out: ListenSentence[] = [];
  while (out.length < Math.min(ROUNDS_PER_RUN, all.length) && pool.length > 0) {
    out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  }
  return out;
}

/* ----------------------------- dictation ----------------------------- */

export function normWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

export interface DictationScore {
  /** 1 - WER, clamped to 0..1, two decimals */
  accuracy: number;
  /** target words the attempt never produced */
  missed: string[];
  /** attempt words that aren't in the target (hallucinated/misheard) */
  extra: string[];
}

/** word-level Levenshtein — the honest dictation metric */
export function scoreDictation(target: string, attempt: string): DictationScore {
  const t = normWords(target);
  const a = normWords(attempt);
  const dp: number[][] = Array.from({ length: t.length + 1 }, () => new Array<number>(a.length + 1).fill(0));
  for (let i = 0; i <= t.length; i++) dp[i][0] = i;
  for (let j = 0; j <= a.length; j++) dp[0][j] = j;
  for (let i = 1; i <= t.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (t[i - 1] === a[j - 1] ? 0 : 1));
    }
  }
  const wer = t.length === 0 ? (a.length > 0 ? 1 : 0) : dp[t.length][a.length] / t.length;
  const accuracy = Math.round(Math.max(0, 1 - wer) * 100) / 100;

  // word-set diffs for feedback (multiset)
  const bag = new Map<string, number>();
  for (const w of a) bag.set(w, (bag.get(w) ?? 0) + 1);
  const missed: string[] = [];
  for (const w of t) {
    const n = bag.get(w) ?? 0;
    if (n > 0) bag.set(w, n - 1);
    else missed.push(w);
  }
  const extra = [...bag.entries()].flatMap(([w, n]) => Array<string>(n).fill(w));
  return { accuracy, missed, extra };
}

/* ------------------------------ gap-fill ------------------------------ */

export interface GapRound {
  /** tokens in display order; gap tokens have `gap: true` */
  tokens: { word: string; gap: boolean }[];
  answers: string[]; // the gapped words, in order
}

export const GAPS_PER_SENTENCE = 3;
const GAP_MIN_LEN = 4;

/** deterministic: same sentence + seed = same gaps. Content-ish words only. */
export function buildGaps(sentence: string, seed: number): GapRound {
  const words = sentence.split(/\s+/).filter(Boolean);
  const candidates = words
    .map((w, i) => ({ i, clean: normWords(w)[0] ?? '' }))
    .filter(({ clean }) => clean.length >= GAP_MIN_LEN);
  const rnd = lcg(seed);
  const chosen = new Set<number>();
  const pool = [...candidates];
  while (chosen.size < Math.min(GAPS_PER_SENTENCE, candidates.length) && pool.length > 0) {
    const pick = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
    chosen.add(pick.i);
  }
  const tokens = words.map((word, i) => ({ word, gap: chosen.has(i) }));
  return { tokens, answers: tokens.filter((t) => t.gap).map((t) => normWords(t.word)[0] ?? '') };
}

/** forgiving on case/punctuation/apostrophes, strict on the word itself */
export function checkGap(expected: string, typed: string): boolean {
  const e = normWords(expected)[0] ?? '';
  const t = normWords(typed)[0] ?? '';
  return e.length > 0 && e === t;
}

/* ------------------------------- state ------------------------------- */

export const LISTEN_KEY = 'osyn:listen';

export interface ListenState {
  version: 1;
  /** lifetime per-mode records */
  modes: Record<'dictation' | 'gaps', { runs: number; best: number }>;
}

export function emptyListenState(): ListenState {
  return { version: 1, modes: { dictation: { runs: 0, best: 0 }, gaps: { runs: 0, best: 0 } } };
}

export function parseListenState(raw: string | null): ListenState {
  if (!raw) return emptyListenState();
  try {
    const o = JSON.parse(raw) as ListenState;
    if (!o || o.version !== 1 || typeof o.modes !== 'object' || o.modes === null) return emptyListenState();
    const out = emptyListenState();
    for (const m of ['dictation', 'gaps'] as const) {
      const v = o.modes[m];
      if (v && Number.isFinite(v.runs) && Number.isFinite(v.best) && v.runs >= 0 && v.best >= 0 && v.best <= 1) {
        out.modes[m] = { runs: Math.floor(v.runs), best: v.best };
      }
    }
    return out;
  } catch {
    return emptyListenState();
  }
}

export function recordListenRun(state: ListenState, mode: 'dictation' | 'gaps', avg: number): ListenState {
  const prev = state.modes[mode];
  return {
    version: 1,
    modes: { ...state.modes, [mode]: { runs: prev.runs + 1, best: Math.max(prev.best, Math.round(avg * 100) / 100) } },
  };
}
