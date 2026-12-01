'use client';

/**
 * Sound Lab — HVPT-style minimal-pair training for the documented
 * Bengali-speaker confusions (FUTURE-OPTIONS #10, interactive layer).
 *
 * Loop per family: LISTEN (6 identification rounds, varied voice/rate/carrier,
 * immediate feedback) → SAY IT (optional production check against the
 * transcript, honest about ASR limits) → mastery tracked per pair on-device.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Ear, Mic, RotateCcw, Volume2, X } from 'lucide-react';
import { MINIMAL_PAIRS, PAIR_FAMILIES, type PairFamily } from '@/lib/data/minimal-pairs';
import {
  buildDrill,
  stimulusText,
  parseState,
  recordAnswer,
  familyProgress,
  weakestFamily,
  productionCheck,
  SOUND_LAB_KEY,
  type DrillRound,
  type SoundLabState,
} from '@/lib/lab/sound-pure';
import { speak, supported as ttsSupported } from '@/lib/speech/tts';
import { useRecorder } from '@/hooks/use-recorder';
import { Badge, Button, Card, Progress, SectionTitle, Waveform } from '@/components/ui';
import { cn } from '@/lib/utils';

type Phase = 'families' | 'drill' | 'production' | 'summary';

function loadState(): SoundLabState {
  try {
    return parseState(localStorage.getItem(SOUND_LAB_KEY));
  } catch {
    return parseState(null);
  }
}

function saveState(s: SoundLabState) {
  try {
    localStorage.setItem(SOUND_LAB_KEY, JSON.stringify(s));
  } catch {
    /* private mode — session-only is fine */
  }
}

