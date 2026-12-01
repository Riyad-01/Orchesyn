# Research round — Band-Up expansion (2026-09)

Deep-research pass behind the 100+ item content batch (deck categories
**Sound clinic** and **Band 6 → 7**, phrase packs `buying-time-v1`,
`part1-naturals-v1`, `concession-v1`, `speculating-v1`, and the report page's
**Fix one thing** card). QC-gated by `src/lib/data/band-up.test.ts`.

## Findings → what we shipped

### 1. Band 6 → 7 is consistency, not vocabulary
Published descriptor analysis agrees across sources: band 7 is the band 6
skills (speak at length, paraphrase, complex sentences) delivered
*consistently and without visible effort* — error-free sentence frequency is
the grammar line; hesitation type (content vs word-hunting) is the fluency
line; "less common/idiomatic items with style awareness" is the lexis line,
and a misused idiom scores worse than none.
→ Shipped: the whole `bandup` strategy block (`bu-consistency`,
`bu-hesitation-types`, `bu-idiom-caution`, `bu-error-audit`,
`bu-weakest-first`, …), collocation upgrades over rare-word lists, and
"rotate connectives" (band 6 descriptor literally flags connective overuse).

Sources:
- lingualive.ai/blog/ielts-speaking-band-6-to-7 (criterion-by-criterion 6 vs 7 table; annotated same-answer rewrite)
- oneielts.com/ielts/speaking/band-nine (descriptor ladder incl. pronunciation having no own wording at 7/5/3; discourse-marker ladder)
- bandladder.com/guides/ielts-speaking-6-to-7 ("the jump is mostly fluency and coherence, trained by recording yourself")
- sprechify.com/blog/ielts-speaking-band-6-to-7 (collocation over translation; although/whereas as band-7 levers)
- testsucceed.com (4 equally weighted criteria; band = mean → "fix the floor")

### 2. Bengali-speaker confusion map (the Sound clinic)
Documented, recurring interference patterns for Bangla speakers:
/v~b/ (very→bery), /w~v/, th→t/d (think→tink, this→dis), /ʃ~s/ (Sylheti
reversal), /z~dʒ/, /f~p/, vowel length (sheep/ship, full/fool), final
cluster simplification (asked→ask, months→mont — heard as grammar errors),
initial-cluster epenthesis (school→eschool), syllable-timed stress carried
into stress-timed English (flat tone, even syllables), spelling-based
pronunciation (silent letters), dropped plural /s/.
→ Shipped: 28 `pron` tips, each with an articulatory fix and a drill pair,
plus mirror/shadowing/minimal-pair-test method tips.

Sources:
- gabble.ai/blog/ielts-for-bangladeshi-students-common-mistakes (pronunciation + grammar interference tables; article omission, tense drift, 3rd-person -s, "discuss about"/"married with")
- mieenglishacademy.com (eschool epenthesis, flat tone, spelling-based pronunciation, accent ≠ clarity)
- flyielts.com (memorised answers detected; dropped final /s/ costs marks; translation lag)
- enhanceenglishbd.com (fluency over perfection; one-word Part 1 answers)

### 3. Exam-behaviour levers
Memorised scripts are detected and probed; answers need not be true; asking
to repeat is free; cue-card notes should be keywords; being stopped at 2:00
is positive; Part 3 tests language, not knowledge.
→ Shipped: strategy tips + the four new phrase packs (buying time, Part-1
casual register, concession, speculation) as config-as-data.

## Where it surfaces in the product
- `/better-know` — two new filter tabs appear automatically (the page is
  generic over `TIP_CATEGORIES`); deck grew 36 → 139; tip-of-the-day now
  rotates over the full set; every tip remains TTS-playable.
- `/report` — new **Fix one thing** card: weakest scored dimension →
  `bandUpFor(focus, seed(report.id))`, deterministic per report.
- `public/config/phrases.json` — 4 packs / 12 phrases added (8 packs / 24
  phrases total), strict all-or-nothing parser unchanged, SW-cached offline.

## Honesty notes
- No invented statistics anywhere in the content; descriptor claims are
  limited to what the public band descriptors actually say.
- "Examiner" claims (detection of memorised answers, repeat requests allowed)
  are publicly documented test rules, consistent with the existing `exam`
  category's policy.

## Addendum — Sound Lab method (2026-09, same round family)
HVPT (High Variability Phonetic Training): identification training on real
words with immediate feedback; variability in talkers/rate/context is what
makes learning generalise; perception training transfers to production and
retention is long-lasting. Meta-analytic effect g = 0.77, strongest for
consonant contrasts — which is exactly the Bengali confusion map.
Sources: benjamins.com/catalog/jslp.17038.tho (Thomson 2018 synthesis of 32
studies); Mahdi & Mohsen 2024 meta-analysis via researchgate.net/377330041.
→ Shipped as /sound-lab: 6-round identification drills per family with
alternating voices, rate jitter and word-vs-sentence carriers; feedback is
immediate; production follows perception; mastery = 10+ attempts at 80%.
