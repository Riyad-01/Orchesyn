import { describe, it, expect } from 'vitest';
import { buildWeeklyReportCard, mondayOf } from './report-card';
import type { Session } from '@/types';
import type { SrsCard } from '@/lib/scoring/srs';

const NOW = new Date(); // engine uses the real clock elsewhere; stay relative
const at = (daysAgo: number, h = 10) => {
  const d = new Date(NOW); d.setDate(d.getDate() - daysAgo); d.setHours(h, 0, 0, 0);
  return d.toISOString();
};
const mk = (id: string, daysAgo: number, band = 6, spokenSec = 600): Session =>
  ({ id, userId: 'u', mode: 'free-talk', title: 't', status: 'completed', startedAt: at(daysAgo),
     spokenSec, overall: 75, band, dimensionScores: {}, reportId: `r${id}` }) as unknown as Session;

describe('weekly report card', () => {
  it('mondayOf always lands on Monday', () => {
    for (let i = 0; i < 7; i++) {
      const d = new Date(NOW); d.setDate(d.getDate() + i);
      expect(mondayOf(d).getDay()).toBe(1);
    }
  });

  it('only counts completed sessions inside the current week', () => {
    const monday = mondayOf(NOW);
    const daysIntoWeek = Math.floor((NOW.getTime() - monday.getTime()) / 86_400_000);
    const inWeek = [mk('a', 0), mk('b', Math.min(daysIntoWeek, 0))];
    const outside = [mk('old', daysIntoWeek + 3)];
    const abandoned = { ...mk('x', 0), status: 'abandoned' } as unknown as Session;
    const card = buildWeeklyReportCard([...inWeek, ...outside, abandoned], [], NOW);
    expect(card.sessions).toBe(2);
    expect(card.minutes).toBe(20);
    expect(card.bestBand).toBe(6);
  });

  it('a thin week is flagged as a nudge, not dressed up as a report', () => {
    const card = buildWeeklyReportCard([mk('only', 0)], [], NOW);
    expect(card.thin).toBe(true);
  });

  it('focus priority: dip beats plateau beats leeches beats consistency', () => {
    // dipping history
    const dip = [6.5, 6.5, 6.0, 6.0, 5.5, 5.5].map((b, i) => mk(`d${i}`, 5 - i, b));
    expect(buildWeeklyReportCard(dip, [], NOW).focus).toContain('re-anchor');
    // leeches with healthy trend
    const leechCards: SrsCard[] = [{ id: 'l', due: Date.now(), interval: 0, reps: 0, lapses: 4 }];
    const climb = [5.0, 5.5, 5.5, 6.0, 6.5, 7.0].map((b, i) => mk(`c${i}`, 5 - i, b));
    expect(buildWeeklyReportCard(climb, leechCards, NOW).focus).toContain('stubborn word');
  });

  it('retention flows through from SRS v2 stats', () => {
    const cards: SrsCard[] = [
      { id: 'kept', due: Date.now() + 5 * 86_400_000, interval: 10, reps: 3, lapses: 0 },
      { id: 'lost', due: Date.now() - 40 * 86_400_000, interval: 2, reps: 1, lapses: 0 },
    ];
    const card = buildWeeklyReportCard([], cards, NOW);
    expect(card.retention).toBe(0.5);
  });
});
