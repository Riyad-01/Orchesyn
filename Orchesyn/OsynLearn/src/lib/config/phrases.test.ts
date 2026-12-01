import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { parsePhrasePacks, packOfTheDay, getPhrasePacks, refreshPhrasePacks, resetPhrasePacksForTests, FALLBACK_PACKS } from './phrases';

const GOOD = {
  version: 1,
  packs: [
    { id: 'a', topic: 'T1', phrases: [{ plain: 'p', upgrade: 'u', why: 'w' }] },
    { id: 'b', topic: 'T2', phrases: [{ plain: 'p2', upgrade: 'u2', why: 'w2' }] },
  ],
};

describe('phrase packs parser — strict or nothing', () => {
  it('accepts a complete file', () => {
    expect(parsePhrasePacks(GOOD)!.length).toBe(2);
  });

  it.each([
    ['null', null],
    ['no version', { packs: [] }],
    ['empty packs', { version: 1, packs: [] }],
    ['pack without phrases', { version: 1, packs: [{ id: 'x', topic: 't', phrases: [] }] }],
    ['phrase missing why', { version: 1, packs: [{ id: 'x', topic: 't', phrases: [{ plain: 'p', upgrade: 'u' }] }] }],
  ])('rejects %s', (_n, raw) => {
    expect(parsePhrasePacks(raw)).toBeNull();
  });
});

describe('pack of the day', () => {
  it('is deterministic within a day and rotates across days', () => {
    const packs = parsePhrasePacks(GOOD)!;
    const d1 = new Date('2026-09-01T08:00:00Z');
    const d1later = new Date('2026-09-01T22:00:00Z');
    const d2 = new Date('2026-09-02T08:00:00Z');
    expect(packOfTheDay(packs, d1).id).toBe(packOfTheDay(packs, d1later).id);
    expect(packOfTheDay(packs, d2).id).not.toBe(packOfTheDay(packs, d1).id);
  });
});

describe('loader', () => {
  beforeEach(() => resetPhrasePacksForTests());
  afterEach(() => vi.restoreAllMocks());

  it('falls back before any fetch', () => {
    expect(getPhrasePacks()).toBe(FALLBACK_PACKS);
  });

  it('adopts a valid remote file', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(GOOD))));
    const packs = await refreshPhrasePacks();
    expect(packs.length).toBe(2);
    expect(getPhrasePacks()[0].id).toBe('a');
  });

  it('keeps the fallback on malformed or failed fetch', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"version":"nope"}')));
    expect(await refreshPhrasePacks()).toBe(FALLBACK_PACKS);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    expect(await refreshPhrasePacks()).toBe(FALLBACK_PACKS);
  });
});
