import { describe, expect, it } from 'vitest';
import { buildHitList, buildPassport, pickFocus, wordToFamily, type PassportFamily } from './passport-pure';
import { MINIMAL_PAIRS, PAIR_FAMILIES } from '../data/minimal-pairs';
import { emptyState, recordAnswer, type SoundLabState } from '../lab/sound-pure';

const fam = (over: Partial<PassportFamily>): PassportFamily => ({
  id: 'vb',
  label: 'v vs b',
  contrast: '/v/ vs /b/',
  tipId: 'pr-vb',
  attempts: 0,
  accuracy: null,
  mastered: false,
  flaggedWords: [],
  ...over,
});

function train(state: SoundLabState, pairId: string, n: number, correct: number): SoundLabState {
  let s = state;
  for (let i = 0; i < n; i++) s = recordAnswer(s, pairId, i < correct);
  return s;
}

describe('wordToFamily', () => {
  it('maps pair words (any casing/punctuation) to their contrast family', () => {
    const anyPair = MINIMAL_PAIRS[0];
    expect(wordToFamily(anyPair.a.toUpperCase() + ',', MINIMAL_PAIRS)).toBe(anyPair.family);
    expect(wordToFamily('xylophone', MINIMAL_PAIRS)).toBeNull();
    expect(wordToFamily('', MINIMAL_PAIRS)).toBeNull();
  });
});

describe('buildHitList', () => {
  it('dedupes words, counts repeats, keeps the worst score, sorts worst-first', () => {
    const flags = [
      { word: 'Berry', score: 60 },
      { word: 'berry!', score: 40 },
      { word: 'development', score: 55 },
    ];
    const hits = buildHitList(flags, MINIMAL_PAIRS);
    expect(hits[0]).toMatchObject({ word: 'berry', times: 2, worstScore: 40 });
    expect(hits.find((h) => h.word === 'development')?.familyId ?? null).toBeNull();
  });

  it('never silently drops unmapped words (evidence stays visible)', () => {
    const hits = buildHitList([{ word: 'extraordinary', score: 50 }], MINIMAL_PAIRS);
    expect(hits).toHaveLength(1);
    expect(hits[0].familyId).toBeNull();
  });
});

describe('buildPassport', () => {
  it('fuses perception stats and production flags per family', () => {
    const vbPair = MINIMAL_PAIRS.find((p) => p.family === 'vb')!;
    let s = emptyState();
    s = train(s, vbPair.id, 10, 9); // mastered: 10 attempts, 90%
    const pass = buildPassport(s, [{ word: vbPair.a, score: 50 }], PAIR_FAMILIES, MINIMAL_PAIRS);
    const vb = pass.families.find((f) => f.id === 'vb')!;
    expect(vb.mastered).toBe(true);
    expect(vb.accuracy).toBe(0.9);
    expect(vb.flaggedWords).toContain(vbPair.a.toLowerCase());
    expect(pass.stamps).toBe(1);
    expect(pass.totalFamilies).toBe(PAIR_FAMILIES.length);
  });
});

describe('pickFocus priorities', () => {
  it('production evidence beats lab weakness', () => {
    const f = pickFocus([
      fam({ id: 'vb', accuracy: 0.5, attempts: 8 }),
      fam({ id: 'thd', flaggedWords: ['they', 'then'], attempts: 0 }),
    ]);
    expect(f.familyId).toBe('thd');
    expect(f.reason).toMatch(/Real speech evidence/);
  });

  it('then the weakest trained family (needs ≥4 attempts — no one-tap condemnation)', () => {
    const f = pickFocus([
      fam({ id: 'vb', accuracy: 0.33, attempts: 3 }), // too few attempts
      fam({ id: 'shs', accuracy: 0.5, attempts: 6 }),
      fam({ id: 'fp', accuracy: 0.9, attempts: 6 }),
    ]);
    expect(f.familyId).toBe('shs');
  });

  it('with zero data it says "starting point", not a fake diagnosis', () => {
    const f = pickFocus(PAIR_FAMILIES.map((pf) => fam({ id: pf.id })));
    expect(f.familyId).not.toBeNull();
    expect(f.reason).toMatch(/not a diagnosis/i);
  });

  it('all stamped → celebratory null focus', () => {
    const f = pickFocus([fam({ id: 'vb', mastered: true }), fam({ id: 'wv', mastered: true })]);
    expect(f.familyId).toBeNull();
    expect(f.reason).toMatch(/stamped/i);
  });
});
