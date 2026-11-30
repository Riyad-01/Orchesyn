import { describe, it, expect } from 'vitest';
import {
  newCard, gradeCard, dueCards, reviewQueue, retrievability, retentionStats,
  fuzzFactor, DAY, LEARN_STEP, DEFAULT_EASE, MIN_EASE, MAX_INTERVAL, type SrsCard,
} from './srs';

const T0 = Date.parse('2026-09-01T10:00:00Z');

describe('SRS v2 — SM-2 with modern corrections', () => {
  it('v1 cards (no ease field) load and grade without migration', () => {
    const v1: SrsCard = { id: 'legacy', due: T0, interval: 4, reps: 3, lapses: 0 };
    const g = gradeCard(v1, 'good', T0);
    expect(g.ease).toBe(DEFAULT_EASE);
    expect(g.interval).toBe(Math.round(4 * DEFAULT_EASE)); // 10
  });

  it('ease factor separates easy material from hard material over time', () => {
    let easyCard = newCard('easy-one', T0);
    let hardCard = newCard('hard-one', T0);
    let t = T0;
    for (let i = 0; i < 4; i++) {
      easyCard = gradeCard(easyCard, 'easy', t);
      hardCard = gradeCard(hardCard, 'good', t);
      t += 30 * DAY;
    }
    expect(easyCard.interval).toBeGreaterThan(hardCard.interval);
    expect(easyCard.ease!).toBeGreaterThan(hardCard.ease!);
  });

  it('lapse is PARTIAL: a 20-day card restarts at 10 days, not zero', () => {
    const mature: SrsCard = { id: 'm', due: T0, interval: 20, reps: 5, lapses: 0, ease: 2.5 };
    const lapsed = gradeCard(mature, 'again', T0);
    expect(lapsed.interval).toBe(10);
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.ease).toBe(2.3); // ease takes the hit
    expect(lapsed.due).toBeGreaterThan(T0 + 9 * DAY); // rescheduled in days, not minutes
  });

  it('learning-step lapse still uses the 10-minute step', () => {
    const young = newCard('y', T0);
    const lapsed = gradeCard(young, 'again', T0);
    expect(lapsed.due).toBe(T0 + LEARN_STEP);
  });

  it('ease never drops below the SM-2 floor', () => {
    let c: SrsCard = { id: 'leech', due: T0, interval: 10, reps: 2, lapses: 0, ease: 1.35 };
    c = gradeCard(c, 'again', T0);
    c = gradeCard(c, 'again', T0);
    expect(c.ease).toBe(MIN_EASE);
  });

  it('intervals cap at MAX_INTERVAL', () => {
    const big: SrsCard = { id: 'b', due: T0, interval: 110, reps: 9, lapses: 0, ease: 2.5 };
    expect(gradeCard(big, 'good', T0).interval).toBe(MAX_INTERVAL);
  });

  it('fuzz is deterministic per id and within ±5%', () => {
    expect(fuzzFactor('abc')).toBe(fuzzFactor('abc'));
    for (const id of ['a', 'bb', 'ccc', 'word-42']) {
      expect(fuzzFactor(id)).toBeGreaterThanOrEqual(0.95);
      expect(fuzzFactor(id)).toBeLessThanOrEqual(1.0501);
    }
  });

  it('retrievability decays with overdue time and ranks the queue weakest-first', () => {
    const fresh: SrsCard = { id: 'fresh', due: T0 - 1 * DAY, interval: 10, reps: 3, lapses: 0 };
    const fading: SrsCard = { id: 'fading', due: T0 - 9 * DAY, interval: 3, reps: 2, lapses: 0 };
    const future: SrsCard = { id: 'future', due: T0 + DAY, interval: 5, reps: 1, lapses: 0 };
    expect(retrievability(future, T0)).toBe(1);
    expect(retrievability(fading, T0)).toBeLessThan(retrievability(fresh, T0));
    const q = reviewQueue([fresh, fading, future], T0);
    expect(q.map((c) => c.id)).toEqual(['fading', 'fresh']); // future card excluded
  });

  it('learning-step cards are the most urgent in the queue', () => {
    const learning = { ...newCard('l', T0 - 1000) };
    const overdue: SrsCard = { id: 'o', due: T0 - DAY, interval: 10, reps: 3, lapses: 0 };
    expect(reviewQueue([overdue, learning], T0)[0].id).toBe('l');
  });

  it('retentionStats reports the honest number including leeches', () => {
    const now = T0;
    const cards: SrsCard[] = [
      { id: 'kept', due: now + 5 * DAY, interval: 10, reps: 4, lapses: 0 },      // retained
      { id: 'lost', due: now - 40 * DAY, interval: 2, reps: 1, lapses: 0 },      // r ≈ 0 → lost
      { id: 'leech', due: now, interval: 0, reps: 0, lapses: 4 },                // leech, never kept
      { id: 'new', due: now, interval: 0, reps: 0, lapses: 0 },                  // untouched → excluded
    ];
    const s = retentionStats(cards, now);
    expect(s.learned).toBe(3);
    expect(s.retained).toBe(1);
    expect(s.retentionRate).toBe(0.33);
    expect(s.leeches).toBe(1);
  });

  it('dueCards is unchanged v1 behaviour', () => {
    const a = newCard('a', T0);
    const b: SrsCard = { id: 'b', due: T0 + DAY, interval: 1, reps: 1, lapses: 0 };
    expect(dueCards([a, b], T0).map((c) => c.id)).toEqual(['a']);
  });
});
