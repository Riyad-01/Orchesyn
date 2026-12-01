import { describe, expect, it } from 'vitest';
import {
  buildPassage,
  coverage,
  gradeOf,
  runAverage,
  parseShadowState,
  recordRun,
  emptyShadowState,
  MAX_SENTENCES_PER_RUN,
} from './shadow-pure';
import { TOPICS } from '../data/topics';

describe('buildPassage', () => {
  it('splits a sample answer into shadowable sentences, capped per run', () => {
    for (const t of TOPICS.slice(0, 10)) {
      const p = buildPassage(t)!;
      expect(p.sentences.length).toBeGreaterThan(0);
      expect(p.sentences.length).toBeLessThanOrEqual(MAX_SENTENCES_PER_RUN);
    }
  });

  it('merges tiny fragments forward — no one-word shadow rounds', () => {
    const p = buildPassage({ id: 'x', title: 'x', difficulty: 1, sampleAnswer: 'Yes. Absolutely. I believe morning routines shape the whole day for most people.' })!;
    for (const s of p.sentences) expect(s.split(' ').length).toBeGreaterThanOrEqual(4);
  });

  it('returns null for an empty answer instead of a hollow passage', () => {
    expect(buildPassage({ id: 'x', title: 'x', difficulty: 1, sampleAnswer: '   ' })).toBeNull();
  });

  it('every real topic yields a usable passage (zero new content cost, verified)', () => {
    for (const t of TOPICS) expect(buildPassage(t), t.id).not.toBeNull();
  });
});

describe('coverage — verbatim over target, insertions free', () => {
  const target = "I usually wake up at six and make a cup of tea.";

  it('perfect echo = 1.0 regardless of case and punctuation', () => {
    expect(coverage(target, 'i USUALLY wake up at six and make a cup of tea').ratio).toBe(1);
  });

  it('added fillers and extra words never hurt', () => {
    expect(coverage(target, 'um well I usually wake up at six and uh make a cup of tea you know').ratio).toBe(1);
  });

  it('missing words are named, not just counted', () => {
    const c = coverage(target, 'I wake up at six and make a cup of tea');
    expect(c.missed).toEqual(['usually']);
    expect(c.ratio).toBeCloseTo(11 / 12, 2);
  });

  it('multiset: one "the" cannot cover three', () => {
    const c = coverage('the cat saw the dog and the bird', 'the cat saw dog and bird');
    expect(c.missed).toEqual(['the', 'the']);
  });

  it('empty attempt = 0, with every target word missed', () => {
    const c = coverage(target, '');
    expect(c.ratio).toBe(0);
    expect(c.missed.length).toBe(12);
  });

  it('apostrophe variants match (it’s vs it\'s)', () => {
    expect(coverage("it’s a lovely day", "it's a lovely day").ratio).toBe(1);
  });
});

describe('grades and run average', () => {
  it('thresholds: 0.85 nailed, 0.6 close, below again', () => {
    expect(gradeOf(0.85)).toBe('nailed');
    expect(gradeOf(0.84)).toBe('close');
    expect(gradeOf(0.6)).toBe('close');
    expect(gradeOf(0.59)).toBe('again');
  });

  it('mic failures (null) are excluded, never counted as zero', () => {
    expect(runAverage([0.8, null, 0.6])).toBe(0.7);
    expect(runAverage([null, null])).toBeNull();
  });
});

describe('state honesty', () => {
  it('junk parses to empty state, invalid entries dropped', () => {
    expect(parseShadowState(null)).toEqual(emptyShadowState());
    expect(parseShadowState('{"version":2}')).toEqual(emptyShadowState());
    expect(parseShadowState('not json')).toEqual(emptyShadowState());
    const mixed = parseShadowState('{"version":1,"passages":{"ok":{"best":0.7,"runs":2},"bad":{"best":7,"runs":1}}}');
    expect(mixed.passages.ok).toEqual({ best: 0.7, runs: 2 });
    expect(mixed.passages.bad).toBeUndefined();
  });

  it('best only rises; null runs record nothing', () => {
    let s = emptyShadowState();
    s = recordRun(s, 't1', 0.8);
    s = recordRun(s, 't1', 0.5);
    expect(s.passages.t1).toEqual({ best: 0.8, runs: 2 });
    expect(recordRun(s, 't1', null)).toBe(s);
  });
});
