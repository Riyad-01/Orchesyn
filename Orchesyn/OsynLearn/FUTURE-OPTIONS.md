# FUTURE-OPTIONS — the new-feature menu

> Companion to SYSTEM-DESIGN.md and MASTERPLAN-2.md. Shipped rows record completed
> work; remaining rows are decisions you can take with one sentence ("build option N").
> Ordered by expected impact-per-week against the gates (G-A revenue health,
> G-B retention, G-C centres). Anti-goals still stand: no ASR arms race, no
> multi-language, no paid ads before G-C.

| # | Option | What the learner gets | Gate it serves | Effort | Risk |
|---|--------|----------------------|----------------|--------|------|
| 1 | **Weekly Report Card** (auto-generated Sunday summary: trend verdict, retention %, streak, 1 focus for next week — shareable image via existing share/card.ts) — **SHIPPED** in /progress + /digest | A ritual + a brag artifact | G-B | 1–2 d | Low |
| 2 | **Leech Clinic** (words/mistakes with 3+ lapses get a different treatment: forced use inside a speaking rep, not more flashcards) — **SHIPPED** in Smart Study | Escape from flashcard hell; SRS v2 already counts leeches | G-B | 2 d | Low |
| 3 | ~~**Exam-day Simulator**~~ — **SHIPPED**: /exam, daily seeded paper, strict examiner clock (no pause/skip/retry), verifiable printable certificate (lib/exam/*) | Confidence + a premium-feeling milestone; upsell moment | G-A | ✅ | — |
| 4 | **Teacher weekly digest** (fold ledger into a copy-pasteable summary per class — no email infra needed) — **PILOT SHIPPED** in /centre; multi-device rollup still awaits Supabase | Teachers see value weekly → centre renewals | G-C | 1 d | Low |
| 5 | ~~**Offline practice pack**~~ — **SHIPPED**: OfflineBanner (honest limits named), SW v12 precaches all 60+ routes incl. /exam + /sound-lab | BD connectivity reality; zero-data practice | G-B | ✅ | — |
| 6 | **Voice-note diary** (30s daily free-talk, auto-kept locally, monthly "hear yourself in week 1" playback) | The single most convincing progress proof that exists | G-B | 3 d | Med (storage caps) | — **SHIPPED**
| 7 | **Duel mode** (two learners, same prompt, same rubric, local pass-the-phone or share-code compare) | Social pressure without a backend | G-B | 4–5 d | Med | — **SHIPPED**
| 8 | **Band-7 phrase packs as config-as-data** (topic-wise upgrade phrases shipped in runtime.json-style packs; a new pack = asset deploy) — **SHIPPED** (`public/config/phrases.json`) | Fresh content weekly without releases | G-A | 2 d + content | Low |
| 9 | **Centre dashboard v2** (seat usage, class trend lines from ledger folds, CSV export) — **PILOT SHIPPED** as local/manual OP1 pulse; live multi-device sync still needs Supabase creds | The thing centres actually pay for | G-C | 4 d | Med (needs Supabase creds for multi-device) |
| 10 | ~~**Pronunciation minimal-pair lab**~~ — **FULLY SHIPPED**: Sound clinic deck (28 tips) + interactive /sound-lab (HVPT identification drills, 11 families / 35 pairs, per-pair mastery, production check) (on-device A/B listening drills for the BD-specific confusions: /p~f/, /s~ʃ/, /v~bh/) | The most-requested BD-specific feature; fully on-device | G-B | 3–4 d | Med (content quality) |

## Already shipped this round (for the record)
- Sound Lab (#10 interactive layer): HVPT-method ear training — 11 confusion families, 35 minimal pairs with carrier sentences, 6-round identification drills (varied voice/rate/carrier), immediate feedback + articulatory cues, per-pair mastery (10 attempts / 80%) stored on-device, optional production check, wired from the deck and from pronunciation-weak reports
- Offline practice pack (#5): sticky offline banner naming what still works and what waits for reconnection; SW bumped to v12 with /exam and /sound-lab precached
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


## Round log — voice diary (#6)
- `/diary`: daily prompt (deterministic per UTC day, 16-prompt bank), 30s voice-only recorder, on-device IndexedDB storage (`osyn-diary`), one note per day.
- Then vs Now: unlocks at 14-day gap between first and latest note; pace trend (early vs late avg wpm) only with ≥6 measurable notes over ≥14 days — honesty gates, no fake progress.
- Prune policy: cap 90 notes, newest 30 + first-ever + first-of-each-month protected.
- Privacy: recordings never leave the device, excluded from U8 export, per-entry delete with confirm.
- SW v13 precaches /diary; practise hub card added; 10 new unit tests + 7-check VD journey block (47/47).


## Round log — duel mode (#7)
- `/duel`: serverless friend challenge. Code `OD1.<base64url>.<fnv1a>` carries {topicId, band×10, name, day} — checksummed, strictly validated, junk → null.
- Challenger: pick topic (3 difficulty suggestions + surprise) → SessionFlow (new `stayOnSaved` flag keeps the arena) → share code / `?c=` deep link via navigator.share.
- Responder: decode → same topic, same engine → verdict. Draws under 0.5 band declared "too close to call" (mic/room noise honesty). Rematch code auto-generated.
- Privacy: code carries name+band only — no audio, no account, no server.
- SW v14 precaches /duel; practise hub card; 10 unit tests + 6-check DU journey (53/53).

## New master option list (next rounds)
- **#9 centre dashboard v2** — PILOT SHIPPED as a privacy-first manual pulse; only production multi-device sync remains blocked on Supabase creds.
- **#11 Shadowing studio** — model answer read by TTS, learner shadows it, overlap/pace alignment score. Builds on sample answers already in topics.ts. — **SHIPPED**
- **#12 Pronunciation passport** — **SHIPPED**: /passport fuses Sound Lab perception stats with report pronunciationFlags; stamp per mastered family; honest focus picker (production evidence > weakest trained > untouched > all-stamped).
- **#13 Listening lab** — dictation + gap-fill generated from existing model answers via speechSynthesis; receptive skill with zero new content cost. — **SHIPPED**
- **#14 Weekly digest export** — one-tap PDF/image of the week: band trend, streaks, duels won, diary pace delta. Share-card pipeline already exists. — **SHIPPED**
- **#15 Cue-card roulette** — IELTS Part 2 rapid-fire mode with 60s prep ritual and "banked" cue cards; reuses exam simulator timing core. — **SHIPPED**

## Round log — pronunciation passport (#12)
- `/passport`: contrast map of all 11 families — perception accuracy bars (Sound Lab state), production evidence chips (words flagged in last 15 reports), mastery stamps (same ≥10/≥80% gate as Sound Lab, never gifted).
- Focus picker priority: real-speech-flagged family > weakest trained (≥4 attempts, no one-tap condemnation) > untouched (admits "not a diagnosis" when zero data) > all-stamped celebration.
- Personal hit list: deduped flagged words, worst-first, unmapped words stay visible (evidence never silently dropped).
- Wired: practise hub card, Sound Lab back-link (closed loop), SW v15 precaches /passport.
- 8 unit tests + 5-check PP journey block (58/58 total).

## Round log — shadowing studio (#11)
- `/shadow`: Kadota echo method over the band-7 sampleAnswers every topic already ships (zero new content cost, unit-verified for all topics).
- Flow: listen (TTS 0.95 rate, gated — can't shadow what you haven't heard) → echo into the mic → verbatim coverage score with the dropped words named → next sentence → run summary.
- Honesty: insertions/fillers never hurt (coverage over target only, multiset); no-transcript rounds are "a hardware miss, not a language one" (null, excluded from average); best scores only rise; junk state parses to empty.
- Blind mode: hide-text toggle for pure ear training. No-TTS and no-mic browsers get honest blocks.
- Key 'osyn:shadow' {version:1, passages:{[topicId]:{best,runs}}}; SW v16 precaches /shadow; practise hub card.
- 14 unit tests + 5-check SH journey (63/63 total).

## Round log — listening lab (#13)
- `/listen`: two modes over the band-7 sampleAnswers (zero new content; pool unit-verified >100 listenable sentences, 6–22 words each).
- Dictation: type what you hear, scored by real word-level WER — missing AND invented words both cost; feedback names misses and "heard that wasn't there".
- Gap-fill: 3 deterministic content-word blanks (same sentence+seed = same gaps, retry ≠ reshuffle); forgiving on case/punct/apostrophes, strict on the word.
- Check gated behind actually playing the audio; replays unlimited but counted and shown.
- Key 'osyn:listen' {version:1, modes:{dictation|gaps:{runs,best}}}; best only rises; junk parses to empty. No mic required.
- SW v17 precaches /listen; practise hub card; 11 unit tests + 5-check LL journey (68/68 total).

## Round log — weekly digest (#14)
- `/digest`: rolling-7-day review — sessions, active days, minutes, avg band, plus listening/shadowing lifetime bests. Rendered into the existing renderShareCard 1080×1350 pipeline (share via navigator.share, else download).
- Trend honesty: band delta needs ≥3 sessions in BOTH weeks, else "not enough data to call a trend"; empty week → "quiet week" headline and the card refuses to render; down weeks framed as normal ("bands wobble; habits win").
- Headline branches strictly earned by data (delta ≥0.5 > 6/7 days > 60+ min > avg band > session count).
- Wired: /progress header link; SW v18 precaches /digest.
- 9 unit tests + 5-check WD journey (73/73 total).

## Round log — cue-card roulette (#15)
- `/roulette`: 20-card Part 2 wheel (6 mock-bank cards + 14 new in src/lib/roulette/cards.ts, all QC-tested: 4 bullets, 60s prep / 120s speak).
- Spin prefers un-banked cards (seeded lcg with warm-up); once all banked, whole wheel returns for band-chasing.
- One burn/day ("the real exam has zero") — tracked per calendar day, honest refusal copy when spent.
- Long turn runs through SessionFlow (mode ielts-part2, stayOnSaved) → band banked; bands only rise; board lists best per card; coverage badge done/total + avg.
- Key 'osyn:roulette' {version:1, done:{id:{band,at}}, burn:{day,used}, spins}; junk parses empty.
- SW v19 precaches /roulette; practise hub card; 7 unit tests + 5-check RL journey (78/78 total).

**Master list status: #1, #2, #3, #5–#8, #10–#15 are shipped; #4/#9 have local pilot editions. Remaining: production multi-device teacher/centre sync (#4/#9), Supabase-gated.**


## Round log — centre pulse pilot (#4/#9)
- `/progress` → opt-in **Share a class pulse** reads only the local ledger fold and emits `OP1.<base64url>.<fnv1a36>`: the current + prior 3 UTC weeks, practice minutes, rep counts, active days, aggregate band, random device pseudonym, and last-active UTC day. No name, transcript, topic, report ID, or exact session timestamp.
- Consent is required each time. The learner is told this is readable (not encrypted), self-reported (not authenticated), and not uploaded automatically; history before ledger rollout may be absent.
- `/centre` imports/pseudonym-deduplicates pulse codes on that browser, tracks active shared seats against an editable target, plots 4-week minutes/learner, suppresses class band averages below n=3, copies the last-complete-week digest, and exports aggregate-only CSV (no IDs/content).
- Explicit scope: this is a local/manual pilot bridge, **not** a cloud roster. Data stays on the importing browser; Supabase credentials + real auth are still required for production multi-device sync. Never use these self-reported figures for billing or formal decisions.
- SW v20 precaches `/centre`; 9 pure-core tests + 5 CP journey checks (83/83 total).
