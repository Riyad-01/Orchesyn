'use client';

import { track } from '@/lib/analytics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { m as motion } from '@/lib/motion';
import { AlarmClock, Award, Mic, Printer, Download, ShieldAlert } from 'lucide-react';
import { PART1_BANK, PART2_BANK, PART3_BANK } from '@/lib/data/ielts';
import {
  buildExamPlan,
  dailySeed,
  examSchedule,
  examDurationSec,
  buildCertificate,
  EXAM_RULES,
  type ExamPhase,
  type ExamCertificate,
} from '@/lib/exam/simulator';
import { renderCertificate, printCertificate, downloadCertificate } from '@/lib/exam/certificate';
import type { FeedbackReport, IeltsMockResult, SpeakingMode } from '@/types';
import { useApp } from '@/lib/store/app';
import { useRecorder, formatClock } from '@/hooks/use-recorder';
import { analyseSpeech, ieltsCriteria, scoreToBand } from '@/lib/scoring';
import { uid } from '@/lib/utils';
import { Badge, Button, Card, Progress, ScoreRing, Waveform } from '@/components/ui';

/**
 * Exam-day Simulator: today's seeded paper under a strict examiner clock.
 * No pause, no retry, recording auto-starts — and a printable practice
 * certificate at the end. The self-paced version lives at /ielts.
 */
