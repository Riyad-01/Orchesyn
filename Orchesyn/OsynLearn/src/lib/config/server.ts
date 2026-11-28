/**
 * U7 server reader — billing routes must charge the SAME numbers the client
 * displays, so API routes read public/config/runtime.json from disk (mtime-
 * cached) instead of trusting anything a client sends. Malformed or missing
 * file → code defaults from plans.ts, exactly like the client.
 *
 * Server-only: imports node:fs. Only import from app/api/** or server libs.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { DEFAULT_RUNTIME, parseRuntimeConfig, applyRuntime, type RuntimeConfig } from './runtime';
import { OFFERS, type Offer } from '@/lib/billing/plans';

const FILE = path.join(process.cwd(), 'public', 'config', 'runtime.json');

let cached: { mtimeMs: number; config: RuntimeConfig } | null = null;

export async function getServerRuntime(): Promise<RuntimeConfig> {
  try {
    const stat = await fs.stat(FILE);
    if (cached && cached.mtimeMs === stat.mtimeMs) return cached.config;
    const parsed = parseRuntimeConfig(JSON.parse(await fs.readFile(FILE, 'utf8')));
    const config = parsed ?? DEFAULT_RUNTIME;
    cached = { mtimeMs: stat.mtimeMs, config };
    return config;
  } catch {
    return cached?.config ?? DEFAULT_RUNTIME;
  }
}

export async function serverOffers(): Promise<Offer[]> {
  return applyRuntime(await getServerRuntime(), OFFERS);
}

export async function serverOfferById(id: string): Promise<Offer | undefined> {
  return (await serverOffers()).find((o) => o.id === id);
}
