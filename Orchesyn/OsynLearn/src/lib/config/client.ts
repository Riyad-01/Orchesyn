/**
 * U7 client loader — SWR semantics without a library.
 *
 * getRuntimeConfig() is synchronous and always answers: in-memory copy →
 * localStorage copy ('osyn:config') → DEFAULT_RUNTIME. refreshRuntimeConfig()
 * revalidates from the network in the background (boot calls it fire-and-
 * forget); a newer version replaces the caches, a malformed or older payload
 * is ignored. The SW additionally serves /config/runtime.json
 * stale-while-revalidate, so offline users keep the last config they saw.
 */
import { DEFAULT_RUNTIME, parseRuntimeConfig, applyRuntime, flagFrom, RUNTIME_CONFIG_PATH, type RuntimeConfig } from './runtime';
import { OFFERS, type Offer } from '@/lib/billing/plans';

export const CONFIG_CACHE_KEY = 'osyn:config';

let memory: RuntimeConfig | null = null;

function fromStorage(): RuntimeConfig | null {
  try {
    const raw = typeof window === 'undefined' ? null : window.localStorage.getItem(CONFIG_CACHE_KEY);
    return raw ? parseRuntimeConfig(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function getRuntimeConfig(): RuntimeConfig {
  if (memory) return memory;
  const cached = fromStorage();
  if (cached) memory = cached;
  return memory ?? DEFAULT_RUNTIME;
}

export function effectiveOffers(): Offer[] {
  return applyRuntime(getRuntimeConfig(), OFFERS);
}

export function flag(name: string, fallback = false): boolean {
  return flagFrom(getRuntimeConfig(), name, fallback);
}

/** Background revalidate; resolves to the config now in effect. Never throws. */
export async function refreshRuntimeConfig(): Promise<RuntimeConfig> {
  try {
    const res = await fetch(RUNTIME_CONFIG_PATH, { cache: 'no-cache' });
    if (res.ok) {
      const parsed = parseRuntimeConfig(await res.json());
      if (parsed && parsed.version >= getRuntimeConfig().version) {
        memory = parsed;
        try { window.localStorage.setItem(CONFIG_CACHE_KEY, JSON.stringify(parsed)); } catch { /* full/denied */ }
      }
    }
  } catch { /* offline — keep what we have */ }
  return getRuntimeConfig();
}

/** Test seam. */
export function resetRuntimeConfigForTests(): void {
  memory = null;
}
