'use client';

import { useEffect, useMemo, useState } from 'react';
import { Clipboard, LockKeyhole, Share2 } from 'lucide-react';
import { Button, Card, SectionTitle } from '@/components/ui';
import { buildLearnerPulse, encodePulse } from '@/lib/centre/pulse-pure';
import type { LedgerEvent } from '@/lib/ledger/store';

const PARTICIPANT_KEY = 'osyn:centre:participant-id';

function localParticipantId(): string {
  try {
    const existing = window.localStorage.getItem(PARTICIPANT_KEY);
    if (existing && /^p_[a-f0-9]{32}$/.test(existing)) return existing;
  } catch { /* storage may be disabled */ }

  let hex: string;
  try {
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    // Last resort for restricted browsers; the reference is still not an identity.
    hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  }
  const id = `p_${hex}`;
  try { window.localStorage.setItem(PARTICIPANT_KEY, id); } catch { /* this page only */ }
  return id;
}

export function SharePulseCard() {
  const [events, setEvents] = useState<LedgerEvent[]>([]);
  const [participantId, setParticipantId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [consent, setConsent] = useState(false);
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let alive = true;
    setParticipantId(localParticipantId());
    void import('@/lib/ledger/store').then(async ({ practiceLedger }) => {
      try {
        const ledger = practiceLedger();
        const rows = ledger ? await ledger.list() : [];
        if (alive) setEvents(rows);
      } catch {
        if (alive) setEvents([]);
      } finally {
        if (alive) setLoaded(true);
      }
    });
    return () => { alive = false; };
  }, []);

  const pulse = useMemo(
    () => participantId ? buildLearnerPulse(events, participantId) : null,
    [events, participantId],
  );
  const hasPractice = Boolean(pulse?.weeks.some((week) => week.sessions > 0));

  const createCode = () => {
    if (!consent || !participantId || !hasPractice) return;
    try {
      const freshPulse = buildLearnerPulse(events, participantId, new Date());
      setCode(encodePulse(freshPulse));
      setNotice('Code ready. Share it only with your teacher; it is readable, not encrypted.');
    } catch {
      setNotice('Could not build the code. Nothing was sent.');
    }
  };

  const copyCode = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setNotice('Copied. Paste it to your teacher — it is not uploaded automatically.');
    } catch {
      setNotice('Copy is unavailable here. Select the code and copy it manually.');
    }
  };

  const shareCode = async () => {
    if (!code) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'My OsynLearn class pulse', text: `My self-reported weekly practice pulse (OP1):\n${code}` });
        setNotice('Shared from this device.');
        return;
      } catch { /* sharing sheet cancelled or unsupported; offer copy fallback */ }
    }
    await copyCode();
  };

  return (
    <Card className="p-5">
      <SectionTitle title="Share a class pulse" hint="optional · manual · privacy-first" />
      <div className="mt-3 flex items-start gap-2 rounded-xl border border-line bg-surface2 p-3">
        <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
        <p className="text-[11px] leading-relaxed text-muted">
          Shares four weeks of practice minutes, rep counts, active days and aggregate band estimates, plus a random device reference and last-active UTC date. No name, transcript, topic, report ID or exact session time. The code is readable (not encrypted) and self-reported (not verified); share it only with your teacher. Nothing uploads automatically.
        </p>
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-faint">
        Source: this device&apos;s local practice ledger. Older sessions from before the ledger began may be missing; a history-free device cannot produce a pulse.
      </p>

      {!loaded ? <p className="mt-3 text-xs text-muted">Checking this device&apos;s ledger…</p> : !hasPractice ? (
        <p className="mt-3 text-xs text-muted">No ledgered practice to share yet. Complete a speaking or coaching rep first.</p>
      ) : (
        <>
          <label className="mt-3 flex min-h-11 items-start gap-2 text-xs leading-relaxed text-ink">
            <input
              type="checkbox"
              checked={consent}
              aria-label="I agree to share these weekly aggregates with my teacher"
              onChange={(e) => {
                setConsent(e.target.checked);
                if (!e.target.checked) { setCode(''); setNotice(''); }
              }}
              className="mt-0.5 h-4 w-4 accent-brand"
            />
            <span>I choose to create and share these weekly aggregates with my teacher.</span>
          </label>
          {!code ? (
            <Button className="mt-2" disabled={!consent} onClick={createCode}>
              Create my share code
            </Button>
          ) : (
            <>
              <label className="mt-3 block text-[10px] font-bold uppercase tracking-wider text-faint" htmlFor="class-pulse-code">Your one-time class pulse code</label>
              <textarea
                id="class-pulse-code"
                aria-label="Class pulse code"
                readOnly
                rows={3}
                value={code}
                onFocus={(e) => e.currentTarget.select()}
                className="mt-1 w-full resize-y rounded-xl border border-line bg-surface2 p-3 font-mono text-[10px] leading-relaxed text-ink outline-none focus:border-brand/60"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" icon={<Clipboard className="h-3.5 w-3.5" />} onClick={() => void copyCode()}>Copy code</Button>
                <Button variant="ghost" size="sm" icon={<Share2 className="h-3.5 w-3.5" />} onClick={() => void shareCode()}>Share…</Button>
              </div>
            </>
          )}
        </>
      )}
      {notice && <p role="status" className="mt-2 text-[11px] font-semibold text-muted">{notice}</p>}
    </Card>
  );
}
