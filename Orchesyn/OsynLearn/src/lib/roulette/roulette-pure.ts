/**
 * Cue-card roulette — pure core (FUTURE-OPTIONS #15).
 *
 * The Part 2 long turn is the scariest minute of the exam because you don't
 * choose the card. The roulette rebuilds that pressure safely: spin, get a
 * card, speak. One "burn" a day lets you swap a card — exactly one, because
 * the real exam has zero.
 *
 * Honesty rules:
 * - Spins prefer cards you haven't banked, but never hide the truth that
 *   the wheel is finite (coverage is shown as done/total).
 * - Banked bands only rise — the wheel remembers your best honest turn.
 * - One burn per calendar day, tracked and surfaced; no stockpiling.
 */

export const ROULETTE_KEY = 'osyn:roulette';
export const BURNS_PER_DAY = 1;

export interface RouletteState {
  version: 1;
  /** best band per banked card */
  done: Record<string, { band: number; at: string }>;
  burn: { day: string; used: number };
  spins: number;
}

export function emptyRouletteState(): RouletteState {
  return { version: 1, done: {}, burn: { day: '', used: 0 }, spins: 0 };
}

export function parseRouletteState(raw: string | null): RouletteState {
  if (!raw) return emptyRouletteState();
  try {
    const o = JSON.parse(raw) as RouletteState;
    if (!o || o.version !== 1 || typeof o.done !== 'object' || o.done === null) return emptyRouletteState();
    const out = emptyRouletteState();
    for (const [k, v] of Object.entries(o.done)) {
      if (v && Number.isFinite(v.band) && v.band >= 0 && v.band <= 9 && typeof v.at === 'string') {
        out.done[k] = { band: v.band, at: v.at };
      }
    }
    if (o.burn && typeof o.burn.day === 'string' && Number.isFinite(o.burn.used) && o.burn.used >= 0) {
      out.burn = { day: o.burn.day, used: Math.floor(o.burn.used) };
    }
    if (Number.isFinite(o.spins) && o.spins >= 0) out.spins = Math.floor(o.spins);
    return out;
  } catch {
    return emptyRouletteState();
  }
}

/* ------------------------------- the spin ------------------------------- */

function lcg(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Deterministic per seed. Prefers un-banked cards; once everything is
 * banked, the whole wheel is back in play (now you're chasing better bands).
 */
export function spin(seed: number, allIds: string[], doneIds: string[]): string {
  const done = new Set(doneIds);
  const fresh = allIds.filter((id) => !done.has(id));
  const pool = fresh.length > 0 ? fresh : allIds;
  const rnd = lcg(seed);
  rnd(); // warm-up: decorrelates consecutive seeds (affine first step)
  return pool[Math.floor(rnd() * pool.length)];
}

/* -------------------------------- burns -------------------------------- */

export function canBurn(state: RouletteState, day: string): boolean {
  return state.burn.day !== day || state.burn.used < BURNS_PER_DAY;
}

export function useBurn(state: RouletteState, day: string): RouletteState {
  const used = state.burn.day === day ? state.burn.used + 1 : 1;
  return { ...state, burn: { day, used } };
}

/* ------------------------------- banking ------------------------------- */

/** bands only rise — the wheel remembers your best honest turn */
export function bankCard(state: RouletteState, cardId: string, band: number, atISO: string): RouletteState {
  const prev = state.done[cardId];
  if (prev && prev.band >= band) return { ...state, done: { ...state.done } };
  return { ...state, done: { ...state.done, [cardId]: { band, at: atISO } } };
}

export function addSpin(state: RouletteState): RouletteState {
  return { ...state, spins: state.spins + 1 };
}

export interface RouletteCoverage {
  done: number;
  total: number;
  avgBand: number | null;
}

export function rouletteCoverage(state: RouletteState, allIds: string[]): RouletteCoverage {
  const banked = allIds.filter((id) => state.done[id]);
  const avg =
    banked.length === 0 ? null : Math.round((banked.reduce((a, id) => a + state.done[id].band, 0) / banked.length) * 10) / 10;
  return { done: banked.length, total: allIds.length, avgBand: avg };
}
