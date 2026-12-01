import type { LedgerEvent } from '@/lib/ledger/store';
import { foldTeacherDigest, foldDailyMinutes, foldStreak } from '@/lib/ledger/folds';

/**
 * Teacher weekly digest (FUTURE-OPTIONS #4) — clipboard-first.
 *
 * Folds this device's practice ledger into a WhatsApp-ready text block a
 * teacher (or the learner themself) can paste anywhere. No email infra, no
 * server: the ledger is the source, the clipboard is the transport. When
 * Supabase creds land, the same builder runs over org-wide events unchanged.
 */

export interface DigestData {
  name: string;
  days: number;
  totalMinutes: number;
  activeDays: number;
  streak: number;
  struggles: [string, number][];
}

export function buildDigestData(events: LedgerEvent[], name: string, dailyGoalMin: number, days = 7, now = Date.now()): DigestData {
  const cutoff = now - days * 24 * 3600 * 1000;
  const recent = events.filter((e) => e.type !== 'ai.usage' && Date.parse(e.at) >= cutoff);
  const daily = foldDailyMinutes(recent);
  const totalMinutes = Math.round(Object.values(daily).reduce((a, b) => a + b, 0));
  const struggles = Object.entries(foldTeacherDigest(events, days, now)).sort((a, b) => b[1] - a[1]).slice(0, 3) as [string, number][];
  return {
    name,
    days,
    totalMinutes,
    activeDays: Object.keys(daily).length,
    streak: foldStreak(events, dailyGoalMin, new Date(now)),
    struggles,
  };
}

const LABELS: Record<string, string> = {
  fluency: 'fluency', fillers: 'filler words', grammar: 'grammar', vocabulary: 'vocabulary',
  pronunciation: 'pronunciation', pace: 'speaking pace', clarity: 'clarity',
};

export function renderDigestText(d: DigestData): string {
  const lines = [
    `📋 OsynLearn weekly digest — ${d.name}`,
    `Practice: ${d.totalMinutes} min across ${d.activeDays} day${d.activeDays === 1 ? '' : 's'} (last ${d.days} days)${d.streak > 0 ? ` · ${d.streak}-day streak` : ''}`,
  ];
  if (d.struggles.length) {
    lines.push(`Working on: ${d.struggles.map(([k, n]) => `${LABELS[k] ?? k} (×${n})`).join(', ')}`);
  }
  if (d.activeDays === 0) {
    lines.push('No practice recorded this week — a 10-minute rep restarts the habit.');
  } else if (d.activeDays >= 5) {
    lines.push('Consistency is excellent — keep the same rhythm.');
  } else {
    lines.push(`Next week's push: ${Math.min(7, d.activeDays + 2)} active days.`);
  }
  lines.push('— sent from OsynLearn (on-device data, nothing uploaded)');
  return lines.join('\n');
}
