import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const store = new Map<string, string>();
const localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};

const month = new Date().toISOString().slice(0, 7);
const usage = (n: number, cached = false) =>
  Array.from({ length: n }, (_, i) => ({ at: `${month}-01T0${i % 9}:00:00Z`, costUsd: 0.0006, cached }));

beforeEach(() => {
  store.clear();
  vi.stubGlobal('window', { localStorage });
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('U4 allowance policy', () => {
  it('free users get the config-as-data free allowance (3/month)', async () => {
    const { currentAllowance } = await import('./allowance');
    expect(currentAllowance()).toBe(3);
  });

  it('an ACTIVE paid entitlement raises the allowance', async () => {
    const { cacheEntitlements, currentAllowance } = await import('./allowance');
    cacheEntitlements({ offer: 'prep', aiAssessmentsPerMonth: 3103, status: 'active' });
    expect(currentAllowance()).toBe(3103);
  });

  it('a cancelled entitlement falls back to free — client state never buys access', async () => {
    const { cacheEntitlements, currentAllowance } = await import('./allowance');
    cacheEntitlements({ offer: 'prep', aiAssessmentsPerMonth: 3103, status: 'cancelled' });
    expect(currentAllowance()).toBe(3);
  });

  it('a tampered entitlements cache is ignored', async () => {
    store.set('osyn:entitlements', '{"aiAssessmentsPerMonth":"infinite","status":"active"}');
    const { currentAllowance } = await import('./allowance');
    expect(currentAllowance()).toBe(3);
  });

  it('snapshot counts only non-cached calls of the current month', async () => {
    store.set('stim:ai-usage', JSON.stringify([...usage(2), ...usage(5, true), { at: '2001-01-01T00:00:00Z', costUsd: 1 }]));
    const { allowanceSnapshot } = await import('./allowance');
    const snap = allowanceSnapshot();
    expect(snap.used).toBe(2);
    expect(snap.remaining).toBe(1);
  });

  it('exhaustion flips exactly at the boundary', async () => {
    store.set('stim:ai-usage', JSON.stringify(usage(3)));
    const { allowanceExhausted } = await import('./allowance');
    expect(allowanceExhausted()).toBe(true);
  });
});

describe('U4 enforcement in managedClient', () => {
  it('refuses with a typed reason and ZERO network when exhausted', async () => {
    store.set('stim:ai-usage', JSON.stringify(usage(3)));
    const fetchSpy = vi.fn(async () => { throw new Error('network must not be touched'); });
    vi.stubGlobal('fetch', fetchSpy);
    const { assessWritingManaged } = await import('./managedClient');
    const r = await assessWritingManaged({ essay: 'hello', task: 't2' });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('allowance-exhausted');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('cached assessments are still served when exhausted (they are free)', async () => {
    store.set('stim:ai-usage', JSON.stringify(usage(3)));
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('no network'); }));
    const payload = { essay: 'cached one', task: 't2' };
    const { storeAssessment } = await import('./assessment-cache');
    storeAssessment(localStorage, 'writing', payload, { ok: true, assessment: { band: 6.5 }, meta: { costUsd: 0.0006 } });
    const { assessWritingManaged } = await import('./managedClient');
    const r = await assessWritingManaged(payload);
    expect(r.ok).toBe(true);
    expect(r.cached).toBe(true);
  });

  it('spends normally while allowance remains', async () => {
    store.set('stim:ai-usage', JSON.stringify(usage(2)));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, assessment: { band: 7 }, meta: { costUsd: 0.0006 } }))));
    const { assessWritingManaged } = await import('./managedClient');
    const r = await assessWritingManaged({ essay: 'fresh', task: 't2' });
    expect(r.ok).toBe(true);
    expect(r.cached).toBeUndefined();
  });
});
