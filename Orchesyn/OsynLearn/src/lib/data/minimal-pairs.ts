/**
 * Minimal-pair drill bank for the Sound Lab.
 *
 * Built from the documented Bengali-speaker confusion families (see
 * docs/RESEARCH-BANDUP.md) using the HVPT recipe: identification training on
 * REAL WORDS inside varied carrier sentences, with immediate feedback —
 * the method meta-analyses rate most effective for consonant contrasts.
 * All words are common English; every sentence contains its target word.
 */

export interface PairFamily {
  id: string;
  label: string;
  contrast: string; // human-readable phoneme contrast
  blurb: string;
  /** id of the matching Sound-clinic tip in better-know */
  tipId: string;
}

export interface MinimalPair {
  id: string;
  family: string;
  /** the two contrasting words */
  a: string;
  b: string;
  /** carrier sentences — variability is part of the training method */
  sentA: string;
  sentB: string;
  /** one-line articulatory cue shown after a wrong answer */
  cue: string;
}

export const PAIR_FAMILIES: PairFamily[] = [
  { id: 'vb', label: 'v vs b', contrast: '/v/ – /b/', blurb: 'The classic: Bengali has no /v/, so "very" drifts to "bery".', tipId: 'pr-vb-van' },
  { id: 'wv', label: 'w vs v', contrast: '/w/ – /v/', blurb: 'Lips round for /w/, teeth touch lip for /v/ — no overlap.', tipId: 'pr-w-v' },
  { id: 'tht', label: 'th vs t', contrast: '/θ/ – /t/', blurb: 'Tongue between the teeth, or "three" becomes "tree".', tipId: 'pr-th-think' },
  { id: 'thd', label: 'th vs d', contrast: '/ð/ – /d/', blurb: 'The voiced th — "they" is not "day".', tipId: 'pr-th-this' },
  { id: 'shs', label: 'sh vs s', contrast: '/ʃ/ – /s/', blurb: 'Sylheti speakers often swap these two both ways.', tipId: 'pr-sh-s' },
  { id: 'zj', label: 'z vs j', contrast: '/z/ – /dʒ/', blurb: 'A buzzing /z/, not the "j" that Bengali substitutes.', tipId: 'pr-z-j' },
  { id: 'fp', label: 'f vs p', contrast: '/f/ – /p/', blurb: 'Air leaks for /f/; /p/ explodes. "Feel" is not "peel".', tipId: 'pr-p-f' },
  { id: 'ii', label: 'ee vs i', contrast: '/iː/ – /ɪ/', blurb: 'Vowel LENGTH changes the word: sheep/ship, leave/live.', tipId: 'pr-sheep-ship' },
  { id: 'uu', label: 'oo vs u', contrast: '/uː/ – /ʊ/', blurb: 'Same length trap lower down: fool/full, pool/pull.', tipId: 'pr-full-fool' },
  { id: 'ng', label: 'ng endings', contrast: '/ŋ/ – /n/', blurb: 'One nasal sound at the back — "sing" is not "sin".', tipId: 'pr-ng' },
  { id: 'cl', label: 'word endings', contrast: 'final clusters', blurb: 'Hear (and keep) the endings graders treat as grammar.', tipId: 'pr-ed-clusters' },
];

const P = (id: string, family: string, a: string, b: string, sentA: string, sentB: string, cue: string): MinimalPair =>
  ({ id, family, a, b, sentA, sentB, cue });

