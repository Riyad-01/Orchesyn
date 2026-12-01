'use client';

/**
 * Cue-card roulette (FUTURE-OPTIONS #15).
 *
 * The Part 2 long turn is the scariest minute of the exam because you don't
 * choose the card. The roulette rebuilds that pressure safely: spin, take
 * what you get, one minute of prep, two minutes of speaking. One burn a
 * day — the real exam has zero.
 */

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Dices, Flame, Trophy } from 'lucide-react';
import type { FeedbackReport, IeltsQuestion } from '@/types';
import { ROULETTE_CARDS } from '@/lib/roulette/cards';
import {
  spin,
  canBurn,
  useBurn,
  bankCard,
  addSpin,
  rouletteCoverage,
  parseRouletteState,
  ROULETTE_KEY,
  type RouletteState,
} from '@/lib/roulette/roulette-pure';
import { dayKey } from '@/lib/diary/diary-pure';
import { SessionFlow } from '@/components/recorder/session-flow';
import { Badge, Button, Card, SectionTitle } from '@/components/ui';
import { cn } from '@/lib/utils';

type Stage = { kind: 'wheel' } | { kind: 'card'; card: IeltsQuestion } | { kind: 'speak'; card: IeltsQuestion } | { kind: 'banked'; card: IeltsQuestion; report: FeedbackReport };

