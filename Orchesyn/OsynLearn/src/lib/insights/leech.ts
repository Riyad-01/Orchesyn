import { VOCAB, type VocabItem } from '@/lib/data/ielts-vocab';
import { gradeCard, type SrsCard } from '@/lib/scoring/srs';

/**
 * Leech Clinic (FUTURE-OPTIONS #2).
 *
 * A leech is a card with 3+ lapses: flashcard repetition has STOPPED working
 * for it. The clinic prescribes the treatment the literature actually
 * supports — productive use. The learner speaks a rep that must contain the
 * leech words; the transcript is the evidence. A verified use grades the
 * card 'good' (it earns its spacing back through production, which is a far
 * stronger memory than recognition).
 *
 * Pure functions; pages own storage.
 */

export const LEECH_THRESHOLD = 3;
export const CLINIC_DOSE = 3; // words per clinic rep — more is a memory test, not practice

export interface LeechWord {
  card: SrsCard;
  item: VocabItem;
}

/** leeches present in a deck, worst (most lapses) first, mapped to real words */
export function collectLeeches(cards: SrsCard[], vocab: VocabItem[] = VOCAB): LeechWord[] {
  return cards
    .filter((c) => c.lapses >= LEECH_THRESHOLD)
    .map((card) => ({ card, item: vocab.find((v) => v.id === card.id) }))
    .filter((l): l is LeechWord => Boolean(l.item))
    .sort((a, b) => b.card.lapses - a.card.lapses);
}

/** the next clinic dose — up to CLINIC_DOSE worst leeches */
export function clinicDose(cards: SrsCard[], vocab: VocabItem[] = VOCAB): LeechWord[] {
  return collectLeeches(cards, vocab).slice(0, CLINIC_DOSE);
}

/**
 * Did the transcript actually use the word? Word-boundary, case-insensitive,
 * and tolerant of simple inflections (plural s/es, -ed, -ing with stem ≥ 4).
 * Multi-word entries match when all their words appear in order.
 */
export function usedInTranscript(transcript: string, word: string): boolean {
  const t = ` ${transcript.toLowerCase().replace(/[^a-z' ]+/g, ' ')} `;
  const parts = word.toLowerCase().split(/\s+/);
  const stemOf = (w: string) => (w.length >= 5 ? w.replace(/(ing|ed|es|s)$/, '') : w);
  const hit = (w: string) => {
    if (t.includes(` ${w} `)) return true;
    const stem = stemOf(w);
    if (stem.length >= 4) {
      // real inflection endings only — "mandated" matches, "mandatelike" does not
      const re = new RegExp(` ${stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:e|es|s|ed|d|ing)? `);
      return re.test(t);
    }
    return false;
  };
  if (parts.length === 1) return hit(parts[0]);
  // phrase: every word present and in order
  let idx = 0;
  for (const w of parts) {
    const at = t.indexOf(` ${w}`, idx);
    if (at === -1) return hit(parts[parts.length - 1]) && parts.every((x) => t.includes(` ${x}`));
    idx = at + w.length;
  }
  return true;
}

export interface ClinicResult {
  used: LeechWord[];
  missed: LeechWord[];
  /** decks with used leeches graded 'good' — production heals the leech */
  nextCards: SrsCard[];
}

export function applyClinicResult(transcript: string, dose: LeechWord[], cards: SrsCard[], now = Date.now()): ClinicResult {
  const used: LeechWord[] = [];
  const missed: LeechWord[] = [];
  for (const l of dose) (usedInTranscript(transcript, l.item.word) ? used : missed).push(l);
  const usedIds = new Set(used.map((l) => l.card.id));
  const nextCards = cards.map((c) => (usedIds.has(c.id) ? gradeCard(c, 'good', now) : c));
  return { used, missed, nextCards };
}

/** the clinic prompt — built from the dose so the rep has one clear job */
export function clinicPrompt(dose: LeechWord[]): string {
  const words = dose.map((l) => `“${l.item.word}”`).join(', ');
  return `Speak for one minute about anything you did this week — but weave in these words naturally: ${words}. Using them in YOUR OWN story is what finally makes them stick.`;
}