export const MINIMAL_PAIRS: MinimalPair[] = [
  /* v vs b */
  P('vb-van', 'vb', 'van', 'ban', 'They loaded the van this morning.', 'They lifted the ban this morning.', 'Top teeth on bottom lip for van; both lips close for ban.'),
  P('vb-vote', 'vb', 'vote', 'boat', 'Every vote matters here.', 'Every boat matters here.', 'Feel the buzz on your lip for vote.'),
  P('vb-very', 'vb', 'very', 'berry', 'That was a very sweet one.', 'That was a berry, sweet one.', 'If your lips touched, you said berry.'),
  P('vb-vest', 'vb', 'vest', 'best', 'She wore her vest today.', 'She wore her best today.', 'Vest starts with teeth on lip, never lips together.'),
  /* w vs v */
  P('wv-wine', 'wv', 'wine', 'vine', 'The wine grew on the hillside.', 'The vine grew on the hillside.', 'Round your lips like blowing a candle for wine.'),
  P('wv-west', 'wv', 'west', 'vest', 'He pointed to the west.', 'He pointed to the vest.', 'No teeth contact at all in west.'),
  P('wv-while', 'wv', 'while', 'vile', 'It stayed that way for a while.', 'It stayed that way — how vile.', 'While begins with rounded lips, vile with teeth on lip.'),
  /* th vs t */
  P('tht-three', 'tht', 'three', 'tree', 'I can see three from here.', 'I can see a tree from here.', 'Tongue tip between the teeth for three.'),
  P('tht-thank', 'tht', 'thank', 'tank', 'They sent a thank you.', 'They sent a tank, too.', 'Air flows over the tongue in thank; tank taps.'),
  P('tht-thin', 'tht', 'thin', 'tin', 'The thin one is cheaper.', 'The tin one is cheaper.', 'If the tongue tapped behind your teeth, it was tin.'),
  P('tht-thought', 'tht', 'thought', 'taught', 'She thought about it all week.', 'She taught about it all week.', 'Thought starts slow and airy, taught starts sharp.'),
  /* th vs d */
  P('thd-they', 'thd', 'they', 'day', 'They seem long this winter.', 'Days seem long this winter.', 'They buzzes between the teeth; day taps behind them.'),
  P('thd-there', 'thd', 'there', 'dare', 'I would never go there.', 'I would never take a dare.', 'Same tongue position as "this" for there.'),
  P('thd-though', 'thd', 'though', 'dough', 'It worked, though, in the end.', 'It was dough, in the end.', 'Voiced th: throat buzzes while the tongue shows.'),
  /* sh vs s */
  P('shs-she', 'shs', 'she', 'see', 'She said it twice.', 'See, I said it twice.', 'Pull the tongue back and push the lips forward for she.'),
  P('shs-ship', 'shs', 'ship', 'sip', 'A small ship arrived.', 'A small sip arrived.', 'Ship is hushed; sip is a hiss close to the teeth.'),
  P('shs-shock', 'shs', 'shock', 'sock', 'What a shock that was.', 'What a sock that was.', 'Lips round slightly for shock, spread for sock.'),
  /* z vs j */
  P('zj-zone', 'zj', 'zone', 'Joan', 'This zone is quieter.', 'This, Joan, is quieter.', 'Zone is a continuous buzz; Joan starts with a soft burst.'),
  P('zj-zest', 'zj', 'zest', 'jest', 'He said it with zest.', 'He said it in jest.', 'Hold the /z/ like a bee; /dʒ/ cannot be held.'),
  P('zj-zane', 'zj', 'Zane', 'Jane', 'Zane called an hour ago.', 'Jane called an hour ago.', 'Try stretching the first sound — only Zane stretches.'),
  /* f vs p */
  P('fp-fan', 'fp', 'fan', 'pan', 'Pass me that fan, please.', 'Pass me that pan, please.', 'Air leaks through teeth-on-lip for fan.'),
  P('fp-feel', 'fp', 'feel', 'peel', 'I feel it slowly.', 'I peel it slowly.', 'Feel can be whispered long; peel pops once.'),
  P('fp-coffee', 'fp', 'coffee', 'copy', 'One more coffee, then we go.', 'One more copy, then we go.', 'The middle sound leaks in coffee and pops in copy.'),
  /* ee vs i */
  P('ii-sheep', 'ii', 'sheep', 'ship', 'The sheep left the harbour— wait, no.', 'The ship left the harbour on time.', 'Stretch ee to a count of two: sheeeep.'),
  P('ii-leave', 'ii', 'leave', 'live', 'When do you leave here?', 'Where do you live here?', 'Leave is long and smiling; live is short and relaxed.'),
  P('ii-seat', 'ii', 'seat', 'sit', 'Take the seat by the window.', 'Just sit by the window.', 'Seat holds the vowel; sit drops it fast.'),
  P('ii-feel', 'ii', 'feel', 'fill', 'I feel the jar is heavy.', 'I fill the jar completely.', 'Feel stretches; fill is clipped.'),
  /* oo vs u */
  P('uu-fool', 'uu', 'fool', 'full', 'Only a fool skips breakfast.', 'I am completely full, thanks.', 'Fool rounds the lips and holds; full relaxes quickly.'),
  P('uu-pool', 'uu', 'pool', 'pull', 'They met at the pool.', 'Give it one strong pull.', 'Pool is long like "too"; pull is short like "put".'),
  P('uu-luke', 'uu', 'Luke', 'look', 'Luke found it first.', 'Look — found it first!', 'Luke holds the vowel twice as long as look.'),
  /* ng */
  P('ng-sing', 'ng', 'sing', 'sin', 'They sing on Fridays.', 'They sin on Fridays.', 'The /ŋ/ hums at the back — no tongue tip, no hard g.'),
  P('ng-thing', 'ng', 'thing', 'thin', 'What a strange thing.', 'What a strange thin line.', 'Thing ends in the nose at the back; thin at the teeth.'),
  /* final clusters — the endings examiners hear as grammar */
  P('cl-asked', 'cl', 'asked', 'ask', 'I asked about the schedule.', 'I ask about the schedule.', 'The /t/ at the end of asked IS the past tense — keep it.'),
  P('cl-worked', 'cl', 'worked', 'work', 'They worked late on Monday.', 'They work late on Monday.', 'worked = work + a crisp /t/. Dropping it changes the tense.'),
  P('cl-months', 'cl', 'months', 'month', 'It took six months to finish.', 'It took one month to finish.', 'mon-ths: push through the cluster slowly, then at speed.'),
  P('cl-texts', 'cl', 'texts', 'text', 'She texts me every evening.', 'Send the text this evening.', 'tex-ts: two /s/ clusters back to back — slow is fine.'),
];
