'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Volume2 } from 'lucide-react';
import { Card, SectionTitle } from '@/components/ui';
import { BETTER_KNOW_TIPS, TIP_CATEGORIES, tipOfTheDay, type TipCategory } from '@/lib/data/better-know';
import { speak, supported as ttsSupported } from '@/lib/speech/tts';
import { cn } from '@/lib/utils';

/**
 * You Better Know — Daniel's daily tips.
 * A deterministic tip of the day plus a browsable deck of short, high-value
 * tips. "Got it" state is kept on-device (localStorage), consistent with the
 * app's privacy model.
 */

const LS_KEY = 'osyn:better-know:got';

export default function BetterKnowPage() {
  const [filter, setFilter] = useState<TipCategory | 'all'>('all');
  const [got, setGot] = useState<Set<string>>(new Set());
  const today = useMemo(() => tipOfTheDay(), []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) setGot(new Set(JSON.parse(raw) as string[]));
    } catch { /* private mode */ }
  }, []);

  const toggleGot = (id: string) => {
    setGot((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try { localStorage.setItem(LS_KEY, JSON.stringify([...next])); } catch { /* private mode */ }
      return next;
    });
  };

  const sayTip = (title: string, body: string) =>
    void speak(`${title.replace(/["→]/g, ', ')}. ${body}`, { gender: 'male', rate: 0.98 });

  const tips = filter === 'all' ? BETTER_KNOW_TIPS : BETTER_KNOW_TIPS.filter((t) => t.cat === filter);

  return (
    <div className="space-y-6">
      {/* hero */}
      <div className="relative overflow-hidden rounded-3xl border border-line p-6 sm:p-8" style={{ background: 'linear-gradient(120deg, rgba(112,70,232,.16), rgba(124,92,255,.08) 55%, rgba(46,230,168,.08))' }}>
        <div className="pointer-events-none absolute -right-10 -top-16 h-52 w-52 rounded-full bg-brand/15 blur-3xl" />
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/daniel-256.png" alt="Daniel" className="h-14 w-14 rounded-2xl object-cover ring-2 ring-line" />
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">You Better Know</h1>
            <p className="text-sm text-muted">Daniel&apos;s daily tips — the things he wishes every learner knew.</p>
          </div>
        </div>
      </div>

      {/* tip of the day */}
      <Card className="relative overflow-hidden p-6">
        <div className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-brand/10 blur-2xl" />
        <p className="text-xs font-bold uppercase tracking-widest text-brand">{TIP_CATEGORIES[today.cat].emoji} Today&apos;s tip · {TIP_CATEGORIES[today.cat].label}</p>
        <h2 className="mt-2 font-display text-xl font-extrabold leading-snug text-ink sm:text-2xl">{today.title}</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{today.body}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {ttsSupported() ? (
            <button onClick={() => sayTip(today.title, today.body)} className="tap inline-flex min-h-10 items-center gap-2 rounded-xl bg-brand px-4 text-xs font-extrabold text-white">
              <Volume2 className="h-4 w-4" /> Hear it from Daniel
            </button>
          ) : null}
          <button
            onClick={() => toggleGot(today.id)}
            className={cn('tap inline-flex min-h-10 items-center gap-2 rounded-xl border px-4 text-xs font-extrabold', got.has(today.id) ? 'border-good/50 bg-good/15 text-good' : 'border-line bg-surface2 text-muted hover:text-ink')}
          >
            <Check className="h-4 w-4" /> {got.has(today.id) ? 'Got it' : 'Mark as known'}
          </button>
        </div>
      </Card>

      {/* deck */}
      <div>
        <SectionTitle title="The full deck" hint={`you know ${got.size} of ${BETTER_KNOW_TIPS.length}`} />
        <div className="mt-3 flex flex-wrap gap-2">
          <FilterChip active={filter === 'all'} onClick={() => setFilter('all')}>All ({BETTER_KNOW_TIPS.length})</FilterChip>
          {(Object.keys(TIP_CATEGORIES) as TipCategory[]).map((c) => (
            <FilterChip key={c} active={filter === c} onClick={() => setFilter(c)}>
              {TIP_CATEGORIES[c].emoji} {TIP_CATEGORIES[c].label} ({BETTER_KNOW_TIPS.filter((t) => t.cat === c).length})
            </FilterChip>
          ))}
        </div>

        {filter === 'pron' ? (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-brand/30 bg-brand/5 p-4">
            <div>
              <p className="text-sm font-extrabold text-ink">Train these sounds with your ears</p>
              <p className="mt-0.5 text-xs text-muted">The Sound Lab drills every pair below — hear it, pick it, master it.</p>
            </div>
            <Link href="/sound-lab" className="tap inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl bg-brand px-4 text-xs font-extrabold text-white">
              Open Sound Lab
            </Link>
          </div>
        ) : null}

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {tips.map((t) => {
            const known = got.has(t.id);
            return (
              <Card key={t.id} className={cn('p-4 transition-opacity', known && 'opacity-70')}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-brand">{TIP_CATEGORIES[t.cat].emoji} {TIP_CATEGORIES[t.cat].label}</p>
                  <button
                    onClick={() => toggleGot(t.id)}
                    aria-label={known ? 'Unmark tip' : 'Mark tip as known'}
                    className={cn('tap rounded-lg border p-1.5', known ? 'border-good/50 bg-good/15 text-good' : 'border-line text-faint hover:text-muted')}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
                <h3 className="mt-1.5 text-sm font-extrabold leading-snug text-ink">{t.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">{t.body}</p>
                {ttsSupported() ? (
                  <button onClick={() => sayTip(t.title, t.body)} className="tap mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-bold text-faint hover:text-ink">
                    <Volume2 className="h-3.5 w-3.5" /> hear it
                  </button>
                ) : null}
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'tap rounded-full border px-3.5 py-2 text-xs font-bold transition-colors',
        active ? 'border-transparent bg-brand text-white' : 'border-line bg-surface text-muted hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}
