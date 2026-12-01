'use client';

/**
 * Voice-note diary (FUTURE-OPTIONS #6).
 *
 * 30 seconds of free talk a day, kept ONLY on this device. The payoff:
 * once your first note is 14+ days old, "Then vs Now" plays week-1 you
 * next to today's you — the most convincing progress proof there is.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Flame, Mic, Play, Square, Trash2 } from 'lucide-react';
import {
  promptOfTheDay,
  dayKey,
  diaryStreak,
  wpm,
  paceTrend,
  comparePick,
  prunePlan,
  type DiaryMeta,
} from '@/lib/diary/diary-pure';
import {
  diaryAvailable,
  saveEntry,
  listMeta,
  getEntry,
  deleteEntry,
  requestPersistence,
} from '@/lib/diary/store';
import { useApp } from '@/lib/store/app';
import { useRecorder, formatClock } from '@/hooks/use-recorder';
import { tokenize } from '@/lib/scoring/text';
import { uid } from '@/lib/utils';
import { Badge, Button, Card, SectionTitle, Waveform } from '@/components/ui';

const MAX_SEC = 30;

type Meta = DiaryMeta & { size: number; mimeType: string };

export default function DiaryPage() {
  const { toast } = useApp();
  const [metas, setMetas] = useState<Meta[] | null>(null);
  const [available, setAvailable] = useState(true);

  const todayISO = useMemo(() => new Date().toISOString(), []);
  const today = dayKey(todayISO);
  const prompt = useMemo(() => promptOfTheDay(today), [today]);

  const refresh = useCallback(async () => {
    setMetas((await listMeta()) as Meta[]);
  }, []);

  useEffect(() => {
    if (!diaryAvailable()) {
      setAvailable(false);
      setMetas([]);
      return;
    }
    void refresh();
    void requestPersistence();
  }, [refresh]);

  const todays = metas?.find((m) => m.day === today) ?? null;
  const streak = metas ? diaryStreak(metas, todayISO) : 0;
  const compare = metas ? comparePick(metas) : null;
  const trend = metas ? paceTrend(metas) : null;

  const onSaved = useCallback(
    async (blob: Blob, transcript: string, durationSec: number) => {
      const entry = {
        id: uid('diary'),
        day: today,
        createdAt: new Date().toISOString(),
        durationSec,
        words: tokenize(transcript).length,
        transcript,
        mimeType: blob.type || 'audio/webm',
        size: blob.size,
        blob,
      };
      const ok = await saveEntry(entry);
      if (!ok) {
        toast({ tone: 'bad', title: 'Could not save', body: 'Storage refused the recording — try freeing some space.' });
        return;
      }
      // storage honesty: prune beyond the cap, milestones protected
      const all = (await listMeta()) as Meta[];
      for (const id of prunePlan(all)) await deleteEntry(id);
      await refresh();
      toast({ tone: 'success', title: 'Saved to your diary', body: 'Only on this device. Future-you says thanks.' });
    },
    [today, refresh, toast],
  );

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Voice diary</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            30 seconds of free talk a day. In two weeks, you&apos;ll hear the difference yourself — literally.
          </p>
        </div>
        {streak > 0 ? (
          <Badge tone="brand">
            <Flame className="mr-1 h-3 w-3" /> {streak}-day streak
          </Badge>
        ) : null}
      </header>

      {!available ? (
        <Card className="border-bad/30 bg-bad/5 p-4">
          <p className="text-sm font-bold text-bad">This browser cannot store recordings.</p>
          <p className="mt-1 text-xs text-muted">The diary needs IndexedDB (blocked in some private windows). Your other practice works as normal.</p>
        </Card>
      ) : (
        <>
          {/* today */}
          <Card className="p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-brand">
              <CalendarDays className="mr-1 inline h-3.5 w-3.5" />
              today&apos;s prompt
            </p>
            <h2 className="mt-2 font-display text-lg font-extrabold leading-snug text-ink">{prompt}</h2>
            {todays ? (
              <div className="mt-4">
                <p className="text-sm font-bold text-good">Recorded ✓ — {todays.durationSec}s{wpm(todays) ? ` · ~${wpm(todays)} wpm` : ''}</p>
                <EntryPlayer id={todays.id} />
                <p className="mt-2 text-[11px] text-faint">One note per day keeps it honest. Come back tomorrow.</p>
              </div>
            ) : (
              <TodayRecorder onSaved={onSaved} />
            )}
          </Card>

          {/* then vs now */}
          {compare ? (
            <Card className="p-5">
              <SectionTitle title="Then vs Now" hint="same you, two moments — this is the proof" />
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  ['Then', compare.then],
                  ['Now', compare.now],
                ].map(([label, m]) => {
                  const meta = m as DiaryMeta;
                  return (
                    <div key={label as string} className="surface-inset p-3">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-muted">
                        {label as string} · {new Date(meta.day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                        {wpm(meta) ? ` · ~${wpm(meta)} wpm` : ''}
                      </p>
                      <EntryPlayer id={meta.id} />
                    </div>
                  );
                })}
              </div>
              {trend ? (
                <p className="mt-3 text-xs text-muted">
                  Pace: ~{trend.early} wpm in your first notes → ~{trend.late} wpm lately
                  {trend.delta > 0 ? ` (+${trend.delta})` : trend.delta < 0 ? ` (${trend.delta})` : ''}.
                  {trend.delta >= 8 ? ' That is real, audible progress.' : ' Keep going — pace moves slowly, then suddenly.'}
                </p>
              ) : null}
            </Card>
          ) : metas && metas.length > 0 ? (
            <Card className="p-4">
              <p className="text-xs text-muted">
                <strong className="text-ink">Then vs Now unlocks</strong> when your first note is 14 days old.
                {metas.length > 0 ? ` First note: ${new Date(metas[metas.length - 1].day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.` : ''}
              </p>
            </Card>
          ) : null}

          {/* history */}
          {metas && metas.length > 0 ? (
            <div>
              <SectionTitle title="Your notes" hint={`${metas.length} kept · only on this device`} />
              <div className="space-y-2">
                {metas.slice(0, 14).map((m) => (
                  <HistoryRow key={m.id} meta={m} onDelete={async () => { await deleteEntry(m.id); await refresh(); }} />
                ))}
              </div>
              <p className="mt-3 text-center text-[11px] text-faint">
                Recordings never leave this device and are excluded from backups (they are large). Oldest notes are trimmed past 90 —
                your first note and each month&apos;s first note are never auto-deleted.
              </p>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function TodayRecorder({ onSaved }: { onSaved: (blob: Blob, transcript: string, durationSec: number) => Promise<void> }) {
  const recorder = useRecorder({ maxMs: MAX_SEC * 1000 });
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (recorder.phase !== 'done' || savingRef.current) return;
    const blob = recorder.getAudioBlob();
    const capture = recorder.getCapture();
    if (!blob || blob.size === 0) return; // nothing captured — recorder UI explains
    savingRef.current = true;
    setSaving(true);
    void onSaved(blob, capture?.transcript ?? '', Math.max(1, Math.round((capture?.audio.durationMs ?? 0) / 1000)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.phase]);

  if (saving) return <p className="mt-4 text-sm font-bold text-muted">Saving…</p>;

  if (recorder.phase === 'recording') {
    return (
      <div className="mt-4">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-xs font-bold text-bad">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute h-full w-full animate-ping rounded-full bg-bad opacity-60" />
              <span className="relative h-2.5 w-2.5 rounded-full bg-bad" />
            </span>
            recording
          </span>
          <span className="font-display text-xl font-extrabold tabular-nums text-ink">{formatClock(MAX_SEC * 1000 - recorder.elapsedMs)}</span>
        </div>
        <Waveform levels={recorder.levels} live className="mt-3 w-full" />
        <Button block className="mt-3" icon={<Square className="h-4 w-4" />} onClick={() => void recorder.stop()}>
          Done — save today&apos;s note
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-4">
      <Button icon={<Mic className="h-4 w-4" />} onClick={() => void recorder.start()} disabled={recorder.micAvailable === false}>
        Record today&apos;s 30 seconds
      </Button>
      {recorder.micAvailable === false || recorder.phase === 'error' ? (
        <p className="mt-2 text-xs text-bad">Microphone unavailable — the diary is voice-only by design. Check permissions and retry.</p>
      ) : (
        <p className="mt-2 text-[11px] text-faint">Talk until the clock stops you, or stop early. No score, no judgement — just you, kept.</p>
      )}
    </div>
  );
}

function EntryPlayer({ id }: { id: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const load = async () => {
    const entry = await getEntry(id);
    if (!entry) return;
    const u = URL.createObjectURL(entry.blob);
    urlRef.current = u;
    setUrl(u);
  };

  if (!url) {
    return (
      <Button variant="secondary" size="sm" className="mt-2" icon={<Play className="h-3.5 w-3.5" />} onClick={() => void load()}>
        Play
      </Button>
    );
  }
  return <audio controls autoPlay src={url} className="mt-2 w-full" />;
}

function HistoryRow({ meta, onDelete }: { meta: DiaryMeta; onDelete: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <Card className="flex items-center justify-between gap-3 p-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-ink">
          {new Date(meta.day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
          <span className="ml-2 text-xs font-medium text-faint">{meta.durationSec}s{wpm(meta) ? ` · ~${wpm(meta)} wpm` : ''}</span>
        </p>
        {meta.transcript ? <p className="mt-0.5 truncate text-xs text-muted">{meta.transcript}</p> : null}
        <EntryPlayer id={meta.id} />
      </div>
      {confirm ? (
        <div className="flex shrink-0 flex-col gap-1.5">
          <Button size="sm" variant="danger" onClick={() => void onDelete()}>Delete</Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>Keep</Button>
        </div>
      ) : (
        <button onClick={() => setConfirm(true)} aria-label="Delete note" className="tap shrink-0 rounded-lg border border-line p-2 text-faint hover:text-bad">
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </Card>
  );
}
