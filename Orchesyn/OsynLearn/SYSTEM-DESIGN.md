# SYSTEM DESIGN — Ultra-Slim, Ultra-Optimised, Future-Proof
### OsynLearn · companion to MASTERPLAN.md (strategy) and MASTERPLAN-2.md (growth)

> **The thesis:** "advanced" is not more technology — it is fewer moving parts held to
> stricter contracts. Slim IS the advanced architecture for a BD-first PWA on cheap
> Android over mobile data. Every upgrade below must pass three filters:
> (1) does it serve a masterplan gate? (2) does it remove or constrain a moving part?
> (3) can it be verified by a script? Anything that fails a filter is listed in §6.

---

## 1. Scorecard — what the system already does right (verified in code)

| Capability | Where | Status |
|---|---|---|
| Offline write queue, idempotent, never drops silently | `lib/sync` (SyncQueue) | ✅ built + tested |
| Repository pattern over storage | `lib/store/repository.ts` | ✅ built |
| DB adapter ready for Supabase (RLS, learner-owned creds) | `lib/db/supabase.ts`, `schema.sql` | ✅ built, awaiting creds (J4) |
| SW: precache shell + stale-while-revalidate statics | `public/sw.js` (v9) | ✅ built |
| Entitlements only via verified events, idempotent | `lib/billing/webhook.ts` + SSLCommerz validator | ✅ built + attacked in tests |
| Provider-agnostic AI (OpenAI-compatible adapter) | `lib/ai` | ✅ built |
| 9 runtime deps, zero heavy state library | package.json | ✅ keep it that way |
| Verification as a single command (tsc+unit+journeys) | `scripts/verify.sh` | ✅ built |

The architecture is NOT the bottleneck. The gaps are **enforcement, client data
discipline, AI unit-economics, and observability** — fixed below in order of leverage.

---

## 2. The seven upgrades (each slim, each gated, each verifiable)

### U1 — Performance budget as a failing test  *(✅ SHIPPED e6bde29 — 59 routes ratcheted, heaviest 221 kB gz)*
First-load JS and asset weight become a **ratchet**: `scripts/bundle-budget.mjs`
reads the production build, gzips every route's JS, and FAILS verify.sh if any
route exceeds its recorded budget. Budgets only ever go down by hand, never up
silently. This is the cheapest "advanced" practice that exists: regressions are
caught by CI, not by a learner in Sylhet on 3G.
- Serves: M2 (offline/low-end moat), G-B retention.
- Budget file: `scripts/bundle-budget.json` (route → gzip kB ceiling).

### U2 — Versioned client schema + migration registry  *(✅ SHIPPED 59a45ca — osyn:schema=1, sarah→mira is migration 1)*
Today localStorage keys evolve ad-hoc (the sarah→mira rename needed a hand-written
migration). Formalise: one `osyn:schema` integer + a migrations array
(`lib/store/migrations.ts`), each migration pure, tested, run-once on boot.
Every future rename/restructure is a 5-line entry instead of scattered special
cases. This is the same discipline databases use, applied to the device.
- Serves: future-proofing every feature; zero data loss on upgrades — ever.

### U3 — Append-only practice ledger (event-sourced learner data)  *(✅ SHIPPED e800663; b103299 adds PARITY MODE — boot-time fold-vs-legacy comparison on /admin; promotion stays manual)*
Store every completed practice/assessment as an immutable event in IndexedDB
(`{type, at, payload, key}`), derive everything else (streaks, band history,
weekly digest) by folding the log. LocalStorage keeps only small prefs.
Why it's the advanced choice that is ALSO slim:
- sync = ship events through the existing SyncQueue to Supabase (append-only
  tables are the easiest possible RLS schema — the adapter is already there);
- multi-device later = replay, no merge conflicts by construction;
- the teacher digest (Masterplan-2 Move 1) is a fold over the same log — no new storage;
- storage cost ~1 KB/event; a heavy year of practice is still < 2 MB.

### U4 — AI cost-control layer  *(✅ COMPLETE b103299 — meter + ENFORCEMENT: typed allowance-exhausted refusal before any network; allowance from entitlements cache else config-as-data)*
G-A requires AI cost ≤ 35% of revenue; that must be an engineering artifact, not a hope:
- **content-hash response cache** (IndexedDB): identical drill prompt + same answer
  text → cached assessment, zero tokens;
- **token meter per learner per month** in the ledger (U3 event type `ai.usage`);
  the managed-AI allowance in plans.ts becomes enforced arithmetic, and the
  scoreboard reads real numbers;
- **degrade gracefully**: allowance exhausted → local heuristic scoring
  (lib/scoring already exists) with an honest "AI quota used" label — never a paywall mid-session.

### U5 — Contract tests on the storage boundary  *(🟡 HARNESS SHIPPED b103299 — contract runs vs LocalRepository; Supabase block self-activates when OSYN_SUPABASE_URL/ANON_KEY exist)*
One test suite that runs against BOTH the jsonstore stand-in and (when creds exist)
a real Supabase project: same operations, same assertions. The day J4 unblocks,
the swap is proven by tests, not bravado. ~150 lines, zero new deps.

