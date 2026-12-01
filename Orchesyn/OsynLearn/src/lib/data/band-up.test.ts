/**
 * QC gate for the research-backed Band-Up expansion (2026-09).
 *
 * The round shipped "100+ research-backed improvements"; these tests make that
 * claim mechanical: counts, completeness and uniqueness are asserted, so a
 * truncated deck can never ship silently. Sources in docs/RESEARCH-BANDUP.md.
 */
import { describe, expect, it } from 'vitest';
import {
  BETTER_KNOW_TIPS,
  TIP_CATEGORIES,
  bandUpFor,
  tipOfTheDay,
  type TipFocus,
} from './better-know';
import { parsePhrasePacks } from '@/lib/config/phrases';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const pron = BETTER_KNOW_TIPS.filter((t) => t.cat === 'pron');
const bandup = BETTER_KNOW_TIPS.filter((t) => t.cat === 'bandup');

describe('the 100+ research batch is actually shipped', () => {
  it('ships 100+ new tips across the two research categories', () => {
    expect(pron.length + bandup.length).toBeGreaterThanOrEqual(100);
  });

  it('sound clinic covers the documented Bengali-speaker confusions', () => {
    expect(pron.length).toBeGreaterThanOrEqual(25);
    const all = pron.map((t) => `${t.title} ${t.body}`).join(' ');
    // each documented confusion family must be represented
    for (const marker of ['van', 'think', 'she/see', 'sheep', 'asked', 'eschool', 'REcord', 'schwa', '-ed']) {
      expect(all, `missing drill family: ${marker}`).toContain(marker);
    }
  });

  it('band-up covers all four examiner criteria', () => {
    const byFocus = (f: TipFocus) => BETTER_KNOW_TIPS.filter((t) => t.focus === f).length;
    expect(byFocus('vocabulary')).toBeGreaterThanOrEqual(25);
    expect(byFocus('grammar')).toBeGreaterThanOrEqual(15);
    expect(byFocus('fluency')).toBeGreaterThanOrEqual(8);
    expect(byFocus('pronunciation')).toBeGreaterThanOrEqual(25);
  });

  it('every tip is complete and unique', () => {
    expect(new Set(BETTER_KNOW_TIPS.map((t) => t.id)).size).toBe(BETTER_KNOW_TIPS.length);
    for (const t of BETTER_KNOW_TIPS) {
      expect(t.title.length, t.id).toBeGreaterThan(8);
      expect(t.body.length, t.id).toBeGreaterThan(60);
      expect(Object.keys(TIP_CATEGORIES), t.id).toContain(t.cat);
    }
  });

  it('the deck grew without losing the original content', () => {
    expect(BETTER_KNOW_TIPS.length).toBeGreaterThanOrEqual(135);
    expect(BETTER_KNOW_TIPS.some((t) => t.id === 'mk-agree')).toBe(true);
    expect(BETTER_KNOW_TIPS.some((t) => t.id === 'sp-daily')).toBe(true);
  });
});

describe('bandUpFor — the report targeting selector', () => {
  it('returns a tip matching the requested focus, deterministically', () => {
    for (const f of ['fluency', 'vocabulary', 'grammar', 'pronunciation'] as TipFocus[]) {
      const a = bandUpFor(f, 1234);
      const b = bandUpFor(f, 1234);
      expect(a.id).toBe(b.id);
      expect(a.focus).toBe(f);
    }
  });

  it('different seeds rotate through the pool', () => {
    const ids = new Set<string>();
    for (let s = 0; s < 20; s++) ids.add(bandUpFor('grammar', s).id);
    expect(ids.size).toBeGreaterThan(5);
  });

  it('tipOfTheDay still works over the grown deck', () => {
    const t = tipOfTheDay(new Date('2026-09-05'));
    expect(t.id).toBeTruthy();
    expect(tipOfTheDay(new Date('2026-09-05')).id).toBe(t.id);
  });
});

describe('phrase packs config survives the strict parser', () => {
  it('shipped phrases.json parses all-or-nothing and now carries 8+ packs', () => {
    const raw = JSON.parse(readFileSync(join(process.cwd(), 'public/config/phrases.json'), 'utf8')) as unknown;
    const packs = parsePhrasePacks(raw);
    expect(packs).not.toBeNull();
    expect(packs!.length).toBeGreaterThanOrEqual(8);
    expect(packs!.reduce((a, p) => a + p.phrases.length, 0)).toBeGreaterThanOrEqual(24);
    // the research additions are present
    for (const id of ['buying-time-v1', 'part1-naturals-v1', 'concession-v1', 'speculating-v1']) {
      expect(packs!.map((p) => p.id)).toContain(id);
    }
  });
});
