import { describe, it, expect } from 'vitest';
import {
  stableStringify, contentHash, cachedAssessment, storeAssessment, cacheStats,
  monthlyUsage, remainingAllowance, monthKey, CACHE_KEY,
} from './assessment-cache';
import type { KV } from '@/lib/store/migrations';

function memKV(): KV {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

describe('stableStringify / contentHash', () => {
  it('key order never changes the hash', () => {
    const a = { x: 1, y: { b: 2, a: [3, 4] } };
    const b = { y: { a: [3, 4], b: 2 }, x: 1 };
    expect(stableStringify(a)).toBe(stableStringify(b));
    expect(contentHash(stableStringify(a))).toBe(contentHash(stableStringify(b)));
  });
  it('different content, different hash', () => {
    expect(contentHash('band 6 answer')).not.toBe(contentHash('band 7 answer'));
  });
});

describe('assessment cache (U4)', () => {
  const payload = { task: 'ielts-p2', text: 'My hometown is Sylhet and I love the tea gardens.' };

  it('miss -> store -> hit returns the exact result without any call', () => {
    const s = memKV();
    expect(cachedAssessment(s, 'speaking', payload)).toBeNull();
    storeAssessment(s, 'speaking', payload, { band: 6.5, notes: ['good fluency'] });
    expect(cachedAssessment(s, 'speaking', payload)).toEqual({ band: 6.5, notes: ['good fluency'] });
    expect(cacheStats(s).totalHits).toBe(1);
  });

  it('kind separates namespaces: writing != speaking for the same payload', () => {
    const s = memKV();
    storeAssessment(s, 'speaking', payload, { band: 6.5 });
    expect(cachedAssessment(s, 'writing', payload)).toBeNull();
  });

  it('a changed answer is a miss, not a stale hit', () => {
    const s = memKV();
    storeAssessment(s, 'speaking', payload, { band: 6.5 });
    expect(cachedAssessment(s, 'speaking', { ...payload, text: payload.text + ' Also the rivers.' })).toBeNull();
  });

  it('LRU caps at 40 entries without crashing', () => {
    const s = memKV();
    for (let i = 0; i < 50; i++) storeAssessment(s, 'w', { i }, { band: i });
    expect(cacheStats(s).entries).toBeLessThanOrEqual(40);
    expect(cachedAssessment(s, 'w', { i: 49 })).toEqual({ band: 49 }); // newest survives
  });

  it('oversized payloads are never cached (cost valve, not archive)', () => {
    const s = memKV();
    const big = { text: 'x'.repeat(40_000) };
    storeAssessment(s, 'w', big, { band: 5 });
    expect(s.getItem(CACHE_KEY) ?? '[]').toBe('[]');
  });
});

describe('monthly allowance meter (U4)', () => {
  const now = new Date();
  const thisMonth = now.toISOString();
  const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15)).toISOString();

  it('counts only real calls in the current month', () => {
    const ledger = [
      { at: thisMonth, costUsd: 0.002 },
      { at: thisMonth, costUsd: 0.003, cached: true }, // cache hit: free
      { at: lastMonth, costUsd: 0.002 },
      { at: 'garbage' },
    ];
    expect(monthlyUsage(ledger)).toEqual({ calls: 1, costUsd: 0.002 });
  });

  it('remainingAllowance floors at zero', () => {
    const ledger = [{ at: thisMonth }, { at: thisMonth }, { at: thisMonth }, { at: thisMonth }];
    expect(remainingAllowance(ledger, 3)).toBe(0);
    expect(remainingAllowance(ledger, 10)).toBe(6);
  });

  it('monthKey is UTC-stable', () => {
    expect(monthKey(new Date('2026-09-05T23:59:59Z'))).toBe('2026-09');
  });
});
