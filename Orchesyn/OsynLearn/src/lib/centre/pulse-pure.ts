import type { LedgerEvent } from '@/lib/ledger/store';

/**
 * Private, manual classroom pulse bridge (FUTURE-OPTIONS #9 pilot edition).
 *
 * The learner's device is still the source of truth. This envelope is an
 * explicit, self-reported share of weekly aggregates only — never transcripts,
 * prompts, topic titles, report IDs, or exact session timestamps. It is
 * corruption-checked, NOT cryptographically authenticated.
 */
export interface PulseWeek {
  weekStart: string; // Monday UTC, YYYY-MM-DD
  minutes: number;
  sessions: number;
  activeDays: number;
  avgBand: number | null;
  bandSamples: number;
}

export interface LearnerPulse {
  version: 1;
  participantId: string; // random, device-local pseudonym
  exportedAt: string;
  lastActiveDay: string | null; // UTC day only
  weeks: PulseWeek[]; // current UTC week + previous 3
}

export interface ClassWeek {
  weekStart: string;
  reporters: number;
  activeLearners: number;
  minutes: number;
  sessions: number;
  minutesPerReporter: number;
  avgBand: number | null; // intentionally suppressed below 3 learners
  bandLearners: number;
}

export interface ClassPulseSummary {
  learners: number;
  activeSeats7d: number;
  weeks: ClassWeek[];
}

const DAY_MS = 86_400_000;
const MAX_CODE_LENGTH = 4_000;
const PULSE_VERSION = 1 as const;
const PARTICIPANT_RE = /^p_[a-f0-9]{32}$/;

const round2 = (n: number) => Math.round(n * 100) / 100;
const round1 = (n: number) => Math.round(n * 10) / 10;
const utcDay = (d: Date) => d.toISOString().slice(0, 10);

export function weekStartUtc(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(`${value}T00:00:00.000Z`) : value;
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const daysSinceMonday = (day.getUTCDay() + 6) % 7;
  day.setUTCDate(day.getUTCDate() - daysSinceMonday);
  return utcDay(day);
}

export function recentWeekStarts(now = new Date(), count = 4): string[] {
  const n = Math.max(1, Math.min(12, Math.floor(count)));
  const start = new Date(`${weekStartUtc(now)}T00:00:00.000Z`);
  return Array.from({ length: n }, (_, i) => {
    const day = new Date(start);
    day.setUTCDate(day.getUTCDate() - (n - i - 1) * 7);
    return utcDay(day);
  });
}

/** Build a deliberately small, content-free weekly fold from local ledger events. */
export function buildLearnerPulse(
  events: LedgerEvent[],
  participantId: string,
  now = new Date(),
): LearnerPulse {
  if (!PARTICIPANT_RE.test(participantId)) throw new Error('invalid participant id');
  const weekStarts = recentWeekStarts(now, 4);
  const oldest = new Date(`${weekStarts[0]}T00:00:00.000Z`).getTime();
  const end = now.getTime();
  const buckets = new Map<string, { minutes: number; sessions: number; days: Set<string>; bands: number[] }>();
  for (const weekStart of weekStarts) buckets.set(weekStart, { minutes: 0, sessions: 0, days: new Set(), bands: [] });

  let lastActiveDay: string | null = null;
  for (const event of events) {
    if (!event || !['session.completed', 'coach.completed', 'mock.completed'].includes(event.type)) continue;
    if (!validIso(event.at)) continue;
    const atMs = Date.parse(event.at);
    if (atMs < oldest || atMs > end) continue;
    const day = event.at.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const weekStart = weekStartUtc(day);
    const bucket = buckets.get(weekStart);
    if (!bucket) continue;
    bucket.sessions += 1;
    bucket.days.add(day);
    const minutes = event.payload?.minutes;
    if (typeof minutes === 'number' && Number.isFinite(minutes) && minutes > 0 && minutes <= 1_440) {
      bucket.minutes = Math.min(10_080, bucket.minutes + minutes);
    }
    const band = event.payload?.band;
    if (typeof band === 'number' && Number.isFinite(band) && band > 0 && band <= 9) bucket.bands.push(band);
    if (!lastActiveDay || day > lastActiveDay) lastActiveDay = day;
  }

  const weeks: PulseWeek[] = weekStarts.map((weekStart) => {
    const b = buckets.get(weekStart)!;
    const avgBand = b.bands.length ? round1(b.bands.reduce((a, x) => a + x, 0) / b.bands.length) : null;
    return {
      weekStart,
      minutes: round2(b.minutes),
      sessions: b.sessions,
      activeDays: b.days.size,
      avgBand,
      bandSamples: b.bands.length,
    };
  });

  return {
    version: PULSE_VERSION,
    participantId,
    exportedAt: now.toISOString(),
    lastActiveDay,
    weeks,
  };
}

