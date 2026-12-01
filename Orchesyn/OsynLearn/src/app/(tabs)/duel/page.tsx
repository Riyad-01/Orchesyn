'use client';

/**
 * Duel mode (FUTURE-OPTIONS #7) — challenge a friend on the same topic.
 *
 * Serverless by design: the whole challenge travels in a short checksummed
 * code (OD1.…). Challenger speaks → gets a code → shares it anywhere.
 * Responder pastes the code (or opens /duel?c=…) → speaks the SAME topic on
 * their own device → the app calls the verdict. Draws under half a band are
 * honest about mic-and-room noise.
 */

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Check, Copy, Dices, Share2, Swords, Trophy } from 'lucide-react';
import type { FeedbackReport, Topic } from '@/types';
import { TOPICS, getTopic, pickTopic } from '@/lib/data/topics';
import {
  encodeChallenge,
  decodeChallenge,
  duelVerdict,
  challengeAgeDays,
  DUEL_FRESH_DAYS,
  type DuelChallenge,
} from '@/lib/duel/duel-pure';
import { useApp } from '@/lib/store/app';
import { dayKey } from '@/lib/diary/diary-pure';
import { SessionFlow } from '@/components/recorder/session-flow';
import { Badge, Button, Card, SectionTitle } from '@/components/ui';
import { cn } from '@/lib/utils';

type Stage =
  | { kind: 'landing' }
  | { kind: 'pick' }
  | { kind: 'challenge-speak'; topic: Topic }
  | { kind: 'challenge-share'; topic: Topic; report: FeedbackReport }
  | { kind: 'respond'; challenge: DuelChallenge; topic: Topic }
  | { kind: 'respond-speak'; challenge: DuelChallenge; topic: Topic }
  | { kind: 'verdict'; challenge: DuelChallenge; topic: Topic; report: FeedbackReport };

export default function DuelPage() {
  return (
    <Suspense fallback={null}>
      <DuelInner />
    </Suspense>
  );
}

function DuelInner() {
  const params = useSearchParams();
  const [stage, setStage] = useState<Stage>(() => {
    const c = params.get('c');
    if (c) {
      const challenge = decodeChallenge(c);
      const topic = challenge ? getTopic(challenge.topicId) : undefined;
      if (challenge && topic) return { kind: 'respond', challenge, topic };
    }
    return { kind: 'landing' };
  });

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
          <Swords className="mr-2 inline h-6 w-6 text-brand" />
          Duel a friend
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Same topic, same scoring, two speakers. The challenge travels in a code — no account, no server, works over any chat app.
        </p>
      </header>

      {stage.kind === 'landing' && <Landing onStart={() => setStage({ kind: 'pick' })} onDecoded={(challenge, topic) => setStage({ kind: 'respond', challenge, topic })} />}
      {stage.kind === 'pick' && <TopicPick onPick={(topic) => setStage({ kind: 'challenge-speak', topic })} />}
      {stage.kind === 'challenge-speak' && (
        <SpeakStep topic={stage.topic} headline="Set the bar" onSaved={(report) => setStage({ kind: 'challenge-share', topic: stage.topic, report })} />
      )}
      {stage.kind === 'challenge-share' && <ShareStep topic={stage.topic} report={stage.report} />}
      {stage.kind === 'respond' && (
        <RespondIntro challenge={stage.challenge} topic={stage.topic} onAccept={() => setStage({ kind: 'respond-speak', challenge: stage.challenge, topic: stage.topic })} />
      )}
      {stage.kind === 'respond-speak' && (
        <SpeakStep topic={stage.topic} headline={`Beat ${stage.challenge.name}'s band ${(stage.challenge.band10 / 10).toFixed(1)}`} onSaved={(report) => setStage({ kind: 'verdict', challenge: stage.challenge, topic: stage.topic, report })} />
      )}
      {stage.kind === 'verdict' && <VerdictStep challenge={stage.challenge} topic={stage.topic} report={stage.report} />}
    </div>
  );
}

/* ------------------------------- stages ------------------------------- */

