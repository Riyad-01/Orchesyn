import { describe, expect, it } from 'vitest';
import {
  buildExamPlan,
  dailySeed,
  examSchedule,
  examDurationSec,
  buildCertificate,
  certificateId,
  verifyCertificateId,
  EXAM_RULES,
  CERT_DISCLAIMER,
  MIN_SPEAK_SEC,
  P2_PREP_SEC,
  P2_SPEAK_SEC,
} from './simulator';
import { PART1_BANK, PART2_BANK, PART3_BANK } from '@/lib/data/ielts';

const BANKS = { part1: PART1_BANK, part2: PART2_BANK, part3: PART3_BANK };

describe('dailySeed', () => {
  it('is stable for the same calendar day and differs across days', () => {
    expect(dailySeed('2026-09-05T03:00:00Z')).toBe(dailySeed('2026-09-05T21:00:00Z'));
    expect(dailySeed('2026-09-05T12:00:00Z')).not.toBe(dailySeed('2026-09-06T12:00:00Z'));
  });
});

describe('buildExamPlan', () => {
  it('is deterministic: same seed → identical paper', () => {
    const a = buildExamPlan(BANKS, 12345);
    const b = buildExamPlan(BANKS, 12345);
    expect(a.part1.map((q) => q.id)).toEqual(b.part1.map((q) => q.id));
    expect(a.part2.id).toBe(b.part2.id);
    expect(a.part3.map((q) => q.id)).toEqual(b.part3.map((q) => q.id));
  });

  it('different seeds produce different papers (cue card rotates)', () => {
    const cues = new Set<string>();
    for (let s = 0; s < PART2_BANK.length; s++) cues.add(buildExamPlan(BANKS, s).part2.id);
    expect(cues.size).toBe(PART2_BANK.length);
  });

  it('picks 4 distinct Part-1 questions and 3 Part-3 questions', () => {
    for (const seed of [1, 7, 999, 2026 * 372]) {
      const plan = buildExamPlan(BANKS, seed);
      expect(new Set(plan.part1.map((q) => q.id)).size).toBe(4);
      expect(plan.part3).toHaveLength(3);
      expect(plan.part1.every((q) => q.part === 1)).toBe(true);
      expect(plan.part3.every((q) => q.part === 3)).toBe(true);
    }
  });

  it('links Part 3 to the cue-card topic run (anchored at cue index)', () => {
    // cue index 0 → part3 bank slice [0,3)
    const plan = buildExamPlan(BANKS, PART2_BANK.length * 10); // seed % len === 0
    expect(plan.part2.id).toBe(PART2_BANK[0].id);
    expect(plan.part3.map((q) => q.id)).toEqual(PART3_BANK.slice(0, 3).map((q) => q.id));
  });

  it('never slices Part 3 out of bounds for the last cue card', () => {
    const lastCue = PART2_BANK.length - 1;
    const plan = buildExamPlan(BANKS, lastCue); // seed < len → seed % len === seed
    expect(plan.part2.id).toBe(PART2_BANK[lastCue].id);
    expect(plan.part3).toHaveLength(3);
    expect(plan.part3.every(Boolean)).toBe(true);
  });
});

describe('examSchedule — the strict clock', () => {
  const plan = buildExamPlan(BANKS, 42);
  const schedule = examSchedule(plan);

  it('runs 4 P1 answers → P2 prep → P2 long turn → 3 P3 answers', () => {
    expect(schedule.map((p) => `${p.part}${p.kind === 'prep' ? 'p' : 's'}`)).toEqual([
      '1s', '1s', '1s', '1s', '2p', '2s', '3s', '3s', '3s',
    ]);
    expect(schedule.map((p) => p.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('uses real exam timing: 60s prep, 120s long turn', () => {
    const prep = schedule.find((p) => p.kind === 'prep')!;
    const longTurn = schedule.find((p) => p.part === 2 && p.kind === 'speak')!;
    expect(prep.seconds).toBe(P2_PREP_SEC);
    expect(longTurn.seconds).toBe(P2_SPEAK_SEC);
  });

  it('total sitting is a realistic 8–10 minutes of clock time', () => {
    const total = examDurationSec(schedule);
    expect(total).toBeGreaterThanOrEqual(8 * 60);
    expect(total).toBeLessThanOrEqual(10 * 60);
  });

  it('no 2-second outs: every speak phase has a minimum speaking time, prep has none', () => {
    for (const p of schedule) {
      if (p.kind === 'speak') expect(p.minSpeakSec).toBe(MIN_SPEAK_SEC);
      else expect(p.minSpeakSec).toBe(0);
    }
  });

  it('states the no-pause contract in the rules shown to the learner', () => {
    expect(EXAM_RULES.some((r) => /never pauses/i.test(r))).toBe(true);
    expect(EXAM_RULES.some((r) => /cannot retry/i.test(r))).toBe(true);
  });
});

describe('certificate', () => {
  const args = {
    name: 'Nadia Rahman',
    band: 6.5,
    parts: [
      { part: 1 as const, band: 6.5 },
      { part: 2 as const, band: 6 },
      { part: 3 as const, band: 7 },
    ],
    dateISO: '2026-09-05T10:00:00Z',
    seed: 777,
  };

  it('builds a verifiable certificate with the honest disclaimer', () => {
    const cert = buildCertificate(args);
    expect(cert.certId).toMatch(/^OSYN-[0-9A-Z]{7,}-65$/);
    expect(cert.disclaimer).toBe(CERT_DISCLAIMER);
    expect(cert.disclaimer).toMatch(/Not an official IELTS result/);
    expect(verifyCertificateId(cert, args.seed)).toBe(true);
  });

  it('id is deterministic and tamper-evident', () => {
    expect(certificateId('Nadia Rahman', 6.5, args.dateISO, 777)).toBe(certificateId('Nadia Rahman', 6.5, args.dateISO, 777));
    const cert = buildCertificate(args);
    expect(verifyCertificateId({ ...cert, band: 8.5 }, args.seed)).toBe(false); // inflated band
    expect(verifyCertificateId({ ...cert, name: 'Someone Else' }, args.seed)).toBe(false);
  });

  it('rounds the band to IELTS halves and maps the verdict', () => {
    const cert = buildCertificate({ ...args, band: 6.74 });
    expect(cert.band).toBe(6.5);
    expect(cert.verdict).toBe('Competent user');
    expect(buildCertificate({ ...args, band: 7.1 }).verdict).toBe('Good user');
  });

  it('falls back to a safe name when the profile name is blank', () => {
    const cert = buildCertificate({ ...args, name: '   ' });
    expect(cert.name).toBe('OsynLearn learner');
    expect(verifyCertificateId(cert, args.seed)).toBe(true);
  });
});
