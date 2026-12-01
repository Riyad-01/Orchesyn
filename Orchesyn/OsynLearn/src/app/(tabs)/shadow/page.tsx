'use client';

/**
 * Shadowing studio (FUTURE-OPTIONS #11).
 *
 * Kadota's echo method: hear a band-7 model sentence, say it straight back,
 * see exactly which words the mouth dropped. Trains prosody, pace and
 * chunking — muscles normal Q&A practice never isolates. Model content is
 * the sampleAnswer every topic already ships: zero new content cost.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Ear, Eye, EyeOff, Mic, RotateCcw, Square, Volume2 } from 'lucide-react';
import { TOPICS } from '@/lib/data/topics';
import {
  buildPassage,
  coverage,
  gradeLine,
  gradeOf,
  parseShadowState,
  recordRun,
  runAverage,
  SHADOW_KEY,
  type Coverage,
  type ShadowPassage,
  type ShadowState,
} from '@/lib/shadow/shadow-pure';
import { speak, supported as ttsSupported } from '@/lib/speech/tts';
import { useRecorder } from '@/hooks/use-recorder';
import { Badge, Button, Card, Progress, SectionTitle, Waveform } from '@/components/ui';
import { cn } from '@/lib/utils';

export default function ShadowPage() {
  const [state, setState] = useState<ShadowState>(() => {
    try {
      return parseShadowState(typeof window !== 'undefined' ? window.localStorage.getItem(SHADOW_KEY) : null);
    } catch {
      return parseShadowState(null);
    }
  });
  const [passage, setPassage] = useState<ShadowPassage | null>(null);
  const [tts, setTts] = useState(true);

  useEffect(() => {
    setTts(ttsSupported());
  }, []);

  const save = (next: ShadowState) => {
    setState(next);
    try {
      window.localStorage.setItem(SHADOW_KEY, JSON.stringify(next));
    } catch {
      /* storage blocked — session still works, records don't persist */
    }
  };

  if (passage) {
    return (
      <ShadowRun
        passage={passage}
        onExit={() => setPassage(null)}
        onFinish={(avg) => save(recordRun(state, passage.topicId, avg))}
      />
    );
  }

  const passages = TOPICS.map((t) => ({ topic: t, p: buildPassage(t)!, rec: state.passages[t.id] }));

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Shadowing studio</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Hear a band-7 sentence, say it straight back, chase the rhythm. Shadowing trains the prosody and chunking that answering questions never isolates.
        </p>
      </header>

      {!tts ? (
        <Card className="border-bad/30 bg-bad/5 p-4">
          <p className="text-sm font-bold text-bad">This browser has no speech synthesis.</p>
          <p className="mt-1 text-xs text-muted">Shadowing needs a model voice to echo. Try Chrome or Edge — meanwhile the Sound Lab deck works without audio.</p>
          <Link href="/better-know" className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:underline">
            Open the deck <ArrowRight className="h-3 w-3" />
          </Link>
        </Card>
      ) : null}

      <div>
        <SectionTitle title="Pick a passage" hint="shorter and easier first — rhythm before vocabulary" />
        <div className="grid gap-3 sm:grid-cols-2">
          {passages
            .sort((a, b) => a.topic.difficulty - b.topic.difficulty || a.p.sentences.length - b.p.sentences.length)
            .map(({ topic, p, rec }) => (
              <button key={topic.id} onClick={() => setPassage(p)} className="tap card-hover text-left" disabled={!tts}>
                <Card className="h-full p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold leading-snug text-ink">{topic.title}</p>
                    {rec ? <Badge tone={rec.best >= 0.85 ? 'good' : 'mid'}>best {Math.round(rec.best * 100)}%</Badge> : null}
                  </div>
                  <p className="mt-1.5 text-[11px] text-faint">
                    {p.sentences.length} sentences · {topic.difficulty === 1 ? 'gentle' : topic.difficulty === 2 ? 'steady' : 'spicy'}
                    {rec ? ` · ${rec.runs} run${rec.runs > 1 ? 's' : ''}` : ''}
                  </p>
                </Card>
              </button>
            ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ the run ------------------------------ */

type RoundPhase = 'listen' | 'shadow' | 'feedback';

function ShadowRun({ passage, onExit, onFinish }: { passage: ShadowPassage; onExit: () => void; onFinish: (avg: number | null) => void }) {
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<RoundPhase>('listen');
  const [heardOnce, setHeardOnce] = useState(false);
  const [showText, setShowText] = useState(true);
  const [results, setResults] = useState<(number | null)[]>([]);
  const [cov, setCov] = useState<Coverage | null>(null);
  const [finished, setFinished] = useState(false);
  const finishedRef = useRef(false);

  const sentence = passage.sentences[idx];
  const maxMs = useMemo(() => Math.min(30000, 3000 + sentence.split(' ').length * 700), [sentence]);
  const recorder = useRecorder({ maxMs });
  const scoredRef = useRef(false);

  useEffect(() => {
    if (phase !== 'shadow' || recorder.phase !== 'done' || scoredRef.current) return;
    scoredRef.current = true;
    const capture = recorder.getCapture();
    const transcript = capture?.transcript?.trim() ?? '';
    if (!transcript) {
      setCov(null); // not heard ≠ zero skill
    } else {
      setCov(coverage(sentence, transcript));
    }
    setPhase('feedback');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.phase, phase]);

  const next = () => {
    const newResults = [...results, cov ? cov.ratio : null];
    setResults(newResults);
    setCov(null);
    scoredRef.current = false;
    if (idx + 1 >= passage.sentences.length) {
      if (!finishedRef.current) {
        finishedRef.current = true;
        onFinish(runAverage(newResults));
      }
      setFinished(true);
    } else {
      setIdx(idx + 1);
      setHeardOnce(false);
      setPhase('listen');
    }
  };

  if (finished) {
    const avg = runAverage(results);
    return (
      <Card className="p-6 text-center">
        <p className="text-xs font-bold uppercase tracking-widest text-brand">run complete</p>
        {avg !== null ? (
          <>
            <h2 className="mt-2 font-display text-3xl font-extrabold text-ink">{Math.round(avg * 100)}%</h2>
            <p className="mt-1 text-sm text-muted">{gradeLine(gradeOf(avg))}</p>
          </>
        ) : (
          <p className="mt-2 text-sm font-bold text-bad">No transcript came through — check the mic and echo it again.</p>
        )}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={onExit}>
            Another passage
          </Button>
          <Link href="/impromptu" className="tap inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white">
            Now speak your own <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button onClick={onExit} className="tap text-xs font-bold text-muted hover:text-ink">← all passages</button>
        <p className="text-xs font-bold text-muted">
          sentence {idx + 1}/{passage.sentences.length}
        </p>
      </div>
      <Progress value={Math.round((idx / passage.sentences.length) * 100)} />

      <Card className="p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-widest text-brand">
            {phase === 'listen' ? 'listen first' : phase === 'shadow' ? 'now echo it' : 'how it landed'}
          </p>
          <button onClick={() => setShowText((v) => !v)} className="tap inline-flex items-center gap-1 text-[11px] font-bold text-muted hover:text-ink">
            {showText ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showText ? 'hide text (harder)' : 'show text'}
          </button>
        </div>

        {showText || phase === 'feedback' ? (
          <p className="mt-3 font-display text-lg font-bold leading-snug text-ink">{sentence}</p>
        ) : (
          <p className="mt-3 text-sm italic text-faint">Text hidden — pure ear mode.</p>
        )}

        {phase === 'listen' ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              icon={<Volume2 className="h-4 w-4" />}
              onClick={() => {
                setHeardOnce(true);
                void speak(sentence, { rate: 0.95 });
              }}
            >
              {heardOnce ? 'Hear it again' : 'Hear the model'}
            </Button>
            <Button variant="secondary" icon={<Mic className="h-4 w-4" />} disabled={!heardOnce || recorder.micAvailable === false} onClick={() => { setPhase('shadow'); void recorder.start(); }}>
              Shadow it
            </Button>
          </div>
        ) : null}
        {phase === 'listen' && recorder.micAvailable === false ? (
          <p className="mt-2 text-xs text-bad">Shadowing is voice-only — it needs a microphone. Check permissions and reload.</p>
        ) : null}

        {phase === 'shadow' ? (
          <div className="mt-4">
            <Waveform levels={recorder.levels} live className="w-full" />
            <Button block className="mt-3" icon={<Square className="h-4 w-4" />} onClick={() => void recorder.stop()}>
              Done
            </Button>
          </div>
        ) : null}

        {phase === 'feedback' ? (
          <div className="mt-4">
            {cov ? (
              <>
                <div className="flex items-center gap-3">
                  <span className={cn('font-display text-2xl font-extrabold', cov.ratio >= 0.85 ? 'text-good' : cov.ratio >= 0.6 ? 'text-ink' : 'text-bad')}>
                    {Math.round(cov.ratio * 100)}%
                  </span>
                  <p className="text-sm text-muted">{gradeLine(gradeOf(cov.ratio))}</p>
                </div>
                {cov.missed.length > 0 ? (
                  <p className="mt-2 text-sm text-muted">
                    dropped: <span className="font-bold text-bad">{[...new Set(cov.missed)].join(', ')}</span>
                  </p>
                ) : null}
              </>
            ) : (
              <p className="text-sm font-bold text-bad">Nothing came through the mic — that&apos;s a hardware miss, not a language one. It won&apos;t count against you.</p>
            )}
            <div className="mt-3 flex gap-2">
              <Button variant="secondary" size="sm" icon={<Ear className="h-3.5 w-3.5" />} onClick={() => { setCov(null); scoredRef.current = false; setPhase('listen'); }}>
                Echo it again
              </Button>
              <Button size="sm" onClick={next}>
                {idx + 1 >= passage.sentences.length ? 'Finish' : 'Next sentence'}
              </Button>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
