/**
 * U6a — Web-vitals capture, observability-lite (SYSTEM-DESIGN.md).
 *
 * No vendor SDK: PerformanceObserver directly. Samples stay ON DEVICE in a
 * bounded localStorage ring buffer (same privacy doctrine as lib/analytics —
 * nothing is transmitted; the pilot exports aggregates manually, with consent).
 *
 * Captured: LCP (largest-contentful-paint), CLS (layout-shift, session-window
 * style accumulation), INP-approximation (worst event duration), TTFB.
 */
import type { KV } from '@/lib/store/migrations';

export const VITALS_KEY = 'osyn:obs:vitals';
export const MAX_SAMPLES = 200;

export interface VitalSample {
  metric: 'LCP' | 'CLS' | 'INP' | 'TTFB';
  value: number; // ms (CLS: unitless *1000 for integer storage)
  path: string;
  at: number;
}

export function readSamples(storage: KV): VitalSample[] {
  try { return JSON.parse(storage.getItem(VITALS_KEY) ?? '[]') as VitalSample[]; } catch { return []; }
}

export function pushSample(storage: KV, s: VitalSample): void {
  try {
    const list = [s, ...readSamples(storage)].slice(0, MAX_SAMPLES);
    storage.setItem(VITALS_KEY, JSON.stringify(list));
  } catch { /* quota/private mode — observability must never break the app */ }
}

/** p75 is the industry gate for vitals; pure + tested. */
export function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

export interface VitalsSummary {
  lcpP75: number | null;
  clsP75: number | null; // true CLS value (de-scaled)
  inpP75: number | null;
  ttfbP75: number | null;
  samples: number;
  /** Google "good" thresholds: LCP<=2500ms, CLS<=0.1, INP<=200ms */
  healthy: boolean | null;
}

export function summarizeVitals(samples: VitalSample[]): VitalsSummary {
  const by = (m: VitalSample['metric']) => samples.filter((s) => s.metric === m).map((s) => s.value);
  const lcp = percentile(by('LCP'), 75);
  const clsRaw = percentile(by('CLS'), 75);
  const inp = percentile(by('INP'), 75);
  const cls = clsRaw === null ? null : clsRaw / 1000;
  return {
    lcpP75: lcp,
    clsP75: cls,
    inpP75: inp,
    ttfbP75: percentile(by('TTFB'), 75),
    samples: samples.length,
    healthy: lcp === null && cls === null && inp === null
      ? null
      : (lcp ?? 0) <= 2500 && (cls ?? 0) <= 0.1 && (inp ?? 0) <= 200,
  };
}

/** Browser wiring — call once on boot; all failures are silent by design. */
export function startVitalsCapture(): void {
  if (typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') return;
  const storage = window.localStorage;
  const path = () => window.location.pathname || '/';
  try {
    new PerformanceObserver((l) => {
      const last = l.getEntries().at(-1);
      if (last) pushSample(storage, { metric: 'LCP', value: Math.round(last.startTime), path: path(), at: Date.now() });
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  } catch { /* unsupported */ }
  try {
    let cls = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as PerformanceEntry[] & { value?: number; hadRecentInput?: boolean }[]) {
        const le = e as unknown as { value: number; hadRecentInput: boolean };
        if (!le.hadRecentInput) cls += le.value;
      }
      pushSample(storage, { metric: 'CLS', value: Math.round(cls * 1000), path: path(), at: Date.now() });
    }).observe({ type: 'layout-shift', buffered: true });
  } catch { /* unsupported */ }
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) {
        if (e.duration > 40) pushSample(storage, { metric: 'INP', value: Math.round(e.duration), path: path(), at: Date.now() });
      }
    }).observe({ type: 'event', buffered: true, durationThreshold: 40 } as PerformanceObserverInit);
  } catch { /* unsupported */ }
  try {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (nav) pushSample(storage, { metric: 'TTFB', value: Math.round(nav.responseStart), path: path(), at: Date.now() });
  } catch { /* unsupported */ }
}
