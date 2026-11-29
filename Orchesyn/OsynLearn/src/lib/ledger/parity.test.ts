import { describe, it, expect } from 'vitest';
import { compareParity } from './parity';
import type { LedgerEvent } from './store';
import type { Session } from '@/types';

// computeStreak reads the real system clock, so all test dates are relative to it
const NOW = new Date();
const dLocal = (offset: number): string => {
  const d = new Date(NOW);
  d.setDate(d.getDate() - offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const D0 = dLocal(0), D1 = dLocal(1), D2 = dLocal(2);
const dayAt = (d: string, h = 10) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00`).toISOString();

function session(id: string, day: string, spokenSec: number): Session {
  return {
    id, userId: 'u', mode: 'free-talk', title: 't', status: 'completed',
    startedAt: dayAt(day), finishedAt: dayAt(day, 11), spokenSec,
    overall: 70, band: 6, dimensionScores: {}, reportId: `r-${id}`,
  } as unknown as Session;
}

const ev = (id: string, day: string, minutes: number, type: LedgerEvent['type'] = 'session.completed'): LedgerEvent =>
  ({ id: `${type}:${id}`, type, at: dayAt(day), v: 1, payload: { minutes } });

describe('U3 parity mode', () => {
  it('perfect double-writes => parity on streak and minutes', () => {
    const days = [D2, D1, D0];
    const sessions = days.map((d, i) => session(`s${i}`, d, 720)); // 12 spoken min
    const events = days.map((d, i) => ev(`s${i}`, d, 12));
    const r = compareParity(events, sessions, 10, NOW);
    expect(r.legacyStreak).toBe(3);
    expect(r.ledgerStreak).toBe(3);
    expect(r.streakParity).toBe(true);
    expect(r.legacyMinutesToday).toBe(12);
    expect(r.ledgerMinutesToday).toBe(12);
    expect(r.minutesParity).toBe(true);
  });

  it('insufficient coverage => parity is "not comparable", NOT a failure', () => {
    // legacy knows a 3-day streak; ledger only started today
    const sessions = [D2, D1, D0].map((d, i) => session(`s${i}`, d, 720));
    const events = [ev('s2', D0, 12)];
    const r = compareParity(events, sessions, 10, NOW);
    expect(r.legacyStreak).toBe(3);
    expect(r.coverageDays).toBe(1);
    expect(r.streakParity).toBeNull();
  });

  it('empty ledger => nothing comparable', () => {
    const r = compareParity([], [session('s0', D0, 720)], 10, NOW);
    expect(r.events).toBe(0);
    expect(r.streakParity).toBeNull();
  });

  it('coach minutes are excluded from parity but reported as the candidate', () => {
    // day 2 only qualifies WITH coach minutes
    const sessions = [session('s0', D1, 720), session('s1', D0, 720)];
    const events = [
      ev('s0', D1, 12),
      ev('s1', D0, 12),
      ev('c0', D2, 15, 'coach.completed'), // extends streak only in the candidate
      ev('sX', D2, 2), // 2 session-minutes two days ago: below goal
    ];
    const r = compareParity(events, sessions, 10, NOW);
    expect(r.legacyStreak).toBe(2);
    expect(r.ledgerStreak).toBe(2); // like-for-like: coach excluded
    expect(r.streakParity).toBe(true);
    expect(r.ledgerStreakWithCoach).toBe(3); // the candidate behaviour, visible
  });

  it('a REAL divergence (missed shadow write) is caught', () => {
    const sessions = [session('s0', D1, 720), session('s1', D0, 720)];
    const events = [ev('s0', D1, 12)]; // today's write lost
    const r = compareParity(events, sessions, 10, NOW);
    expect(r.streakParity).toBe(false);
    expect(r.minutesParity).toBe(false);
  });

  it('abandoned sessions never count on the legacy side (writer only logs completions)', () => {
    const abandoned = { ...session('s9', D0, 720), status: 'abandoned' } as unknown as Session;
    const r = compareParity([], [abandoned], 10, NOW);
    expect(r.legacyStreak).toBe(0);
    expect(r.legacyMinutesToday).toBe(0);
  });
});
