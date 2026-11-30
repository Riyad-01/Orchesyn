import { describe, it, expect } from 'vitest';
import { bandTrend, fitSlope, MIN_N } from './trend';
import { difficultyAdvice, FLOW_HIGH, FLOW_LOW } from './difficulty';
import type { Session } from '@/types';

const mk = (i: number, band: number, overall = 75): Session =>
  ({
    id: `s${i}`, userId: 'u', mode: 'free-talk', title: 't', status: 'completed',
    startedAt: new Date(Date.parse('2026-08-01T10:00:00Z') + i * 86_400_000).toISOString(),
    spokenSec: 600, overall, band, dimensionScores: {}, reportId: `r${i}`,
  }) as unknown as Session;

describe('trend engine honesty', () => {
  it('refuses to call a trend below MIN_N sessions', () => {
    const t = bandTrend([mk(0, 6), mk(1, 7)]);
    expect(t.verdict).toBe('insufficient');
    expect(t.note).toContain(`${MIN_N}`);
  });

  it('abandoned and unmeasured sessions never count', () => {
    const junk = [0, 1, 2, 3, 4].map((i) => ({ ...mk(i, 6), status: 'abandoned' })) as unknown as Session[];
    expect(bandTrend(junk).verdict).toBe('insufficient');
  });

  it('detects a clean climb', () => {
    const t = bandTrend([5.0, 5.5, 5.5, 6.0, 6.0, 6.5].map((b, i) => mk(i, b)));
    expect(t.verdict).toBe('improving');
    expect(t.slopePerSession).toBeGreaterThan(0);
    expect(t.r2).toBeGreaterThan(0.8);
  });

  it('detects a plateau', () => {
    const t = bandTrend([6.0, 6.0, 6.0, 6.0, 6.0, 6.0].map((b, i) => mk(i, b)));
    expect(t.verdict).toBe('plateau');
  });

  it('detects a dip', () => {
    const t = bandTrend([6.5, 6.5, 6.0, 6.0, 5.5, 5.5].map((b, i) => mk(i, b)));
    expect(t.verdict).toBe('dipping');
  });

  it('calls wild swings "noisy" instead of inventing a direction', () => {
    const t = bandTrend([5.0, 7.5, 5.0, 7.0, 4.5, 7.5, 5.0, 7.0].map((b, i) => mk(i, b)));
    expect(['noisy', 'plateau']).toContain(t.verdict); // never improving/dipping
    expect(t.verdict).not.toBe('improving');
  });

  it('fitSlope: perfect line has r2 = 1', () => {
    const { slope, r2 } = fitSlope([1, 2, 3, 4]);
    expect(slope).toBe(1);
    expect(r2).toBeCloseTo(1);
  });
});

describe('flow-channel difficulty adapter', () => {
  it('holds with insufficient data', () => {
    const a = difficultyAdvice([mk(0, 6)]);
    expect(a.move).toBe('hold');
    expect(a.successRate).toBeNull();
  });

  it('recommends harder above the flow channel', () => {
    const a = difficultyAdvice([0, 1, 2, 3].map((i) => mk(i, 7, FLOW_HIGH + 7)));
    expect(a.move).toBe('harder');
    expect(a.why).toContain('above the 70–85%');
  });

  it('recommends easier below the flow channel', () => {
    const a = difficultyAdvice([0, 1, 2, 3].map((i) => mk(i, 5, FLOW_LOW - 15)));
    expect(a.move).toBe('easier');
  });

  it('holds inside the channel', () => {
    const a = difficultyAdvice([0, 1, 2, 3].map((i) => mk(i, 6, 78)));
    expect(a.move).toBe('hold');
    expect(a.why).toContain('working');
  });

  it('a confident plateau overrides channel comfort → harder', () => {
    const flat = [0, 1, 2, 3, 4, 5].map((i) => mk(i, 6.0, 80));
    const a = difficultyAdvice(flat);
    expect(a.move).toBe('harder');
    expect(a.why.toLowerCase()).toContain('plateau');
  });
});
