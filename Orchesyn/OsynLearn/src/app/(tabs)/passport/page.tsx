'use client';

/**
 * Pronunciation passport (FUTURE-OPTIONS #12).
 *
 * The single page that answers "what should my mouth practise today?".
 * Fuses two on-device evidence streams:
 *   perception — Sound Lab discrimination attempts per contrast family
 *   production — words flagged in your real speaking reports
 * A family earns its stamp only through the Sound Lab mastery gate
 * (≥10 attempts, ≥80%) — stamps are earned, never gifted.
 */

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpenCheck, Ear, Mic2, Stamp } from 'lucide-react';
import { MINIMAL_PAIRS, PAIR_FAMILIES } from '@/lib/data/minimal-pairs';
import { parseState, SOUND_LAB_KEY, MASTERY_MIN_ATTEMPTS } from '@/lib/lab/sound-pure';
import { buildPassport, type FlaggedWord, type Passport } from '@/lib/passport/passport-pure';
import { useApp } from '@/lib/store/app';
import { Badge, Card, Progress, SectionTitle } from '@/components/ui';
import { cn } from '@/lib/utils';

const REPORTS_SCANNED = 15;

export default function PassportPage() {
  const { repo, sessions } = useApp();
  const [passport, setPassport] = useState<Passport | null>(null);
  const [scanned, setScanned] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const recent = sessions
        .filter((s) => s.reportId)
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
        .slice(0, REPORTS_SCANNED);
      const flags: FlaggedWord[] = [];
      let ok = 0;
      for (const s of recent) {
        const r = await repo.getReport(s.reportId).catch(() => null);
        if (!r) continue;
        ok += 1;
        for (const f of r.pronunciationFlags ?? []) flags.push({ word: f.word, score: f.score });
      }
      if (cancelled) return;
      let labState = parseState(null);
      try {
        labState = parseState(window.localStorage.getItem(SOUND_LAB_KEY));
      } catch {
        /* storage blocked — passport still renders from reports */
      }
      setScanned(ok);
      setPassport(buildPassport(labState, flags, PAIR_FAMILIES, MINIMAL_PAIRS));
    })();
    return () => {
      cancelled = true;
    };
  }, [repo, sessions]);

  if (!passport) {
    return <p className="py-10 text-center text-sm text-muted">Reading your evidence…</p>;
  }

  const focusFamily = passport.families.find((f) => f.id === passport.focus.familyId) ?? null;

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Pronunciation passport</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Every contrast your mouth needs, one map. Perception from the Sound Lab, production from your {scanned > 0 ? `last ${scanned} reports` : 'speaking reports'} — stamps are earned, never gifted.
          </p>
        </div>
        <Badge tone="brand">
          <Stamp className="mr-1 h-3 w-3" />
          {passport.stamps}/{passport.totalFamilies} stamped
        </Badge>
      </header>

      {/* today's focus */}
      <Card className={cn('p-5', focusFamily ? 'border-brand/40 bg-brand/5' : 'border-good/40 bg-good/5')}>
        <p className="text-xs font-bold uppercase tracking-widest text-brand">today&apos;s focus</p>
        {focusFamily ? (
          <>
            <h2 className="mt-2 font-display text-lg font-extrabold text-ink">
              {focusFamily.label} <span className="text-sm font-bold text-muted">({focusFamily.contrast})</span>
            </h2>
            <p className="mt-1 text-sm text-muted">{passport.focus.reason}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/sound-lab" className="tap inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white">
                <Ear className="h-4 w-4" /> Train it in the Sound Lab
              </Link>
              <Link href="/better-know" className="tap inline-flex items-center gap-1.5 rounded-xl border border-line px-4 py-2 text-sm font-bold text-ink">
                <BookOpenCheck className="h-4 w-4" /> How the mouth does it
              </Link>
            </div>
          </>
        ) : (
          <p className="mt-2 text-sm font-bold text-good">{passport.focus.reason}</p>
        )}
      </Card>

      {/* family grid */}
      <div>
        <SectionTitle title="Contrast map" hint={`mastery stamp = ${MASTERY_MIN_ATTEMPTS}+ attempts at 80%+`} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {passport.families.map((f) => (
            <Card key={f.id} className={cn('p-4', f.mastered && 'border-good/40')}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-ink">{f.label}</p>
                  <p className="text-[11px] text-faint">{f.contrast}</p>
                </div>
                {f.mastered ? (
                  <Badge tone="good">
                    <Stamp className="mr-1 h-3 w-3" /> stamped
                  </Badge>
                ) : f.attempts > 0 ? (
                  <Badge tone="mid">{Math.round((f.accuracy ?? 0) * 100)}%</Badge>
                ) : (
                  <Badge tone="neutral">untrained</Badge>
                )}
              </div>
              {f.attempts > 0 ? (
                <div className="mt-2">
                  <Progress value={Math.round((f.accuracy ?? 0) * 100)} />
                  <p className="mt-1 text-[11px] text-faint">{f.attempts} attempts</p>
                </div>
              ) : (
                <p className="mt-2 text-[11px] text-faint">No listening attempts yet.</p>
              )}
              {f.flaggedWords.length > 0 ? (
                <p className="mt-2 text-[11px] text-muted">
                  <Mic2 className="mr-1 inline h-3 w-3 text-bad" />
                  heard in your speech: <span className="font-bold text-ink">{f.flaggedWords.slice(0, 4).join(', ')}</span>
                </p>
              ) : null}
            </Card>
          ))}
        </div>
      </div>

      {/* personal hit list */}
      <div>
        <SectionTitle title="Your personal hit list" hint="words your reports actually flagged — nothing is hidden" />
        {passport.hitList.length === 0 ? (
          <Card className="p-4">
            <p className="text-sm text-muted">
              No flagged words yet{scanned === 0 ? ' — speak once and the passport starts filling in' : ' in your recent reports. Clean sheets are allowed'}.{' '}
              <Link href="/impromptu" className="font-bold text-brand underline">
                Do a 60-second round →
              </Link>
            </p>
          </Card>
        ) : (
          <div className="flex flex-wrap gap-2">
            {passport.hitList.map((h) => (
              <span
                key={h.word}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold',
                  h.worstScore < 50 ? 'border-bad/40 bg-bad/5 text-bad' : 'border-line bg-paper text-ink',
                )}
              >
                {h.word}
                {h.times > 1 ? <span className="text-[10px] font-medium text-faint">×{h.times}</span> : null}
                {h.familyId ? (
                  <Link href="/sound-lab" className="text-[10px] font-bold text-brand underline">
                    train <ArrowRight className="inline h-2.5 w-2.5" />
                  </Link>
                ) : null}
              </span>
            ))}
          </div>
        )}
      </div>

      <p className="text-center text-[11px] text-faint">
        Perception (hearing the contrast) and production (saying it) are different muscles — the passport tracks both and conflates neither.
      </p>
    </div>
  );
}