function fnv1a36(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (encoded.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** OP1 is a format/version marker. The FNV suffix detects copy/paste corruption only. */
export function encodePulse(pulse: LearnerPulse): string {
  const clean = validatePulse(pulse);
  if (!clean) throw new Error('invalid pulse');
  const payload = toBase64Url(JSON.stringify(clean));
  return `OP1.${payload}.${fnv1a36(payload)}`;
}

function validDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && utcDay(date) === value;
}

function validIso(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}

function validatePulse(raw: unknown): LearnerPulse | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const allowed = ['version', 'participantId', 'exportedAt', 'lastActiveDay', 'weeks'];
  if (Object.keys(o).some((k) => !allowed.includes(k))) return null;
  if (o.version !== PULSE_VERSION || typeof o.participantId !== 'string' || !PARTICIPANT_RE.test(o.participantId)) return null;
  if (!validIso(o.exportedAt)) return null;
  if (o.lastActiveDay !== null && !validDay(o.lastActiveDay)) return null;
  if (!Array.isArray(o.weeks) || o.weeks.length !== 4) return null;

  const weeks: PulseWeek[] = [];
  for (let i = 0; i < o.weeks.length; i++) {
    const rawWeek = o.weeks[i];
    if (!rawWeek || typeof rawWeek !== 'object' || Array.isArray(rawWeek)) return null;
    const w = rawWeek as Record<string, unknown>;
    if (Object.keys(w).some((k) => !['weekStart', 'minutes', 'sessions', 'activeDays', 'avgBand', 'bandSamples'].includes(k))) return null;
    if (!validDay(w.weekStart) || weekStartUtc(w.weekStart) !== w.weekStart) return null;
    if (i > 0) {
      const prev = new Date(`${weeks[i - 1].weekStart}T00:00:00.000Z`);
      prev.setUTCDate(prev.getUTCDate() + 7);
      if (utcDay(prev) !== w.weekStart) return null;
    }
    if (typeof w.minutes !== 'number' || !Number.isFinite(w.minutes) || w.minutes < 0 || w.minutes > 10_080) return null;
    if (!Number.isInteger(w.sessions) || (w.sessions as number) < 0 || (w.sessions as number) > 2_000) return null;
    if (!Number.isInteger(w.activeDays) || (w.activeDays as number) < 0 || (w.activeDays as number) > 7) return null;
    if (!Number.isInteger(w.bandSamples) || (w.bandSamples as number) < 0 || (w.bandSamples as number) > (w.sessions as number)) return null;
    if (w.avgBand !== null && (typeof w.avgBand !== 'number' || !Number.isFinite(w.avgBand) || w.avgBand <= 0 || w.avgBand > 9)) return null;
    if ((w.bandSamples === 0) !== (w.avgBand === null)) return null;
    weeks.push({
      weekStart: w.weekStart,
      minutes: round2(w.minutes),
      sessions: w.sessions as number,
      activeDays: w.activeDays as number,
      avgBand: w.avgBand === null ? null : round1(w.avgBand as number),
      bandSamples: w.bandSamples as number,
    });
  }

  const lastActiveDay = o.lastActiveDay as string | null;
  if (lastActiveDay && lastActiveDay > o.exportedAt.slice(0, 10)) return null;
  return {
    version: PULSE_VERSION,
    participantId: o.participantId,
    exportedAt: o.exportedAt,
    lastActiveDay,
    weeks,
  };
}

export function decodePulse(code: unknown): LearnerPulse | null {
  if (typeof code !== 'string' || code.length > MAX_CODE_LENGTH) return null;
  const match = /^OP1\.([A-Za-z0-9_-]{1,3900})\.([a-z0-9]{1,8})$/.exec(code.trim());
  if (!match || fnv1a36(match[1]) !== match[2]) return null;
  try {
    return validatePulse(JSON.parse(fromBase64Url(match[1])) as unknown);
  } catch {
    return null;
  }
}

export type UpsertStatus = 'added' | 'updated' | 'unchanged' | 'older';

