import { describe, expect, it } from 'vitest';
import { DAY, LEARN_STEP, buildPlan, dueCards, gradeCard, newCard, planFeasible } from './srs';

describe('spaced repetition', () => {
  const now = 1_000_000;

  it('a learning-step miss reschedules in 10 minutes and resets reps (v2: mature cards lapse PARTIALLY — see srs-v2.test.ts)', () => {
    const c = gradeCard({ ...newCard('x', now), interval: 1, reps: 1 }, 'again', now);
    expect(c.due).toBe(now + LEARN_STEP);
    expect(c.interval).toBe(0);
    expect(c.lapses).toBe(1);
  });

  it('hits grow spacing by the ease factor, capped at 120d (v2 SM-2)', () => {
    let c = newCard('x', now);
    c = gradeCard(c, 'good', now);
    expect(c.interval).toBe(1);
    c = gradeCard(c, 'good', now);
    expect(c.interval).toBe(3); // 1 × 2.5 ease, rounded
    for (let i = 0; i < 10; i++) c = gradeCard(c, 'good', now);
    expect(c.interval).toBeLessThanOrEqual(120);
  });

  it('dueCards only returns cards whose time has come', () => {
    const due = newCard('a', now - 1);
    const later = { ...newCard('b', now), due: now + DAY };
    expect(dueCards([due, later], now).map((c) => c.id)).toEqual(['a']);
  });
});

describe('band planner', () => {
  it('produces one week per requested week, rotating focus', () => {
    const plan = buildPlan(5.5, 7, 10);
    expect(plan).toHaveLength(10);
    expect(plan[0].focus).not.toBe(plan[1].focus);
    expect(plan[0].action).toContain('week 1');
  });

  it('flags unrealistic timelines honestly', () => {
    expect(planFeasible(5, 9, 4).ok).toBe(false);
    expect(planFeasible(5.5, 7, 12).ok).toBe(true);
    expect(planFeasible(7, 6.5, 8).note).toContain('maintenance');
  });
});
