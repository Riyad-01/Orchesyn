'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { SessionFlow } from '@/components/recorder/session-flow';
import { useApp } from '@/lib/store/app';
import { applyClinicResult, clinicDose, clinicPrompt, type LeechWord } from '@/lib/insights/leech';
import type { SrsCard } from '@/lib/scoring/srs';

/* ------------------------------------------------------------------ *
 * LeechClinic — stubborn words get healed by PRODUCTION, not more cards
 * ------------------------------------------------------------------ */

const SRS_KEYS = ['osyn:srs', 'osyn:wordbank-srs'];

function readDecks(): { key: string; cards: SrsCard[] }[] {
  return SRS_KEYS.map((key) => {
    try { return { key, cards: JSON.parse(window.localStorage.getItem(key) ?? '[]') as SrsCard[] }; }
    catch { return { key, cards: [] }; }
  });
}

export default function LeechClinic() {
  const { toast } = useApp();
  const [dose, setDose] = useState<LeechWord[] | null>(null);
  const [outcome, setOutcome] = useState<{ used: string[]; missed: string[] } | null>(null);

  useEffect(() => {
    const all = readDecks().flatMap((d) => d.cards);
    setDose(clinicDose(all));
  }, []);

  if (dose === null) return null;
  if (dose.length === 0) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="card p-6 text-center">
          <p className="text-3xl" aria-hidden>🌿</p>
          <h1 className="mt-2 font-display text-lg font-extrabold text-ink">No stubborn words right now</h1>
          <p className="mt-1 text-sm text-muted">The clinic opens when a word has lapsed 3+ times in your decks. Keep reviewing — if a word refuses to stick, it lands here for the stronger treatment.</p>
          <Link href="/ielts/study" className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-brand px-4 text-xs font-extrabold text-white">Back to the word bank →</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="card border-warn/40 p-4">
        <p className="text-xs font-extrabold uppercase tracking-widest text-warn">Leech clinic · {dose.length} stubborn word{dose.length === 1 ? '' : 's'}</p>
        <p className="mt-1.5 text-xs leading-relaxed text-muted">Flashcards stopped working for these — each has slipped 3+ times. Saying them inside <span className="font-bold text-ink">your own story</span> builds the memory flashcards can't. Use all {dose.length} and they're healed.</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {dose.map((l) => (
            <span key={l.card.id} className="rounded-xl border border-warn/40 bg-warn/10 px-3 py-1.5 text-xs font-extrabold text-warn">
              {l.item.word} <span className="font-semibold text-faint">· slipped ×{l.card.lapses}</span>
            </span>
          ))}
        </div>
      </div>

      {outcome && (
        <div className={`card p-4 ${outcome.missed.length === 0 ? 'border-good/40' : 'border-warn/40'}`}>
          <p className="text-xs font-extrabold text-ink">
            {outcome.missed.length === 0 ? 'Full house — every word healed 💪' : `Healed: ${outcome.used.length ? outcome.used.join(', ') : 'none yet'}`}
          </p>
          {outcome.missed.length > 0 && (
            <p className="mt-1 text-[11px] text-muted">Not heard this time: {outcome.missed.join(', ')} — they stay in the clinic for the next rep.</p>
          )}
        </div>
      )}

      <SessionFlow
        config={{
          mode: 'drill',
          title: 'Leech clinic',
          emoji: '🩹',
          prompt: clinicPrompt(dose),
          targetSec: 60,
          prepSec: 15,
          drillId: 'leech-clinic',
          focusDimension: 'vocabulary',
          onSaved: (report) => {
            const decks = readDecks();
            let used: string[] = [];
            let missed: string[] = [];
            for (const d of decks) {
              const r = applyClinicResult(report.transcript ?? '', dose, d.cards);
              try { window.localStorage.setItem(d.key, JSON.stringify(r.nextCards)); } catch { /* fine */ }
              used = [...new Set([...used, ...r.used.map((l) => l.item.word)])];
              missed = r.missed.map((l) => l.item.word).filter((w) => !used.includes(w));
            }
            setOutcome({ used, missed });
            toast(
              used.length === dose.length
                ? { tone: 'success', title: 'All stubborn words healed', body: 'Production beats repetition — their spacing restarts on a stronger memory.' }
                : { tone: used.length ? 'success' : 'info', title: used.length ? `${used.length}/${dose.length} words healed` : 'No target words heard', body: missed.length ? `Still in the clinic: ${missed.join(', ')}` : undefined },
            );
          },
        }}
      />
    </div>
  );
}
