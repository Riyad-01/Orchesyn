import { describe, expect, it } from 'vitest';
import { BETTER_KNOW_TIPS, TIP_CATEGORIES, tipOfTheDay } from './better-know';

describe('better-know dataset', () => {
  it('has unique ids', () => {
    const ids = BETTER_KNOW_TIPS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every tip has a known category and non-empty copy', () => {
    for (const t of BETTER_KNOW_TIPS) {
      expect(TIP_CATEGORIES[t.cat]).toBeDefined();
      expect(t.title.length).toBeGreaterThan(4);
      expect(t.body.length).toBeGreaterThan(30);
    }
  });

  it('covers all four categories with at least 8 tips each', () => {
    for (const cat of Object.keys(TIP_CATEGORIES) as (keyof typeof TIP_CATEGORIES)[]) {
      expect(BETTER_KNOW_TIPS.filter((t) => t.cat === cat).length).toBeGreaterThanOrEqual(8);
    }
  });

  it('tip of the day is deterministic per date and rotates', () => {
    const a = tipOfTheDay(new Date('2026-01-01'));
    const b = tipOfTheDay(new Date('2026-01-01'));
    const c = tipOfTheDay(new Date('2026-01-02'));
    expect(a.id).toBe(b.id);
    expect(c.id).not.toBe(a.id);
  });
});
