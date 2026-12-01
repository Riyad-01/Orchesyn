/**
 * Duel mode — pure core (FUTURE-OPTIONS #7).
 *
 * Two friends, one topic, same on-device scoring engine. No backend: the
 * entire challenge travels inside a short code the challenger shares (chat,
 * SMS, paper napkin). The responder's app decodes it, puts them on the same
 * topic, and calls the verdict.
 *
 * Honesty rules:
 * - Codes are checksummed; junk, tampering and truncation decode to null.
 * - Bands come from the same local engine, but different mics/rooms add
 *   noise, so a gap under half a band is declared "too close to call".
 */

export interface DuelChallenge {
  /** codec version */
  v: 1;
  topicId: string;
  /** band × 10 (e.g. 65 = band 6.5) — integers survive codecs better */
  band10: number;
  /** challenger display name, sanitized, ≤ 24 chars */
  name: string;
  /** YYYY-MM-DD the challenge was thrown */
  day: string;
}

export const DUEL_PREFIX = 'OD1';
export const DUEL_DRAW_MARGIN = 0.5;
const NAME_MAX = 24;

/* ----------------------------- utilities ----------------------------- */

function fnv1a(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** dependency-free base64url over UTF-8, works in browser and node */
function b64urlEncode(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)];
    if (i + 1 < bytes.length) out += B64[((b & 15) << 2) | (c >> 6)];
    if (i + 2 < bytes.length) out += B64[c & 63];
  }
  return out;
}

function b64urlDecode(s: string): string | null {
  if (!/^[A-Za-z0-9\-_]+$/.test(s)) return null;
  const idx = (ch: string) => B64.indexOf(ch);
  const bytes: number[] = [];
  for (let i = 0; i < s.length; i += 4) {
    const chunk = s.slice(i, i + 4);
    const n = chunk.split('').map(idx);
    if (n.some((x) => x < 0)) return null;
    bytes.push((n[0] << 2) | (n[1] >> 4));
    if (chunk.length > 2) bytes.push(((n[1] & 15) << 4) | (n[2] >> 2));
    if (chunk.length > 3) bytes.push(((n[2] & 3) << 6) | n[3]);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
  } catch {
    return null;
  }
}

/** display names survive emoji but not markup, control chars or novels */
export function sanitizeName(raw: string): string {
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, NAME_MAX) || 'A friend';
}

/* ------------------------------- codec ------------------------------- */

export function encodeChallenge(ch: Omit<DuelChallenge, 'v'>): string {
  const payload = JSON.stringify([1, ch.topicId, ch.band10, sanitizeName(ch.name), ch.day]);
  const body = b64urlEncode(payload);
  const sum = fnv1a(body).toString(36);
  return `${DUEL_PREFIX}.${body}.${sum}`;
}

/** strict decode — ANY irregularity returns null, never a half-trusted object */
export function decodeChallenge(code: string): DuelChallenge | null {
  if (typeof code !== 'string') return null;
  const parts = code.trim().split('.');
  if (parts.length !== 3 || parts[0] !== DUEL_PREFIX) return null;
  const [, body, sum] = parts;
  if (fnv1a(body).toString(36) !== sum) return null;
  const json = b64urlDecode(body);
  if (!json) return null;
  let arr: unknown;
  try {
    arr = JSON.parse(json);
  } catch {
    return null;
  }
  if (!Array.isArray(arr) || arr.length !== 5) return null;
  const [v, topicId, band10, name, day] = arr;
  if (v !== 1) return null;
  if (typeof topicId !== 'string' || !/^[a-z0-9-]{1,48}$/.test(topicId)) return null;
  if (typeof band10 !== 'number' || !Number.isInteger(band10) || band10 < 0 || band10 > 90) return null;
  if (typeof name !== 'string' || typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  return { v: 1, topicId, band10, name: sanitizeName(name), day };
}

/* ------------------------------ verdict ------------------------------ */

export interface DuelVerdict {
  result: 'win' | 'lose' | 'draw';
  /** responder band − challenger band, one decimal */
  margin: number;
  line: string;
}

export function duelVerdict(challengerBand: number, responderBand: number): DuelVerdict {
  const margin = Math.round((responderBand - challengerBand) * 10) / 10;
  if (Math.abs(margin) < DUEL_DRAW_MARGIN) {
    return { result: 'draw', margin, line: 'Too close to call — half a band is within mic-and-room noise. Rematch?' };
  }
  if (margin > 0) {
    return { result: 'win', margin, line: `You took it by ${margin.toFixed(1)} bands. Send the rematch code before they recover.` };
  }
  return { result: 'lose', margin, line: `Down by ${Math.abs(margin).toFixed(1)} bands — same topic, one more take?` };
}

/** days a challenge stays interesting; older ones still work but we say so */
export const DUEL_FRESH_DAYS = 7;

export function challengeAgeDays(day: string, nowISO: string): number {
  const then = Date.parse(day + 'T00:00:00Z');
  const now = Date.parse(nowISO);
  if (!Number.isFinite(then) || !Number.isFinite(now)) return 0;
  return Math.max(0, Math.floor((now - then) / 86400000));
}
