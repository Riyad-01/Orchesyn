/**
 * U6c — THE weekly scoreboard (SYSTEM-DESIGN.md): one pure function that
 * answers the masterplan gates from on-device data. No transmission — this
 * renders in the admin page and is exported manually, with consent, during
 * the pilot.
 *
 * Gates (MASTERPLAN.md):
 *   G-A: >=10 paying learners (fleet-level — needs centre reports), AI cost <= 35% of revenue
 *   G-B: week-1 retention >= 40%
 */
import { summarizeVitals, readSamples, type VitalsSummary } from './vitals';
import { errorTotals } from './errors';
import { summarise as analyticsSummary, readEvents } from '@/lib/analytics';
import { monthlyUsage } from '@/lib/ai/assessment-cache';
import { usageLedger } from '@/lib/ai/managedClient';
import type { KV } from '@/lib/store/migrations';

export interface Scoreboard {
  vitals: VitalsSummary;
  errors: { groups: number; total: number };
  retention: { week1: boolean | null; week4: boolean | null; activeDays: number; activeMinutes: number };
  ai: { callsThisMonth: number; costUsdThisMonth: number; costShareOfArpuPct: number | null };
  gates: { gB_w1Retention: boolean | null; gA_aiCostShare: boolean | null };
}

/** ARPU assumption for the cost-share gate: paid plan in BDT -> USD. */
export const ARPU_USD = 9;

export function buildScoreboard(storage: KV): Scoreboard {
  const vitals = summarizeVitals(readSamples(storage));
  const errors = errorTotals(storage);
  const a = analyticsSummary(readEvents());
  const ai = monthlyUsage(usageLedger());
  const costShare = ai.costUsd > 0 ? Math.round((ai.costUsd / ARPU_USD) * 1000) / 10 : ai.calls > 0 ? 0 : null;
  return {
    vitals,
    errors,
    retention: { week1: a.week1Retained, week4: a.week4Retained, activeDays: a.activeDays, activeMinutes: a.activeMinutes },
    ai: { callsThisMonth: ai.calls, costUsdThisMonth: ai.costUsd, costShareOfArpuPct: costShare },
    gates: {
      gB_w1Retention: a.week1Retained, // per-device view; fleet view = pilot aggregation
      gA_aiCostShare: costShare === null ? null : costShare <= 35,
    },
  };
}
