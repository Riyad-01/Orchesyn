import { describe, it, expect } from 'vitest';
import { collectLeeches, clinicDose, usedInTranscript, applyClinicResult, clinicPrompt, LEECH_THRESHOLD, CLINIC_DOSE } from './leech';
import type { SrsCard } from '@/lib/scoring/srs';
import type { VocabItem } from '@/lib/data/ielts-vocab';

const vocab: VocabItem[] = [
  { id: 'w1', word: 'oscillation', pos: 'n', band: '8', def: 'd', example: 'e' },
  { id: 'w2', word: 'mandate', pos: 'v', band: '7', def: 'd', example: 'e' },
  { id: 'w3', word: 'bureaucratic inertia', pos: 'n', band: '8', def: 'd', example: 'e' },
  { id: 'w4', word: 'flutter', pos: 'n', band: '8', def: 'd', example: 'e' },
];
const card = (id: string, lapses: number): SrsCard => ({ id, due: 0, interval: 0, reps: 0, lapses });

describe('leech collection', () => {
  it(`only cards with ${LEECH_THRESHOLD}+ lapses are leeches, worst first`, () => {
    const l = collectLeeches([card('w1', 2), card('w2', 5), card('w4', 3)], vocab);
    expect(l.map((x) => x.item.word)).toEqual(['mandate', 'flutter']);
  });

  it('cards without a vocab entry are skipped, never crash', () => {
    expect(collectLeeches([card('ghost', 9)], vocab)).toEqual([]);
  });

  it(`dose caps at ${CLINIC_DOSE}`, () => {
    const many = ['w1', 'w2', 'w3', 'w4'].map((id) => card(id, 4));
    expect(clinicDose(many, vocab)).toHaveLength(CLINIC_DOSE);
  });
});

describe('transcript verification', () => {
  it('matches word-boundary, case-insensitive', () => {
    expect(usedInTranscript('The Oscillation was visible.', 'oscillation')).toBe(true);
    expect(usedInTranscript('I wore a mandatelike coat', 'mandate')).toBe(false);
  });

  it('tolerates simple inflections', () => {
    expect(usedInTranscript('the oscillations grew', 'oscillation')).toBe(true);
    expect(usedInTranscript('they mandated inspections', 'mandate')).toBe(true);
  });

  it('phrases need all words', () => {
    expect(usedInTranscript('pure bureaucratic inertia stopped it', 'bureaucratic inertia')).toBe(true);
    expect(usedInTranscript('the inertia was huge', 'bureaucratic inertia')).toBe(false);
  });

  it('never matches the empty transcript', () => {
    expect(usedInTranscript('', 'flutter')).toBe(false);
  });
});

describe('clinic result', () => {
  it('used leeches are graded good (healed), missed ones untouched', () => {
    const cards = [card('w1', 4), card('w2', 3)];
    const dose = clinicDose(cards, vocab);
    const r = applyClinicResult('I felt the oscillation in my week', dose, cards, 1000);
    expect(r.used.map((l) => l.item.word)).toEqual(['oscillation']);
    expect(r.missed.map((l) => l.item.word)).toEqual(['mandate']);
    const healed = r.nextCards.find((c) => c.id === 'w1')!;
    expect(healed.reps).toBe(1); // graded good
    const untouched = r.nextCards.find((c) => c.id === 'w2')!;
    expect(untouched.reps).toBe(0);
  });

  it('prompt names every dose word', () => {
    const p = clinicPrompt(clinicDose([card('w1', 4), card('w3', 5)], vocab));
    expect(p).toContain('oscillation');
    expect(p).toContain('bureaucratic inertia');
  });
});
