'use client';

/**
 * Listening lab (FUTURE-OPTIONS #13).
 *
 * The receptive half of speaking: dictation (type exactly what you hear)
 * and gap-fill (catch the missing words). Material is the band-7 model
 * answers every topic already ships, read by the browser's own voice —
 * zero new content, zero network, works without a microphone.
 */

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Headphones, PenLine, Puzzle, RotateCcw, Volume2 } from 'lucide-react';
import { TOPICS, getTopic } from '@/lib/data/topics';
import {
  listenableSentences,
  buildRun,
  scoreDictation,
  buildGaps,
  checkGap,
  parseListenState,
  recordListenRun,
  LISTEN_KEY,
  ROUNDS_PER_RUN,
  type ListenSentence,
  type ListenState,
  type DictationScore,
} from '@/lib/listen/listen-pure';
import { speak, supported as ttsSupported } from '@/lib/speech/tts';
import { Badge, Button, Card, Progress, SectionTitle } from '@/components/ui';
import { cn } from '@/lib/utils';

type Mode = 'dictation' | 'gaps';

export default function ListenPage() {
  const [state, setState] = useState<ListenState>(() => {
    try {
      return parseListenState(typeof window !== 'undefined' ? window.localStorage.getItem(LISTEN_KEY) : null);
    } catch {
      return parseListenState(null);
    }
  });
  const [mode, setMode] = useState<Mode | null>(null);
  const tts = useMemo(() => (typeof window !== 'undefined' ? ttsSupported() : true), []);

  const finishRun = (m: Mode, avg: number) => {
    const next = recordListenRun(state, m, avg);
    setState(next);
    try {
      window.localStorage.setItem(LISTEN_KEY, JSON.stringify(next));
    } catch {
      /* storage blocked — session still worked */
    }
  };

  if (mode) {
    return <ListenRun mode={mode} onExit={() => setMode(null)} onFinish={(avg) => finishRun(mode, avg)} />;
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Listening lab</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Speaking is half the exam — the other half is catching exactly what was said. Five sentences a run, from the same band-7 models you train on. No mic needed.
        </p>
      </header>

      {!tts ? (
        <Card className="border-bad/30 bg-bad/5 p-4">
          <p className="text-sm font-bold text-bad">This browser has no speech synthesis.</p>
          <p className="mt-1 text-xs text-muted">The lab needs a voice to dictate. Try Chrome or Edge — the written drills in the deck work meanwhile.</p>
          <Link href="/better-know" className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:underline">
            Open the deck <ArrowRight className="h-3 w-3" />
          </Link>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <ModeCard
          icon={<PenLine className="h-5 w-5" />}
          title="Dictation"
          blurb="Hear a sentence, type it word for word. Scored by real word error rate — missing and invented words both cost."
          rec={state.modes.dictation}
          disabled={!tts}
          onStart={() => setMode('dictation')}
        />
        <ModeCard
          icon={<Puzzle className="h-5 w-5" />}
          title="Gap-fill"
          blurb="Read the sentence with three words missing, then listen and catch them. Same blanks on every retry — no reshuffling."
          rec={state.modes.gaps}
          disabled={!tts}
          onStart={() => setMode('gaps')}
        />
      </div>
    </div>
  );
}

function ModeCard({ icon, title, blurb, rec, disabled, onStart }: { icon: React.ReactNode; title: string; blurb: string; rec: { runs: number; best: number }; disabled: boolean; onStart: () => void }) {
  return (
    <Card className="flex h-full flex-col p-5">
      <div className="flex items-center justify-between">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand/10 text-brand">{icon}</span>
        {rec.runs > 0 ? <Badge tone={rec.best >= 0.85 ? 'good' : 'mid'}>best {Math.round(rec.best * 100)}% · {rec.runs} runs</Badge> : null}
      </div>
      <h2 className="mt-3 font-display text-lg font-extrabold text-ink">{title}</h2>
      <p className="mt-1 flex-1 text-sm text-muted">{blurb}</p>
      <Button className="mt-4" icon={<Headphones className="h-4 w-4" />} disabled={disabled} onClick={onStart}>
        Start a run
      </Button>
    </Card>
  );
}

/* ------------------------------- the run ------------------------------- */

function ListenRun({ mode, onExit, onFinish }: { mode: Mode; onExit: () => void; onFinish: (avg: number) => void }) {
  const run = useMemo(() => {
    const all = TOPICS.flatMap((t) => listenableSentences(t));
    return buildRun(all, Date.now() % 2147483647);
  }, []);
  const [idx, setIdx] = useState(0);
  const [scores, setScores] = useState<number[]>([]);
  const [finished, setFinished] = useState(false);
  const doneRef = useRef(false);

  const record = (score: number) => {
    const next = [...scores, score];
    setScores(next);
    if (idx + 1 >= run.length) {
      if (!doneRef.current) {
        doneRef.current = true;
        onFinish(next.reduce((a, b) => a + b, 0) / next.length);
      }
      setFinished(true);
    } else {
      setIdx(idx + 1);
    }
  };

  if (finished) {
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    return (
      <Card className="p-6 text-center">
        <p className="text-xs font-bold uppercase tracking-widest text-brand">run complete</p>
        <h2 className="mt-2 font-display text-3xl font-extrabold text-ink">{Math.round(avg * 100)}%</h2>
        <p className="mt-1 text-sm text-muted">
          {avg >= 0.85 ? 'Sharp ears. Harder sentences will find you soon enough.' : avg >= 0.6 ? 'Solid — the words you missed are the ones worth replaying.' : 'Listening is a muscle; five sentences a day rebuilds it fast.'}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={onExit}>
            Back to the lab
          </Button>
          <Link href="/shadow" className="tap inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white">
            Now echo them aloud <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </Card>
    );
  }

  const sentence = run[idx];
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button onClick={onExit} className="tap text-xs font-bold text-muted hover:text-ink">← listening lab</button>
        <p className="text-xs font-bold text-muted">sentence {idx + 1}/{run.length}</p>
      </div>
      <Progress value={Math.round((idx / run.length) * 100)} />
      {mode === 'dictation' ? (
        <DictationRound key={idx} sentence={sentence} onDone={record} />
      ) : (
        <GapRoundView key={idx} sentence={sentence} onDone={record} />
      )}
    </div>
  );
}

function SourceLine({ s }: { s: ListenSentence }) {
  const topic = getTopic(s.topicId);
  return topic ? <p className="mt-3 text-[11px] text-faint">from the model answer to “{topic.title}”</p> : null;
}

function PlayButton({ text, onPlayed, plays }: { text: string; onPlayed: () => void; plays: number }) {
  return (
    <div className="flex items-center gap-3">
      <Button icon={<Volume2 className="h-4 w-4" />} onClick={() => { onPlayed(); void speak(text, { rate: 0.95 }); }}>
        {plays === 0 ? 'Play the sentence' : 'Play again'}
      </Button>
      {plays > 1 ? <span className="text-[11px] font-bold text-muted">replays: {plays - 1}</span> : null}
    </div>
  );
}

function DictationRound({ sentence, onDone }: { sentence: ListenSentence; onDone: (score: number) => void }) {
  const [plays, setPlays] = useState(0);
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<DictationScore | null>(null);

  if (result) {
    return (
      <Card className="p-5">
        <p className="text-xs font-bold uppercase tracking-widest text-brand">how it landed</p>
        <div className="mt-2 flex items-center gap-3">
          <span className={cn('font-display text-2xl font-extrabold', result.accuracy >= 0.85 ? 'text-good' : result.accuracy >= 0.6 ? 'text-ink' : 'text-bad')}>
            {Math.round(result.accuracy * 100)}%
          </span>
          <p className="text-sm text-muted">word accuracy</p>
        </div>
        <p className="mt-3 text-sm font-bold text-ink">“{sentence.text}”</p>
        {result.missed.length > 0 ? (
          <p className="mt-2 text-sm text-muted">missed: <span className="font-bold text-bad">{[...new Set(result.missed)].join(', ')}</span></p>
        ) : null}
        {result.extra.length > 0 ? (
          <p className="mt-1 text-sm text-muted">heard that wasn&apos;t there: <span className="font-bold text-warn">{[...new Set(result.extra)].join(', ')}</span></p>
        ) : null}
        <Button className="mt-4" onClick={() => onDone(result.accuracy)}>Next</Button>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <p className="text-xs font-bold uppercase tracking-widest text-brand">dictation — type exactly what you hear</p>
      <div className="mt-4">
        <PlayButton text={sentence.text} plays={plays} onPlayed={() => setPlays((n) => n + 1)} />
      </div>
      <textarea
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        placeholder="Type the sentence here…"
        rows={3}
        className="mt-4 w-full resize-none rounded-xl border border-line bg-paper p-3 text-sm text-ink outline-none focus:border-brand"
      />
      <Button className="mt-3" disabled={plays === 0 || !typed.trim()} onClick={() => setResult(scoreDictation(sentence.text, typed))}>
        Check it
      </Button>
      <SourceLine s={sentence} />
    </Card>
  );
}

function GapRoundView({ sentence, onDone }: { sentence: ListenSentence; onDone: (score: number) => void }) {
  const gaps = useMemo(() => buildGaps(sentence.text, sentence.text.length * 31 + 7), [sentence.text]);
  const [plays, setPlays] = useState(0);
  const [filled, setFilled] = useState<string[]>(() => gaps.answers.map(() => ''));
  const [checked, setChecked] = useState(false);

  const results = gaps.answers.map((ans, i) => checkGap(ans, filled[i] ?? ''));
  const score = results.filter(Boolean).length / Math.max(1, results.length);

  let gapIdx = -1;
  return (
    <Card className="p-5">
      <p className="text-xs font-bold uppercase tracking-widest text-brand">gap-fill — catch the missing words</p>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-1.5 gap-y-2 text-sm leading-relaxed text-ink">
        {gaps.tokens.map((t, i) => {
          if (!t.gap) return <span key={i}>{t.word}</span>;
          gapIdx += 1;
          const gi = gapIdx;
          return checked ? (
            <span key={i} className={cn('font-bold', results[gi] ? 'text-good' : 'text-bad')}>
              {results[gi] ? t.word : `${filled[gi] || '—'} → ${t.word}`}
            </span>
          ) : (
            <input
              key={i}
              value={filled[gi]}
              onChange={(e) => setFilled((f) => f.map((v, j) => (j === gi ? e.target.value : v)))}
              aria-label={`gap ${gi + 1}`}
              className="w-24 rounded-lg border border-brand/40 bg-paper px-2 py-0.5 text-sm font-bold text-ink outline-none focus:border-brand"
            />
          );
        })}
      </p>
      <div className="mt-4">
        <PlayButton text={sentence.text} plays={plays} onPlayed={() => setPlays((n) => n + 1)} />
      </div>
      {checked ? (
        <div className="mt-4 flex items-center gap-3">
          <span className={cn('font-display text-xl font-extrabold', score === 1 ? 'text-good' : score > 0 ? 'text-ink' : 'text-bad')}>
            {results.filter(Boolean).length}/{results.length}
          </span>
          <Button onClick={() => onDone(score)}>Next</Button>
        </div>
      ) : (
        <Button className="mt-4" disabled={plays === 0} onClick={() => setChecked(true)}>
          Check it
        </Button>
      )}
      <SourceLine s={sentence} />
    </Card>
  );
}
