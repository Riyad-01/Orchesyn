import { describe, it, expect, afterEach } from 'vitest';
import { collectLeeches, prescribe, LEECH_THRESHOLD, CLINIC_BATCH } from './leech-clinic';
import { parsePhrasePacks, getPhrasePacks, resetPhrasePacksForTests, FALLBACK_PACKS } from '@/lib/config/phrases';
import type { SrsCard } from '@/lib/scoring/srs';

const card = (id: string, lapses: number): SrsCard => ({ id, due: 0, interval: 0, reps: 0, lapses });
const VOCAB = [
  { id: 'w1', word: 'meticulous', def: 'very careful' },
  { id: 'w2', word: 'ubiquitous', def: 'everywhere' },
  { id: 'w3', word: 'tenacious', def: 'persistent' },
  { id: 'w4', word: 'arduous', def: 'hard' },
];

describe('leech clinic', () => {
  it('collects only cards at/over the threshold, most stubborn first', () => {
    const leeches = collectLeeches([card('w1', 3), card('w2', 5), card('w3', 2)], VOCAB);
    expect(leeches.map((l) => l.id)).toEqual(['w2', 'w1']);
    expect(leeches[0].lapses).toBe(5);
  });

  it('cards without a vocab entry are dropped, never crash', () => {
    const leeches = collectLeeches([card('ghost', 9), card('w1', LEECH_THRESHOLD)], VOCAB);
    expect(leeches.map((l) => l.id)).toEqual(['w1']);
  });

  it('prescription batches at most CLINIC_BATCH words and embeds them in the prompt', () => {
    const leeches = collectLeeches([card('w1', 4), card('w2', 4), card('w3', 4), card('w4', 4)], VOCAB);
    const rx = prescribe(leeches, 0)!;
    expect(rx.words).toHaveLength(CLINIC_BATCH);
    for (const w of rx.words) expect(rx.prompt).toContain(w.word);
    expect(rx.href).toContain('/impromptu?clinic=');
    expect(rx.href).toContain('meticulous');
  });

  it('no leeches → no prescription (the clinic never invents patients)', () => {
    expect(prescribe([], 0)).toBeNull();
  });

  it('prescription is deterministic for the same leeches', () => {
    const leeches = collectLeeches([card('w1', 3)], VOCAB);
    expect(prescribe(leeches, 0)!.prompt).toBe(prescribe(leeches, 0)!.prompt);
  });
});

describe('phrase packs (config-as-data)', () => {
  afterEach(() => resetPhrasePacksForTests());

  it('parses a valid pack file', () => {
    const parsed = parsePhrasePacks({ packs: [{ id: 'x', topic: 'T', phrases: [{ phrase: 'p', use: 'u' }] }] });
    expect(parsed).toHaveLength(1);
    expect(parsed![0].topic).toBe('T');
  });

  it.each([
    ['null', null],
    ['empty packs', { packs: [] }],
    ['missing phrases', { packs: [{ id: 'x', topic: 'T' }] }],
    ['phrase without use', { packs: [{ id: 'x', topic: 'T', phrases: [{ phrase: 'p' }] }] }],
    ['empty phrases array', { packs: [{ id: 'x', topic: 'T', phrases: [] }] }],
  ])('rejects %s — all or nothing', (_n, raw) => {
    expect(parsePhrasePacks(raw)).toBeNull();
  });

  it('falls back to typed in-code packs until refreshed', () => {
    expect(getPhrasePacks()).toBe(FALLBACK_PACKS);
    expect(getPhrasePacks().length).toBeGreaterThanOrEqual(2);
  });
});
