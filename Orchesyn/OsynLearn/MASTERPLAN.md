# OsynLearn Master Plan — how we beat the competition

**Thesis: we don't out-build ELSA, Speak, Loora or Praktika globally. We make them
irrelevant for one audience — Bangla-speaking IELTS candidates — by winning on five
structural moats they cannot copy without rebuilding their companies.**

---

## 1. The battlefield (verified 2026 data)

| Competitor | Price | Free tier | Platform | Weakness we exploit |
|---|---|---|---|---|
| Speak | $17.99/mo · $83.99/yr | 7-day trial, card required | iOS/Android only | Price = ৳2,200+/mo; needs intl. card; no web/desktop |
| ELSA Speak | ~$99.99/yr Premium | 2 lessons/day + 3 AI total | iOS/Android only | Pronunciation-first, A2–B2 band; IELTS behind top tier |
| Praktika | $9.99/mo (3-mo min) | 3 avatars, limited | iOS/Android only | Rigid paths; min 3-month commitment; generic content |
| Loora | $14.99–19.99/mo | one free lesson | iOS/Android only | Open chat only; no exam structure; premium price |
| **Stimuler** ⚠️ PRIMARY | ~$9.99/mo, regional pricing (₹400–600 India) | free daily practice | Android/iOS-first | See COMPETITOR-STIMULER.md — closest rival: same loop, IELTS-first, 20M learners. We win ONLY on BD depth + teacher channel + trust |

Common structural weaknesses — ALL of them:
1. **Payment wall:** priced in USD via app stores → needs an international card. Bangladesh runs on bKash/Nagad. Most of our audience *cannot pay them even if they want to*.
2. **App-store only:** 100–300 MB installs on storage-starved budget Androids; useless on shared/desktop devices; no web.
3. **Generic learner model:** none has Bangla-interference content, Bangla UI, or IELTS-first design.
4. **AI-only:** no teacher workflow, no coaching-centre channel — yet BD IELTS prep *runs* on coaching centres.
5. **Always-online:** no offline mode; BD data costs and coverage punish that.

> **⚠️ Primary-competitor note:** Stimuler (stimuler.tech) matches our product shape at 20M-learner scale with proprietary accent ASR, published efficacy studies and regional pricing. Full analysis + required actions (incl. renaming our coach "Sarah" — name collision with THEIR coach): `COMPETITOR-STIMULER.md`.

## 2. Our five moats (already built — now deepen them)

| Moat | Status | Deepen by |
|---|---|---|
| **M1. Pays in taka** | sandbox billing shipped | bKash/Nagad via SSLCommerz — Phase 0, the single highest-leverage task |
| **M2. Web-first PWA, offline** | shipped (SW v8, 38 routes offline) | installable TWA on Play Store later for discoverability |
| **M3. Bangla-native** | Bangla UI + bn-speaker tips shipped | grow "You Better Know" mistake bank; Bangla explanations in feedback |
| **M4. Teacher/coaching-centre channel** | teacher workspace + partner page shipped | pilot with 2–3 Sylhet/Dhaka centres; centre dashboard polish |
| **M5. Honest + private** | on-device analytics, no fake claims | publish methodology page; make honesty the brand |

## 3. Implementation phases (each gated — no gate, no next phase)

### Phase 0 — "Close the money loop" (weeks 1–4)
*Goal: a learner in Sylhet can pay ৳1,150 with bKash and a teacher reviews their mock.*
- [ ] SSLCommerz sandbox → production merchant onboarding (bKash/Nagad/cards/rocket in one gateway)
- [ ] Map existing webhook abstraction to SSLCommerz IPN (validation API, not client redirects — our round-7 rule: client success proves nothing)
- [ ] Run the 30–50 learner pilot per PILOT.md (hypotheses H1–H7 already locked)
- [ ] Launch referral credits (manual, as /refer promises — automate only if volume demands)
- **Gate G-A:** ≥10 real paid conversions, webhook-verified; AI cost ≤35% of revenue/active learner; zero payment-state bugs.

### Phase 1 — "Make the product visibly better for OUR niche" (weeks 3–8, overlaps)
*Goal: a candidate preparing for IELTS in Bangladesh finds us obviously better than ELSA/Speak for their exact job.*
- [ ] **Daniel real-time conversation mode:** streaming replies in coach chat (we have personas + TTS; add streaming UI) — close the "live tutor" gap with Loora/Speak
- [ ] **Band-focused feedback upgrades:** per-criterion "what moves you 6.0→6.5" advice blocks (rubric-based, honest, no score promises)
- [ ] **Bangla-interference pronunciation drills:** the 12 highest-impact bn→en contrasts (p/f, v/w, s/sh, dental t/d…) as minimal-pair drills — targeted, not phoneme-everything like ELSA
- [ ] **Exam-date countdown plans:** roadmap keyed to the learner's actual IELTS date
- [ ] Grow You Better Know to 60+ tips; add Bangla translations of tip bodies
- **Gate G-B:** week-1 retention ≥40% (H3), corrected-retry ≥0.5/lesson (H2) in pilot cohort.

### Phase 2 — "Own the channel" (weeks 6–12)
*Goal: coaching centres sell us; organic search finds us.*
- [ ] Coaching-centre bundle: centre-branded cohorts, teacher seats, class progress export (workspace exists — package + price it: per-seat ৳ rate)
- [ ] 20 indexable Bangla/English SEO pages: "IELTS speaking band 7 in Bangladesh", common-mistake guides reusing You Better Know content (truthful, educational — no outcome claims)
- [ ] Referral v2 (automated credit) if manual volume >20/week
- [ ] Student-visible teacher review ("a human checked this") as premium differentiator — no competitor has it
- **Gate G-C:** ≥3 centres running ≥15 learners each; CAC ≈ ৳0 (channel + organic only).

### Phase 3 — "Defensible scale" (months 4–6, only after G-A+B+C)
- [ ] TWA wrapper → Play Store listing (PWA inside; ~2 MB install vs their 200 MB)
- [ ] Adjacent segment test: Bangla-speaking TOEFL candidates (product already supports it — validate with 10–15 users first)
- [ ] Then, and only then: other L1 markets (same playbook, new interference content)

## 4. What we deliberately DO NOT do
- ❌ Compete with ELSA on universal phoneme ASR — their decade head start; we win with 12 targeted bn-contrasts instead
- ❌ 14 languages like Praktika — depth in one corridor beats breadth
- ❌ Paid ads before Gate G-C — channel + organic or nothing
- ❌ Invented testimonials, band-score guarantees, PMF claims — honesty is moat M5
- ❌ Native iOS/Android rebuilds — PWA + TWA covers 95% at 5% of the cost

## 5. Scoreboard (same metrics as PILOT.md — one source of truth)
Weekly: activation (H1), corrected retries (H2), W1/W4 retention (H3/H4), paid conversions (H5), AI cost % (H6), teacher SLA (H7), + NEW: payment success rate ≥97%, centre count, organic sessions.

## 6. Risks & counters
| Risk | Counter |
|---|---|
| Competitor adds bKash | Store policies push them to IAP; our web channel + centre relationships still hold; speed matters — ship Phase 0 now |
| LLM cost spikes | measured-cost budgets already enforced server-side; degrade to on-device engine gracefully |
| Centres see us as threat | position as their tool (teacher seats revenue-share), never direct-to-student against them |
| Pilot misses gates | PILOT.md decision rules: fix or stop — plan explicitly allows halting |
