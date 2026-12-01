import { describe, expect, it } from 'vitest';
import {
  encodeChallenge,
  decodeChallenge,
  sanitizeName,
  duelVerdict,
  challengeAgeDays,
  DUEL_PREFIX,
} from './duel-pure';
import { TOPICS } from '../data/topics';

const ch = { topicId: 'hometown', band10: 65, name: 'Riyad', day: '2026-09-05' };

describe('duel codec', () => {
  it('round-trips a challenge exactly', () => {
    const code = encodeChallenge(ch);
    expect(code.startsWith(DUEL_PREFIX + '.')).toBe(true);
    expect(decodeChallenge(code)).toEqual({ v: 1, ...ch });
  });

  it('survives emoji and non-ascii names', () => {
    const code = encodeChallenge({ ...ch, name: 'রিয়াদ 🔥' });
    expect(decodeChallenge(code)!.name).toBe('রিয়াদ 🔥');
  });

  it('rejects tampering, truncation and junk — never a half-trusted object', () => {
    const code = encodeChallenge(ch);
    expect(decodeChallenge(code.slice(0, -4))).toBeNull(); // truncated
    const parts = code.split('.');
    expect(decodeChallenge(`${parts[0]}.${parts[1].slice(0, -2) + 'XX'}.${parts[2]}`)).toBeNull(); // tampered body
    expect(decodeChallenge('OD1.AAAA.zzz')).toBeNull();
    expect(decodeChallenge('')).toBeNull();
    expect(decodeChallenge('hello world')).toBeNull();
    expect(decodeChallenge('OD2.' + parts[1] + '.' + parts[2])).toBeNull(); // wrong version prefix
  });

  it('rejects out-of-range bands and invalid topic ids even with a valid checksum', () => {
    expect(decodeChallenge(encodeChallenge({ ...ch, band10: 95 }))).toBeNull();
    expect(decodeChallenge(encodeChallenge({ ...ch, band10: 6.5 }))).toBeNull(); // non-integer
    expect(decodeChallenge(encodeChallenge({ ...ch, topicId: '<script>' }))).toBeNull();
  });

  it('tolerates surrounding whitespace from messaging apps', () => {
    expect(decodeChallenge('  ' + encodeChallenge(ch) + '\n')).not.toBeNull();
  });
});

describe('sanitizeName', () => {
  it('strips markup and control chars, caps length, never returns empty', () => {
    expect(sanitizeName('<b>Riyad</b>')).toBe('bRiyad/b');
    expect(sanitizeName('a'.repeat(60)).length).toBe(24);
    expect(sanitizeName('   ')).toBe('A friend');
    expect(sanitizeName('Riya\u0000d')).toBe('Riyad');
  });
});

describe('verdict honesty', () => {
  it('declares a draw inside the half-band noise floor', () => {
    expect(duelVerdict(6.5, 6.9).result).toBe('draw');
    expect(duelVerdict(6.5, 6.1).result).toBe('draw');
    expect(duelVerdict(6.5, 6.5).result).toBe('draw');
  });

  it('calls win/lose from the responder point of view with the margin', () => {
    const w = duelVerdict(6.0, 7.0);
    expect(w.result).toBe('win');
    expect(w.margin).toBe(1);
    const l = duelVerdict(7.5, 6.0);
    expect(l.result).toBe('lose');
    expect(l.margin).toBe(-1.5);
  });
});

describe('challenge age', () => {
  it('computes whole days and never goes negative', () => {
    expect(challengeAgeDays('2026-09-01', '2026-09-05T10:00:00Z')).toBe(4);
    expect(challengeAgeDays('2026-09-06', '2026-09-05T10:00:00Z')).toBe(0);
    expect(challengeAgeDays('garbage', '2026-09-05T10:00:00Z')).toBe(0);
  });
});

describe('topic bank fitness for duels', () => {
  it('every topic id is codec-safe (lowercase slug)', () => {
    for (const t of TOPICS) expect(t.id, t.id).toMatch(/^[a-z0-9-]{1,48}$/);
  });
});
