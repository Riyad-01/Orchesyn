#!/usr/bin/env node
/**
 * U1 — Performance budget as a failing test (SYSTEM-DESIGN.md).
 *
 * Reads the production build (.next/app-build-manifest.json), computes the
 * GZIPPED first-load JS per route, and compares against the committed budgets
 * in scripts/bundle-budget.json.
 *
 *   node scripts/bundle-budget.mjs            # check (exit 1 on any breach)
 *   node scripts/bundle-budget.mjs --write    # (re)write budgets = current +10%
 *
 * The ratchet rule: budgets are only lowered by hand or re-based consciously
 * with --write in a reviewed commit — a silent size regression fails CI.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = join(root, '.next', 'app-build-manifest.json');
const budgetPath = join(root, 'scripts', 'bundle-budget.json');

if (!existsSync(manifestPath)) {
  console.error('bundle-budget: no production build found (.next missing) — run `npm run build` first');
  process.exit(2);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const gzCache = new Map();
const gzKB = (asset) => {
  if (!gzCache.has(asset)) {
    const p = join(root, '.next', asset);
    gzCache.set(asset, existsSync(p) ? gzipSync(readFileSync(p)).length / 1024 : 0);
  }
  return gzCache.get(asset);
};

const routes = {};
for (const [page, assets] of Object.entries(manifest.pages)) {
  const js = [...new Set(assets.filter((a) => a.endsWith('.js')))];
  routes[page] = Math.round(js.reduce((s, a) => s + gzKB(a), 0) * 10) / 10;
}

if (process.argv.includes('--write')) {
  const budgets = Object.fromEntries(
    Object.entries(routes).map(([p, kb]) => [p, Math.ceil(kb * 1.1)]),
  );
  writeFileSync(budgetPath, JSON.stringify(budgets, null, 2) + '\n');
  console.log(`bundle-budget: wrote budgets for ${Object.keys(budgets).length} routes (current +10%)`);
  const worst = Object.entries(routes).sort((a, b) => b[1] - a[1]).slice(0, 5);
  for (const [p, kb] of worst) console.log(`  heaviest: ${p}  ${kb} kB gz`);
  process.exit(0);
}

if (!existsSync(budgetPath)) {
  console.error('bundle-budget: scripts/bundle-budget.json missing — run with --write once');
  process.exit(2);
}
const budgets = JSON.parse(readFileSync(budgetPath, 'utf8'));
let fail = false;
for (const [page, kb] of Object.entries(routes)) {
  const cap = budgets[page];
  if (cap === undefined) {
    console.error(`FAIL  ${page}  ${kb} kB gz — NEW ROUTE with no budget (add it consciously via --write)`);
    fail = true;
  } else if (kb > cap) {
    console.error(`FAIL  ${page}  ${kb} kB gz > budget ${cap} kB`);
    fail = true;
  }
}
const total = Object.values(routes).reduce((a, b) => Math.max(a, b), 0);
console.log(`bundle-budget: ${Object.keys(routes).length} routes checked, heaviest ${total} kB gz — ${fail ? 'BREACH' : 'OK'}`);
process.exit(fail ? 1 : 0);
