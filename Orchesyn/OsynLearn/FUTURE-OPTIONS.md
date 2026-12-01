# FUTURE-OPTIONS — the new-feature menu

> Companion to SYSTEM-DESIGN.md and MASTERPLAN-2.md. Nothing here is started;
> each row is a decision you can take with one sentence ("build option N").
> Ordered by expected impact-per-week against the gates (G-A revenue health,
> G-B retention, G-C centres). Anti-goals still stand: no ASR arms race, no
> multi-language, no paid ads before G-C.

| # | Option | What the learner gets | Gate it serves | Effort | Risk |
|---|--------|----------------------|----------------|--------|------|
| 1 | **Weekly Report Card** (auto-generated Sunday summary: trend verdict, retention %, streak, 1 focus for next week — shareable image via existing share/card.ts) | A ritual + a brag artifact; the #1 retention loop we don't have | G-B | 1–2 d | Low |
| 2 | **Leech Clinic** (words/mistakes with 3+ lapses get a different treatment: forced use inside a speaking rep, not more flashcards) | Escape from flashcard hell; SRS v2 already counts leeches | G-B | 2 d | Low |
| 3 | ~~**Exam-day Simulator**~~ — **SHIPPED**: /exam, daily seeded paper, strict examiner clock (no pause/skip/retry), verifiable printable certificate (lib/exam/*) | Confidence + a premium-feeling milestone; upsell moment | G-A | ✅ | — |
| 4 | **Teacher weekly digest email** (fold ledger teacher digest into a copy-pasteable summary per class — no email infra needed, clipboard first) | Teachers see value weekly → centre renewals | G-C | 1 d | Low |
| 5 | **Offline practice pack** (pre-cache 10 prompts + vocab deck via SW; banner when offline: "you can still practise") | BD connectivity reality; zero-data practice | G-B | 2–3 d | Med (SW cache size) |
| 6 | **Voice-note diary** (30s daily free-talk, auto-kept locally, monthly "hear yourself in week 1" playback) | The single most convincing progress proof that exists | G-B | 3 d | Med (storage caps) |
| 7 | **Duel mode** (two learners, same prompt, same rubric, local pass-the-phone or share-code compare) | Social pressure without a backend | G-B | 4–5 d | Med |
| 8 | **Band-7 phrase packs as config-as-data** (topic-wise upgrade phrases shipped in runtime.json-style packs; a new pack = asset deploy) | Fresh content weekly without releases | G-A | 2 d + content | Low |
| 9 | **Centre dashboard v2** (seat usage, class trend lines from ledger folds, CSV export) | The thing centres actually pay for | G-C | 4 d | Med (needs Supabase creds for multi-device) |
| 10 | **Pronunciation minimal-pair lab** — *content layer SHIPPED 2026-09 as the Sound clinic deck (28 BD-specific drills in /better-know); interactive A/B audio lab still open* (on-device A/B listening drills for the BD-specific confusions: /p~f/, /s~ʃ/, /v~bh/) | The most-requested BD-specific feature; fully on-device | G-B | 3–4 d | Med (content quality) |

## Already shipped this round (for the record)
- Research round (docs/RESEARCH-BANDUP.md): 103 new tips — Sound clinic (28 Bengali-speaker drills) + Band 6→7 (75 descriptor-grounded upgrades) — 4 new phrase packs (12 phrases), and the report's 'Fix one thing' card targeting the weakest criterion via bandUpFor(); QC-gated in band-up.test.ts
- Exam-day Simulator (#3): daily seeded paper (same paper for every learner that day), strict 9-minute examiner clock — auto-start recording, unskippable 60s prep, minimum speaking time before early finish — and an on-device printable certificate with a recomputable FNV-1a id (verifiable, tamper-evident) + honest non-official disclaimer
- SRS v2: per-word ease, partial lapses, deterministic fuzz, retrievability-ranked queue, retention % + leech count on /ielts/study
- Band trend engine with statistical honesty (min-N, R², "noisy" verdict) → home chip
- Flow-channel difficulty adapter (70–85% target) → home chip, plateau-aware
- Global error boundary + route boundaries wired into U6 error groups
- OS-level reduced-motion respected app-wide

## Decision protocol
Pick ≤2 options per week. Each must ship with: unit tests on the pure core,
a journey if it adds a route, bundle-budget check, and a browser proof.