export default function RoulettePage() {
  const [state, setState] = useState<RouletteState>(() => {
    try {
      return parseRouletteState(typeof window !== 'undefined' ? window.localStorage.getItem(ROULETTE_KEY) : null);
    } catch {
      return parseRouletteState(null);
    }
  });
  const [stage, setStage] = useState<Stage>({ kind: 'wheel' });

  const today = dayKey(new Date().toISOString());
  const allIds = useMemo(() => ROULETTE_CARDS.map((c) => c.id), []);
  const cov = rouletteCoverage(state, allIds);

  const save = (next: RouletteState) => {
    setState(next);
    try {
      window.localStorage.setItem(ROULETTE_KEY, JSON.stringify(next));
    } catch {
      /* storage blocked — the turn still happened */
    }
  };

  const doSpin = () => {
    const next = addSpin(state);
    const id = spin(Date.now() % 2147483647, allIds, Object.keys(next.done));
    save(next);
    const card = ROULETTE_CARDS.find((c) => c.id === id)!;
    setStage({ kind: 'card', card });
  };

  const doBurn = (current: IeltsQuestion) => {
    if (!canBurn(state, today)) return;
    let next = useBurn(state, today);
    next = addSpin(next);
    const id = spin((Date.now() + 7919) % 2147483647, allIds.filter((i) => i !== current.id), Object.keys(next.done));
    save(next);
    const card = ROULETTE_CARDS.find((c) => c.id === id)!;
    setStage({ kind: 'card', card });
  };

  if (stage.kind === 'speak') {
    return (
      <div className="space-y-4">
        <button onClick={() => setStage({ kind: 'card', card: stage.card })} className="tap text-xs font-bold text-muted hover:text-ink">← back to the card</button>
        <SessionFlow
          config={{
            mode: 'ielts-part2',
            title: stage.card.question,
            prompt: stage.card.question,
            cuePoints: stage.card.bullets,
            prepSec: stage.card.prepSec ?? 60,
            targetSec: stage.card.speakSec ?? 120,
            sampleAnswer: stage.card.sampleAnswer,
            stayOnSaved: true,
            onSaved: (report) => {
              save(bankCard(state, stage.card.id, report.band, new Date().toISOString()));
              setStage({ kind: 'banked', card: stage.card, report });
            },
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Cue-card roulette</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            You don&apos;t choose the card in the exam — so don&apos;t choose it here. Spin, prep one minute, speak two.
          </p>
        </div>
        <Badge tone="brand">{cov.done}/{cov.total} banked{cov.avgBand !== null ? ` · avg ${cov.avgBand.toFixed(1)}` : ''}</Badge>
      </header>

      {stage.kind === 'wheel' ? (
        <Card className="p-8 text-center">
          <Dices className="mx-auto h-12 w-12 text-brand" />
          <h2 className="mt-3 font-display text-xl font-extrabold text-ink">{cov.done === cov.total && cov.total > 0 ? 'Full wheel banked — now beat your bands' : 'Take what the wheel gives you'}</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">
            {state.spins === 0 ? 'Twenty cards from the classic cue-card circle. The wheel prefers ones you haven\u2019t faced.' : `${state.spins} spins so far. The wheel prefers cards you haven\u2019t banked.`}
          </p>
          <Button size="lg" className="mt-5" icon={<Dices className="h-5 w-5" />} onClick={doSpin}>
            Spin the wheel
          </Button>
        </Card>
      ) : null}

      {stage.kind === 'card' ? (
        <Card className="p-6">
          <p className="text-xs font-bold uppercase tracking-widest text-brand">your card · {stage.card.topic}</p>
          <h2 className="mt-2 font-display text-xl font-extrabold leading-snug text-ink">{stage.card.question}</h2>
          <ul className="mt-3 space-y-1.5">
            {stage.card.bullets?.map((b) => (
              <li key={b} className="flex items-start gap-2 text-sm text-muted">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                {b}
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button onClick={() => setStage({ kind: 'speak', card: stage.card })}>
              Start the clock — 1 min prep, 2 min talk
            </Button>
            {canBurn(state, today) ? (
              <Button variant="ghost" icon={<Flame className="h-4 w-4" />} onClick={() => doBurn(stage.card)}>
                Burn it (1 left today)
              </Button>
            ) : (
              <span className="inline-flex items-center gap-1.5 self-center text-xs font-bold text-faint">
                <Flame className="h-3.5 w-3.5" /> burn used — the real exam has zero
              </span>
            )}
          </div>
        </Card>
      ) : null}

      {stage.kind === 'banked' ? (
        <Card className="p-6 text-center">
          <Trophy className="mx-auto h-10 w-10 text-good" />
          <h2 className="mt-2 font-display text-2xl font-extrabold text-ink">Band {stage.report.band.toFixed(1)} banked</h2>
          <p className="mt-1 text-sm text-muted">“{stage.card.topic}” is on the board{state.done[stage.card.id] && state.done[stage.card.id].band > stage.report.band ? ` — your best on it stays ${state.done[stage.card.id].band.toFixed(1)}` : ''}. Bands only rise here.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button icon={<Dices className="h-4 w-4" />} onClick={() => { setStage({ kind: 'wheel' }); doSpin(); }}>
              Spin again
            </Button>
            <Link href={`/report?id=${stage.report.id}`} className="tap inline-flex items-center gap-1.5 rounded-xl border border-line px-4 py-2 text-sm font-bold text-ink">
              Full feedback
            </Link>
          </div>
        </Card>
      ) : null}

      {/* banked board */}
      {cov.done > 0 ? (
        <div>
          <SectionTitle title="The board" hint="best band per card — a worse retake never erases a better turn" />
          <div className="grid gap-2 sm:grid-cols-2">
            {ROULETTE_CARDS.filter((c) => state.done[c.id]).map((c) => (
              <Card key={c.id} className="flex items-center justify-between gap-2 p-3">
                <p className="min-w-0 flex-1 truncate text-sm font-bold text-ink">{c.topic} <span className="font-medium text-faint">· {c.question.slice(0, 40)}…</span></p>
                <Badge tone={state.done[c.id].band >= 7 ? 'good' : 'mid'}>{state.done[c.id].band.toFixed(1)}</Badge>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      <p className="text-center text-[11px] text-faint">
        Exam-true timing: 60 seconds of prep, up to 2 minutes speaking, cue points as structure.
        For the full four-part dress rehearsal, take the <Link href="/exam" className="font-bold text-brand underline">Exam-day simulator</Link>.
      </p>
    </div>
  );
}
