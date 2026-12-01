/**
 * Shadowing studio — pure core (FUTURE-OPTIONS #11).
 *
 * Shadowing (Kadota's echo method): hear a model sentence, immediately say it
 * back, compare. It trains prosody, pace and chunking — the muscles regular
 * Q&A practice never isolates. Model content already exists: every topic
 * ships a ~band-7 sampleAnswer, so this feature costs zero new content.
 *
 * Honesty rules:
 * - Coverage is verbatim-over-target: extra words the learner adds never
 *   hurt, missing target words always show. No similarity hand-waving.
 * - A sentence with no usable transcript scores null (shown as "not heard"),
 *   never zero — mic failure is not a skill failure.
 * - Best scores only ever go up; a bad day cannot erase a good one.
 */

import { splitSentences } from '@/lib/scoring/text';

/* ------------------------------ passages ------------------------------ */

export interface ShadowPassage {
  topicId: string;
  title: string;
  difficulty: 1 | 2 | 3;
  sentences: string[];
}

/** sentences shorter than this (in words) get merged forward — one-word
 *  fragments make meaningless shadow rounds */
const MIN_SENTENCE_WORDS = 4;
export const MAX_SENTENCES_PER_RUN = 8;

export function buildPassage(topic: { id: string; title: string; difficulty: 1 | 2 | 3; sampleAnswer: string }): ShadowPassage | null {
  const raw = splitSentences(topic.sampleAnswer).map((s) => s.trim()).filter(Boolean);
  const merged: string[] = [];
  for (const s of raw) {
    const prev = merged[merged.length - 1];
    if (prev !== undefined && (wordsOf(prev).length < MIN_SENTENCE_WORDS || wordsOf(s).length < MIN_SENTENCE_WORDS)) {
      merged[merged.length - 1] = `${prev} ${s}`;
    } else {
      merged.push(s);
    }
  }
  const sentences = merged.slice(0, MAX_SENTENCES_PER_RUN);
  if (sentences.length === 0) return null;
  return { topicId: topic.id, title: topic.title, difficulty: topic.difficulty, sentences };
}

/* ------------------------------ coverage ------------------------------ */

export function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0);
}

export interface Coverage {
  /** 0..1 share of target words the learner actually said */
  ratio: number;
  hit: string[];
  missed: string[];
}

/**
 * Verbatim coverage: how many target words appeared in the attempt
 * (multiset — saying "the" once doesn't cover three "the"s).
 * Insertions and fillers are free; this is shadowing, not dictation.
 */
export function coverage(target: string, attempt: string): Coverage {
  const want = wordsOf(target);
  const have = new Map<string, number>();
  for (const w of wordsOf(attempt)) have.set(w, (have.get(w) ?? 0) + 1);
  const hit: string[] = [];
  const missed: string[] = [];
  for (const w of want) {
    const n = have.get(w) ?? 0;
    if (n > 0) {
      have.set(w, n - 1);
      hit.push(w);
    } else {
      missed.push(w);
    }
  }
  const ratio = want.length === 0 ? 0 : Math.round((hit.length / want.length) * 100) / 100;
  return { ratio, hit, missed };
}

export type ShadowGrade = 'nailed' | 'close' | 'again';

export function gradeOf(ratio: number): ShadowGrade {
  if (ratio >= 0.85) return 'nailed';
  if (ratio >= 0.6) return 'close';
  return 'again';
}

export function gradeLine(g: ShadowGrade): string {
  if (g === 'nailed') return 'Nailed it — that rhythm is yours now.';
  if (g === 'close') return 'Close — the missed words below are where the mouth stumbled.';
  return 'Worth another echo — listen once more, then chase the rhythm, not the words.';
}

/** average over sentences that produced a transcript; null when none did */
export function runAverage(ratios: (number | null)[]): number | null {
  const real = ratios.filter((r): r is number => r !== null);
  if (real.length === 0) return null;
  return Math.round((real.reduce((a, b) => a + b, 0) / real.length) * 100) / 100;
}

/* ------------------------------- state ------------------------------- */

export const SHADOW_KEY = 'osyn:shadow';

export interface ShadowState {
  version: 1;
  /** per-passage lifetime record */
  passages: Record<string, { best: number; runs: number }>;
}

export function emptyShadowState(): ShadowState {
  return { version: 1, passages: {} };
}

export function parseShadowState(raw: string | null): ShadowState {
  if (!raw) return emptyShadowState();
  try {
    const o = JSON.parse(raw) as ShadowState;
    if (!o || o.version !== 1 || typeof o.passages !== 'object' || o.passages === null) return emptyShadowState();
    const passages: ShadowState['passages'] = {};
    for (const [k, v] of Object.entries(o.passages)) {
      if (v && Number.isFinite(v.best) && Number.isFinite(v.runs) && v.best >= 0 && v.best <= 1 && v.runs >= 1) {
        passages[k] = { best: v.best, runs: Math.floor(v.runs) };
      }
    }
    return { version: 1, passages };
  } catch {
    return emptyShadowState();
  }
}

/** best only ever rises; a null run (no transcript at all) records nothing */
export function recordRun(state: ShadowState, topicId: string, avg: number | null): ShadowState {
  if (avg === null) return state;
  const prev = state.passages[topicId];
  return {
    version: 1,
    passages: {
      ...state.passages,
      [topicId]: { best: Math.max(prev?.best ?? 0, avg), runs: (prev?.runs ?? 0) + 1 },
    },
  };
}
