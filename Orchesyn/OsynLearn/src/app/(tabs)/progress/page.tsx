'use client';

import Link from 'next/link';
import { BookMarked, History as HistoryIcon, LineChart } from 'lucide-react';
import { Card } from '@/components/ui';
import { useApp } from '@/lib/store/app';
import { useT } from '@/lib/i18n/use-t';
import { historyStats } from '@/lib/insights/history-stats';
import { overallUnseenAccuracy, unseenAccuracy } from '@/lib/insights/mastery';
import { buildWeeklyReportCard } from '@/lib/insights/report-card';
import { renderShareCard, shareCard } from '@/lib/share/card';
import type { SrsCard } from '@/lib/scoring/srs';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui';
import { SharePulseCard } from '@/components/centre/share-pulse';

function readSrsDecks(): SrsCard[] {
  try {
    const a = JSON.parse(window.localStorage.getItem('osyn:srs') ?? '[]') as SrsCard[];
    const b = JSON.parse(window.localStorage.getItem('osyn:wordbank-srs') ?? '[]') as SrsCard[];
    return [...a, ...b];
  } catch { return []; }
}

function WeeklyCard() {
  const { profile, sessions, streak } = useApp();
  const [shareState, setShareState] = useState<'idle' | 'busy' | 'shared' | 'downloaded'>('idle');
  const card = useMemo(() => buildWeeklyReportCard(sessions, typeof window === 'undefined' ? [] : readSrsDecks()), [sessions]);
  const share = async () => {
    setShareState('busy');
    try {
      const url = await renderShareCard({
        name: profile?.name ?? 'OsynLearn learner',
        headline: card.bestBand ? `Week of ${card.weekOf} · best band ${card.bestBand.toFixed(1)}` : `Week of ${card.weekOf}`,
        subtitle: `${card.minutes} min · ${card.activeDays} active day${card.activeDays === 1 ? '' : 's'} · ${card.sessions} sessions`,
        dims: card.retention !== null ? [{ label: 'vocab retained', value: Math.round(card.retention * 100) }] : [],
        streak: streak.current || undefined,
        footer: card.trend.verdict === 'improving' ? 'Trending up 📈 — OsynLearn' : 'OsynLearn — Learn more. Become more.',
      });
      setShareState(await shareCard(url, `osynlearn-week-${card.weekOf}.png`, 'My OsynLearn week'));
    } catch { setShareState('idle'); }
  };
  if (card.thin) {
    return (
      <Card className="p-4">
        <p className="text-xs font-extrabold uppercase tracking-widest text-muted">This week</p>
        <p className="mt-1.5 text-sm text-muted">{card.sessions === 0 ? 'No sessions yet this week — the report card starts after your first rep.' : 'One session so far — one more and this becomes a real report card.'}</p>
      </Card>
    );
  }
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-extrabold uppercase tracking-widest text-muted">Weekly report card · {card.weekOf}</p>
        <Button variant="secondary" size="sm" onClick={() => void share()} disabled={shareState === 'busy'}>
          {shareState === 'busy' ? 'Rendering…' : shareState === 'shared' ? 'Shared ✓' : shareState === 'downloaded' ? 'Saved ✓' : 'Share card'}
        </Button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl bg-surface2/70 p-2.5 text-center"><p className="text-sm font-extrabold text-ink">{card.minutes}</p><p className="text-[10px] font-bold text-faint">minutes</p></div>
        <div className="rounded-xl bg-surface2/70 p-2.5 text-center"><p className="text-sm font-extrabold text-ink">{card.activeDays}/7</p><p className="text-[10px] font-bold text-faint">active days</p></div>
        <div className="rounded-xl bg-surface2/70 p-2.5 text-center"><p className="text-sm font-extrabold text-ink">{card.bestBand ? card.bestBand.toFixed(1) : '—'}</p><p className="text-[10px] font-bold text-faint">best band</p></div>
        <div className="rounded-xl bg-surface2/70 p-2.5 text-center"><p className="text-sm font-extrabold text-ink">{card.retention !== null ? `${Math.round(card.retention * 100)}%` : '—'}</p><p className="text-[10px] font-bold text-faint">vocab retained</p></div>
      </div>
      <p className="mt-2.5 text-[11px] leading-snug text-muted"><span className="font-extrabold text-ink">Next week's one focus:</span> {card.focus}</p>
    </Card>
  );
}

/** Progress hub — the evidence trail: numbers first, detail one tap deep. */
export default function ProgressPage() {
  const t = useT();
  const { sessions, streak } = useApp();
  const st = useMemo(() => historyStats(sessions), [sessions]);

  const unseen = overallUnseenAccuracy();
  const tiles = [
    { v: unseen != null ? `${unseen}%` : '—', l: 'unseen accuracy' },
    { v: String(streak.current), l: t('home.streak') },
    { v: String(st.count), l: 'sessions' },
    { v: st.weekCount ? String(st.avg) : '—', l: '7-day avg' },
  ];

  const cards = [
    { href: '/insights', icon: LineChart, title: 'Insights', blurb: 'Dimensions, pace, fillers — the 360° view of your speech.' },
    { href: '/history', icon: HistoryIcon, title: 'History', blurb: 'Every session and report, filterable and re-doable.' },
    { href: '/mistakes', icon: BookMarked, title: 'Mistake Book', blurb: 'Every slip counted, scheduled for review until fixed.' },
  ];

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{t('progress.title')}</h1>
        <p className="mt-1 text-sm text-muted">{t('progress.sub')}</p>
        <Link href="/digest" className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:underline">
          Your weekly digest — shareable card →
        </Link>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((x) => (
          <div key={x.l} className="card p-4 text-center">
            <p className="font-display text-2xl font-extrabold text-ink">{x.v}</p>
            <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-muted">{x.l}</p>
          </div>
        ))}
      </div>

      <WeeklyCard />

      <SharePulseCard />

      <Card className="p-4">
        <p className="text-xs font-extrabold uppercase tracking-widest text-muted">Progress = performance on unseen material</p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(['listening', 'reading', 'writing', 'speaking'] as const).map((sk) => (
            <div key={sk} className="rounded-xl bg-surface2/70 p-2.5 text-center">
              <p className="text-sm font-extrabold text-ink">{unseenAccuracy(sk) != null ? `${unseenAccuracy(sk)}%` : '—'}</p>
              <p className="text-[10px] font-bold capitalize text-faint">{sk}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-faint">First-try accuracy on material you hadn't seen — streaks motivate, this is the evidence.</p>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.href} href={c.href} className="tap card lift group flex items-start gap-3.5 p-4 hover:border-brand/50">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-good/15 text-good">
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-extrabold text-ink group-hover:text-brand">{c.title}</span>
                <span className="mt-1 block text-xs leading-snug text-muted">{c.blurb}</span>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
