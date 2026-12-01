import { describe, expect, it } from 'vitest';
import { MINIMAL_PAIRS, PAIR_FAMILIES } from '@/lib/data/minimal-pairs';
import { BETTER_KNOW_TIPS } from '@/lib/data/better-know';
import {
  buildDrill,
  stimulusText,
  parseState,
  emptyState,
  recordAnswer,
  familyProgress,
  weakestFamily,
  productionCheck,
  ROUNDS_PER_DRILL,
  MASTERY_MIN_ATTEMPTS,
} from './sound-pure';

describe('minimal-pair bank QC', () => {
  it('ships 11 families and 30+ pairs, all complete', () => {
    expect(PAIR_FAMILIES.length).toBeGreaterThanOrEqual(11);
    expect(MINIMAL_PAIRS.length).toBeGreaterThanOrEqual(30);
    const famIds = new Set(PAIR_FAMILIES.map((f) => f.id));
    for (const p of MINIMAL_PAIRS) {
      expect(famIds, p.id).toContain(p.family);
      expect(p.a, p.id).not.toBe(p.b);
      expect(p.sentA.toLowerCase(), p.id).toContain(p.a.toLowerCase());
      expect(p.sentB.toLowerCase(), p.id).toContain(p.b.toLowerCase());
      expect(p.cue.length, p.id).toBeGreaterThan(15);
    }
  });

  it('every family has at least 2 pairs and a valid Sound-clinic tip link', () => {
    const tipIds = new Set(BETTER_KNOW_TIPS.map((t) => t.id));
    for (const f of PAIR_FAMILIES) {
      expect(MINIMAL_PAIRS.filter((p) => p.family === f.id).length, f.id).toBeGreaterThanOrEqual(2);
      expect(tipIds, `${f.id} → ${f.tipId}`).toContain(f.tipId);
    }
  });

  it('pair ids are unique', () => {
    expect(new Set(MINIMAL_PAIRS.map((p) => p.id)).size).toBe(MINIMAL_PAIRS.length);
  });
});

describe('buildDrill — HVPT variability', () => {
  it('is deterministic for a seed and covers both pair members', () => {
    const a = buildDrill(MINIMAL_PAIRS, 'vb', 42);
    const b = buildDrill(MINIMAL_PAIRS, 'vb', 42);
    expect(a.map((r) => `${r.pair.id}:${r.play}`)).toEqual(b.map((r) => `${r.pair.id}:${r.play}`));
    expect(a).toHaveLength(ROUNDS_PER_DRILL);
    expect(a.some((r) => r.play === 'a')).toBe(true);
    expect(a.some((r) => r.play === 'b')).toBe(true);
  });

  it('varies the stimulus: both voices and multiple rates appear', () => {
    const rounds = buildDrill(MINIMAL_PAIRS, 'ii', 7);
    expect(new Set(rounds.map((r) => r.voice)).size).toBe(2);
    expect(new Set(rounds.map((r) => r.rate)).size).toBeGreaterThanOrEqual(2);
  });

  it('stimulusText speaks the exact word or its carrier sentence', () => {
    for (const r of buildDrill(MINIMAL_PAIRS, 'tht', 3)) {
      const word = r.play === 'a' ? r.pair.a : r.pair.b;
      expect(stimulusText(r).toLowerCase()).toContain(word.toLowerCase());
    }
  });

  it('returns empty for an unknown family', () => {
    expect(buildDrill(MINIMAL_PAIRS, 'nope', 1)).toEqual([]);
  });
});

describe('mastery model', () => {
  it('parseState survives junk and clamps impossible records', () => {
    expect(parseState(null)).toEqual(emptyState());
    expect(parseState('not json')).toEqual(emptyState());
    expect(parseState('{"version":9}')).toEqual(emptyState());
    const s = parseState('{"version":1,"answers":{"ok":{"n":4,"c":3},"bad":{"n":2,"c":5}}}');
    expect(s.answers.ok).toEqual({ n: 4, c: 3 });
    expect(s.answers.bad).toBeUndefined();
  });

  it('recordAnswer accumulates immutably', () => {
    const s0 = emptyState();
    const s1 = recordAnswer(s0, 'vb-van', true);
    const s2 = recordAnswer(s1, 'vb-van', false);
    expect(s0.answers['vb-van']).toBeUndefined();
    expect(s2.answers['vb-van']).toEqual({ n: 2, c: 1 });
  });

  it('mastery needs both volume and accuracy', () => {
    let s = emptyState();
    for (let i = 0; i < MASTERY_MIN_ATTEMPTS - 1; i++) s = recordAnswer(s, 'vb-van', true);
    expect(familyProgress(s, 'vb', MINIMAL_PAIRS).mastered).toBe(false); // volume short
    s = recordAnswer(s, 'vb-van', true);
    expect(familyProgress(s, 'vb', MINIMAL_PAIRS).mastered).toBe(true);
    // now flood with errors — accuracy gate kicks in
    for (let i = 0; i < 10; i++) s = recordAnswer(s, 'vb-vote', false);
    expect(familyProgress(s, 'vb', MINIMAL_PAIRS).mastered).toBe(false);
  });

  it('weakestFamily prefers low accuracy over untouched, mastered last', () => {
    let s = emptyState();
    for (let i = 0; i < 10; i++) s = recordAnswer(s, 'fp-fan', i < 3); // fp ≈ 30%
    const ids = PAIR_FAMILIES.map((f) => f.id);
    expect(weakestFamily(s, ids, MINIMAL_PAIRS)).toBe('fp');
  });
});

describe('productionCheck', () => {
  it('finds spoken targets as whole words only', () => {
    const res = productionCheck('I loaded the van and lifted the ban today', MINIMAL_PAIRS, 'vb');
    const found = Object.fromEntries(res.map((r) => [r.word, r.found]));
    expect(found['van']).toBe(true);
    expect(found['ban']).toBe(true);
    expect(found['vote']).toBe(false);
    // "vanish" must not count as "van"
    const res2 = productionCheck('they vanish quickly', MINIMAL_PAIRS, 'vb');
    expect(res2.find((r) => r.word === 'van')!.found).toBe(false);
  });
});
