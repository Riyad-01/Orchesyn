/**
 * Phrase packs as config-as-data (FUTURE-OPTIONS #8, same doctrine as U7).
 *
 * Band-7 upgrade phrases ship in /config/phrases-v1.json — new weekly content
 * is a static-asset deploy, never a code release. Strict parser; a built-in
 * starter pack is the eternal fallback so the feature works offline and
 * before the first fetch. SW serves /config/* stale-while-revalidate already.
 */

export interface Phrase {
  plain: string;
  upgrade: string;
  why: string;
}

export interface PhrasePack {
  id: string;
  topic: string;
  phrases: Phrase[];
}

export const FALLBACK_PACKS: PhrasePack[] = [
  {
    id: 'opinions',
    topic: 'Giving opinions',
    phrases: [
      { plain: 'I think', upgrade: 'From my perspective', why: 'signals a considered view, not a reflex' },
      { plain: "I don't agree", upgrade: 'I see it somewhat differently', why: 'disagreement without losing register' },
    ],
  },
  {
    id: 'buying-time',
    topic: 'Buying thinking time (naturally)',
    phrases: [
      { plain: 'Umm…', upgrade: "That's an interesting question.", why: 'a real phrase instead of a filler — fluency score survives' },
    ],
  },
];

export function parsePhrasePacks(raw: unknown): PhrasePack[] | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  if (typeof c.version !== 'number' || c.version < 1 || !Array.isArray(c.packs)) return null;
  const packs: PhrasePack[] = [];
  for (const p of c.packs) {
    if (!p || typeof p !== 'object') return null;
    const pk = p as Record<string, unknown>;
    if (typeof pk.id !== 'string' || typeof pk.topic !== 'string' || !Array.isArray(pk.phrases)) return null;
    const phrases: Phrase[] = [];
    for (const ph of pk.phrases) {
      const x = ph as Record<string, unknown>;
      if (typeof x?.plain !== 'string' || typeof x?.upgrade !== 'string' || typeof x?.why !== 'string') return null;
      phrases.push({ plain: x.plain, upgrade: x.upgrade, why: x.why });
    }
    if (phrases.length === 0) return null;
    packs.push({ id: pk.id, topic: pk.topic, phrases });
  }
  return packs.length ? packs : null;
}

let memory: PhrasePack[] | null = null;

/** sync read: memory → fallback; refresh happens in the background */
export function getPhrasePacks(): PhrasePack[] {
  return memory ?? FALLBACK_PACKS;
}

export async function refreshPhrasePacks(): Promise<PhrasePack[]> {
  try {
    const res = await fetch('/config/phrases-v1.json', { cache: 'no-cache' });
    if (res.ok) {
      const parsed = parsePhrasePacks(await res.json());
      if (parsed) memory = parsed;
    }
  } catch { /* offline — fallback stands */ }
  return getPhrasePacks();
}

/** deterministic "pack of the day" — same pack all day, rotates daily */
export function packOfTheDay(packs: PhrasePack[], now = new Date()): PhrasePack {
  const day = Math.floor(now.getTime() / 86_400_000);
  return packs[day % packs.length];
}

export function resetPhrasePacksForTests(): void {
  memory = null;
}
