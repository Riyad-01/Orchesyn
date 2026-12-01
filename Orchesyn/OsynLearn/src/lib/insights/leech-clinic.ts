import type { SrsCard } from '@/lib/scoring/srs';

/**
 * Leech Clinic (FUTURE-OPTIONS #2) — escape from flashcard hell.
 *
 * A "leech" is a card with 3+ lapses: repetition has stopped working for it.
 * The clinic prescribes the treatment the literature actually supports —
 * ACTIVE USE: speak a 60-second answer that must contain the stubborn words.
 * Production (retrieval + generation) builds the memory trace that passive
 * recognition cannot.
 *
 * Pure functions; the study page renders the clinic, /impromptu runs the rep.
 */

export const LEECH_THRESHOLD = 3;
export const CLINIC_BATCH = 3; // more than 3 forced words per rep is a tongue-twister

export interface LeechWord {
  id: string;
  word: string;
  def: string;
  lapses: number;
}

export interface ClinicPrescription {
  words: LeechWord[];
  /** the speaking task, ready to display */
  prompt: string;
  /** deep-link that seeds the rep */
  href: string;
}

export function collectLeeches(
  cards: SrsCard[],
  vocab: { id: string; word: string; def: string }[],
): LeechWord[] {
  const byId = new Map(vocab.map((v) => [v.id, v]));
  return cards
    .filter((c) => c.lapses >= LEECH_THRESHOLD)
    .map((c) => {
      const v = byId.get(c.id);
      return v ? { id: c.id, word: v.word, def: v.def, lapses: c.lapses } : null;
    })
    .filter((x): x is LeechWord => x !== null)
    .sort((a, b) => b.lapses - a.lapses); // most stubborn first
}

const CLINIC_FRAMES = [
  'Describe a problem you solved recently',
  'Talk about a place that matters to you',
  'Explain a change you want to make this year',
  'Describe something you learned the hard way',
];

/** deterministic frame choice — same leeches, same prompt (testable, no RNG) */
export function prescribe(leeches: LeechWord[], now = Date.now()): ClinicPrescription | null {
  if (leeches.length === 0) return null;
  const batch = leeches.slice(0, CLINIC_BATCH);
  const frame = CLINIC_FRAMES[batch.reduce((a, w) => a + w.word.length, 0) % CLINIC_FRAMES.length];
  const wordList = batch.map((w) => w.word);
  const prompt = `${frame} — and work in: ${wordList.join(', ')}. 60 seconds. Using a word correctly once in real speech beats ten flashcard reps.`;
  return {
    words: batch,
    prompt,
    href: `/impromptu?clinic=${encodeURIComponent(wordList.join(','))}&t=${Math.floor(now / 86_400_000)}`,
  };
}
