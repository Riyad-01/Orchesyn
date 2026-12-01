import { describe, it, expect } from 'vitest';
import { buildDigestData, renderDigestText } from './teacher-digest';
import type { LedgerEvent } from '@/lib/ledger/store';

const NOW = Date.now();
const at = (daysAgo: number) => new Date(NOW - daysAgo * 86_400_000).toISOString();
const ev = (id: string, daysAgo: number, minutes: number, struggles: string[] = []): LedgerEvent =>
  ({ id: `session.completed:${id}`, type: 'session.completed', at: at(daysAgo), v: 1, payload: { minutes, struggles } });

describe('teacher digest', () => {
  it('folds the window: totals, active days, top struggles ranked', () => {
    const events = [
      ev('a', 1, 12, ['fillers', 'grammar']),
      ev('b', 2, 10, ['fillers']),
      ev('c', 30, 99, ['pace']), // outside window
      { id: 'ai.usage:x', type: 'ai.usage', at: at(1), v: 1, payload: { costUsd: 1 } } as LedgerEvent,
    ];
    const d = buildDigestData(events, 'Rafi', 10, 7, NOW);
    expect(d.totalMinutes).toBe(22);
    expect(d.activeDays).toBe(2);
    expect(d.struggles[0]).toEqual(['fillers', 2]);
    expect(d.struggles.find(([k]) => k === 'pace')).toBeUndefined();
  });

  it('renders a paste-ready block with honest coaching line', () => {
    const txt = renderDigestText(buildDigestData([ev('a', 1, 15, ['grammar'])], 'Rafi', 10, 7, NOW));
    expect(txt).toContain('Rafi');
    expect(txt).toContain('15 min');
    expect(txt).toContain('grammar (×1)');
    expect(txt).toContain('active days'); // the push line
    expect(txt).toContain('nothing uploaded');
  });

  it('empty week says so instead of pretending', () => {
    const txt = renderDigestText(buildDigestData([], 'Rafi', 10, 7, NOW));
    expect(txt).toContain('No practice recorded this week');
  });
});
