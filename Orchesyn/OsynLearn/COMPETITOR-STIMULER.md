# Deep dive: Stimuler (stimuler.tech) — our primary competitor

*Observed 2026-11-16. Sources: their homepage (first-party), independent reviews,
and their own blog (marketing — treated with caution and marked as such).*

## 1. Who they are

- **Positioning:** "Speak English confidently in moments that matter" — AI speaking
  coach, English-only, exam + interview + workplace focus.
- **Scale claims (homepage):** "20M+ learners", ★4.9 on Google Play. Independent
  reviews cite 13M+ downloads / 8.5M users — numbers vary by source, all large.
- **Team:** IIT founders, a World Public Speaking Champion, IELTS 8.5 scorers (review-site claim).
- **Markets they showcase:** India, Indonesia, Philippines, Vietnam, Brazil, Mexico.
  **Bangladesh is absent from their showcased markets — that's our opening.**
- **Price:** ~$9.99/mo, ~$59.99/yr; India ₹400–600/mo; FAQ says subscriptions are
  "priced for your country". Cheap, and regionally priced — do NOT assume we undercut them.

## 2. What the product does (first-party homepage)

Their loop is **identical in shape to ours**: 01 Practice (talk to AI tutor) →
02 Feedback (what to fix, improved sentence, tense/preposition explanations) →
03 Improve (say it again, pronunciation re-check). Scores: Fluency / Grammar /
Vocabulary / Pronunciation (IELTS-style 0.5 bands shown in their demo).

Feature set (homepage + reviews): AI coach conversations · impromptu speaking
(1–2 min random topics) · full IELTS speaking mocks with instant band estimate ·
**live video mock with AI interviewer** (we have nothing like it) · writing Task 1/2
evaluation · day-wise personalised roadmap · filler/pace/clarity tracking ·
streaks & games · interview scenarios.

## 3. Their real moats (respect these)

1. **Proprietary ASR + assessment models** trained on non-native speech from
   "180+ countries" (their FAQ). We ride Web Speech API + Whisper + heuristics —
   their accent handling is likely genuinely better.
2. **Published efficacy research** — three third-party journal studies on their
   homepage (Ecuador 2026: class score 53→76; Indonesia 2025: +15.1 vs +3.9 control;
   Indonesia 2026: 90.4 vs 71.6). Real studies with real DOIs. We have zero —
   and our honesty policy means we can't fake it; we must EARN it (pilot → partner
   with a BD university/college for a small study).
3. **Scale + ratings flywheel:** 4.9★ with millions of reviews drives organic installs.
4. **Regional pricing** incl. ₹-level price points; Google Play in BD accepts bKash,
   so "they can't take mobile-money" is NOT fully true for them — only partially
   (web users and Play-less phones remain ours).
5. **Capital + brand.**

## 4. Their observable gaps (verified, not wishful)

| Gap | Evidence | Our exploit |
|---|---|---|
| No Bangladesh focus | BD absent from testimonials/markets | Bangla UI, bn-interference drills, BD exam-centre content, Sylhet/Dhaka centre partnerships |
| No teacher / coaching-centre product | No B2B page, no teacher workspace anywhere | Our teacher workspace + centre bundles — whole-channel play they'd need quarters to copy |
| No human-in-the-loop | AI-only by design | "A qualified teacher reviewed this" badge — trust layer AI can't fake |
| App-store-first | Homepage CTA = Play Store download | Our PWA: zero-install, shared/desktop devices, ~2 MB vs ~100 MB+ |
| No offline mode found | No offline claims anywhere on site | Our 38-route offline PWA — BD data reality |
| Generic L1 handling | One product for 180 countries | Depth beats breadth for ONE corridor: Bangla→English |
| Their blog "comparisons" are self-published marketing | stimuler.tech/blog/*-vs-* pages | We never do fake comparisons — honesty as positioning |

## 5. 🚨 URGENT internal finding — we collide with their brand

**Our coach is named "Sarah". THEIR coach is named "Sarah"** (homepage: "Hi, I'm
Sarah. Let's warm up."). Our product also mirrors their loop and vocabulary
("impromptu", "day-wise roadmap"). Against our *primary competitor* this is a
clone signal at best and a legal/brand liability at worst.

**Required actions (before any marketing push):**
1. **Rename our female coach.** Candidates: *Mira*, *Tania*, *Nadia* (BD-relatable,
   TTS-friendly). Daniel is already ours and safe.
2. Keep generic terms (roadmap, mock, impromptu is a common word) but stop echoing
   their exact phrasing in marketing copy.
3. Internal folder/key prefixes (`stimuler/`, `stim:`) never ship to users; harmless
   but rename the dev folder at the next convenient moment for hygiene.

## 6. Head-to-head verdict (honest)

| Dimension | Winner today | Can we flip it? |
|---|---|---|
| ASR/accent accuracy | **Stimuler** | Partially (Whisper + bn-tuned prompts); don't fight head-on |
| Feature breadth (video mock, writing eval) | **Stimuler** | Selectively — build video-style mock only if pilot demands |
| Efficacy evidence | **Stimuler** | Yes, long-term: BD institutional study after pilot |
| Price | **Tie/Stimuler** (regional pricing) | Flip via free-tier generosity + teacher-bundled value, not a price war |
| Bangladesh depth | **Us** | Extend lead: content, language, exam-centre logistics |
| Teacher/centre channel | **Us** (only player) | Extend: centre dashboard, seats, revenue share |
| Trust (human review, privacy, honesty) | **Us** | Extend: methodology page, visible review badges |
| Distribution | **Stimuler** (20M installs) | Never head-on: win through centres + web + referral |

**Strategic conclusion:** against ELSA/Speak we win on price & focus; against
Stimuler we CANNOT win on price, features, or AI quality in the near term. We win
on **Bangladesh depth + the teacher channel + trust** — the three things their
global-scale playbook structurally ignores. MASTERPLAN Phases 0–2 already point
there; this analysis raises the priority of centre partnerships (Phase 2) and
adds the Sarah rename as a P1 pre-marketing task.