export function upsertPulse(pulses: LearnerPulse[], incoming: LearnerPulse): { pulses: LearnerPulse[]; status: UpsertStatus } {
  const existing = pulses.find((p) => p.participantId === incoming.participantId);
  if (!existing) return { pulses: [...pulses, incoming].slice(-500), status: 'added' };
  if (incoming.exportedAt < existing.exportedAt) return { pulses, status: 'older' };
  if (incoming.exportedAt === existing.exportedAt) return { pulses, status: 'unchanged' };
  return { pulses: pulses.map((p) => p.participantId === incoming.participantId ? incoming : p), status: 'updated' };
}

export function parseStoredPulses(raw: unknown): LearnerPulse[] {
  if (!Array.isArray(raw)) return [];
  const byParticipant = new Map<string, LearnerPulse>();
  for (const value of raw) {
    const pulse = validatePulse(value);
    if (!pulse) continue;
    const previous = byParticipant.get(pulse.participantId);
    if (!previous || pulse.exportedAt > previous.exportedAt) byParticipant.set(pulse.participantId, pulse);
  }
  return [...byParticipant.values()].sort((a, b) => a.participantId.localeCompare(b.participantId)).slice(-500);
}

export function foldClassPulses(pulses: LearnerPulse[], now = new Date()): ClassPulseSummary {
  const weekStarts = recentWeekStarts(now, 4);
  const weeks: ClassWeek[] = weekStarts.map((weekStart) => {
    const reports = pulses.flatMap((pulse) => {
      const week = pulse.weeks.find((w) => w.weekStart === weekStart);
      return week ? [{ pulse, week }] : [];
    });
    const minutes = reports.reduce((sum, x) => sum + x.week.minutes, 0);
    const sessions = reports.reduce((sum, x) => sum + x.week.sessions, 0);
    const activeLearners = reports.filter((x) => x.week.sessions > 0).length;
    const bandAverages = reports.flatMap((x) => x.week.avgBand === null ? [] : [x.week.avgBand]);
    const avgBand = bandAverages.length >= 3 ? round1(bandAverages.reduce((a, b) => a + b, 0) / bandAverages.length) : null;
    return {
      weekStart,
      reporters: reports.length,
      activeLearners,
      minutes: round2(minutes),
      sessions,
      minutesPerReporter: reports.length ? round1(minutes / reports.length) : 0,
      avgBand,
      bandLearners: bandAverages.length,
    };
  });

  const today = utcDay(now);
  const cutoff = new Date(`${today}T00:00:00.000Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - 6);
  const cutoffDay = utcDay(cutoff);
  const activeSeats7d = pulses.filter((p) => p.lastActiveDay !== null && p.lastActiveDay >= cutoffDay && p.lastActiveDay <= today).length;
  return { learners: pulses.length, activeSeats7d, weeks };
}

/** Copy-pasteable previous-complete-week teacher note, built from the same fold. */
export function classPulseDigest(summary: ClassPulseSummary): string {
  const week = summary.weeks[2]; // the current UTC week is partial; [2] is the last complete week
  if (!week || week.reporters === 0 || week.activeLearners === 0) {
    return `OsynLearn class pulse — week of ${week?.weekStart ?? 'not available'} (UTC)\nNo learner practice was shared for this completed week.\nSelf-reported classroom pulse, not an attendance record.`;
  }
  const bandLine = week.avgBand === null
    ? `Band average withheld — ${week.bandLearners}/3 learner reports.`
    : `Average band ${week.avgBand.toFixed(1)} (${week.bandLearners} learner reports).`;
  return [
    `OsynLearn class pulse — week of ${week.weekStart} (UTC)`,
    `${week.activeLearners} active learner(s) · ${week.minutes} practice minutes · ${week.sessions} reps`,
    `${week.minutesPerReporter} minutes per reporting learner (${week.reporters} shared pulse(s)).`,
    bandLine,
    'Self-reported practice aggregates; not verified identity, attendance, or billing evidence.',
  ].join('\n');
}

/** Aggregate-only export: no participant IDs, names, transcripts, or topics. */
export function classPulseCsv(summary: ClassPulseSummary): string {
  const rows = [
    ['week_start_utc', 'reporters', 'active_learners', 'practice_minutes_total', 'minutes_per_reporter', 'practice_sessions', 'avg_band', 'band_learners'],
    ...summary.weeks.map((w) => [
      w.weekStart,
      String(w.reporters),
      String(w.activeLearners),
      String(round2(w.minutes)),
      String(round1(w.minutesPerReporter)),
      String(w.sessions),
      w.avgBand === null ? '' : w.avgBand.toFixed(1),
      String(w.bandLearners),
    ]),
  ];
  return rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\r\n') + '\r\n';
}
