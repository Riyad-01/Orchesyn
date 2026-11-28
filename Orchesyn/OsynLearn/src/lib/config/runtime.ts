/**
 * U7 — Config-as-data (SYSTEM-DESIGN.md).
 *
 * Pricing, feature flags and AI cost budgets live in ONE versioned static
 * asset: `public/config/runtime.json`. A price experiment or a feature toggle
 * is a file edit + redeploy of one asset — not a code release.
 *
 * Doctrine:
 *  - plans.ts stays the TYPED SCHEMA + FALLBACK. If the JSON is missing,
 *    stale, or malformed, every surface silently uses the code defaults.
 *  - The parser is strict: unknown shapes return null, never a half-config.
 *  - Billing API routes read the SAME file server-side (config/server.ts),
 *    so a price experiment can never show one price and charge another.
 *
 * This module is pure and isomorphic — no fetch, no fs, no window.
 */
import { OFFERS, MEASURED_ASSESSMENT_USD, type Offer, type OfferId } from '@/lib/billing/plans';

export interface RuntimeOfferPatch {
  usd: number;
  bdt: number;
  /** monthly AI cost budget for this offer, in USD */
  aiBudgetUsd: number;
}

export interface RuntimeConfig {
  version: number;
  updatedAt: string;
  measuredAssessmentUsd: number;
  rateUsdToBdt: number;
  flags: Record<string, boolean>;
  offers: Record<OfferId, RuntimeOfferPatch>;
}

const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function parseOfferPatch(v: unknown): RuntimeOfferPatch | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!isFiniteNum(o.usd) || o.usd < 0) return null;
  if (!isFiniteNum(o.bdt) || o.bdt < 0) return null;
  if (!isFiniteNum(o.aiBudgetUsd) || o.aiBudgetUsd < 0) return null;
  return { usd: o.usd, bdt: o.bdt, aiBudgetUsd: o.aiBudgetUsd };
}

/** Strict parse of unknown JSON → RuntimeConfig, or null (caller falls back). */
export function parseRuntimeConfig(raw: unknown): RuntimeConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  if (!isFiniteNum(c.version) || c.version < 1) return null;
  if (!isFiniteNum(c.measuredAssessmentUsd) || c.measuredAssessmentUsd <= 0) return null;
  if (!isFiniteNum(c.rateUsdToBdt) || c.rateUsdToBdt <= 0) return null;
  const offersRaw = c.offers;
  if (!offersRaw || typeof offersRaw !== 'object') return null;
  const ids: OfferId[] = ['free', 'prep', 'teacher'];
  const offers = {} as Record<OfferId, RuntimeOfferPatch>;
  for (const id of ids) {
    const patch = parseOfferPatch((offersRaw as Record<string, unknown>)[id]);
    if (!patch) return null; // all three or nothing — no partial pricing
    offers[id] = patch;
  }
  const flags: Record<string, boolean> = {};
  if (c.flags && typeof c.flags === 'object') {
    for (const [k, v] of Object.entries(c.flags as Record<string, unknown>)) {
      if (typeof v === 'boolean') flags[k] = v;
    }
  }
  return {
    version: c.version,
    updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : '',
    measuredAssessmentUsd: c.measuredAssessmentUsd,
    rateUsdToBdt: c.rateUsdToBdt,
    flags,
    offers,
  };
}

/** The code defaults expressed as a RuntimeConfig — the eternal fallback. */
export const DEFAULT_RUNTIME: RuntimeConfig = {
  version: 0, // always older than any shipped file
  updatedAt: '',
  measuredAssessmentUsd: MEASURED_ASSESSMENT_USD,
  rateUsdToBdt: 127,
  flags: {},
  offers: Object.fromEntries(
    OFFERS.map((o) => [
      o.id,
      {
        usd: o.priceMonthly.usd,
        bdt: o.priceMonthly.bdt,
        aiBudgetUsd: o.aiAssessmentsPerMonth * MEASURED_ASSESSMENT_USD,
      },
    ]),
  ) as Record<OfferId, RuntimeOfferPatch>,
};

/** Apply a runtime config onto the typed offers. Pure; never mutates OFFERS. */
export function applyRuntime(config: RuntimeConfig, base: Offer[] = OFFERS): Offer[] {
  return base.map((o) => {
    const patch = config.offers[o.id];
    if (!patch) return o;
    return {
      ...o,
      priceMonthly: { usd: patch.usd, bdt: patch.bdt },
      aiAssessmentsPerMonth: Math.floor(patch.aiBudgetUsd / config.measuredAssessmentUsd),
    };
  });
}

/** Feature flag with explicit default — absence is NOT false unless you say so. */
export function flagFrom(config: RuntimeConfig, name: string, fallback = false): boolean {
  return Object.prototype.hasOwnProperty.call(config.flags, name) ? config.flags[name] : fallback;
}

export const RUNTIME_CONFIG_PATH = '/config/runtime.json';
