'use client';

/**
 * U4 enforcement — the missing half of the AI cost-control layer.
 *
 * remainingAllowance() has been the enforcement primitive since 59a45ca; this
 * module is the policy that actually calls it. managedClient.post() refuses to
 * spend tokens once the month's allowance is gone — BEFORE any network I/O —
 * and the UI tells the truth about why.
 *
 * Where the allowance number comes from (first match wins):
 *  1. server-computed entitlements cached by the pricing screen
 *     ('osyn:entitlements', written on every successful entitlements fetch);
 *  2. the FREE offer in config-as-data (U7) — so even the free quota is a
 *     file edit, not a code release.
 *
 * Honesty rules:
 *  - cached assessments stay available forever (they cost nothing);
 *  - a refusal is a typed reason, never a fake score;
 *  - the client enforces for COST CONTROL; the server remains free to
 *    enforce harder (client state is never an argument for MORE access).
 */
import { remainingAllowance, monthlyUsage, monthKey } from './assessment-cache';
import { usageLedger } from './managedClient';
import { effectiveOffers } from '@/lib/config/client';

export const ENTITLEMENTS_CACHE_KEY = 'osyn:entitlements';

interface CachedEntitlements {
  offer: string;
  aiAssessmentsPerMonth: number;
  status: string;
  at: string;
}

/** Pricing screen calls this after every successful entitlements fetch. */
export function cacheEntitlements(e: { offer: string; aiAssessmentsPerMonth: number; status: string }): void {
  try {
    const rec: CachedEntitlements = { offer: e.offer, aiAssessmentsPerMonth: e.aiAssessmentsPerMonth, status: e.status, at: new Date().toISOString() };
    window.localStorage.setItem(ENTITLEMENTS_CACHE_KEY, JSON.stringify(rec));
  } catch { /* fine */ }
}

function cachedEntitlements(): CachedEntitlements | null {
  try {
    const raw = window.localStorage.getItem(ENTITLEMENTS_CACHE_KEY);
    if (!raw) return null;
    const rec = JSON.parse(raw) as CachedEntitlements;
    return Number.isFinite(rec.aiAssessmentsPerMonth) && rec.aiAssessmentsPerMonth >= 0 ? rec : null;
  } catch {
    return null;
  }
}

/** Managed assessments per month for the current user, config-as-data fallback. */
export function currentAllowance(): number {
  const ents = cachedEntitlements();
  if (ents && ents.status === 'active') return ents.aiAssessmentsPerMonth;
  const free = effectiveOffers().find((o) => o.id === 'free');
  return free?.aiAssessmentsPerMonth ?? 3;
}

export interface AllowanceSnapshot {
  month: string;
  allowance: number;
  used: number;
  remaining: number;
  offer: string;
}

export function allowanceSnapshot(): AllowanceSnapshot {
  const allowance = currentAllowance();
  const ledger = usageLedger();
  return {
    month: monthKey(),
    allowance,
    used: monthlyUsage(ledger).calls,
    remaining: remainingAllowance(ledger, allowance),
    offer: cachedEntitlements()?.status === 'active' ? cachedEntitlements()!.offer : 'free',
  };
}

/** The one question managedClient asks before spending tokens. */
export function allowanceExhausted(): boolean {
  return allowanceSnapshot().remaining <= 0;
}
