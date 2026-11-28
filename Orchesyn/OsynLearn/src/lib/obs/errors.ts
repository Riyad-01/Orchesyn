/**
 * U6b — JS error capture, observability-lite (SYSTEM-DESIGN.md).
 * Deduped by signature, bounded ring buffer, on-device only (privacy doctrine:
 * no PII, no transmission; pilot exports aggregates manually with consent).
 */
import type { KV } from '@/lib/store/migrations';

export const ERRORS_KEY = 'osyn:obs:errors';
export const MAX_GROUPS = 50;

export interface ErrorGroup {
  signature: string; // message + top frame, trimmed
  count: number;
  firstAt: number;
  lastAt: number;
  sample: string; // first message, truncated — no URLs with tokens, no user content
}

export function signatureOf(message: string, stack?: string): string {
  const top = (stack ?? '').split('\n').map((l) => l.trim()).find((l) => l.startsWith('at ')) ?? '';
  // strip absolute origins/hashes so the same error groups across deploys
  const cleanTop = top.replace(/https?:\/\/[^)\s]+/g, (u) => u.split('/').pop() ?? '').slice(0, 120);
  return `${message.slice(0, 160)}|${cleanTop}`;
}

export function readErrors(storage: KV): ErrorGroup[] {
  try { return JSON.parse(storage.getItem(ERRORS_KEY) ?? '[]') as ErrorGroup[]; } catch { return []; }
}

export function recordError(storage: KV, message: string, stack?: string, now = Date.now()): void {
  try {
    const sig = signatureOf(message, stack);
    const groups = readErrors(storage);
    const hit = groups.find((g) => g.signature === sig);
    if (hit) {
      hit.count += 1; hit.lastAt = now;
    } else {
      groups.unshift({ signature: sig, count: 1, firstAt: now, lastAt: now, sample: message.slice(0, 200) });
    }
    // most-recent first, bounded
    groups.sort((a, b) => b.lastAt - a.lastAt);
    storage.setItem(ERRORS_KEY, JSON.stringify(groups.slice(0, MAX_GROUPS)));
  } catch { /* observability must never break the app */ }
}

export function errorTotals(storage: KV): { groups: number; total: number } {
  const g = readErrors(storage);
  return { groups: g.length, total: g.reduce((a, x) => a + x.count, 0) };
}

/** Browser wiring — call once on boot. */
export function startErrorCapture(): void {
  if (typeof window === 'undefined') return;
  const storage = window.localStorage;
  window.addEventListener('error', (e) => {
    recordError(storage, e.message ?? 'unknown error', e.error instanceof Error ? e.error.stack : undefined);
  });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    recordError(storage, r instanceof Error ? r.message : String(r).slice(0, 200), r instanceof Error ? r.stack : undefined);
  });
}
