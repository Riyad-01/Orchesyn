/**
 * Cue-card roulette — the wheel (FUTURE-OPTIONS #15).
 *
 * The 6 mock-exam Part 2 cards plus 14 roulette-only cards covering the
 * classic IELTS cue-card circle (person/place/object/event/experience).
 * Same IeltsQuestion shape, so SessionFlow and the report pipeline work
 * unchanged.
 */

import type { IeltsQuestion } from '@/types';
import { PART2_BANK } from '@/lib/data/ielts';

const c = (id: string, topic: string, question: string, bullets: [string, string, string, string]): IeltsQuestion => ({
  id,
  part: 2,
  topic,
  question,
  bullets,
  prepSec: 60,
  speakSec: 120,
});

export const ROULETTE_EXTRA: IeltsQuestion[] = [
  c('p2r-object', 'An object', 'Describe something you own that is important to you.', [
    'What it is',
    'How long you have had it',
    'How you use it',
    'And explain why it matters to you',
  ]),
  c('p2r-event', 'An event', 'Describe a celebration or festival you enjoyed.', [
    'What the occasion was',
    'Who was there',
    'What happened during it',
    'And explain why you enjoyed it',
  ]),
  c('p2r-book-film', 'A book or film', 'Describe a book or film that made a strong impression on you.', [
    'What it was about',
    'When you read or watched it',
    'What impressed you most',
    'And explain how it changed your thinking',
  ]),
  c('p2r-skill', 'A skill', 'Describe a skill you learned that took a long time.', [
    'What the skill is',
    'Why you started learning it',
    'How you practised it',
    'And explain how you felt when you finally got it',
  ]),
  c('p2r-journey', 'A journey', 'Describe a memorable journey you have taken.', [
    'Where you went',
    'How you travelled',
    'What happened on the way',
    'And explain why it stayed in your memory',
  ]),
  c('p2r-decision', 'A decision', 'Describe an important decision you made.', [
    'What the decision was',
    'What your options were',
    'Who you discussed it with',
    'And explain whether it was the right choice',
  ]),
  c('p2r-tradition', 'A tradition', 'Describe a tradition in your country that you like.', [
    'What the tradition is',
    'When it happens',
    'What people do',
    'And explain why you think it survives',
  ]),
  c('p2r-photo', 'A photograph', 'Describe a photograph you remember well.', [
    'What the photo shows',
    'When and where it was taken',
    'Who took it',
    'And explain why you remember it',
  ]),
  c('p2r-gift', 'A gift', 'Describe a gift you gave or received that was special.', [
    'What the gift was',
    'Who gave or received it',
    'What the occasion was',
    'And explain why it was special',
  ]),
  c('p2r-app', 'An app or website', 'Describe an app or website you use a lot.', [
    'What it is',
    'How often you use it',
    'What you use it for',
    'And explain why you prefer it to alternatives',
  ]),
  c('p2r-weather', 'A day outdoors', 'Describe a day when the weather changed your plans.', [
    'What you had planned',
    'What the weather did',
    'What you did instead',
    'And explain how you felt about it afterwards',
  ]),
  c('p2r-achievement', 'An achievement', 'Describe an achievement you are proud of.', [
    'What you achieved',
    'How long it took',
    'Who helped you',
    'And explain why it makes you proud',
  ]),
  c('p2r-friend', 'A friend', 'Describe a friend you have known for a long time.', [
    'Who they are',
    'How you met',
    'What you do together',
    'And explain why the friendship has lasted',
  ]),
  c('p2r-market', 'A shop or market', 'Describe a shop or market you enjoy visiting.', [
    'Where it is',
    'What it sells',
    'How often you go',
    'And explain why you enjoy it',
  ]),
];

export const ROULETTE_CARDS: IeltsQuestion[] = [...PART2_BANK, ...ROULETTE_EXTRA];
