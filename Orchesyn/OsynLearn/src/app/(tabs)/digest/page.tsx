'use client';

/**
 * Weekly digest (FUTURE-OPTIONS #14).
 *
 * One honest week-in-review that travels as an image: band movement,
 * minutes, active days, plus what the ears (listening lab) and mouth
 * (shadowing) earned. Rides the existing share-card canvas pipeline.
 */

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarRange, Download, Share2, Sparkles } from 'lucide-react';
import { buildDigest, digestDims } from '@/lib/digest/digest-pure';
import { parseListenState, LISTEN_KEY } from '@/lib/listen/listen-pure';
import { parseShadowState, SHADOW_KEY } from '@/lib/shadow/shadow-pure';
import { renderShareCard, shareCard } from '@/lib/share/card';
import { useApp } from '@/lib/store/app';
import { Button, Card, SectionTitle } from '@/components/ui';
import { cn } from '@/lib/utils';

export default function DigestPage() {
  const { profile, sessions, streak } = useApp();
  const [cardUrl, setCardUrl] = useState<string | null>(null);
  const [making, setMaking] = useState(false);

  const digest = useMemo(
    () =>
      buildDigest(
        sessions.filter((s) => s.status === 'completed').map((s) => ({ startedAt: s.startedAt, spokenSec: s.spokenSec, band: s.band })),
        new Date().toISOString(),
      ),
    [sessions],
  );

  const extras = useMemo(() => {
    let listenBest: number | null = null;
    let shadowBest: number | null = null;
    try {
      const ls = parseListenState(window.localStorage.getItem(LISTEN_KEY));
      const best = Math.max(ls.modes.dictation.best, ls.modes.gaps.best);
      listenBest = best > 0 ? best : null;
      const sh = parseShadowState(window.localStorage.getItem(SHADOW_KEY));
      const bests = Object.values(sh.passages).map((p) => p.best);
      shadowBest = bests.length > 0 ? Math.max(...bests) : null;
    } catch {
      /* storage blocked — digest still works from sessions */
    }
    return { listenBest, shadowBest };
  }, []);

  const week = digest.week;
  const range = `${fmtDay(week.days[0])} – ${fmtDay(week.days[6])}`;

  const makeCard = async () => {
    setMaking(true);
    try {
      const url = await renderShareCard({
        name: profile?.name || 'OsynLearn learner',
        headline: digest.headline,
        subtitle: `Weekly digest · ${range}`,
        dims: digestDims(week, extras),
        streak: streak.current > 0 ? streak.current : undefined,
        footer: digest.trendLine,
      });
      setCardUrl(url);
    } finally {
      setMaking(false);
    }
  };

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Weekly digest</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          <CalendarRange className="mr-1 inline h-3.5 w-3.5" />
          {range} — the honest week: what moved, what didn&apos;t, and what to do about it.
        </p>
      </header>

      {/* headline + trend */}
      <Card className="p-5">
        <p className="text-xs font-bold uppercase tracking-widest text-brand">this week</p>
        <h2 className="mt-2 font-display text-xl font-extrabold text-ink">{digest.headline}</h2>
        <p className={cn('mt-1 text-sm', digest.bandDelta !== null && digest.bandDelta > 0 ? 'font-bold text-good' : 'text-muted')}>{digest.trendLine}</p>
      </Card>

      {/* numbers grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="sessions" value={String(week.sessions)} />
        <Stat label="active days" value={`${week.activeDays}/7`} />
        <Stat label="minutes spoken" value={String(week.minutes)} />
        <Stat label="avg band" value={week.avgBand !== null ? week.avgBand.toFixed(1) : '—'} />
      </div>

      {(extras.listenBest !== null || extras.shadowBest !== null) && (
        <div className="grid grid-cols-2 gap-3">
          {extras.listenBest !== null ? <Stat label="listening best" value={`${Math.round(extras.listenBest * 100)}%`} /> : null}
          {extras.shadowBest !== null ? <Stat label="shadowing best" value={`${Math.round(extras.shadowBest * 100)}%`} /> : null}
        </div>
      )}

      {/* the card */}
      <div>
        <SectionTitle title="Make it shareable" hint="1080×1350 — fits every feed" />
        {week.sessions === 0 ? (
          <Card className="p-4">
            <p className="text-sm text-muted">
              Nothing to brag about yet this week — and the card won&apos;t pretend otherwise.{' '}
              <Link href="/impromptu" className="font-bold text-brand underline">
                Put 60 seconds on the board →
              </Link>
            </p>
          </Card>
        ) : cardUrl ? (
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cardUrl} alt="Your weekly digest card" className="w-full max-w-sm rounded-2xl border border-line shadow-lg" />
            <div className="mt-3 flex gap-2">
              <Button icon={<Share2 className="h-4 w-4" />} onClick={() => void shareCard(cardUrl, 'osynlearn-weekly-digest.png', 'My week on OsynLearn')}>
                Share it
              </Button>
              <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={() => { const a = document.createElement('a'); a.href = cardUrl; a.download = 'osynlearn-weekly-digest.png'; a.click(); }}>
                Download
              </Button>
            </div>
          </div>
        ) : (
          <Button icon={<Sparkles className="h-4 w-4" />} disabled={making} onClick={() => void makeCard()}>
            {making ? 'Painting…' : 'Make my card'}
          </Button>
        )}
      </div>

      <p className="text-center text-[11px] text-faint">
        Built entirely from on-device data. Band trend needs 3+ sessions in both weeks — two lucky Tuesdays are not a trajectory.{' '}
        <Link href="/progress" className="font-bold text-brand underline">
          Full progress <ArrowRight className="inline h-2.5 w-2.5" />
        </Link>
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-3 text-center">
      <p className="font-display text-xl font-extrabold text-ink">{value}</p>
      <p className="mt-0.5 text-[10px] font-bold uppercase tracking-widest text-muted">{label}</p>
    </Card>
  );
}

function fmtDay(day: string): string {
  return new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
