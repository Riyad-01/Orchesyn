import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { parseRuntimeConfig, applyRuntime, flagFrom, DEFAULT_RUNTIME } from './runtime';
import { OFFERS } from '@/lib/billing/plans';
import { getRuntimeConfig, refreshRuntimeConfig, effectiveOffers, resetRuntimeConfigForTests, CONFIG_CACHE_KEY } from './client';

const GOOD = {
  version: 2,
  updatedAt: '2026-09-05',
  measuredAssessmentUsd: 0.00058,
  rateUsdToBdt: 127,
  flags: { newShop: true },
  offers: {
    free: { usd: 0, bdt: 0, aiBudgetUsd: 0.002 },
    prep: { usd: 7, bdt: 899, aiBudgetUsd: 1.4 }, // a price experiment
    teacher: { usd: 29, bdt: 3700, aiBudgetUsd: 3.5 },
  },
};

describe('U7 parse — strict or nothing', () => {
  it('accepts a complete config', () => {
    const c = parseRuntimeConfig(GOOD)!;
    expect(c.version).toBe(2);
    expect(c.offers.prep.usd).toBe(7);
    expect(c.flags.newShop).toBe(true);
  });

  it.each([
    ['null', null],
    ['string', 'hi'],
    ['missing version', { ...GOOD, version: undefined }],
    ['zero cost basis', { ...GOOD, measuredAssessmentUsd: 0 }],
    ['negative price', { ...GOOD, offers: { ...GOOD.offers, prep: { usd: -1, bdt: 899, aiBudgetUsd: 1 } } }],
    ['missing one offer', { ...GOOD, offers: { free: GOOD.offers.free, prep: GOOD.offers.prep } }],
    ['NaN rate', { ...GOOD, rateUsdToBdt: NaN }],
  ])('rejects %s (no partial pricing ever)', (_name, raw) => {
    expect(parseRuntimeConfig(raw)).toBeNull();
  });

  it('drops non-boolean flag values instead of failing the whole config', () => {
    const c = parseRuntimeConfig({ ...GOOD, flags: { ok: true, evil: 'yes' } })!;
    expect(c.flags).toEqual({ ok: true });
  });
});

describe('U7 apply — config patches the typed offers', () => {
  it('price experiment changes price AND recomputes the AI allowance', () => {
    const offers = applyRuntime(parseRuntimeConfig(GOOD)!);
    const prep = offers.find((o) => o.id === 'prep')!;
    expect(prep.priceMonthly).toEqual({ usd: 7, bdt: 899 });
    expect(prep.aiAssessmentsPerMonth).toBe(Math.floor(1.4 / 0.00058));
    // non-config fields untouched
    expect(prep.features.length).toBeGreaterThan(0);
  });

  it('DEFAULT_RUNTIME reproduces the plans.ts numbers exactly', () => {
    const offers = applyRuntime(DEFAULT_RUNTIME);
    for (const [i, o] of offers.entries()) {
      expect(o.priceMonthly).toEqual(OFFERS[i].priceMonthly);
      expect(o.aiAssessmentsPerMonth).toBe(OFFERS[i].aiAssessmentsPerMonth);
    }
  });

  it('flagFrom honours explicit defaults', () => {
    const c = parseRuntimeConfig(GOOD)!;
    expect(flagFrom(c, 'newShop')).toBe(true);
    expect(flagFrom(c, 'missing', true)).toBe(true);
    expect(flagFrom(c, 'missing')).toBe(false);
  });
});

describe('U7 client loader — SWR without a library', () => {
  const store = new Map<string, string>();
  const localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  beforeEach(() => {
    resetRuntimeConfigForTests();
    store.clear();
    vi.stubGlobal('window', { localStorage });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('answers with defaults when nothing is cached', () => {
    expect(getRuntimeConfig().version).toBe(0);
    expect(effectiveOffers()[1].priceMonthly.usd).toBe(9);
  });

  it('refresh adopts a newer valid config and persists it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(GOOD))));
    const c = await refreshRuntimeConfig();
    expect(c.version).toBe(2);
    expect(effectiveOffers()[1].priceMonthly.usd).toBe(7);
    expect(JSON.parse(localStorage.getItem(CONFIG_CACHE_KEY)!).version).toBe(2);
  });

  it('a malformed payload changes nothing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"version":"corrupt"}')));
    const c = await refreshRuntimeConfig();
    expect(c.version).toBe(0);
    expect(localStorage.getItem(CONFIG_CACHE_KEY)).toBeNull();
  });

  it('network failure keeps the last-known config (offline-first)', async () => {
    localStorage.setItem(CONFIG_CACHE_KEY, JSON.stringify(GOOD));
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    const c = await refreshRuntimeConfig();
    expect(c.version).toBe(2);
  });

  it('a tampered localStorage cache falls back to defaults, never crashes', () => {
    localStorage.setItem(CONFIG_CACHE_KEY, '{"version":999,"offers":"lol"}');
    expect(getRuntimeConfig().version).toBe(0);
  });
});
