import { describe, it, expect } from 'vitest';
import { MemoryLedger, type LedgerEvent } from './store';
import { foldDailyMinutes, foldStreak, foldBandHistory, foldTeacherDigest, foldAiCalls } from './folds';

const ev = (type: LedgerEvent['type'], id: string, at: string, payload: Record<string, unknown>): LedgerEvent =>
  ({ id, type, at, v: 1, payload });

describe('ledger store (U3)', () => {
  it('append is idempotent by event id — replays are harmless', async () => {
    const l = new MemoryLedger();
    expect(await l.append(ev('session.completed', 's1', '2026-09-01T10:00:00Z', { minutes: 10 }))).toBe(true);
    expect(await l.append(ev('session.completed', 's1', '2026-09-01T10:00:00Z', { minutes: 10 }))).toBe(false);
    expect(await l.count()).toBe(1);
  });
  it('events are immutable once stored', async () => {
    const l = new MemoryLedger();
    await l.append(ev('session.completed', 's1', '2026-09-01T10:00:00Z', { minutes: 10 }));
    const [e] = await l.list();
    expect(() => { (e as { at: string }).at = 'tampered'; }).toThrow();
  });
});

describe('folds are the views (U3)', () => {
  const log: LedgerEvent[] = [
    ev('session.completed', 'a', '2026-09-01T09:00:00Z', { minutes: 12, band: 5.5, struggles: ['fluency', 'fillers'] }),
    ev('session.completed', 'b', '2026-09-02T09:00:00Z', { minutes: 11, band: 6.0, struggles: ['fillers'] }),
    ev('coach.completed', 'c', '2026-09-02T18:00:00Z', { minutes: 4 }),
    ev('session.completed', 'd', '2026-09-03T09:00:00Z', { minutes: 15, band: 6.5, struggles: ['grammar'] }),
    ev('ai.usage', 'u1', '2026-09-02T09:01:00Z', { costUsd: 0.002, cached: false }),
    ev('ai.usage', 'u2', '2026-09-02T09:05:00Z', { costUsd: 0.002, cached: true }),
    ev('ai.usage', 'u3', '2026-08-15T09:00:00Z', { costUsd: 0.004, cached: false }),
  ];

  it('daily minutes: sums sessions+coach, ignores ai.usage', () => {
    expect(foldDailyMinutes(log)).toEqual({ '2026-09-01': 12, '2026-09-02': 15, '2026-09-03': 15 });
  });

  it('streak counts consecutive goal-met days ending today', () => {
    expect(foldStreak(log, 10, new Date('2026-09-03T20:00:00Z'))).toBe(3);
  });

  it('streak survives "today not practised yet"', () => {
    expect(foldStreak(log, 10, new Date('2026-09-04T08:00:00Z'))).toBe(3);
  });

  it('streak breaks on a missed day', () => {
    expect(foldStreak(log, 10, new Date('2026-09-06T08:00:00Z'))).toBe(0);
  });

  it('goal matters: a 14-minute goal drops day 1 (12 min) but keeps day 2 (11+4 coach)', () => {
    expect(foldStreak(log, 14, new Date('2026-09-03T20:00:00Z'))).toBe(2);
  });

  it('band history is chronological and skips unbanded events', () => {
    expect(foldBandHistory(log).map((x) => x.band)).toEqual([5.5, 6.0, 6.5]);
  });

  it('teacher digest counts struggles in the window', () => {
    const d = foldTeacherDigest(log, 7, Date.parse('2026-09-03T20:00:00Z'));
    expect(d).toEqual({ fluency: 1, fillers: 2, grammar: 1 });
  });

  it('teacher digest window excludes old events', () => {
    const d = foldTeacherDigest(log, 1, Date.parse('2026-09-03T20:00:00Z'));
    expect(d).toEqual({ grammar: 1 });
  });

  it('ai fold: cache hits are free, other months excluded (U4 parity)', () => {
    expect(foldAiCalls(log, '2026-09')).toEqual({ calls: 1, costUsd: 0.002 });
    expect(foldAiCalls(log, '2026-08')).toEqual({ calls: 1, costUsd: 0.004 });
  });
});