export default function ExamDayPage() {
  const router = useRouter();
  const { profile, saveMockResult, recordSession, toast } = useApp();

  const seed = useMemo(() => dailySeed(new Date().toISOString()), []);
  const plan = useMemo(() => buildExamPlan({ part1: PART1_BANK, part2: PART2_BANK, part3: PART3_BANK }, seed), [seed]);
  const schedule = useMemo(() => examSchedule(plan), [plan]);

  const [phase, setPhase] = useState<'intro' | 'exam' | 'scoring' | 'done'>('intro');
  const [stepIndex, setStepIndex] = useState(0);
  const reportsRef = useRef<FeedbackReport[]>([]);
  const [result, setResult] = useState<IeltsMockResult | null>(null);
  const [cert, setCert] = useState<ExamCertificate | null>(null);
  const [certUrl, setCertUrl] = useState<string | null>(null);

  const finish = useCallback(async () => {
    setPhase('scoring');
    const allReports = reportsRef.current;
    const byPart = (part: number) => allReports.filter((r) => r.mode === (`ielts-part${part}` as SpeakingMode));
    const parts = [1, 2, 3].map((part) => {
      const partReports = byPart(part);
      const dims: Record<string, number> = {};
      for (const r of partReports) for (const d of r.dimensions) dims[d.key] = Math.max(dims[d.key] ?? 0, d.score);
      const c = ieltsCriteria(dims);
      const spokenSec = partReports.reduce((a, r) => a + r.metrics.durationMs, 0) / 1000;
      return {
        part: part as 1 | 2 | 3,
        band: c.overallBand,
        fluency: c.fc,
        lexical: c.lr,
        grammar: c.gra,
        pronunciation: c.pra,
        spokenSec: Math.round(spokenSec),
      };
    });
    const overall = Math.round(parts.reduce((a, p) => a + (p.fluency + p.lexical + p.grammar + p.pronunciation) / 4, 0) / 3);
    const band = Math.round(scoreToBand(overall) * 2) / 2;
    const mockResult: IeltsMockResult = {
      id: uid('examsim'),
      userId: profile?.userId ?? 'guest',
      mockId: 'exam-day-sim',
      date: new Date().toISOString(),
      band,
      overall,
      parts,
      reportIds: allReports.map((r) => r.id),
    };
    await saveMockResult(mockResult);
    const certificate = buildCertificate({
      name: profile?.name ?? 'OsynLearn learner',
      band,
      parts: parts.map((p) => ({ part: p.part, band: p.band })),
      dateISO: mockResult.date,
      seed,
    });
    setCert(certificate);
    try {
      setCertUrl(await renderCertificate(certificate));
    } catch {
      setCertUrl(null);
    }
    setResult(mockResult);
    track({ name: 'activity', kind: 'mock', minutes: Math.round(examDurationSec(schedule) / 60) });
    setPhase('done');
    toast({ tone: 'success', title: `Exam complete — band ${band.toFixed(1)}`, body: 'Your practice certificate is ready.' });
  }, [profile, saveMockResult, schedule, seed, toast]);

  const onPhaseReport = useCallback(
    async (report: FeedbackReport | null, step: ExamPhase) => {
      if (report) {
        reportsRef.current = [...reportsRef.current, report];
        await recordSession(
          {
            id: report.sessionId,
            userId: profile?.userId ?? 'guest',
            mode: report.mode,
            title: `${report.mode} · exam-day · ${step.question.topic}`,
            status: 'completed',
            mockId: 'exam-day-sim',
            startedAt: new Date().toISOString(),
            finishedAt: report.createdAt,
            spokenSec: Math.round(report.metrics.durationMs / 1000),
            overall: report.overall,
            band: report.band,
            dimensionScores: Object.fromEntries(report.dimensions.map((d) => [d.key, d.score])),
            reportId: report.id,
          },
          report,
        );
      }
      if (step.index + 1 < schedule.length) setStepIndex(step.index + 1);
      else await finish();
    },
    [schedule.length, profile, recordSession, finish],
  );

  if (phase === 'intro') {
    const mins = Math.round(examDurationSec(schedule) / 60);
    return (
      <div className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center p-6">
        <Card className="p-6">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand/15 text-brand"><AlarmClock className="h-5 w-5" /></span>
          <h1 className="mt-4 font-display text-2xl font-extrabold text-ink">Exam-day Simulator</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Today&apos;s paper: <strong className="text-ink">{plan.part2.topic}</strong> — the same paper every OsynLearn learner sits today.
            About {mins} minutes on a strict examiner clock, ending with a printable practice certificate.
          </p>
          <div className="mt-4 rounded-xl border border-bad/30 bg-bad/5 p-3">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-bad"><ShieldAlert className="h-3.5 w-3.5" />strict conditions</p>
            <ul className="mt-2 space-y-1.5 text-sm text-muted">
              {EXAM_RULES.map((r) => (
                <li key={r} className="flex gap-2"><span className="text-bad">•</span>{r}</li>
              ))}
            </ul>
          </div>
          <div className="mt-6 flex gap-2">
            <Button size="lg" icon={<Mic className="h-4 w-4" />} onClick={() => setPhase('exam')}>
              Begin the exam
            </Button>
            <Button variant="ghost" size="lg" onClick={() => router.push('/mocks')}>Not today</Button>
          </div>
        </Card>
      </div>
    );
  }

  if (phase === 'scoring') {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <span className="h-10 w-10 animate-spin rounded-full border-4 border-brand/20 border-t-brand" aria-hidden />
        <p className="text-sm font-bold text-ink">Marking your paper…</p>
        <p className="text-xs text-muted">Four criteria, three parts — just like the real thing.</p>
      </div>
    );
  }

  if (phase === 'done' && result && cert) {
    return (
      <div className="mx-auto min-h-dvh max-w-2xl space-y-4 p-6">
        <Card className="p-6 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-brand">exam-day result</p>
          <div className="mt-4 flex justify-center">
            <ScoreRing score={result.overall} size={150} stroke={12} label={result.band.toFixed(1)} sublabel={cert.verdict} />
          </div>
          <div className="mt-5 grid grid-cols-3 gap-3">
            {result.parts.map((p) => (
              <div key={p.part} className="surface-inset p-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted">Part {p.part}</p>
                <p className="mt-1 font-display text-2xl font-extrabold text-brand">{p.band.toFixed(1)}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-ink"><Award className="h-4 w-4 text-brand" />Practice certificate</h3>
          {certUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={certUrl} alt={`Practice certificate ${cert.certId}`} className="mt-3 w-full rounded-xl border border-line" />
              <p className="mt-2 text-center text-[11px] text-faint">Certificate {cert.certId} · verifiable in-app</p>
              <div className="mt-4 flex gap-2">
                <Button icon={<Printer className="h-4 w-4" />} onClick={() => printCertificate(certUrl)}>Print certificate</Button>
                <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={() => downloadCertificate(certUrl, `osynlearn-certificate-${cert.certId}.png`)}>
                  Download PNG
                </Button>
              </div>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">Certificate rendering is unavailable in this browser — your result is saved above.</p>
          )}
          <p className="mt-3 text-[11px] leading-relaxed text-faint">{cert.disclaimer}</p>
        </Card>

        <div className="flex gap-2">
          {result.reportIds.length > 0 && (
            <Button onClick={() => router.push(`/report?id=${result.reportIds[result.reportIds.length - 1]}`)}>Open the last report</Button>
          )}
          <Button variant="secondary" onClick={() => router.push('/mocks')}>Back to mocks</Button>
        </div>
      </div>
    );
  }

  /* exam running — the clock owns the room */
  const step = schedule[stepIndex];
  return (
    <div className="mx-auto min-h-dvh max-w-xl p-6">
      <div className="mb-4 flex items-center justify-between">
        <Badge tone="brand">{step.label}</Badge>
        <span className="text-xs font-bold text-muted">{stepIndex + 1} of {schedule.length} · no pauses</span>
      </div>
      <Progress value={(stepIndex / schedule.length) * 100} className="mb-6" />
      <ExamPhaseStep key={step.index} step={step} onDone={onPhaseReport} />
    </div>
  );
}

/* ------------------------------------------------------------------ */

function ExamPhaseStep({ step, onDone }: { step: ExamPhase; onDone: (r: FeedbackReport | null, step: ExamPhase) => void }) {
  const isPrep = step.kind === 'prep';
  const [prepLeft, setPrepLeft] = useState(step.seconds);
  const recorder = useRecorder({ maxMs: step.seconds * 1000 });
  const doneRef = useRef(false);
  const pendingRef = useRef<Promise<import('@/types').SpeechCapture | null> | null>(null);

  /* prep: a pure countdown that cannot be skipped */
  useEffect(() => {
    if (!isPrep) return;
    if (prepLeft <= 0) {
      if (!doneRef.current) {
        doneRef.current = true;
        onDone(null, step);
      }
      return;
    }
    const t = setTimeout(() => setPrepLeft((p) => p - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPrep, prepLeft]);

  /* speak: recording starts by itself — the examiner is waiting */
  useEffect(() => {
    if (isPrep) return;
    const t = setTimeout(() => void recorder.start(), 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPrep]);

  const settle = useCallback(
    (capture: import('@/types').SpeechCapture | null) => {
      if (doneRef.current) return;
      doneRef.current = true;
      if (!capture) return onDone(null, step);
      const report = analyseSpeech({
        sessionId: uid('sess'),
        mode: `ielts-part${step.part}` as SpeakingMode,
        capture,
        topicTitle: `${step.label} · ${step.question.topic}`,
        sampleAnswer: step.question.sampleAnswer,
      });
      onDone(report, step);
    },
    [onDone, step],
  );

  /* hard cutoff from the recorder (maxMs) or a manual early finish */
  useEffect(() => {
    if (isPrep || recorder.phase !== 'done') return;
    const pending = pendingRef.current;
    if (pending) {
      let cancelled = false;
      pending.then((c) => !cancelled && settle(c));
      return () => {
        cancelled = true;
      };
    }
    settle(recorder.getCapture());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.phase, isPrep]);

  /* mic failure: the sitting cannot continue honestly — say so, move on */
  useEffect(() => {
    if (isPrep || recorder.phase !== 'error') return;
    const t = setTimeout(() => settle(null), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.phase, isPrep]);

  const finishEarly = () => {
    if (recorder.phase !== 'recording') return;
    pendingRef.current = recorder.stop();
  };

  if (isPrep) {
    return (
      <Card className="p-6">
        <p className="text-xs font-bold uppercase tracking-widest text-muted">{step.question.topic} · cue card</p>
        <h2 className="mt-2 font-display text-xl font-extrabold leading-snug text-ink">{step.question.question}</h2>
        {step.question.bullets ? (
          <ul className="mt-4 space-y-2">
            {step.question.bullets.map((b) => (
              <li key={b} className="flex gap-2 text-sm text-muted"><span className="text-accent">•</span>{b}</li>
            ))}
          </ul>
        ) : null}
        <div className="mt-6 flex flex-col items-center gap-2 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-muted">preparation — speaking starts automatically</p>
          <motion.span key={prepLeft} initial={{ scale: 1.2, opacity: 0.5 }} animate={{ scale: 1, opacity: 1 }} className="font-display text-6xl font-extrabold tabular-nums text-brand">
            {prepLeft}
          </motion.span>
          <p className="max-w-xs text-xs text-faint">Keywords only. The clock does not stop.</p>
        </div>
      </Card>
    );
  }

  const remaining = Math.max(0, step.seconds * 1000 - recorder.elapsedMs);
  const canFinish = recorder.phase === 'recording' && recorder.elapsedMs >= step.minSpeakSec * 1000;

  return (
    <Card className="p-6">
      <p className="text-xs font-bold uppercase tracking-widest text-muted">{step.question.topic}</p>
      <h2 className="mt-2 font-display text-lg font-extrabold leading-snug text-ink">{step.question.question}</h2>
      {step.question.bullets ? (
        <ul className="mt-3 space-y-1.5">
          {step.question.bullets.map((b) => (
            <li key={b} className="flex gap-2 text-xs text-muted"><span className="text-accent">•</span>{b}</li>
          ))}
        </ul>
      ) : null}

      <div className="mt-5 flex items-center justify-between">
        <span className="flex items-center gap-2 text-xs font-bold text-bad">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute h-full w-full animate-ping rounded-full bg-bad opacity-60" />
            <span className="relative h-2.5 w-2.5 rounded-full bg-bad" />
          </span>
          {recorder.phase === 'recording' ? 'recording' : recorder.phase === 'error' ? 'microphone unavailable' : 'starting…'}
        </span>
        <span className="font-display text-2xl font-extrabold tabular-nums text-ink">{formatClock(remaining)}</span>
      </div>
      <Waveform levels={recorder.levels} live className="mt-3 w-full" />
      {recorder.phase === 'error' ? (
        <p className="mt-3 text-sm text-bad">No microphone — this answer is recorded as unanswered and the exam moves on.</p>
      ) : (
        <p className="mt-3 min-h-[2rem] text-sm text-muted">{recorder.transcript || 'The examiner is listening…'}</p>
      )}
      <Button block variant="secondary" className="mt-4" disabled={!canFinish} onClick={finishEarly}>
        I&apos;ve finished my answer
      </Button>
    </Card>
  );
}
