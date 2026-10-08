/**
 * "You Better Know" — Daniel's daily tips.
 *
 * Short, high-value things learners should know: real mistake patterns,
 * verifiable exam facts, interview know-how and speaking upgrades.
 * All content is original. Exam facts are limited to publicly documented,
 * uncontroversial rules — no scoring secrets, no invented statistics.
 */

export type TipCategory = 'mistake' | 'exam' | 'interview' | 'speak';

export interface BetterKnowTip {
  id: string;
  cat: TipCategory;
  title: string;
  body: string;
}

export const TIP_CATEGORIES: Record<TipCategory, { label: string; emoji: string; blurb: string }> = {
  mistake: { label: 'Common mistakes', emoji: '🩹', blurb: 'Patterns Daniel hears every day — easy to fix once you see them' },
  exam: { label: 'Exam facts', emoji: '📋', blurb: 'How IELTS actually works — documented rules, no myths' },
  interview: { label: 'Interview know-how', emoji: '🤝', blurb: 'What interviewers really listen for' },
  speak: { label: 'Speaking upgrades', emoji: '🎙️', blurb: 'Small habits that make you sound instantly clearer' },
};

export const BETTER_KNOW_TIPS: BetterKnowTip[] = [
  /* ---------------- common mistakes ---------------- */
  { id: 'mk-agree', cat: 'mistake', title: '"I am agree" → "I agree"', body: 'Agree is a verb, not an adjective. Say "I agree with you", never "I am agree". Same family: "I am understand" → "I understand".' },
  { id: 'mk-discuss', cat: 'mistake', title: '"Discuss about" → "discuss"', body: 'Discuss already contains "about". "We discussed the plan" is correct. But "talk about" and "think about" do need it.' },
  { id: 'mk-cousin', cat: 'mistake', title: '"Cousin brother" → "cousin"', body: 'In international English, cousin covers both genders. "He is my cousin" is enough. If gender matters, say "my cousin — he lives in Dhaka".' },
  { id: 'mk-myself', cat: 'mistake', title: '"Myself Riyad" → "I\'m Riyad"', body: 'Introduce yourself with "I\'m…" or "My name is…". "Myself + name" is common in South Asia but sounds wrong to international interviewers.' },
  { id: 'mk-marriage', cat: 'mistake', title: '"He don\'t" → "he doesn\'t"', body: 'Third person singular needs does/doesn\'t: he doesn\'t, she doesn\'t, it doesn\'t. One-second check that removes one of the most noticed errors.' },
  { id: 'mk-since', cat: 'mistake', title: '"Since five years" → "for five years"', body: 'For + a length of time (for five years). Since + a starting point (since 2021). "I\'ve worked here for five years, since 2021."' },
  { id: 'mk-revert', cat: 'mistake', title: '"Revert back" → "reply"', body: 'In international English, revert means "return to a previous state", not "reply". Write "I\'ll get back to you" or "I\'ll reply by Monday".' },
  { id: 'mk-prepone', cat: 'mistake', title: '"Prepone" is regional', body: 'Prepone (move earlier) is understood across South Asia but not everywhere. In exams and global interviews, say "move it earlier" or "bring it forward".' },
  { id: 'mk-suggest', cat: 'mistake', title: '"Suggest me" → "suggest (to me)"', body: 'Suggest never takes a person directly. Say "Can you suggest a book?" or "She suggested that I apply" — not "suggest me a book".' },

  /* ---------------- exam facts ---------------- */
  { id: 'ex-nopass', cat: 'exam', title: 'IELTS has no pass or fail', body: 'You receive band scores from 1 to 9 — there is no failing grade. "Passing" only means reaching the band your university or visa requires.' },
  { id: 'ex-accent', cat: 'exam', title: 'Your accent is not penalised', body: 'Examiners assess pronunciation features like clarity, stress and intonation — not whether you sound British or American. A clear Bangladeshi accent can score very high.' },
  { id: 'ex-speaking-same', cat: 'exam', title: 'Speaking is identical in Academic & General', body: 'The Speaking and Listening tests are the same for both modules. Only Reading and Writing differ. Choose your module for Writing/Reading, not Speaking.' },
  { id: 'ex-repeat', cat: 'exam', title: 'You may ask to repeat the question', body: 'In Speaking Part 1 you can ask the examiner to repeat. In Part 3 you can ask them to rephrase or explain a word. It does not lower your score — long silence does.' },
  { id: 'ex-negative', cat: 'exam', title: 'No negative marking', body: 'In Listening and Reading, wrong answers lose nothing. Never leave a blank — an educated guess can only help you.' },
  { id: 'ex-spelling', cat: 'exam', title: 'British or American spelling — both fine', body: 'Colour or color, organise or organize: both are accepted in IELTS. Pick one style and stay consistent within your answer.' },
  { id: 'ex-once', cat: 'exam', title: 'Listening plays once only', body: 'The recording is never repeated, so read the upcoming questions during the pauses and keep moving — a missed answer should never cost you the next three.' },
  { id: 'ex-task2', cat: 'exam', title: 'Writing Task 2 counts double', body: 'Task 2 contributes twice as much as Task 1 to your Writing band. Budget your 60 minutes accordingly: about 20 for Task 1, 40 for Task 2.' },
  { id: 'ex-selfcorrect', cat: 'exam', title: 'Self-correction is allowed', body: 'Briefly correcting yourself ("he go— he goes") shows control and is fine. What hurts is constant restarting that breaks fluency. Fix it once, move on.' },

  /* ---------------- interview know-how ---------------- */
  { id: 'iv-star', cat: 'interview', title: 'STAR beats rambling', body: 'For "tell me about a time…" questions: Situation, Task, Action, Result. Four short beats. The Result — ideally with a number — is what they remember.' },
  { id: 'iv-first90', cat: 'interview', title: 'The first 90 seconds set the tone', body: 'Prepare your self-introduction cold: who you are, your strongest relevant skill, one proof. Rehearse it out loud until it takes under a minute.' },
  { id: 'iv-questions', cat: 'interview', title: 'Always have two questions ready', body: '"No questions" reads as no interest. Ask about the team\'s current challenge or what success looks like in 6 months — never only about salary in round one.' },
  { id: 'iv-weakness', cat: 'interview', title: 'The weakness question wants growth', body: 'Name a real, non-fatal weakness plus the system you use to manage it: "I used to miss details under deadline, so now I keep a pre-submit checklist."' },
  { id: 'iv-pause', cat: 'interview', title: 'A pause beats a filler', body: 'Two seconds of silence before answering reads as thoughtful. "Umm, basically, you know" reads as unprepared. Breathe first, then speak.' },
  { id: 'iv-numbers', cat: 'interview', title: 'Numbers make you credible', body: '"I improved sales" is a claim. "I grew repeat orders 18% in six months" is evidence. Count something in every story: time saved, people trained, errors cut.' },
  { id: 'iv-research', cat: 'interview', title: 'Know three things about them', body: 'Before any interview, learn three specifics: what the company sells, one recent news item, and why this role exists. Weave one into an answer naturally.' },
  { id: 'iv-honest', cat: 'interview', title: '"I don\'t know" — said well — wins points', body: 'Bluffing gets exposed. Say "I haven\'t worked with that yet — here\'s how I\'d learn it fast" and give a concrete first step. Honesty plus a plan beats fake expertise.' },
  { id: 'iv-followup', cat: 'interview', title: 'Send a short thank-you note', body: 'Within 24 hours, two or three sentences: thank them, repeat one point you connected on, confirm interest. Few candidates do it; interviewers notice.' },

  /* ---------------- speaking upgrades ---------------- */
  { id: 'sp-chunk', cat: 'speak', title: 'Speak in chunks, not words', body: 'Fluent speakers group words: "In my opinion / the best time to visit / is winter." Practise reading aloud with deliberate chunk breaks — your rhythm improves in days.' },
  { id: 'sp-stress', cat: 'speak', title: 'Stress the content words', body: 'English rhythm lives on nouns, main verbs and adjectives: "I WANT to VISIT my FAMILY in SYLHET." Flat stress is harder to understand than any accent.' },
  { id: 'sp-paraphrase', cat: 'speak', title: 'Paraphrase instead of stopping', body: 'Forgot a word? Describe it: "the machine that keeps food cold". That skill is literally rewarded in speaking exams — stopping dead is what costs you.' },
  { id: 'sp-linkers', cat: 'speak', title: 'Upgrade your linkers', body: 'Everyone says "and, but, so". Rotate in "however", "on the other hand", "that\'s why", "for example". Two or three per answer — naturally, not as decoration.' },
  { id: 'sp-record', cat: 'speak', title: 'Record yourself weekly', body: 'One minute, same topic, every week. Listening back is uncomfortable — and the fastest feedback loop that exists. You\'ll hear your own fillers within two sessions.' },
  { id: 'sp-shadow', cat: 'speak', title: 'Shadowing builds muscle memory', body: 'Play a short clip of a clear speaker, repeat half a second behind them, copying rhythm and stress. Five minutes daily rewires pronunciation faster than word drills.' },
  { id: 'sp-slow', cat: 'speak', title: 'Slower is more fluent', body: 'Fluency is smoothness, not speed. Rushing multiplies fillers and restarts. Aim for calm, even pacing — you\'ll sound more confident and make fewer grammar slips.' },
  { id: 'sp-opinion', cat: 'speak', title: 'Practise opinion + reason + example', body: 'Most exam and interview answers fit one shape: state your view, give one reason, add one example. Master this 20-second structure and you\'re never lost.' },
  { id: 'sp-daily', cat: 'speak', title: 'Ten minutes daily beats two hours weekly', body: 'Speaking is a motor skill. Short, frequent practice keeps neural patterns warm; occasional marathons don\'t. Daniel\'s rule: never miss two days in a row.' },
];

/** Deterministic tip of the day — same tip for everyone on a given date. */
export function tipOfTheDay(date = new Date()): BetterKnowTip {
  const day = Math.floor(date.getTime() / 86400000);
  return BETTER_KNOW_TIPS[day % BETTER_KNOW_TIPS.length];
}
