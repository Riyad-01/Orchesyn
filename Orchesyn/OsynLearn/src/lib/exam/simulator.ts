/**
 * Exam-day Simulator — the pure core (FUTURE-OPTIONS #3).
 *
 * The difference from the self-paced mock runner (/ielts/mock/[id]) is the
 * EXAMINER CLOCK: the paper is seeded by the calendar day, the schedule is a
 * fixed timeline the learner cannot pause, and the sitting ends with a
 * verifiable practice certificate.
 *
 * Everything in this file is deterministic and browser-free so it can be
 * unit-tested exhaustively; the canvas renderer lives in certificate.ts and
 * the UI in app/(tabs)/exam.
 */

import type { IeltsQuestion } from '@/types';
import { bandVerdict } from '@/lib/scoring/ielts-bands';

/* ------------------------------------------------------------------ */
/* Daily paper                                                         */
/* ------------------------------------------------------------------ */

export interface ExamBanks {
  part1: IeltsQuestion[];
  part2: IeltsQuestion[];
  part3: IeltsQuestion[];
}

export interface ExamPlan {
  seed: number;
  part1: IeltsQuestion[]; // 4 questions
  part2: IeltsQuestion; // one cue card
  part3: IeltsQuestion[]; // 3 discussion questions, topic-linked to part2
}

/** Same paper for every learner on the same calendar day — a shared ritual. */
export function dailySeed(dateISO: string): number {
  const d = new Date(dateISO);
  return d.getFullYear() * 372 + (d.getMonth() + 1) * 31 + d.getDate();
}

/** Deterministic LCG in [0,1) — stable across platforms. */
function lcg(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function pickDistinct<T>(list: T[], n: number, rnd: () => number): T[] {
  const idx = list.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx.slice(0, Math.min(n, list.length)).map((i) => list[i]);
}

/**
 * Build the day's paper. Part 3 follows the cue-card topic the way the real
 * exam does: the bank is organised in topic runs aligned with the Part-2 bank,
 * so we take the 3 consecutive discussion questions anchored at the cue index.
 */
export function buildExamPlan(banks: ExamBanks, seed: number): ExamPlan {
  const rnd = lcg(seed);
  const part1 = pickDistinct(banks.part1, 4, rnd);
  const cueIdx = banks.part2.length ? seed % banks.part2.length : 0;
  const part2 = banks.part2[cueIdx];
  const start = Math.max(0, Math.min(cueIdx * 3, banks.part3.length - 3));
  const part3 = banks.part3.slice(start, start + 3);
  return { seed, part1, part2, part3 };
}

/* ------------------------------------------------------------------ */
/* The examiner clock                                                  */
/* ------------------------------------------------------------------ */

export type ExamPhaseKind = 'prep' | 'speak';

export interface ExamPhase {
  index: number;
  part: 1 | 2 | 3;
  kind: ExamPhaseKind;
  /** hard phase length — the clock does not pause */
  seconds: number;
  question: IeltsQuestion;
  label: string;
  /** a learner may finish an answer early, but never before this */
  minSpeakSec: number;
}

export const P1_ANSWER_SEC = 35;
export const P2_PREP_SEC = 60;
export const P2_SPEAK_SEC = 120;
export const P3_ANSWER_SEC = 60;
/** "I've finished" unlocks only after this much speaking — no 2-second outs. */
export const MIN_SPEAK_SEC = 5;

/** Flatten a plan into the strict timeline the UI walks with no pause button. */
export function examSchedule(plan: ExamPlan): ExamPhase[] {
  const phases: ExamPhase[] = [];
  let i = 0;
  for (const q of plan.part1) {
    phases.push({ index: i++, part: 1, kind: 'speak', seconds: P1_ANSWER_SEC, question: q, label: 'Part 1', minSpeakSec: MIN_SPEAK_SEC });
  }
  phases.push({ index: i++, part: 2, kind: 'prep', seconds: plan.part2.prepSec ?? P2_PREP_SEC, question: plan.part2, label: 'Part 2 · preparation', minSpeakSec: 0 });
  phases.push({ index: i++, part: 2, kind: 'speak', seconds: plan.part2.speakSec ?? P2_SPEAK_SEC, question: plan.part2, label: 'Part 2 · long turn', minSpeakSec: MIN_SPEAK_SEC });
  for (const q of plan.part3) {
    phases.push({ index: i++, part: 3, kind: 'speak', seconds: P3_ANSWER_SEC, question: q, label: 'Part 3', minSpeakSec: MIN_SPEAK_SEC });
  }
  return phases;
}

export function examDurationSec(schedule: ExamPhase[]): number {
  return schedule.reduce((a, p) => a + p.seconds, 0);
}

/** The rules the intro screen must state — honesty is part of the product. */
export const EXAM_RULES: readonly string[] = [
  'The clock never pauses. Once you begin, the exam runs to the end.',
  'Recording starts automatically for every answer — just like a real examiner.',
  'Part 2 gives you exactly 60 seconds of preparation, then a 2-minute long turn.',
  'You may finish an answer early, but you cannot retry or skip a question.',
  'Leaving the page abandons the sitting. There is no resume.',
] as const;

/* ------------------------------------------------------------------ */
/* Practice certificate                                                */
/* ------------------------------------------------------------------ */

export interface ExamCertificate {
  name: string;
  band: number;
  verdict: string;
  dateISO: string;
  certId: string;
  parts: { part: 1 | 2 | 3; band: number }[];
  disclaimer: string;
}

export const CERT_DISCLAIMER =
  'Practice estimate generated by the OsynLearn Exam-day Simulator under strict exam timing. Not an official IELTS result.';

/** FNV-1a over the canonical payload — the id is recomputable, so it is verifiable. */
function fnv1a(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function certPayload(name: string, band: number, dateISO: string, seed: number): string {
  return `${name.trim().toLowerCase()}|${band.toFixed(1)}|${dateISO.slice(0, 10)}|${seed}`;
}

export function certificateId(name: string, band: number, dateISO: string, seed: number): string {
  const h = fnv1a(certPayload(name, band, dateISO, seed)).toString(36).toUpperCase().padStart(7, '0');
  return `OSYN-${h}-${Math.round(band * 10)}`;
}

/** Recompute the checksum — anyone with the app can validate a certificate. */
export function verifyCertificateId(cert: Pick<ExamCertificate, 'name' | 'band' | 'dateISO' | 'certId'>, seed: number): boolean {
  return certificateId(cert.name, cert.band, cert.dateISO, seed) === cert.certId;
}

export function buildCertificate(args: {
  name: string;
  band: number;
  parts: { part: 1 | 2 | 3; band: number }[];
  dateISO: string;
  seed: number;
}): ExamCertificate {
  const band = Math.round(args.band * 2) / 2; // bands only exist in halves
  return {
    name: args.name.trim() || 'OsynLearn learner',
    band,
    verdict: bandVerdict(band),
    dateISO: args.dateISO,
    certId: certificateId(args.name.trim() || 'OsynLearn learner', band, args.dateISO, args.seed),
    parts: args.parts,
    disclaimer: CERT_DISCLAIMER,
  };
}
