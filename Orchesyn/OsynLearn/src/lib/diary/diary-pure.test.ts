import { describe, expect, it } from 'vitest';
import {
  DIARY_PROMPTS,
  promptOfTheDay,
  dayKey,
  diaryStreak,
  wpm,
  paceTrend,
  comparePick,
  prunePlan,
  COMPARE_MIN_GAP_DAYS,
  MAX_ENTRIES,
  type DiaryMeta,
} from './diary-pure';

const meta = (id: string, day: string, durationSec = 28, words = 60): DiaryMeta => ({
  id,
  day,
  createdAt: day + 'T10:00:00Z',
  durationSec,
  words,
  transcript: 'x '.repeat(words).trim(),
});

describe('daily prompt', () => {
  it('is deterministic per day and rotates across the bank', () => {
    expect(promptOfTheDay('2026-09-05')).toBe(promptOfTheDay('2026-09-05'));
    const seen = new Set<string>();
    for (let i = 0; i < DIARY_PROMPTS.length; i++) {
      const d = new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10);
      seen.add(promptOfTheDay(d));
    }
    expect(seen.size).toBe(DIARY_PROMPTS.length);
  });
});

describe('streak', () => {
  it('counts consecutive days ending today', () => {
    const m = [meta('a', '2026-09-03'), meta('b', '2026-09-04'), meta('c', '2026-09-05')];
    expect(diaryStreak(m, '2026-09-05T12:00:00Z')).toBe(3);
  });

  it('yesterday keeps the streak alive, a gap kills it', () => {
    const m = [meta('a', '2026-09-03'), meta('b', '2026-09-04')];
    expect(diaryStreak(m, '2026-09-05T12:00:00Z')).toBe(2); // not recorded today yet
    expect(diaryStreak(m, '2026-09-07T12:00:00Z')).toBe(0); // gap
    expect(diaryStreak([], '2026-09-05T00:00:00Z')).toBe(0);
  });
});

describe('wpm + pace trend honesty', () => {
  it('refuses wpm for clips too short to mean anything', () => {
    expect(wpm({ words: 10, durationSec: 3 })).toBeNull();
    expect(wpm({ words: 0, durationSec: 30 })).toBeNull();
    expect(wpm({ words: 60, durationSec: 30 })).toBe(120);
  });

  it('needs 6 measurable entries over 14+ days, else null', () => {
    const few = [meta('a', '2026-09-01'), meta('b', '2026-09-20')];
    expect(paceTrend(few)).toBeNull();
    const crowded = Array.from({ length: 6 }, (_, i) => meta(`c${i}`, `2026-09-0${i + 1}`)); // 6 days span
    expect(paceTrend(crowded)).toBeNull();
  });

  it('reports early vs late averages across the span', () => {
    const m = [
      meta('a', '2026-08-01', 30, 50), // 100 wpm
      meta('b', '2026-08-03', 30, 50),
      meta('c', '2026-08-05', 30, 50),
      meta('d', '2026-08-20', 30, 65), // 130 wpm
      meta('e', '2026-08-22', 30, 65),
      meta('f', '2026-08-24', 30, 65),
    ];
    const t = paceTrend(m)!;
    expect(t.early).toBe(100);
    expect(t.late).toBe(130);
    expect(t.delta).toBe(30);
  });
});

describe('Then vs Now', () => {
  it(`unlocks only after ${COMPARE_MIN_GAP_DAYS} days of gap`, () => {
    expect(comparePick([meta('a', '2026-09-01'), meta('b', '2026-09-10')])).toBeNull();
    const pick = comparePick([meta('a', '2026-09-01'), meta('mid', '2026-09-08'), meta('b', '2026-09-15')]);
    expect(pick).not.toBeNull();
    expect(pick!.then.id).toBe('a');
    expect(pick!.now.id).toBe('b');
  });

  it('needs at least two entries', () => {
    expect(comparePick([meta('a', '2026-09-01')])).toBeNull();
  });
});

describe('prune policy — milestones are sacred', () => {
  it('does nothing under the cap', () => {
    expect(prunePlan([meta('a', '2026-09-01')])).toEqual([]);
  });

  it('never deletes the first entry, first-of-month entries, or the newest 30', () => {
    // 100 daily entries spanning ~4 months
    const metas: DiaryMeta[] = [];
    const d = new Date(Date.UTC(2026, 4, 1));
    for (let i = 0; i < MAX_ENTRIES + 10; i++) {
      metas.push(meta(`e${i}`, d.toISOString().slice(0, 10)));
      d.setUTCDate(d.getUTCDate() + 1);
    }
    const doomed = new Set(prunePlan(metas));
    expect(doomed.size).toBe(10); // exactly the excess
    expect(doomed.has('e0')).toBe(false); // first ever
    const sorted = [...metas].sort((a, b) => a.day.localeCompare(b.day));
    const firstOfMonths = new Set<string>();
    const seen = new Set<string>();
    for (const m of sorted) {
      const month = m.day.slice(0, 7);
      if (!seen.has(month)) {
        seen.add(month);
        firstOfMonths.add(m.id);
      }
    }
    for (const id of firstOfMonths) expect(doomed.has(id), id).toBe(false);
    for (const m of sorted.slice(-30)) expect(doomed.has(m.id), m.id).toBe(false);
  });
});
