import { describe, expect, it } from 'vitest';
import { buildDigest, digestDims, headlineFor, weekDays, weekStats, TREND_MIN_SESSIONS } from './digest-pure';

const NOW = '2026-09-05T12:00:00Z';

const sess = (day: string, band = 6.5, spokenSec = 120) => ({ startedAt: `${day}T10:00:00Z`, band, spokenSec });

describe('weekDays', () => {
  it('rolling 7 days ending today; offset steps back whole weeks, no overlap', () => {
    const w0 = weekDays(NOW, 0);
    const w1 = weekDays(NOW, 1);
    expect(w0).toHaveLength(7);
    expect(w0[6]).toBe('2026-09-05');
    expect(w0[0]).toBe('2026-08-30');
    expect(w1[6]).toBe('2026-08-29');
    expect(new Set([...w0, ...w1]).size).toBe(14);
  });
});

describe('weekStats', () => {
  it('counts sessions, active days, minutes; avgBand null on empty week', () => {
    const s = [sess('2026-09-01'), sess('2026-09-01', 7.0), sess('2026-09-03', 6.0, 300)];
    const w = weekStats(s, NOW);
    expect(w.sessions).toBe(3);
    expect(w.activeDays).toBe(2);
    expect(w.minutes).toBe(9);
    expect(w.avgBand).toBe(6.5);
    expect(weekStats([], NOW).avgBand).toBeNull();
  });

  it('sessions outside the window are ignored', () => {
    expect(weekStats([sess('2026-08-20')], NOW).sessions).toBe(0);
  });
});

describe('trend honesty', () => {
  const thisWeek = [sess('2026-09-01', 7.0), sess('2026-09-02', 7.0), sess('2026-09-03', 7.0)];
  const lastWeek = [sess('2026-08-24', 6.5), sess('2026-08-25', 6.5), sess('2026-08-26', 6.5)];

  it(`needs ${TREND_MIN_SESSIONS}+ sessions in BOTH weeks`, () => {
    expect(buildDigest([...thisWeek, ...lastWeek.slice(0, 2)], NOW).bandDelta).toBeNull();
    expect(buildDigest([...thisWeek.slice(0, 2), ...lastWeek], NOW).bandDelta).toBeNull();
    expect(buildDigest([...thisWeek, ...lastWeek], NOW).bandDelta).toBe(0.5);
  });

  it('trend line admits insufficiency instead of inventing momentum', () => {
    const d = buildDigest(thisWeek, NOW);
    expect(d.trendLine).toMatch(/Not enough data/i);
  });

  it('down weeks are framed as normal, not failure', () => {
    const d = buildDigest([...thisWeek.map((s) => ({ ...s, band: 6.0 })), ...lastWeek], NOW);
    expect(d.bandDelta).toBe(-0.5);
    expect(d.trendLine).toMatch(/habits win/i);
  });
});

describe('headline branches are earned', () => {
  it('quiet week admits it', () => {
    expect(headlineFor(weekStats([], NOW), null)).toMatch(/quiet week/i);
  });

  it('big delta outranks everything; near-perfect week next', () => {
    const w = weekStats([sess('2026-09-01', 7)], NOW);
    expect(headlineFor(w, 0.5)).toMatch(/up 0\.5/i);
    const sixDays = ['2026-08-31', '2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-05'].map((d) => sess(d));
    expect(headlineFor(weekStats(sixDays, NOW), null)).toMatch(/6\/7 days/);
  });
});

describe('digestDims', () => {
  it('bars are clamped 0..100 with scales named; null extras omitted', () => {
    const w = weekStats([sess('2026-09-01', 6.5, 36000)], NOW); // 600 min
    const dims = digestDims(w, { listenBest: 0.92, shadowBest: null });
    expect(dims.find((d) => d.label.includes('minutes'))!.value).toBe(100);
    expect(dims.find((d) => d.label === 'Listening best')!.value).toBe(92);
    expect(dims.some((d) => d.label === 'Shadowing best')).toBe(false);
    for (const d of dims) {
      expect(d.value).toBeGreaterThanOrEqual(0);
      expect(d.value).toBeLessThanOrEqual(100);
    }
  });
});