function Landing({ onStart, onDecoded }: { onStart: () => void; onDecoded: (c: DuelChallenge, t: Topic) => void }) {
  const [code, setCode] = useState('');
  const [bad, setBad] = useState(false);

  const tryCode = () => {
    const challenge = decodeChallenge(code);
    const topic = challenge ? getTopic(challenge.topicId) : undefined;
    if (challenge && topic) onDecoded(challenge, topic);
    else setBad(true);
  };

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Card className="p-5">
        <p className="text-xs font-bold uppercase tracking-widest text-brand">start a duel</p>
        <h2 className="mt-2 font-display text-lg font-extrabold text-ink">Throw down the gauntlet</h2>
        <p className="mt-1 text-sm text-muted">Pick a topic, speak 60 seconds, send your code. Your friend needs nothing but this site.</p>
        <Button className="mt-4" icon={<Swords className="h-4 w-4" />} onClick={onStart}>
          Choose my topic
        </Button>
      </Card>
      <Card className="p-5">
        <p className="text-xs font-bold uppercase tracking-widest text-muted">got a code?</p>
        <h2 className="mt-2 font-display text-lg font-extrabold text-ink">Answer a challenge</h2>
        <textarea
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setBad(false);
          }}
          placeholder="Paste the duel code here (starts with OD1.)"
          rows={2}
          className="mt-3 w-full resize-none rounded-xl border border-line bg-paper p-3 font-mono text-xs text-ink outline-none focus:border-brand"
        />
        {bad ? <p className="mt-1 text-xs font-bold text-bad">That code doesn&apos;t check out — ask them to resend the whole thing.</p> : null}
        <Button variant="secondary" className="mt-3" disabled={!code.trim()} onClick={tryCode}>
          Load the challenge
        </Button>
      </Card>
    </div>
  );
}

function TopicPick({ onPick }: { onPick: (t: Topic) => void }) {
  const suggestions = useMemo(() => {
    const easy = TOPICS.filter((t) => t.difficulty === 1);
    const mid = TOPICS.filter((t) => t.difficulty === 2);
    const hard = TOPICS.filter((t) => t.difficulty === 3);
    const grab = (arr: Topic[]) => arr[Math.floor(Math.random() * arr.length)];
    return [grab(easy), grab(mid), grab(hard)].filter(Boolean) as Topic[];
  }, []);

  return (
    <div>
      <SectionTitle title="Pick the battleground" hint="harder topics swing bigger bands" />
      <div className="grid gap-3 sm:grid-cols-3">
        {suggestions.map((t) => (
          <button key={t.id} onClick={() => onPick(t)} className="tap card-hover text-left">
            <Card className="h-full p-4">
              <Badge tone={t.difficulty === 1 ? 'good' : t.difficulty === 2 ? 'mid' : 'bad'}>
                {t.difficulty === 1 ? 'warm-up' : t.difficulty === 2 ? 'fair fight' : 'sweaty'}
              </Badge>
              <p className="mt-2 text-sm font-bold leading-snug text-ink">{t.title}</p>
            </Card>
          </button>
        ))}
      </div>
      <Button
        variant="ghost"
        className="mt-3"
        icon={<Dices className="h-4 w-4" />}
        onClick={() => onPick(pickTopic({}) ?? TOPICS[0])}
      >
        Surprise me
      </Button>
    </div>
  );
}

function SpeakStep({ topic, headline, onSaved }: { topic: Topic; headline: string; onSaved: (r: FeedbackReport) => void }) {
  return (
    <div>
      <p className="mb-3 text-sm font-bold text-brand">{headline}</p>
      <SessionFlow
        config={{
          mode: 'impromptu',
          title: topic.title,
          prompt: topic.title,
          cuePoints: topic.prompts,
          prepSec: topic.prepSec,
          targetSec: topic.targetSec,
          sampleAnswer: topic.sampleAnswer,
          topicId: topic.id,
          stayOnSaved: true,
          onSaved,
        }}
      />
    </div>
  );
}

function ShareStep({ topic, report }: { topic: Topic; report: FeedbackReport }) {
  const { profile } = useApp();
  const code = useMemo(
    () =>
      encodeChallenge({
        topicId: topic.id,
        band10: Math.round(report.band * 10),
        name: profile?.name || 'A friend',
        day: dayKey(new Date().toISOString()),
      }),
    [topic.id, report.band, profile?.name],
  );
  return (
    <Card className="p-5">
      <p className="text-xs font-bold uppercase tracking-widest text-good">your bar is set</p>
      <h2 className="mt-2 font-display text-2xl font-extrabold text-ink">Band {report.band.toFixed(1)}</h2>
      <p className="mt-1 text-sm text-muted">on “{topic.title}”. Now make it someone else&apos;s problem.</p>
      <CodeShare code={code} />
      <p className="mt-3 text-[11px] text-faint">
        The code carries only your name, the topic and your band — no audio, no account.{' '}
        <Link href={`/report?id=${report.id}`} className="font-bold text-brand underline">
          See your full feedback →
        </Link>
      </p>
    </Card>
  );
}