export default function SoundLabPage() {
  const [state, setState] = useState<SoundLabState>(() => parseState(null));
  const [phase, setPhase] = useState<Phase>('families');
  const [family, setFamily] = useState<PairFamily | null>(null);
  const [rounds, setRounds] = useState<DrillRound[]>([]);
  const [roundIdx, setRoundIdx] = useState(0);
  const [picked, setPicked] = useState<'a' | 'b' | null>(null);
  const [drillScore, setDrillScore] = useState(0);
  const [tts, setTts] = useState(true);

  useEffect(() => {
    setState(loadState());
    setTts(ttsSupported());
  }, []);

  const startDrill = useCallback((f: PairFamily) => {
    setFamily(f);
    setRounds(buildDrill(MINIMAL_PAIRS, f.id, Date.now() % 100000));
    setRoundIdx(0);
    setPicked(null);
    setDrillScore(0);
    setPhase('drill');
  }, []);

  const round = rounds[roundIdx];

  const play = useCallback(
    (text: string, voice: 'female' | 'male', rate: number) => {
      if (!ttsSupported()) return;
      void speak(text, { gender: voice, rate });
    },
    [],
  );

  /* auto-play each round's stimulus */
  useEffect(() => {
    if (phase !== 'drill' || !round || picked !== null) return;
    const t = setTimeout(() => play(stimulusText(round), round.voice, round.rate), 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, roundIdx]);

  const answer = (choice: 'a' | 'b') => {
    if (!round || picked !== null) return;
    setPicked(choice);
    const correct = choice === round.play;
    if (correct) setDrillScore((s) => s + 1);
    const next = recordAnswer(state, round.pair.id, correct);
    setState(next);
    saveState(next);
  };

  const nextRound = () => {
    if (roundIdx + 1 < rounds.length) {
      setRoundIdx((i) => i + 1);
      setPicked(null);
    } else {
      setPhase('production');
    }
  };

  /* ---------------- families ---------------- */
  if (phase === 'families') {
    const suggestion = weakestFamily(state, PAIR_FAMILIES.map((f) => f.id), MINIMAL_PAIRS);
    return (
      <div className="space-y-5">
        <header>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Sound Lab</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Ear training for the exact sounds Bengali speakers mix up. Hear a word, pick what you heard, get instant feedback —
            the research-proven way to rebuild a contrast your ear currently skips.
          </p>
          <Link href="/passport" className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:underline">
            See your pronunciation passport <ArrowRight className="h-3 w-3" />
          </Link>
        </header>

        {!tts ? (
          <Card className="border-bad/30 bg-bad/5 p-4">
            <p className="text-sm font-bold text-bad">This browser has no speech synthesis.</p>
            <p className="mt-1 text-xs text-muted">The Sound Lab needs a voice to train your ear. Try Chrome or Edge — or study the written drills in the deck.</p>
            <Link href="/better-know" className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:underline">
              Open the Sound clinic deck <ArrowRight className="h-3 w-3" />
            </Link>
          </Card>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          {PAIR_FAMILIES.map((f) => {
            const p = familyProgress(state, f.id, MINIMAL_PAIRS);
            const isNext = f.id === suggestion && !p.mastered;
            return (
              <Card key={f.id} className={cn('p-4', isNext && 'ring-1 ring-brand/40')}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-base font-extrabold text-ink">{f.label} <span className="ml-1 text-xs font-bold text-faint">{f.contrast}</span></p>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{f.blurb}</p>
                  </div>
                  {p.mastered ? <Badge tone="good">mastered</Badge> : isNext ? <Badge tone="brand">train next</Badge> : null}
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <p className="text-[11px] font-bold text-faint">
                    {p.attempts === 0 ? 'not trained yet' : `${Math.round((p.accuracy ?? 0) * 100)}% over ${p.attempts} rounds`}
                  </p>
                  <Button size="sm" disabled={!tts} icon={<Ear className="h-3.5 w-3.5" />} onClick={() => startDrill(f)}>
                    Train
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
        <p className="text-center text-[11px] text-faint">
          Progress stays on this device · drills follow the HVPT method (varied voices, rates and sentences)
        </p>
      </div>
    );
  }

  if (!family) return null;

  /* ---------------- drill ---------------- */
  if (phase === 'drill' && round) {
    const correct = picked !== null && picked === round.play;
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <div className="flex items-center justify-between">
          <Badge tone="brand">{family.label}</Badge>
          <span className="text-xs font-bold text-muted">round {roundIdx + 1} of {rounds.length}</span>
        </div>
        <Progress value={(roundIdx / rounds.length) * 100} />
        <Card className="p-6 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-muted">which one did you hear?</p>
          <button
            onClick={() => play(stimulusText(round), round.voice, round.rate)}
            className="tap mx-auto mt-4 flex h-16 w-16 items-center justify-center rounded-full bg-brand/15 text-brand"
            aria-label="Play again"
          >
            <Volume2 className="h-6 w-6" />
          </button>
          <p className="mt-2 text-[11px] text-faint">tap to replay</p>

          <div className="mt-5 grid grid-cols-2 gap-3">
            {(['a', 'b'] as const).map((side) => {
              const word = side === 'a' ? round.pair.a : round.pair.b;
              const isAnswer = picked !== null && side === round.play;
              const isWrongPick = picked === side && side !== round.play;
              return (
                <button
                  key={side}
                  onClick={() => answer(side)}
                  disabled={picked !== null}
                  className={cn(
                    'tap rounded-2xl border-2 p-4 font-display text-xl font-extrabold transition-colors',
                    picked === null && 'border-line bg-surface text-ink hover:border-brand/50',
                    isAnswer && 'border-good bg-good/10 text-good',
                    isWrongPick && 'border-bad bg-bad/10 text-bad',
                    picked !== null && !isAnswer && !isWrongPick && 'border-line bg-surface opacity-50',
                  )}
                >
                  {word}
                </button>
              );
            })}
          </div>

          {picked !== null ? (
            <div className="mt-4 text-left">
              <p className={cn('text-sm font-extrabold', correct ? 'text-good' : 'text-bad')}>
                {correct ? 'Correct — your ear caught it.' : `It was "${round.play === 'a' ? round.pair.a : round.pair.b}".`}
              </p>
              {!correct ? <p className="mt-1 text-xs leading-relaxed text-muted">{round.pair.cue}</p> : null}
              <div className="mt-3 flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Volume2 className="h-3.5 w-3.5" />}
                  onClick={() => {
                    play(round.pair.a, round.voice, 0.85);
                    setTimeout(() => play(round.pair.b, round.voice, 0.85), 1100);
                  }}
                >
                  Hear both slowly
                </Button>
                <Button size="sm" icon={<ArrowRight className="h-3.5 w-3.5" />} onClick={nextRound}>
                  {roundIdx + 1 < rounds.length ? 'Next round' : 'Finish listening'}
                </Button>
              </div>
            </div>
          ) : null}
        </Card>
      </div>
    );
  }

  /* ---------------- production + summary ---------------- */
  if (phase === 'production') {
    return <ProductionStep family={family} score={drillScore} total={rounds.length} onDone={() => setPhase('summary')} />;
  }

  const prog = familyProgress(state, family.id, MINIMAL_PAIRS);
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Card className="p-6 text-center">
        <p className="text-xs font-bold uppercase tracking-widest text-brand">drill complete</p>
        <p className="mt-3 font-display text-4xl font-extrabold text-ink">{drillScore}/{rounds.length}</p>
        <p className="mt-1 text-sm text-muted">this round · {family.label}</p>
        <div className="surface-inset mx-auto mt-4 max-w-xs p-3">
          <p className="text-[11px] font-bold text-faint">
            lifetime: {prog.attempts === 0 ? '—' : `${Math.round((prog.accuracy ?? 0) * 100)}% over ${prog.attempts} rounds`}
            {prog.mastered ? ' · mastered ✓' : ''}
          </p>
        </div>
        <div className="mt-5 flex justify-center gap-2">
          <Button icon={<RotateCcw className="h-4 w-4" />} onClick={() => startDrill(family)}>Train again</Button>
          <Button variant="secondary" onClick={() => setPhase('families')}>All sounds</Button>
        </div>
        <Link href="/better-know" className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:underline">
          Read the fix for this sound in the deck <ArrowRight className="h-3 w-3" />
        </Link>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function ProductionStep({ family, score, total, onDone }: { family: PairFamily; score: number; total: number; onDone: () => void }) {
  const recorder = useRecorder({ maxMs: 20_000 });
  const [result, setResult] = useState<{ word: string; found: boolean }[] | null>(null);
  const targets = useMemo(
    () => productionCheck('', MINIMAL_PAIRS, family.id).map((r) => r.word),
    [family.id],
  );

  useEffect(() => {
    if (recorder.phase !== 'done') return;
    const capture = recorder.getCapture();
    setResult(productionCheck(capture?.transcript ?? '', MINIMAL_PAIRS, family.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.phase]);

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Card className="p-6">
        <SectionTitle title={`Now say them — ${score}/${total} heard correctly`} hint="Perception first, production second: that's the method." />
        <p className="text-sm text-muted">Say each word clearly, in any order:</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {targets.map((w) => {
            const r = result?.find((x) => x.word === w);
            return (
              <span
                key={w}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-bold',
                  r == null && 'border-line bg-surface text-ink',
                  r?.found === true && 'border-good/50 bg-good/10 text-good',
                  r?.found === false && 'border-line bg-surface text-faint',
                )}
              >
                {r?.found === true ? <Check className="h-3.5 w-3.5" /> : r?.found === false ? <X className="h-3.5 w-3.5" /> : null}
                {w}
              </span>
            );
          })}
        </div>

        {result === null ? (
          <>
            {recorder.phase === 'recording' ? <Waveform levels={recorder.levels} live className="mt-4 w-full" /> : null}
            <div className="mt-4 flex gap-2">
              {recorder.phase !== 'recording' ? (
                <Button icon={<Mic className="h-4 w-4" />} disabled={!recorder.canRecord && recorder.micAvailable === false} onClick={() => void recorder.start()}>
                  Record
                </Button>
              ) : (
                <Button icon={<Check className="h-4 w-4" />} onClick={() => void recorder.stop()}>Done</Button>
              )}
              <Button variant="ghost" onClick={onDone}>Skip — listening already counts</Button>
            </div>
            {recorder.phase === 'error' ? (
              <p className="mt-2 text-xs text-bad">Microphone unavailable — skip ahead; your listening score is saved either way.</p>
            ) : null}
          </>
        ) : (
          <>
            <p className="mt-4 text-xs leading-relaxed text-faint">
              “Not detected” means the transcriber didn&apos;t catch it — that can be the contrast, the mic, or the engine. It&apos;s a hint, not a verdict.
            </p>
            <Button className="mt-3" icon={<ArrowRight className="h-4 w-4" />} onClick={onDone}>See my result</Button>
          </>
        )}
      </Card>
    </div>
  );
}
