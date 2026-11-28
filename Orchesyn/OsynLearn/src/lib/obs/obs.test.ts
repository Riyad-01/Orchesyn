import { describe, it, expect } from 'vitest';
import { percentile, summarizeVitals, pushSample, readSamples, MAX_SAMPLES, type VitalSample } from './vitals';
import { recordError, readErrors, errorTotals, signatureOf, MAX_GROUPS } from './errors';
import type { KV } from '@/lib/store/migrations';

function memKV(): KV {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}
const sample = (metric: VitalSample['metric'], value: number): VitalSample => ({ metric, value, path: '/', at: Date.now() });

describe('vitals (U6a)', () => {
  it('percentile: p75 of a known series', () => {
    expect(percentile([100, 200, 300, 400], 75)).toBe(300);
    expect(percentile([], 75)).toBeNull();
    expect(percentile([42], 75)).toBe(42);
  });

  it('summary applies Google good-thresholds', () => {
    const good = [sample('LCP', 1800), sample('INP', 150), sample('CLS', 50)]; // CLS stored *1000
    expect(summarizeVitals(good).healthy).toBe(true);
    const slow = [sample('LCP', 4100), sample('INP', 150), sample('CLS', 50)];
    expect(summarizeVitals(slow).healthy).toBe(false);
    expect(summarizeVitals([]).healthy).toBeNull();
  });

  it('CLS is de-scaled back to its unitless value', () => {
    expect(summarizeVitals([sample('CLS', 250)]).clsP75).toBe(0.25);
  });

  it('ring buffer caps at MAX_SAMPLES', () => {
    const s = memKV();
    for (let i = 0; i < MAX_SAMPLES + 50; i++) pushSample(s, sample('LCP', i));
    expect(readSamples(s).length).toBe(MAX_SAMPLES);
  });
});

describe('errors (U6b)', () => {
  it('same error twice = one group, count 2', () => {
    const s = memKV();
    recordError(s, 'boom', 'Error: boom\n  at explode (chunk-abc.js:1:2)');
    recordError(s, 'boom', 'Error: boom\n  at explode (chunk-abc.js:1:2)');
    expect(errorTotals(s)).toEqual({ groups: 1, total: 2 });
  });

  it('signatures survive deploy-hash changes in stack URLs', () => {
    const a = signatureOf('boom', 'Error: boom\n  at explode (https://site/_next/static/chunks/abc123.js:1:2)');
    const b = signatureOf('boom', 'Error: boom\n  at explode (https://site/_next/static/chunks/def456.js:9:9)');
    // same message + same frame name groups together even when chunk hash moved lines
    expect(a.split('|')[0]).toBe(b.split('|')[0]);
  });

  it('group cap holds under an error storm', () => {
    const s = memKV();
    for (let i = 0; i < MAX_GROUPS + 30; i++) recordError(s, `distinct-${i}`);
    expect(readErrors(s).length).toBe(MAX_GROUPS);
  });

  it('never throws on broken storage (observability must not break the app)', () => {
    const broken: KV = { getItem: () => { throw new Error('nope'); }, setItem: () => { throw new Error('nope'); }, removeItem: () => { /* */ } };
    expect(() => recordError(broken, 'x')).not.toThrow();
  });
});