function RespondIntro({ challenge, topic, onAccept }: { challenge: DuelChallenge; topic: Topic; onAccept: () => void }) {
  const age = challengeAgeDays(challenge.day, new Date().toISOString());
  return (
    <Card className="p-5">
      <p className="text-xs font-bold uppercase tracking-widest text-brand">incoming challenge</p>
      <h2 className="mt-2 font-display text-xl font-extrabold text-ink">
        {challenge.name} scored band {(challenge.band10 / 10).toFixed(1)}
      </h2>
      <p className="mt-1 text-sm text-muted">Topic: “{topic.title}” · 60 seconds, same rules, same scoring engine.</p>
      {age > DUEL_FRESH_DAYS ? <p className="mt-2 text-xs text-warn">This challenge is {age} days old — still valid, just marinated.</p> : null}
      <Button className="mt-4" icon={<Swords className="h-4 w-4" />} onClick={onAccept}>
        Accept the duel
      </Button>
    </Card>
  );
}

function VerdictStep({ challenge, topic, report }: { challenge: DuelChallenge; topic: Topic; report: FeedbackReport }) {
  const { profile } = useApp();
  const v = duelVerdict(challenge.band10 / 10, report.band);
  const rematch = useMemo(
    () =>
      encodeChallenge({
        topicId: topic.id,
        band10: Math.round(report.band * 10),
        name: profile?.name || 'A friend',
        day: dayKey(new Date().toISOString()),
      }),
    [topic.id, report.band, profile?.name],
  );
  return (
    <Card className="p-5 text-center">
      <Trophy className={cn('mx-auto h-10 w-10', v.result === 'win' ? 'text-good' : v.result === 'draw' ? 'text-warn' : 'text-faint')} />
      <h2 className="mt-2 font-display text-2xl font-extrabold text-ink">
        {v.result === 'win' ? 'You win!' : v.result === 'draw' ? 'Dead heat' : `${challenge.name} holds the crown`}
      </h2>
      <div className="mx-auto mt-4 grid max-w-sm grid-cols-2 gap-3">
        <div className="surface-inset p-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted">{challenge.name}</p>
          <p className="font-display text-xl font-extrabold text-ink">{(challenge.band10 / 10).toFixed(1)}</p>
        </div>
        <div className="surface-inset p-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted">You</p>
          <p className="font-display text-xl font-extrabold text-ink">{report.band.toFixed(1)}</p>
        </div>
      </div>
      <p className="mx-auto mt-3 max-w-md text-sm text-muted">{v.line}</p>
      <div className="mt-4 text-left">
        <p className="text-xs font-bold uppercase tracking-widest text-muted">send the rematch code</p>
        <CodeShare code={rematch} />
      </div>
      <p className="mt-3 text-[11px] text-faint">
        <Link href={`/report?id=${report.id}`} className="font-bold text-brand underline">Your full feedback →</Link>
      </p>
    </Card>
  );
}

/* ------------------------------ widgets ------------------------------ */

function CodeShare({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const link = typeof window !== 'undefined' ? `${window.location.origin}/duel?c=${code}` : `/duel?c=${code}`;

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked — the code is visible to select manually */
    }
  };

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'OsynLearn duel', text: `I challenge you — beat my band! ${link}` });
        return;
      }
    } catch {
      /* cancelled */
    }
    void copy(link);
  };

  return (
    <div className="mt-3">
      <p data-testid="duel-code" className="break-all rounded-xl border border-line bg-paper p-3 font-mono text-[11px] text-ink">{code}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" icon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} onClick={() => void copy(code)}>
          {copied ? 'Copied' : 'Copy code'}
        </Button>
        <Button size="sm" variant="ghost" icon={<Share2 className="h-3.5 w-3.5" />} onClick={() => void share()}>
          Share link
        </Button>
      </div>
    </div>
  );
}
