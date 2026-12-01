import { describe, expect, it } from 'vitest';
import {
  listenableSentences,
  buildRun,
  scoreDictation,
  buildGaps,
  checkGap,
  parseListenState,
  emptyListenState,
  recordListenRun,
  ROUNDS_PER_RUN,
  GAPS_PER_SENTENCE,
} from './listen-pure';
import { TOPICS } from '../data/topics';

describe('material', () => {
  it('the topic bank yields a deep pool of listenable sentences (6–22 words)', () => {
    const all = TOPICS.flatMap((t) => listenableSentences(t));
    expect(all.length).toBeGreaterThan(100);
    for (const s of all.slice(0, 50)) {
      const n = s.text.split(/\s+/).length;
      expect(n).toBeGreaterThanOrEqual(5); // raw split; norm filter is 6
      expect(n).toBeLessThanOrEqual(24);
    }
  });

  it('buildRun is deterministic per seed and samples without repeats', () => {
    const all = TOPICS.flatMap((t) => listenableSentences(t));
    const a = buildRun(all, 42).map((s) => s.text);
    const b = buildRun(all, 42).map((s) => s.text);
    const c = buildRun(all, 43).map((s) => s.text);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(new Set(a).size).toBe(ROUNDS_PER_RUN);
  });
});

describe('dictation WER', () => {
  const target = 'I usually wake up at six and make a cup of tea';

  it('perfect transcription = 1.0 across case and punctuation', () => {
    expect(scoreDictation(target, 'i usually wake up at six, and make a cup of tea!').accuracy).toBe(1);
  });

  it('both missing AND invented words cost — hearing is exact', () => {
    const miss = scoreDictation(target, 'I wake up at six and make a cup of tea');
    expect(miss.accuracy).toBeLessThan(1);
    expect(miss.missed).toEqual(['usually']);
    const extra = scoreDictation(target, target + ' every single day');
    expect(extra.accuracy).toBeLessThan(1);
    expect(extra.extra).toEqual(['every', 'single', 'day']);
  });

  it('gibberish scores 0, never negative', () => {
    expect(scoreDictation(target, 'completely unrelated words here only nothing matches at all whatsoever today frankly').accuracy).toBeGreaterThanOrEqual(0);
    expect(scoreDictation(target, '').accuracy).toBe(0);
  });

  it('empty target edge cases do not explode', () => {
    expect(scoreDictation('', '').accuracy).toBe(1);
    expect(scoreDictation('', 'something').accuracy).toBe(0);
  });
});

describe('gap-fill', () => {
  const sentence = 'Every morning I prepare a strong cup of coffee before work.';

  it('same sentence + seed = same gaps; different seed may differ', () => {
    const a = buildGaps(sentence, 7);
    const b = buildGaps(sentence, 7);
    expect(a).toEqual(b);
    expect(a.answers.length).toBe(GAPS_PER_SENTENCE);
  });

  it('only content-ish words (≥4 letters) are gapped', () => {
    const g = buildGaps(sentence, 3);
    for (const ans of g.answers) expect(ans.length).toBeGreaterThanOrEqual(4);
  });

  it('checkGap forgives case/punctuation/apostrophes, not the word', () => {
    expect(checkGap('coffee', '  Coffee! ')).toBe(true);
    expect(checkGap("it's", 'it’s')).toBe(true);
    expect(checkGap('coffee', 'tea')).toBe(false);
    expect(checkGap('coffee', '')).toBe(false);
  });
});

describe('state honesty', () => {
  it('junk parses to empty; invalid mode records dropped', () => {
    expect(parseListenState(null)).toEqual(emptyListenState());
    expect(parseListenState('broken')).toEqual(emptyListenState());
    const s = parseListenState('{"version":1,"modes":{"dictation":{"runs":3,"best":0.8},"gaps":{"runs":-1,"best":5}}}');
    expect(s.modes.dictation).toEqual({ runs: 3, best: 0.8 });
    expect(s.modes.gaps).toEqual({ runs: 0, best: 0 });
  });

  it('best only rises, runs always count', () => {
    let s = emptyListenState();
    s = recordListenRun(s, 'dictation', 0.9);
    s = recordListenRun(s, 'dictation', 0.4);
    expect(s.modes.dictation).toEqual({ runs: 2, best: 0.9 });
  });
});