### U6 — Observability-lite  *(✅ SHIPPED e800663 — vitals/errors rings + /admin scoreboard vs gates G-A/G-B)*
No vendor SDK. One `navigator.sendBeacon` endpoint collecting: web-vitals
(LCP/INP/CLS), JS errors (deduped, ring buffer), and the funnel events
analytics already tracks. Lands in jsonstore (→ Supabase later), rendered as a
one-page weekly scoreboard — the EXACT numbers gates G-A/G-B ask for.
Privacy: no PII, no third party, aligns with the honesty moat (M5).

### U8 — Data portability  *(✅ SHIPPED with v2 — local-first demands it)*
One readable JSON envelope (`exportSnapshot`/`importSnapshot`, settings → Backup & restore).
Learner keys only — diagnostics excluded; foreign/tampered/oversized files rejected whole.
A lost phone stops being churn: export weekly, restore anywhere.

### U9 — Storage quota guard  *(✅ SHIPPED with v2)*
localStorage fails loudest exactly when the learner finishes a session. The guard
(`quotaReport`/`guardQuota`, boot-wired) prunes DIAGNOSTICS FIRST (vitals ring →
analytics → error groups → ledger fallback → ai-usage) at 80% of the 5MB floor.
Learner data is never on the sacrifice list.

### U7 — Config-as-data  *(✅ SHIPPED 4a37f27 — public/config/runtime.json; proven price experiment $9→$7→$9 with zero rebuild)*
Pricing, feature flags, AI allowances move to one versioned JSON
(`public/config/runtime.json`, SWR-cached by the SW): a price experiment or a
feature toggle becomes a file edit + deploy of one static asset, not a code release.
plans.ts stays the typed schema + fallback. (Also how regional-pricing
experiments vs Stimuler get cheap.)

---

### Slimming record (companion to U1)
- Supabase SDK → dynamic import (59a45ca): −62.7 kB gz on every route.
- framer-motion → LazyMotion/m + async domMax (aca22b6): −27.4 kB gz on heaviest route.
- Heaviest route now 221 kB gz (was 316.2 at U1 baseline — −30%).

## 2b. Failure-mode table (v2 — what breaks, what happens instead)

| Failure | Designed behaviour | Owner |
|---|---|---|
| Managed AI unreachable | typed reason, work preserved, retry queue — never invented scores | managedClient |
| Monthly AI allowance gone | typed refusal BEFORE network; cache still serves; honest UI copy | U4 enforcement |
| localStorage near-full | diagnostics pruned first at 80%; learner data untouched | U9 guard |
| Storage write throws mid-import | all-or-nothing validation up front; rings re-cap on boot | U8 |
| React render crash | route boundary → U6 error group; root crash → inline-styled global boundary | global-error |
| Config JSON malformed | strict parser rejects whole; typed in-code fallback serves | U7 |
| Ledger write fails | fire-and-forget shadow append; a lost event shows up as parity divergence | U3 |
| SDK chunk fails to load | app runs local-only; supabase()/motion degrade gracefully | lazy-load pattern |
| Schema from the future | migration no-ops; U8 import refuses newer-version envelopes | U2/U8 |

## 2c. U3 promotion contract (codified)
`promotionVerdict(history)`: ready ⇔ last **5** parity reports are comparable AND
green on streak + minutes. One red resets the run. The /admin ledger panel shows
the verdict; a HUMAN flips `osyn:flag:ledger` — the code only makes "when" a fact.

## 3. Delivery architecture (unchanged, stated as doctrine)

- **One Next.js app, two build targets**: full (Node host — APIs, payments) and
  static export (surge/CDN — the PWA). Payments need the Node target; the static
  target must always build (enforced: shared types live in lib/, never under app/api — learned 2026-09).
- **PWA → TWA** is the only "native" story (Masterplan Phase 3). No React Native, ever.
- **Device is the primary database; the cloud is a backup and a classroom window.**
  That ordering is the architecture. It is why the app works in a village with
  patchy data, and it is the moat Stimuler's cloud-first design cannot follow cheaply.

## 4. Sequencing (mapped to masterplan gates)

| When | Ship |
|---|---|
| Now | U1 (done with this commit) |
| Pilot week 1–2 | U4, U6, U2 |
| Pilot week 2–4 | U3 (behind a flag, migrate on boot) |
| At Supabase creds (J4) | U5, then U3 sync-on |
| Before soft launch (G-B) | U7 |

## 5. Numbers (ratchet baselines — updated by scripts, never by hand upward)

See `scripts/bundle-budget.json` for current route budgets (generated from the
real build the day this doc landed). Workspace/system weight disciplines live in
WORKFLOW.md ("budget hygiene").

## 6. Anti-architecture (rejected on purpose — revisit only with data)

- ❌ Microservices / separate backend repo — one person, one app, one deploy.
- ❌ GraphQL, tRPC, Redux/Zustand, heavy UI kits — 9 deps is a feature.
- ❌ Server-side rendering of learner data — the device owns it; SSR adds hosts and leaks nothing useful.
- ❌ Kubernetes/Docker orchestration of anything.
- ❌ Our own ASR/phoneme engine (masterplan anti-goal; Stimuler's arms race, not ours).
- ❌ Realtime collaboration infra — teacher digest is async by design.
- ❌ A second language/runtime on the critical path.

*Owner: Riyad · Enforcement: scripts/verify.sh (U1 included) · Change control: edits here require a matching masterplan edit if a gate moves.*
