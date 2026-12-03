import { describe, expect, it } from 'vitest';
import type { LedgerEvent } from '@/lib/ledger/store';
import {
  buildLearnerPulse,
  classPulseCsv,
  classPulseDigest,
  decodePulse,
  encodePulse,
  foldClassPulses,
  parseStoredPulses,
  recentWeekStarts,
  upsertPulse,
  weekStartUtc,
} from './pulse-pure';

const ID_A = 'p_0123456789abcdef0123456789abcdef';
const ID_B = 'p_1123456789abcdef0123456789abcdef';
const ID_C = 'p_2123456789abcdef0123456789abcdef';
const ev = (id: string, at: string, minutes: number, band?: number, extra: Record<string, unknown> = {}): LedgerEvent => ({
  id,
  type: 'session.completed',
  at,
  v: 1,
  payload: { minutes, ...(band === undefined ? {} : { band }), ...extra },
});

describe('manual centre pulse: UTC aggregation, consented payload only', () => {
  const now = new Date('2026-09-05T12:00:00.000Z');

  it('finds Monday week boundaries across Sunday and Monday', () => {
    expect(weekStartUtc('2026-09-06')).toBe('2026-08-31');
    expect(weekStartUtc('2026-09-07')).toBe('2026-09-07');
    expect(recentWeekStarts(now)).toEqual(['2026-08-10', '2026-08-17', '2026-08-24', '2026-08-31']);
  });

  it('folds only completed practice from the last four weeks, and only into aggregates', () => {
    const pulse = buildLearnerPulse([
      ev('s1', '2026-08-31T02:00:00.000Z', 8.25, 6.0, { transcript: 'PRIVATE', topic: 'private topic' }),
      ev('s2', '2026-09-02T08:00:00.000Z', 12, 6.5),
      { ...ev('c1', '2026-09-02T09:00:00.000Z', 5), type: 'coach.completed' },
      ev('old', '2026-08-01T09:00:00.000Z', 40, 8),
      ev('future', '2026-09-08T09:00:00.000Z', 40, 8),
      { ...ev('ai', '2026-09-03T09:00:00.000Z', 10, 8), type: 'ai.usage' },
    ], ID_A, now);
    const thisWeek = pulse.weeks.find((w) => w.weekStart === '2026-08-31')!;
    expect(thisWeek).toEqual({ weekStart: '2026-08-31', minutes: 25.25, sessions: 3, activeDays: 2, avgBand: 6.3, bandSamples: 2 });
    expect(pulse.lastActiveDay).toBe('2026-09-02');
    expect(JSON.stringify(pulse)).not.toContain('PRIVATE');
    expect(JSON.stringify(pulse)).not.toContain('private topic');
  });

  it('round-trips a small OP1 share code and detects accidental corruption', () => {
    const pulse = buildLearnerPulse([ev('s1', '2026-09-03T09:00:00.000Z', 7, 6)], ID_A, now);
    const code = encodePulse(pulse);
    expect(code).toMatch(/^OP1\.[A-Za-z0-9_-]+\.[a-z0-9]+$/);
    expect(decodePulse(code)).toEqual(pulse);
    expect(decodePulse(`${code.slice(0, -1)}${code.endsWith('a') ? 'b' : 'a'}`)).toBeNull();
    expect(decodePulse('junk')).toBeNull();
    expect(decodePulse('x'.repeat(5000))).toBeNull();
  });

  it('rejects structurally invalid or overclaiming payloads after checksum matches', () => {
    const pulse = buildLearnerPulse([], ID_A, now);
    // Corrupt a schema field but recompute the non-secret checksum: structural
    // validation, not just the checksum, must reject it.
    const decoded = decodePulse(encodePulse(pulse))!;
    const malformed = { ...decoded, weeks: [{ ...decoded.weeks[0], activeDays: 99 }, ...decoded.weeks.slice(1)] };
    const payload = btoa(JSON.stringify(malformed)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    let h = 0x811c9dc5;
    for (let i = 0; i < payload.length; i++) { h ^= payload.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    expect(decodePulse(`OP1.${payload}.${h.toString(36)}`)).toBeNull();
  });

  it('deduplicates and never lets an older share overwrite a newer snapshot', () => {
    const a = buildLearnerPulse([ev('s1', '2026-09-03T09:00:00.000Z', 7, 6)], ID_A, now);
    const newer = buildLearnerPulse([ev('s2', '2026-09-04T09:00:00.000Z', 9, 6.5)], ID_A, new Date('2026-09-06T12:00:00.000Z'));
    expect(upsertPulse([], a).status).toBe('added');
    expect(upsertPulse([newer], a)).toEqual({ pulses: [newer], status: 'older' });
    expect(upsertPulse([a], a)).toEqual({ pulses: [a], status: 'unchanged' });
    expect(upsertPulse([a], newer).status).toBe('updated');
  });

  it('folds a cohort, reports seat activity, and suppresses low-sample band averages', () => {
    const a = buildLearnerPulse([ev('a', '2026-09-03T09:00:00.000Z', 10, 6)], ID_A, now);
    const b = buildLearnerPulse([ev('b', '2026-09-04T09:00:00.000Z', 20, 7)], ID_B, now);
    const c = buildLearnerPulse([ev('c', '2026-09-05T09:00:00.000Z', 30, 6.5)], ID_C, now);
    const summary = foldClassPulses([a, b], now);
    const thisWeek = summary.weeks.find((w) => w.weekStart === '2026-08-31')!;
    expect(summary.learners).toBe(2);
    expect(summary.activeSeats7d).toBe(2);
    expect(thisWeek).toMatchObject({ reporters: 2, activeLearners: 2, minutes: 30, sessions: 2, minutesPerReporter: 15, avgBand: null, bandLearners: 2 });
    expect(foldClassPulses([a, b, c], now).weeks.find((w) => w.weekStart === '2026-08-31')?.avgBand).toBe(6.5);
  });

  it('teacher digest uses the last complete UTC week and stays aggregate-only', () => {
    const people = [ID_A, ID_B, ID_C].map((id, i) => buildLearnerPulse([
      ev(`s-${i}`, `2026-08-${25 + i}T09:00:00.000Z`, 10 + i, 6 + i * 0.5),
    ], id, now));
    const digest = classPulseDigest(foldClassPulses(people, now));
    expect(digest).toContain('week of 2026-08-24');
    expect(digest).toContain('3 active learner(s)');
    expect(digest).toContain('Average band 6.5 (3 learner reports)');
    expect(digest).not.toContain('p_');
    expect(classPulseDigest(foldClassPulses(people.slice(0, 2), now))).toContain('Band average withheld — 2/3');
  });

  it('CSV is aggregate-only and has a stable, parseable header', () => {
    const a = buildLearnerPulse([ev('a', '2026-09-03T09:00:00.000Z', 10, 6, { transcript: 'secret transcript' })], ID_A, now);
    const csv = classPulseCsv(foldClassPulses([a], now));
    expect(csv.split('\r\n')[0]).toBe('"week_start_utc","reporters","active_learners","practice_minutes_total","minutes_per_reporter","practice_sessions","avg_band","band_learners"');
    expect(csv).not.toContain('p_');
    expect(csv).not.toContain('secret transcript');
    expect(csv).not.toContain('transcript');
  });

  it('stored garbage rows are dropped as a unit per row', () => {
    const a = buildLearnerPulse([], ID_A, now);
    expect(parseStoredPulses([a, null, { ...a, participantId: 'teacher@example.com' }])).toEqual([a]);
  });
});
