'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Clipboard, Download, Users, Upload, Activity, ShieldCheck, Trash2 } from 'lucide-react';
import { Badge, Button, Card, SectionTitle } from '@/components/ui';
import {
  classPulseCsv,
  classPulseDigest,
  decodePulse,
  foldClassPulses,
  parseStoredPulses,
  upsertPulse,
  type LearnerPulse,
} from '@/lib/centre/pulse-pure';

const PULSES_KEY = 'osyn:centre:pulses';
const SEATS_KEY = 'osyn:centre:seat-target';

function readTarget(): number {
  try {
    const n = Number(window.localStorage.getItem(SEATS_KEY));
    return Number.isInteger(n) && n >= 1 && n <= 500 ? n : 15;
  } catch { return 15; }
}

function formatWeek(value: string): string {
  return new Date(`${value}T00:00:00.000Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export default function CentrePage() {
  const [pulses, setPulses] = useState<LearnerPulse[]>([]);
  const [target, setTarget] = useState(15);
  const [ready, setReady] = useState(false);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [digestText, setDigestText] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    try {
      const raw = JSON.parse(window.localStorage.getItem(PULSES_KEY) ?? '[]') as unknown;
      setPulses(parseStoredPulses(raw));
    } catch { setPulses([]); }
    setTarget(readTarget());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(PULSES_KEY, JSON.stringify(pulses));
      window.localStorage.setItem(SEATS_KEY, String(target));
    } catch { setMessage('This browser blocked local storage; the dashboard will reset when you leave.'); }
  }, [pulses, target, ready]);

  const summary = useMemo(() => foldClassPulses(pulses), [pulses]);
  const activePct = target > 0 ? Math.round((summary.activeSeats7d / target) * 100) : 0;
  const chartPoints = summary.weeks.map((w, i) => {
    const x = 40 + i * 145;
    const max = Math.max(10, ...summary.weeks.map((d) => d.minutesPerReporter));
    const y = 133 - (w.minutesPerReporter / max) * 96;
    return { x, y, label: formatWeek(w.weekStart), value: w.minutesPerReporter };
  });
  const polyline = chartPoints.map((p) => `${p.x},${p.y}`).join(' ');

  const importCode = () => {
    const incoming = decodePulse(code);
    if (!incoming) {
      setMessage('That code is invalid or incomplete. Nothing was imported. Ask the learner to copy it again.');
      return;
    }
    const result = upsertPulse(pulses, incoming);
    setPulses(result.pulses);
    setCode('');
    setMessage(result.status === 'added'
      ? 'Learner pulse added. Values are self-reported and not independently verified.'
      : result.status === 'updated'
        ? 'Newer pulse saved for this learner.'
        : result.status === 'older'
          ? 'This code is older than the pulse already saved; the newer report was kept.'
          : 'This exact pulse is already on the board.');
  };

  const downloadCsv = () => {
    const csv = classPulseCsv(summary);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `osynlearn-class-pulse-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyWeeklyDigest = async () => {
    const text = classPulseDigest(summary);
    setDigestText(text);
    try {
      await navigator.clipboard.writeText(text);
      setMessage('Weekly digest copied — paste it into your class group.');
    } catch {
      setMessage('Clipboard is unavailable here; select the digest below and copy it manually.');
    }
  };

  const clearBoard = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      window.setTimeout(() => setConfirmClear(false), 4000);
      return;
    }
    setPulses([]);
    setCode('');
    setDigestText('');
    setMessage('Local class pulse board cleared.');
    setConfirmClear(false);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link href="/teacher" className="flex min-h-11 w-fit items-center gap-1.5 text-xs font-bold text-muted hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> Teacher workspace
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            <Activity className="h-6 w-6 text-brand" /> Centre pulse
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            A no-cloud pilot board: learners choose what to share, then send a short code. Import each code here to build the class trend.
          </p>
        </div>
        <Badge tone="brand">local · manual</Badge>
      </header>

      <Card className="border-warn/30 p-4">
        <div className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
          <p className="text-[11px] leading-relaxed text-muted">
            Pilot data stays in this browser. A share code is a self-reported snapshot with a copy-error checksum, not proof of identity or practice. It is not encrypted; do not use these figures for billing, admissions or formal decisions. Cloud multi-device sync still needs Supabase credentials.
          </p>
        </div>
      </Card>

      <Card className="p-5">
        <SectionTitle title="Import a learner pulse" hint="The learner creates it from Progress → Share a class pulse" />
        <label htmlFor="pulse-import" className="mt-3 block text-[10px] font-bold uppercase tracking-wider text-faint">Paste OP1 code</label>
        <textarea
          id="pulse-import"
          aria-label="Paste a learner's class pulse code"
          rows={3}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="OP1.… — paste the complete code from your learner"
          className="mt-1 w-full resize-y rounded-xl border border-line bg-surface2 p-3 font-mono text-[10px] leading-relaxed text-ink outline-none focus:border-brand/60"
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <Button icon={<Upload className="h-4 w-4" />} onClick={importCode} disabled={!ready || !code.trim()}>Import pulse</Button>
          <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={downloadCsv} disabled={!ready || pulses.length === 0}>Download aggregate CSV</Button>
          <Button variant="ghost" icon={<Clipboard className="h-4 w-4" />} onClick={() => void copyWeeklyDigest()} disabled={!ready || pulses.length === 0}>Copy weekly digest</Button>
        </div>
        {message && <p role="status" className="mt-2 text-[11px] font-semibold text-muted">{message}</p>}
        {digestText && <textarea aria-label="Weekly class digest" readOnly rows={4} value={digestText} onFocus={(e) => e.currentTarget.select()} className="mt-3 w-full rounded-xl border border-line bg-surface2 p-3 text-xs leading-relaxed text-ink outline-none focus:border-brand/60" />}
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted">Learners sharing</p>
          <p className="mt-1 flex items-center gap-2 font-display text-2xl font-extrabold text-ink"><Users className="h-5 w-5 text-brand" />{summary.learners}</p>
          <p className="mt-1 text-[10px] text-faint">unique pseudonymous devices with a saved pulse</p>
        </Card>
        <Card className="p-4">
          <label htmlFor="seat-target" className="text-[10px] font-bold uppercase tracking-widest text-muted">Pilot seat target</label>
          <div className="mt-1 flex items-center gap-2">
            <p className="font-display text-2xl font-extrabold text-ink">{summary.activeSeats7d} /</p>
            <input
              id="seat-target"
              aria-label="Pilot seat target"
              type="number"
              min={1}
              max={500}
              step={1}
              value={target}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isInteger(n) && n >= 1 && n <= 500) setTarget(n);
              }}
              className="w-20 rounded-lg border border-line bg-surface2 px-2 py-1 font-display text-xl font-extrabold text-ink outline-none focus:border-brand/60"
            />
          </div>
          <p className="mt-1 text-[10px] text-faint">shared learners active in the trailing 7 UTC days · {activePct}% of target</p>
        </Card>
        <Card className="p-4">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted">Class coverage</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-ink">{summary.weeks[3]?.activeLearners ?? 0}<span className="ml-1 text-sm font-bold text-muted">active this week</span></p>
          <p className="mt-1 text-[10px] text-faint">based only on learners who chose to share</p>
        </Card>
      </div>

      <Card className="p-5">
        <SectionTitle title="Four-week practice trend" hint="average minutes per learner who shared a pulse · UTC weeks" />
        {summary.learners === 0 ? (
          <p className="mt-4 rounded-xl bg-surface2 p-4 text-sm text-muted">No pulse codes yet. Ask a learner to open Progress and choose to share a class pulse.</p>
        ) : (
          <>
            <div className="mt-3 overflow-x-auto">
              <svg viewBox="0 0 520 180" role="img" aria-label="Four-week average practice minutes per reporting learner" className="h-44 min-w-[520px] w-full overflow-visible">
                <line x1="28" y1="133" x2="500" y2="133" stroke="currentColor" opacity=".18" />
                <line x1="28" y1="37" x2="500" y2="37" stroke="currentColor" opacity=".10" />
                {chartPoints.length > 1 && <polyline points={polyline} fill="none" stroke="rgb(var(--brand))" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
                {chartPoints.map((p, i) => (
                  <g key={p.label}>
                    <circle cx={p.x} cy={p.y} r="5" fill="rgb(var(--brand))" />
                    <text x={p.x} y="157" textAnchor="middle" fontSize="10" fill="currentColor" opacity=".65">{p.label}</text>
                    <text x={p.x} y={p.y - 11} textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor">{p.value}m</text>
                  </g>
                ))}
              </svg>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {summary.weeks.map((week) => (
                <div key={week.weekStart} className="rounded-xl border border-line bg-surface2 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-faint">Week of {formatWeek(week.weekStart)}</p>
                  <p className="mt-1 text-sm font-extrabold text-ink">{week.minutesPerReporter} min / learner</p>
                  <p className="text-[10px] text-muted">{week.activeLearners} active · {week.sessions} reps</p>
                  <p className="text-[10px] text-muted">{week.avgBand === null ? `${week.bandLearners}/3 band reports — no class average` : `avg band ${week.avgBand.toFixed(1)} · n=${week.bandLearners}`}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-faint">Band averages are hidden unless at least 3 learners shared a band for that week. Minutes are divided by all pulse reporters, including zeros; they are not an official attendance record.</p>
          </>
        )}
      </Card>

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionTitle title="Saved pulse references" hint="random device IDs only; ask learners to identify themselves in person if needed" />
          <Button size="sm" variant="ghost" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={clearBoard} disabled={pulses.length === 0}>
            {confirmClear ? 'Confirm clear' : 'Clear board'}
          </Button>
        </div>
        <div className="mt-3 space-y-2">
          {pulses.length === 0 ? <p className="text-xs text-faint">No learner codes saved here yet.</p> : pulses.map((p) => (
            <div key={p.participantId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface2 p-3">
              <p className="text-xs font-bold text-ink">Learner L-{p.participantId.slice(-4).toUpperCase()}</p>
              <p className="text-[10px] text-faint">shared {p.exportedAt.slice(0, 10)} · last active {p.lastActiveDay ?? 'not in this window'}</p>
            </div>
          ))}
        </div>
      </Card>

      <div className="flex flex-wrap justify-center gap-4 text-xs font-bold">
        <Link href="/progress" className="text-brand hover:underline">Learner pulse preview →</Link>
        <Link href="/teacher" className="text-muted hover:text-ink">Back to teacher workspace</Link>
      </div>
    </div>
  );
}
