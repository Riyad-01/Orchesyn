import { describe, it, expect } from 'vitest';
import { exportSnapshot, importSnapshot, validateEnvelope, ENVELOPE_APP, MAX_IMPORT_BYTES, type EnumerableKV } from './portability';
import { quotaReport, pruneDiagnostics, guardQuota, QUOTA_BUDGET_BYTES } from './quota';
import { promotionVerdict, PROMOTION_MIN_GREEN, type ParityReport } from '@/lib/ledger/parity';

function memStorage(seed: Record<string, string> = {}): EnumerableKV {
  const m = new Map(Object.entries(seed));
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}

describe('U8 portability', () => {
  it('round-trip: export → import restores every learner key', () => {
    const src = memStorage({
      'stim:profile:guest': '{"name":"Prova"}',
      'stim:sessions:guest': '[{"id":"s1"}]',
      'osyn:srs': '[{"id":"v1"}]',
      'osyn:schema': '1',
      'osyn:obs:vitals': '[1,2,3]', // diagnostics — must NOT export
      'random:junk': 'x',           // foreign — must NOT export
    });
    const env = exportSnapshot(src, new Date('2026-09-05T00:00:00Z'));
    expect(Object.keys(env.keys).sort()).toEqual(['osyn:schema', 'osyn:srs', 'stim:profile:guest', 'stim:sessions:guest']);
    expect(env.schemaVersion).toBe(1);
    const dst = memStorage();
    const res = importSnapshot(dst, JSON.parse(JSON.stringify(env)));
    expect(res).toEqual({ ok: true, restored: 4 });
    expect(dst.getItem('stim:profile:guest')).toBe('{"name":"Prova"}');
  });

  it.each([
    ['foreign app', { app: 'other', version: 1, keys: { 'stim:x': '1' } }, 'not-osynlearn'],
    ['future version', { app: ENVELOPE_APP, version: 99, keys: { 'stim:x': '1' } }, 'newer-version'],
    ['empty keys', { app: ENVELOPE_APP, version: 1, keys: {} }, 'empty'],
    ['non-exportable key smuggled in', { app: ENVELOPE_APP, version: 1, keys: { 'evil:key': 'x' } }, 'malformed'],
    ['non-string value', { app: ENVELOPE_APP, version: 1, keys: { 'stim:x': 5 } }, 'malformed'],
    ['garbage', 'not-json-object', 'malformed'],
  ])('rejects %s whole — no partial restores', (_n, raw, reason) => {
    const dst = memStorage();
    const res = importSnapshot(dst, raw);
    expect(res).toEqual({ ok: false, reason });
    expect(dst.length).toBe(0);
  });

  it('rejects oversized payloads before touching storage', () => {
    const res = validateEnvelope({ app: ENVELOPE_APP, version: 1, keys: { 'stim:big': 'x'.repeat(MAX_IMPORT_BYTES) } });
    expect(res).toEqual({ ok: false, reason: 'too-large' });
  });
});

describe('U9 quota guard', () => {
  it('reports usage and the top offenders', () => {
    const s = memStorage({ 'stim:big': 'x'.repeat(1000), 'stim:small': 'y' });
    const r = quotaReport(s);
    expect(r.usedBytes).toBeGreaterThan(2000); // UTF-16 ×2
    expect(r.topKeys[0].key).toBe('stim:big');
    expect(r.warn).toBe(false);
  });

  it('prunes diagnostics to emergency sizes, learner data untouched', () => {
    const s = memStorage({
      'osyn:obs:vitals': JSON.stringify(Array.from({ length: 200 }, (_, i) => i)),
      'stim:sessions:guest': JSON.stringify(Array.from({ length: 500 }, (_, i) => i)),
    });
    const touched = pruneDiagnostics(s);
    expect(touched).toEqual(['osyn:obs:vitals']);
    expect(JSON.parse(s.getItem('osyn:obs:vitals')!)).toHaveLength(50);
    expect(JSON.parse(s.getItem('stim:sessions:guest')!)).toHaveLength(500);
  });

  it('a corrupt diagnostic ring is dropped, never crashes the guard', () => {
    const s = memStorage({ 'osyn:obs:errors': '{corrupt' });
    expect(() => pruneDiagnostics(s)).not.toThrow();
    expect(s.getItem('osyn:obs:errors')).toBeNull();
  });

  it('guardQuota prunes only when the budget is threatened', () => {
    const quiet = memStorage({ 'osyn:analytics': JSON.stringify(Array.from({ length: 300 }, () => 'e')) });
    guardQuota(quiet);
    expect(JSON.parse(quiet.getItem('osyn:analytics')!)).toHaveLength(300); // under budget → untouched
    const loud = memStorage({
      'osyn:analytics': JSON.stringify(Array.from({ length: 300 }, () => 'e')),
      'stim:filler': 'x'.repeat(QUOTA_BUDGET_BYTES / 2), // ×2 UTF-16 → over the warn line
    });
    const r = guardQuota(loud);
    expect(r.warn).toBe(true);
    expect(JSON.parse(loud.getItem('osyn:analytics')!)).toHaveLength(100);
  });
});

describe('U3 promotion criteria', () => {
  const report = (streakParity: boolean | null, minutesParity = true): ParityReport =>
    ({ at: '2026-09-05T00:00:00Z', events: 10, earliestEventAt: null, coverageDays: 9, legacyStreak: 3, ledgerStreak: 3, ledgerStreakWithCoach: 3, legacyMinutesToday: 10, ledgerMinutesToday: 10, streakParity, minutesParity });

  it('ready after N consecutive green reports', () => {
    const v = promotionVerdict(Array.from({ length: PROMOTION_MIN_GREEN }, () => report(true)));
    expect(v.ready).toBe(true);
    expect(v.greenRuns).toBe(PROMOTION_MIN_GREEN);
  });

  it('one divergence resets the clock', () => {
    const history = [report(true), report(false), report(true), report(true), report(true), report(true)];
    expect(promotionVerdict(history).greenRuns).toBe(1);
    expect(promotionVerdict(history).ready).toBe(false);
  });

  it('a diverged LATEST report demands investigation', () => {
    const v = promotionVerdict([report(false), report(true)]);
    expect(v.ready).toBe(false);
    expect(v.reason).toContain('investigate');
  });

  it('insufficient coverage is "building", not failure', () => {
    const v = promotionVerdict([report(null)]);
    expect(v.ready).toBe(false);
    expect(v.reason).toContain('Coverage');
  });

  it('empty history explains itself', () => {
    expect(promotionVerdict([]).reason).toContain('No parity reports');
  });
});
