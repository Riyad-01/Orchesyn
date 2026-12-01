import { describe, expect, it } from 'vitest';
import {
  spin,
  canBurn,
  useBurn,
  bankCard,
  rouletteCoverage,
  parseRouletteState,
  emptyRouletteState,
  BURNS_PER_DAY,
} from './roulette-pure';
import { ROULETTE_CARDS, ROULETTE_EXTRA } from './cards';
import { PART2_BANK } from '../data/ielts';

describe('the wheel (bank QC)', () => {
  it('20 cards, unique ids, all Part 2 with exactly 4 cue bullets and exam timing', () => {
    expect(ROULETTE_CARDS.length).toBe(PART2_BANK.length + ROULETTE_EXTRA.length);
    expect(ROULETTE_CARDS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(ROULETTE_CARDS.map((c) => c.id)).size).toBe(ROULETTE_CARDS.length);
    for (const c of ROULETTE_CARDS) {
      expect(c.part, c.id).toBe(2);
      expect(c.bullets?.length, c.id).toBe(4);
      expect(c.prepSec, c.id).toBe(60);
      expect(c.speakSec, c.id).toBe(120);
    }
  });
});

describe('spin', () => {
  const ids = ROULETTE_CARDS.map((c) => c.id);

  it('deterministic per seed; different seeds move the wheel', () => {
    expect(spin(7, ids, [])).toBe(spin(7, ids, []));
    const landed = new Set(Array.from({ length: 20 }, (_, i) => spin(i, ids, [])));
    expect(landed.size).toBeGreaterThan(5);
  });

  it('prefers un-banked cards until the wheel is exhausted', () => {
    const allButOne = ids.slice(1);
    expect(spin(123, ids, allButOne)).toBe(ids[0]);
    // everything banked → whole wheel back in play
    expect(ids).toContain(spin(123, ids, ids));
  });
});

describe('burns — one a day, like the exam has zero', () => {
  it(`allows ${BURNS_PER_DAY} per day then refuses until tomorrow`, () => {
    let s = emptyRouletteState();
    expect(canBurn(s, '2026-09-05')).toBe(true);
    s = useBurn(s, '2026-09-05');
    expect(canBurn(s, '2026-09-05')).toBe(false);
    expect(canBurn(s, '2026-09-06')).toBe(true);
    s = useBurn(s, '2026-09-06');
    expect(s.burn).toEqual({ day: '2026-09-06', used: 1 });
  });
});

describe('banking', () => {
  it('bands only rise; a worse retake never erases a better turn', () => {
    let s = emptyRouletteState();
    s = bankCard(s, 'p2r-gift', 6.5, '2026-09-01T10:00:00Z');
    s = bankCard(s, 'p2r-gift', 6.0, '2026-09-02T10:00:00Z');
    expect(s.done['p2r-gift'].band).toBe(6.5);
    s = bankCard(s, 'p2r-gift', 7.0, '2026-09-03T10:00:00Z');
    expect(s.done['p2r-gift'].band).toBe(7);
  });

  it('coverage reports done/total and honest null average when empty', () => {
    const ids = ['a', 'b', 'c'];
    expect(rouletteCoverage(emptyRouletteState(), ids)).toEqual({ done: 0, total: 3, avgBand: null });
    let s = emptyRouletteState();
    s = bankCard(s, 'a', 6.0, 'x');
    s = bankCard(s, 'b', 7.0, 'x');
    expect(rouletteCoverage(s, ids)).toEqual({ done: 2, total: 3, avgBand: 6.5 });
  });
});

describe('state honesty', () => {
  it('junk parses to empty; invalid bands dropped; burn survives', () => {
    expect(parseRouletteState(null)).toEqual(emptyRouletteState());
    expect(parseRouletteState('][')).toEqual(emptyRouletteState());
    const s = parseRouletteState('{"version":1,"done":{"ok":{"band":6.5,"at":"x"},"bad":{"band":99,"at":"x"}},"burn":{"day":"2026-09-05","used":1},"spins":4}');
    expect(s.done.ok).toBeDefined();
    expect(s.done.bad).toBeUndefined();
    expect(s.burn.used).toBe(1);
    expect(s.spins).toBe(4);
  });
});
