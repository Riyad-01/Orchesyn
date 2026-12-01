/**
 * Band-7 phrase packs as config-as-data (FUTURE-OPTIONS #8, U7 pattern).
 *
 * Packs live in `public/config/phrases.json` — new content every week is an
 * asset deploy, never a code release. Strict parser + typed in-code fallback,
 * exactly like runtime.json. The SW's /config/* stale-while-revalidate rule
 * already covers this file, so packs work offline after first sight.
 */

export interface PhrasePack {
  id: string;
  topic: string;
  phrases: { phrase: string; use: string }[];
}

export const FALLBACK_PACKS: PhrasePack[] = [
  {
    id: 'opinions-v1',
    topic: 'Giving opinions',
    phrases: [
      { phrase: 'From my perspective, …', use: 'opens an opinion without the worn-out "I think"' },
      { phrase: "I'd go so far as to say …", use: 'signals a strong, considered position' },
      { phrase: 'It seems to me that …', use: 'softer stance — good for balanced Task 3 answers' },
    ],
  },
  {
    id: 'contrast-v1',
    topic: 'Comparing & contrasting',
    phrases: [
      { phrase: 'Whereas X…, Y tends to …', use: 'one-sentence contrast, examiner catnip' },
      { phrase: 'On balance, …', use: 'closes a comparison with a verdict' },
      { phrase: 'That said, …', use: 'concedes a point without losing your position' },
    ],
  },
];

export function parsePhrasePacks(raw: unknown): PhrasePack[] | null {
  if (!raw || typeof raw !== 'object') return null;
  const packs = (raw as { packs?: unknown }).packs;
  if (!Array.isArray(packs) || packs.length === 0) return null;
  const out: PhrasePack[] = [];
  for (const p of packs) {
    if (!p || typeof p !== 'object') return null;
    const o = p as Record<string, unknown>;
    if (typeof o.id !== 'string' || typeof o.topic !== 'string' || !Array.isArray(o.phrases)) return null;
    const phrases: PhrasePack['phrases'] = [];
    for (const ph of o.phrases) {
      const q = ph as Record<string, unknown>;
      if (typeof q?.phrase !== 'string' || typeof q?.use !== 'string') return null;
      phrases.push({ phrase: q.phrase, use: q.use });
    }
    if (phrases.length === 0) return null;
    out.push({ id: o.id, topic: o.topic, phrases });
  }
  return out;
}

let memory: PhrasePack[] | null = null;

/** sync read (fallback until refreshed), SWR refresh in background */
export function getPhrasePacks(): PhrasePack[] {
  return memory ?? FALLBACK_PACKS;
}

export async function refreshPhrasePacks(): Promise<PhrasePack[]> {
  try {
    const res = await fetch('/config/phrases.json', { cache: 'no-cache' });
    if (res.ok) {
      const parsed = parsePhrasePacks(await res.json());
      if (parsed) memory = parsed;
    }
  } catch { /* offline — fallback stands */ }
  return getPhrasePacks();
}

export function resetPhrasePacksForTests(): void {
  memory = null;
}
