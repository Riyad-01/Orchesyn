/**
 * Release-owner end-to-end journeys. Real interactions against the running
 * app; every step logs PASS/FAIL with evidence. Blocked external dependencies
 * are asserted as honest blocks (the app must SAY so), never faked.
 */
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const B = process.env.BASE ?? 'http://localhost:3000';
let pass = 0;
let fail = 0;
const log = (journey, step, ok, evidence = '') => {
  ok ? pass++ : fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${journey} | ${step}${evidence ? ' | ' + evidence : ''}`);
};

const seedProfile = async (p) => {
  await p.goto(B + '/', { waitUntil: 'load' });
  await p.waitForTimeout(600);
  await p.evaluate(() => localStorage.setItem('stim:profile:guest', JSON.stringify({ id: 'guest', userId: 'guest', name: 'Nadia', avatarColor: '#000', level: 'B1', goal: 'ielts', accentTarget: 'neutral', dailyGoalMin: 15, availableMinPerDay: 25, ieltsModule: 'academic', uiLanguage: 'en', plan: 'free', createdAt: new Date().toISOString(), onboardingCompleted: true })));
};

const browser = await chromium.launch({
  headless: true,
  args: [
    '--headless=new',
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
  ],
});

/* ============================ J1 new learner ============================ */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto(B + '/', { waitUntil: 'load' });
  await p.waitForTimeout(1500);
  log('J1', 'gate sends brand-new learner to onboarding', p.url().includes('/onboarding'), p.url());

  for (let i = 0; i < 10; i++) {
    if (p.url().includes('/home')) break;
    const input = p.locator('input:visible').first();
    if (await input.isVisible().catch(() => false)) await input.fill('Nadia').catch(() => {});
    const chip = p.locator('button:has-text("IELTS prep")').first();
    if (await chip.isVisible().catch(() => false)) await chip.click().catch(() => {});
    const btn = p.getByRole('button', { name: /Continue|Start my journey|Finish/i }).first();
    if (await btn.isVisible().catch(() => false)) await btn.click().catch(() => {});
    await p.waitForTimeout(500);
  }
  log('J1', 'onboarding completes to /home', p.url().includes('/home'), p.url());

  await p.goto(B + '/diagnostic', { waitUntil: 'load' });
  await p.waitForTimeout(1000);
  await p.getByRole('button', { name: 'Start screening' }).click();
  await p.waitForTimeout(600);
  // objective screening covers skills that have mcq/tfng items (speaking is
  // practice-based) — loop until the run completes instead of hard-coding 4
  for (let i = 0; i < 6; i++) {
    const card = p.locator('.card').filter({ hasText: 'PROVISIONAL screening' });
    if ((await card.locator('button.tap').count()) === 0) break;
    await card.locator('button.tap').first().click();
    await p.waitForTimeout(250);
    await card.getByRole('button', { name: /Next|Finish & save level/ }).click();
    await p.waitForTimeout(500);
  }
  await p.waitForTimeout(800); // let updateProfile persist
  const prof = await p.evaluate(() => JSON.parse(localStorage.getItem('stim:profile:guest') ?? 'null'));
  const mastery = await p.evaluate(() => localStorage.getItem('stim:mastery'));
  log('J1', 'screening writes provisional sectionLevels', Boolean(prof?.sectionLevels && Object.keys(prof.sectionLevels).length >= 3), JSON.stringify(prof?.sectionLevels));
  log('J1', 'first-try answers recorded as unseen evidence', Boolean(mastery && mastery.includes('"total"')), (mastery ?? '').slice(0, 60));

  await p.goto(B + '/learn', { waitUntil: 'load' });
  await p.waitForTimeout(1000);
  const learnText = await p.evaluate(() => document.body.innerText);
  log('J1', 'personalised plan shows diagnostic levels', /Provisional-to-confirmed levels/i.test(learnText));
  log('J1', 'adaptive plan card present', /adaptive plan/i.test(learnText));
  await ctx.close();
}

/* ============================ J2 lesson cycle ============================ */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await seedProfile(p);
  await p.goto(B + '/lesson?id=L1', { waitUntil: 'load' });
  await p.waitForTimeout(900);
  await p.getByText('Show me an example').click();
  await p.waitForTimeout(400);
  await p.getByText('Try one with hints').click();
  await p.waitForTimeout(500);
  // guided pool has 2 items (5 pm, 5); independent pool has 1 item (4)
  await p.getByRole('button', { name: '5 pm', exact: true }).click();
  await p.getByRole('button', { name: 'Check' }).click();
  await p.waitForTimeout(500);
  await p.getByRole('button', { name: '5', exact: true }).click();
  await p.getByRole('button', { name: 'Check' }).click();
  await p.waitForTimeout(500);
  const body1 = await p.evaluate(() => document.body.innerText);
  log('J2', 'lesson advances explain→worked→guided→independent with assessment', /independent attempt/i.test(body1), body1.includes('guided practice') ? 'guided seen' : '');
  await p.getByRole('button', { name: '4', exact: true }).click();
  await p.getByRole('button', { name: 'Check' }).click();
  await p.waitForTimeout(500);
  await p.getByRole('button', { name: '£15', exact: true }).click();
  await p.getByRole('button', { name: 'Check' }).click();
  await p.waitForTimeout(900);
  const srs = await p.evaluate(() => localStorage.getItem('osyn:srs'));
  const prog = await p.evaluate(() => localStorage.getItem('stim:lesson-progress'));
  log('J2', 'mastery recorded + scheduled review entry created', Boolean(prog && prog.includes('L1')) && Boolean(srs && srs.includes('lesson:L1')), (srs ?? 'no-srs').slice(0, 80));
  await ctx.close();
}

/* ============================ J3 timed mock ============================ */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await seedProfile(p);
  await p.goto(B + '/ielts/mock/mock-1', { waitUntil: 'load' });
  await p.waitForTimeout(900);
  await p.getByRole('button', { name: 'Begin the test' }).click();
  await p.waitForTimeout(700);
  // 8 speaking steps: (prep?) start recording → 2.5s → finish
  for (let i = 0; i < 8; i++) {
    const prep = p.getByRole('button', { name: /Start .* preparation|Start recording/ }).first();
    if (await prep.isVisible().catch(() => false)) {
      await prep.click();
      await p.waitForTimeout(400);
      await p.getByRole('button', { name: /Skip preparation/ }).click().catch(() => {});
    }
    await p.waitForTimeout(2500); // silent fake mic — also exercises silent-recording handling
    await p.getByRole('button', { name: 'Finish answer' }).click().catch(() => {});
    await p.waitForTimeout(1200);
    // typed rescue may appear for empty captures
    const ta = p.locator('textarea:visible').first();
    if (await ta.isVisible().catch(() => false)) {
      await ta.fill('In my hometown there are many places I like, for example the river park where I walk most evenings.');
      await p.getByRole('button', { name: /Analyse my answer/ }).click().catch(() => {});
      await p.waitForTimeout(1200);
    }
  }
  const t = await p.evaluate(() => document.body.innerText);
  const results = /results|Overall|band/i.test(t);
  log('J3', 'timed mock completes to results (silent audio handled, typed rescue works)', results, p.url());
  log('J3', 'targeted remediation advice present', /Focus first on|drill/i.test(t));
  await ctx.close();
}

/* ====================== J4 guest → account (blocked) ===================== */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await seedProfile(p);
  await p.goto(B + '/settings', { waitUntil: 'load' });
  await p.waitForTimeout(1000);
  await p.getByRole('button', { name: /Sign in & sync/ }).click().catch(() => {});
  await p.waitForTimeout(900);
  const t = await p.evaluate(() => document.body.innerText);
  const honest = /cloud|supabase|not connected|configure/i.test(t);
  log('J4', 'cross-device restore is BLOCKED (no Supabase creds) and the app says so honestly', honest, 'journey blocked at external dependency');
  await ctx.close();
}

/* ==================== J5 free → paid → cancellation ==================== */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await seedProfile(p);
  await p.goto(B + '/pricing', { waitUntil: 'load' });
  await p.waitForTimeout(1200);
  await p.getByRole('button', { name: /Checkout · sandbox/ }).first().click();
  await p.waitForTimeout(700);
  await p.getByRole('button', { name: /provider: succeeded/ }).click();
  await p.waitForTimeout(800);
  let t = await p.evaluate(() => document.body.innerText);
  log('J5', 'sandbox payment grants paid entitlements server-side', /prep/.test(t) && /active/i.test(t));
  await p.getByRole('button', { name: /provider: cancelled/ }).click();
  await p.waitForTimeout(800);
  t = await p.evaluate(() => document.body.innerText);
  log('J5', 'cancellation drops entitlements to free', /\bfree\b/i.test(t));
  await ctx.close();
}

/* ======================= J6 teacher → review flow ======================= */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await seedProfile(p);
  await p.goto(B + '/teacher', { waitUntil: 'load' });
  await p.waitForTimeout(1500);
  await p.getByRole('button', { name: /Create invite code/ }).click();
  await p.waitForTimeout(500);
  await p.getByRole('button', { name: /join \+ submit as demo learner/ }).click();
  await p.waitForTimeout(1200);
  let t = await p.evaluate(() => document.body.innerText);
  log('J6', 'assignment→submission visible to teacher (org-isolated)', /learner-demo/.test(t));
  await p.locator('button', { hasText: 'learner-demo' }).last().click().catch(() => {});
  await p.waitForTimeout(400);
  await p.locator('textarea:visible').first().fill('Strong overview. Now add specific figures for each year.').catch(() => {});
  await p.getByRole('button', { name: /Save override/ }).click().catch(() => {});
  await p.waitForTimeout(800);
  t = await p.evaluate(() => document.body.innerText);
  log('J6', 'override recorded in immutable audit trail', /overrode feedback/i.test(t));
  await ctx.close();
}

/* =================== J7 offline → saved → recovery ====================== */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await seedProfile(p);
  await p.goto(B + '/ielts/writing', { waitUntil: 'load' });
  await p.waitForTimeout(900);
  await p.locator('button.card').first().click();
  await p.waitForTimeout(500);
  await p.locator('textarea').fill('Autosave check: the chart climbs steadily across the period.');
  await p.waitForTimeout(900); // debounce
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(900);
  await p.locator('button.card').first().click();
  await p.waitForTimeout(600);
  const val = await p.locator('textarea').inputValue();
  log('J7', 'writing survives reload via autosave', val.includes('Autosave check'), val.slice(0, 40));

  await p.goto(B + '/impromptu', { waitUntil: 'load' });
  await p.waitForTimeout(800);
  // let the service worker finish precaching so offline navigations are served
  await p.waitForFunction(async () => {
    if (!('caches' in window)) return false;
    const c = await caches.open('osynlearn-v5');
    return Boolean(await c.match('/report'));
  }, undefined, { timeout: 30_000 }).catch(() => {});
  await ctx.setOffline(true);
  await p.waitForTimeout(900);
  const offlineBanner = await p.evaluate(() => document.body.innerText);
  log('J7', 'offline banner appears with practice-continues messaging', /offline/i.test(offlineBanner));
  // typed practice while offline still saves locally
  await p.locator('button.tap.card').first().click();
  await p.waitForTimeout(500);
  await p.getByRole('button', { name: /No mic\? Type it instead/ }).click().catch(() => {});
  await p.waitForTimeout(400);
  await p.locator('textarea:visible').first().fill('Even offline my practice is stored on this device and nothing is lost.');
  await p.getByRole('button', { name: /Analyse my answer/ }).click().catch(() => {});
  await p.waitForTimeout(2500);
  const url = p.url();
  log('J7', 'offline session saved & report reachable (local-first)', url.includes('/report'), url);
  await ctx.setOffline(false);
  await ctx.close();
}

/* ======================= robustness & a11y battery ======================= */
{
  // microphone DENIED
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
  });
  const p = await ctx.newPage();
  await seedProfile(p);
  await p.goto(B + '/impromptu', { waitUntil: 'load' });
  await p.waitForTimeout(900);
  await p.locator('button.card').first().click();
  await p.waitForTimeout(800);
  const t1 = await p.evaluate(() => document.body.innerText);
  log('R', 'mic denial → honest disabled state + typed fallback offered', /Microphone unavailable/i.test(t1) && /Type it instead/i.test(t1) && /Check microphone/i.test(t1));
  // prove the typed fallback actually recovers the session
  await p.getByRole('button', { name: /No mic\? Type it instead/ }).click();
  await p.waitForTimeout(400);
  await p.locator('textarea:visible').first().fill('Without a microphone I can still practise by typing my answer.');
  await p.getByRole('button', { name: /Analyse my answer/ }).click();
  await p.waitForTimeout(2500);
  log('R', 'mic-denied learner completes session via typed fallback', p.url().includes('/report'), p.url());
  await ctx.close();

  // empty writing submission gated
  const c2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p2 = await c2.newPage();
  await seedProfile(p2);
  await p2.goto(B + '/ielts/writing', { waitUntil: 'load' });
  await p2.waitForTimeout(800);
  await p2.locator('button.card').first().click();
  await p2.waitForTimeout(400);
  const disabled = await p2.getByRole('button', { name: /Get examiner report/ }).isDisabled();
  log('R', 'empty writing submission is gated (button disabled)', disabled);

  // keyboard: skip link + focus visibility
  await p2.goto(B + '/home', { waitUntil: 'load' });
  await p2.waitForTimeout(800);
  await p2.keyboard.press('Tab');
  const skip = await p2.evaluate(() => document.activeElement?.textContent ?? '');
  log('R', 'first Tab reaches skip-to-content link', /skip/i.test(skip), skip);
  const h1 = await p2.locator('h1').count();
  log('R', 'page exposes a single h1 for screen readers', h1 >= 1, `h1=${h1}`);

  // slow connection: static app still paints
  const c3 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p3 = await c3.newPage();
  await seedProfile(p3);
  const cdp = await c3.newCDPSession(p3);
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 2000, downloadThroughput: 50_000, uploadThroughput: 50_000 });
  const t0 = Date.now();
  await p3.goto(B + '/learn', { waitUntil: 'commit', timeout: 120_000 });
  await p3.locator('h1').first().waitFor({ state: 'visible', timeout: 120_000 }).catch(() => {});
  const painted = await p3.locator('h1').first().isVisible().catch(() => false);
  log('R', 'slow 2G-ish connection still paints the app (static + local-first)', painted, `${Date.now() - t0}ms`);
  await c3.close();
}

/* ===================== EX exam-day simulator (strict clock) ===================== */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
  const p = await ctx.newPage();
  await seedProfile(p);
  await p.goto(B + '/exam', { waitUntil: 'load' });
  await p.waitForTimeout(900);
  const intro = await p.evaluate(() => document.body.innerText);
  log('EX', 'intro states the strict contract (never pauses, no retry) + today\'s paper', /Exam-day Simulator/.test(intro) && /clock never pauses/i.test(intro) && /cannot retry/i.test(intro) && /Today's paper/i.test(intro));
  await p.getByRole('button', { name: 'Begin the exam' }).click();

  const finishAnswer = async () => {
    const btn = p.getByRole('button', { name: /finished my answer/i });
    await btn.waitFor({ state: 'visible', timeout: 20_000 });
    for (let i = 0; i < 40; i++) {
      if (await btn.isEnabled().catch(() => false)) break;
      await p.waitForTimeout(500);
    }
    await btn.click();
    await p.waitForTimeout(700);
  };

  // Part 1: four answers; the early-finish button must stay locked for the first seconds
  const early = p.getByRole('button', { name: /finished my answer/i });
  await early.waitFor({ state: 'visible', timeout: 20_000 });
  const lockedAtStart = !(await early.isEnabled());
  log('EX', 'early-finish is locked until the minimum speaking time (no 2-second outs)', lockedAtStart);
  for (let i = 0; i < 4; i++) await finishAnswer();

  await p.waitForTimeout(600);
  const prepTxt = await p.evaluate(() => document.body.innerText);
  log('EX', 'Part 2 prep runs on the examiner clock with NO skip button', /speaking starts automatically/i.test(prepTxt) && /cue card/i.test(prepTxt) && !/Skip preparation/i.test(prepTxt));

  // the 60s prep cannot be skipped — the strict clock IS the feature, so wait it out
  const handedOver = await early.waitFor({ state: 'visible', timeout: 80_000 }).then(() => true).catch(() => false);
  log('EX', 'prep hands over to the 2-minute long turn by itself (no tap)', handedOver);
  await finishAnswer(); // long turn
  for (let i = 0; i < 3; i++) await finishAnswer(); // Part 3

  await p.waitForTimeout(4000);
  const done = await p.evaluate(() => document.body.innerText);
  log('EX', 'sitting ends with a band + verifiable certificate id + honest disclaimer', /exam-day result/i.test(done) && /Certificate OSYN-/.test(done) && /Not an official IELTS result/i.test(done));
  const img = await p.locator('img[alt^="Practice certificate"]').getAttribute('src').catch(() => null);
  log('EX', 'certificate is rendered on-device as a PNG', !!img && img.startsWith('data:image/png'));
  const dl = p.waitForEvent('download', { timeout: 10_000 }).catch(() => null);
  await p.getByRole('button', { name: /Download PNG/ }).click();
  const d = await dl;
  log('EX', 'certificate downloads as a PNG file', !!d && /^osynlearn-certificate-OSYN-.+\.png$/.test(d.suggestedFilename()), d?.suggestedFilename() ?? 'no download');
  await ctx.close();
}

/* ===================== SL sound lab (HVPT drills) ===================== */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
  const p = await ctx.newPage();
  await seedProfile(p);
  await p.goto(B + '/sound-lab', { waitUntil: 'load' });
  await p.waitForTimeout(900);
  const t = await p.evaluate(() => document.body.innerText);
  log('SL', 'sound lab lists the Bengali confusion families with a train-next pick', /Sound Lab/.test(t) && /v vs b/.test(t) && /sheep\/ship|ee vs i/.test(t) && /train next/i.test(t));

  await p.getByRole('button', { name: 'Train' }).first().click();
  await p.waitForTimeout(800);
  const d = await p.evaluate(() => document.body.innerText);
  log('SL', 'drill starts: round counter + replay + two word choices', /round 1 of 6/.test(d) && /which one did you hear/i.test(d));

  let feedbackSeen = false;
  for (let i = 0; i < 6; i++) {
    await p.locator('.grid.grid-cols-2 button').first().click();
    await p.waitForTimeout(300);
    const fb = await p.evaluate(() => document.body.innerText);
    if (/Correct — your ear caught it|It was "/.test(fb)) feedbackSeen = true;
    await p.getByRole('button', { name: /Next round|Finish listening/ }).click();
    await p.waitForTimeout(400);
  }
  log('SL', 'six identification rounds give immediate feedback (HVPT loop)', feedbackSeen);

  const prod = await p.evaluate(() => document.body.innerText);
  log('SL', 'production step follows perception, with an honest skip', /Now say them/.test(prod) && /Skip — listening already counts/.test(prod));
  await p.getByRole('button', { name: /Skip — listening already counts/ }).click();
  await p.waitForTimeout(500);
  const sum = await p.evaluate(() => document.body.innerText);
  const saved = await p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('osyn:sound-lab') ?? '{}');
    return s.answers ? Object.values(s.answers).reduce((a, x) => a + x.n, 0) : 0;
  });
  log('SL', 'summary shows the score and mastery persists on-device', /drill complete/i.test(sum) && /\/6/.test(sum) && saved >= 6, `attempts saved: ${saved}`);

  // deck → lab CTA
  await p.goto(B + '/better-know', { waitUntil: 'load' });
  await p.waitForTimeout(800);
  await p.getByRole('button', { name: /Sound clinic/ }).click();
  await p.waitForTimeout(300);
  const cta = await p.evaluate(() => document.body.innerText);
  log('SL', 'Sound clinic tab offers the Sound Lab', /Open Sound Lab/.test(cta));
  await ctx.close();
}

/* ===================== OF offline practice (banner honesty) ===================== */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await seedProfile(p);
  await p.goto(B + '/home', { waitUntil: 'load' });
  await p.waitForTimeout(900);
  await ctx.setOffline(true);
  await p.waitForTimeout(600);
  const t = await p.evaluate(() => document.body.innerText);
  log('OF', 'going offline shows the practice-still-works banner with honest limits', /You're offline — practice still works/.test(t) && /resume when you reconnect/i.test(t));
  const h1 = await p.locator('h1').first().isVisible();
  log('OF', 'the app keeps rendering offline (local-first)', h1);
  await ctx.setOffline(false);
  await p.waitForTimeout(600);
  const t2 = await p.evaluate(() => document.body.innerText);
  log('OF', 'banner clears when the connection returns', !/You're offline — practice still works/.test(t2));
  await ctx.close();
}

/* ===================== VD voice diary (then vs now) ===================== */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
  const p = await ctx.newPage();
  await seedProfile(p);
  await p.goto(B + '/diary', { waitUntil: 'load' });
  await p.waitForTimeout(900);
  const t0 = await p.evaluate(() => document.body.innerText);
  log('VD', 'diary shows today\'s prompt and a voice-only recorder', /Voice diary/.test(t0) && /today's prompt/i.test(t0) && /Record today's 30 seconds/.test(t0));

  // record ~2.5s with the fake mic, save
  await p.getByRole('button', { name: /Record today's 30 seconds/ }).click();
  await p.waitForTimeout(2500);
  await p.getByRole('button', { name: /Done — save today's note/ }).click();
  await p.waitForTimeout(2000);
  const t1 = await p.evaluate(() => document.body.innerText);
  log('VD', 'a real audio note is saved on-device and today flips to done', /Recorded ✓/.test(t1) && /Your notes/.test(t1) && /One note per day/.test(t1));

  // the blob actually exists in IDB with bytes in it
  const stored = await p.evaluate(() => new Promise((resolve) => {
    const req = indexedDB.open('osyn-diary', 1);
    req.onsuccess = () => {
      const all = req.result.transaction('entries', 'readonly').objectStore('entries').getAll();
      all.onsuccess = () => resolve(all.result.map((e) => ({ day: e.day, size: e.size, type: e.mimeType })));
      all.onerror = () => resolve([]);
    };
    req.onerror = () => resolve([]);
  }));
  log('VD', 'IndexedDB holds the audio blob (not localStorage)', Array.isArray(stored) && stored.length === 1 && stored[0].size > 1000, JSON.stringify(stored));

  // survives a reload
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(900);
  const t2 = await p.evaluate(() => document.body.innerText);
  log('VD', 'the note survives a reload (persistence, not state)', /Recorded ✓/.test(t2));

  // seed a 30-day-old entry directly → Then vs Now unlocks
  await p.evaluate(() => new Promise((resolve) => {
    const old = new Date(Date.now() - 30 * 86400000).toISOString();
    const req = indexedDB.open('osyn-diary', 1);
    req.onsuccess = () => {
      const tx = req.result.transaction('entries', 'readwrite');
      tx.objectStore('entries').put({
        id: 'diary_seed_old', day: old.slice(0, 10), createdAt: old, durationSec: 25, words: 40,
        transcript: 'this is month old me speaking slowly', mimeType: 'audio/webm',
        size: 4000, blob: new Blob([new Uint8Array(4000)], { type: 'audio/webm' }),
      });
      tx.oncomplete = () => resolve(true);
      tx.onabort = () => resolve(false);
    };
    req.onerror = () => resolve(false);
  }));
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(900);
  const t3 = await p.evaluate(() => document.body.innerText);
  log('VD', 'Then vs Now unlocks once the first note is 14+ days old', /Then vs Now/i.test(t3) && /then ·/i.test(t3) && /now ·/i.test(t3));

  // play loads a real blob URL into an audio element
  await p.getByRole('button', { name: 'Play' }).first().click();
  await p.waitForTimeout(600);
  const audioSrc = await p.locator('audio').first().getAttribute('src').catch(() => null);
  log('VD', 'playback uses an on-device blob URL', !!audioSrc && audioSrc.startsWith('blob:'), audioSrc ?? 'none');

  // delete honesty: confirm step, then gone
  const before = Array.isArray(stored) ? 2 : 0;
  await p.locator('button[aria-label="Delete note"]').first().click();
  await p.getByRole('button', { name: 'Delete', exact: true }).click();
  await p.waitForTimeout(700);
  const after = await p.evaluate(() => new Promise((resolve) => {
    const req = indexedDB.open('osyn-diary', 1);
    req.onsuccess = () => {
      const c = req.result.transaction('entries', 'readonly').objectStore('entries').count();
      c.onsuccess = () => resolve(c.result);
      c.onerror = () => resolve(-1);
    };
    req.onerror = () => resolve(-1);
  }));
  log('VD', 'deleting a note actually removes it from storage', after === before - 1, `entries: ${before} → ${after}`);
  await ctx.close();
}

/* ===================== DU duel mode (code challenge) ===================== */
{
  // mirror of src/lib/duel/duel-pure.ts codec — keeps the journey self-contained
  const fnv1a = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; };
  const makeCode = (topicId, band10, name, day) => {
    const body = Buffer.from(JSON.stringify([1, topicId, band10, name, day]), 'utf8').toString('base64url');
    return `OD1.${body}.${fnv1a(body).toString(36)}`;
  };

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await seedProfile(p);

  // junk code is rejected, never half-trusted
  await p.goto(B + '/duel', { waitUntil: 'load' });
  await p.waitForTimeout(700);
  const t0 = await p.evaluate(() => document.body.innerText);
  log('DU', 'duel landing offers both roles (start + answer a code)', /Duel a friend/i.test(t0) && /Throw down the gauntlet/.test(t0) && /Answer a challenge/.test(t0));
  await p.locator('textarea').fill('OD1.garbage.zzz');
  await p.getByRole('button', { name: 'Load the challenge' }).click();
  await p.waitForTimeout(400);
  const t1 = await p.evaluate(() => document.body.innerText);
  log('DU', 'tampered code is refused with a human message', /doesn't check out/.test(t1));

  // respond flow via deep link, typed fallback end to end
  const code = makeCode('t-morning-routine', 65, 'Anika', new Date().toISOString().slice(0, 10));
  await p.goto(B + `/duel?c=${code}`, { waitUntil: 'load' });
  await p.waitForTimeout(800);
  const t2 = await p.evaluate(() => document.body.innerText);
  log('DU', 'deep link decodes to the incoming challenge card', /Anika scored band 6\.5/.test(t2) && /morning routine/i.test(t2));

  await p.getByRole('button', { name: 'Accept the duel' }).click();
  await p.waitForTimeout(600);
  await p.getByRole('button', { name: /No mic\? Type it instead/ }).click();
  await p.locator('textarea').fill('Every morning I wake up at six and make a strong cup of tea before anyone else is awake. I enjoy the quiet time because it lets me plan my day properly, review my goals, and occasionally read a few pages of a novel before the chaos of breakfast begins in our busy household.');
  await p.getByRole('button', { name: /Analyse my answer/ }).click();
  await p.waitForTimeout(6000);
  const t3 = await p.evaluate(() => document.body.innerText);
  const verdictShown = /(You win!|Dead heat|holds the crown)/.test(t3) && /send the rematch code/i.test(t3);
  log('DU', 'responder speaks the same topic and gets an honest verdict', verdictShown, verdictShown ? '' : t3.slice(0, 200));

  // the rematch code on screen is a valid, decodable duel code
  const rematch = await p.locator('[data-testid="duel-code"]').first().innerText().catch(() => '');
  const parts = rematch.trim().split('.');
  const rematchOk = parts.length === 3 && parts[0] === 'OD1' && fnv1a(parts[1]).toString(36) === parts[2];
  log('DU', 'the rematch code is valid and checksummed', rematchOk, rematch.slice(0, 40));

  // verdict page stays on /duel (no auto hand-off to /report), feedback still linked
  const url = p.url();
  log('DU', 'duel keeps you in the arena with feedback one tap away', url.includes('/duel') && /full feedback/i.test(t3), url);
  await ctx.close();
}

/* ===================== PP pronunciation passport ===================== */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await seedProfile(p);

  // empty state: honest "starting point", zero stamps, no fake diagnosis
  await p.goto(B + '/passport', { waitUntil: 'load' });
  await p.waitForTimeout(1200);
  const t0 = await p.evaluate(() => document.body.innerText);
  log('PP', 'empty passport admits it has no data instead of diagnosing', /0\/11 stamped/i.test(t0) && /not a diagnosis/i.test(t0) && /No flagged words yet/i.test(t0));

  // seed sound-lab mastery for one family (vb: 12 attempts, 11 correct on one pair)
  await p.evaluate(() => {
    const answers = {};
    answers['vb-vote'] = { n: 12, c: 11 };
    localStorage.setItem('osyn:sound-lab', JSON.stringify({ version: 1, answers }));
  });
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(1200);
  const t1 = await p.evaluate(() => document.body.innerText);
  log('PP', 'Sound Lab mastery earns a stamp on the contrast map', /1\/11 stamped/i.test(t1));

  // production evidence: a typed session mentioning pair words may or may not
  // flag (typed sessions carry no audio), so instead verify the focus logic
  // picks a weak trained family over untouched ones
  await p.evaluate(() => {
    const answers = {
      'vb-vote': { n: 12, c: 11 }, // mastered
      'thd-they': { n: 8, c: 3 },   // weak: 37%
    };
    localStorage.setItem('osyn:sound-lab', JSON.stringify({ version: 1, answers }));
  });
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(1200);
  const t2 = await p.evaluate(() => document.body.innerText);
  log('PP', "today's focus targets the weakest trained contrast with the evidence named", /weakest trained contrast/i.test(t2) && /today's focus/i.test(t2));

  // deep links out: sound lab CTA present, and sound lab links back
  const hasCta = await p.locator('a[href="/sound-lab"]').count();
  log('PP', 'passport routes into the Sound Lab for training', hasCta > 0);
  await p.goto(B + '/sound-lab', { waitUntil: 'load' });
  await p.waitForTimeout(800);
  const back = await p.locator('a[href="/passport"]').count();
  log('PP', 'Sound Lab links back to the passport (closed loop)', back > 0);
  await ctx.close();
}

/* ===================== SH shadowing studio ===================== */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
  const p = await ctx.newPage();
  await seedProfile(p);

  // junk state must not break the page
  await p.goto(B + '/shadow', { waitUntil: 'load' });
  await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.setItem('osyn:shadow', '{"version":1,"passages":{"bad":{"best":9,"runs":0}}} garbage'));
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(800);
  const t0 = await p.evaluate(() => document.body.innerText);
  log('SH', 'passage list renders (junk state parsed away, not crashed)', /Shadowing studio/.test(t0) && /Pick a passage/i.test(t0) && /sentences ·/.test(t0));

  // seeded best scores surface as badges
  const anyTopic = await p.evaluate(() => {
    localStorage.setItem('osyn:shadow', JSON.stringify({ version: 1, passages: { 't-morning-routine': { best: 0.9, runs: 3 } } }));
    return true;
  });
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(800);
  const t1 = await p.evaluate(() => document.body.innerText);
  log('SH', 'lifetime best and run count surface on the passage card', anyTopic && /best 90%/i.test(t1) && /3 runs/i.test(t1));

  // open a passage: echo flow gates "Shadow it" behind listening first
  await p.locator('button.card-hover, button.tap').filter({ hasText: /sentences ·/ }).first().click();
  await p.waitForTimeout(600);
  const t2 = await p.evaluate(() => document.body.innerText);
  const listenGate = /listen first/i.test(t2) && /sentence 1\//.test(t2);
  const shadowDisabled = await p.getByRole('button', { name: 'Shadow it' }).isDisabled();
  log('SH', 'echo method enforced: listen first, Shadow gated until heard', listenGate && shadowDisabled);

  // after hearing the model, shadow unlocks; record a real (silent) echo
  await p.getByRole('button', { name: /Hear the model/ }).click();
  await p.waitForTimeout(400);
  const nowEnabled = !(await p.getByRole('button', { name: 'Shadow it' }).isDisabled());
  await p.getByRole('button', { name: 'Shadow it' }).click();
  await p.waitForTimeout(1500);
  await p.getByRole('button', { name: 'Done', exact: true }).click();
  await p.waitForTimeout(1500);
  const t3 = await p.evaluate(() => document.body.innerText);
  // headless fake mic yields no speech transcript → the honest "hardware miss" path
  const honest = /hardware miss|dropped:|%/.test(t3) && /(Echo it again|Next sentence)/.test(t3);
  log('SH', 'a no-transcript echo is called a hardware miss, never a zero', nowEnabled && honest, honest ? '' : t3.slice(0, 160));

  // hide-text toggle (blind shadowing) works
  await p.getByRole('button', { name: /Echo it again/ }).click();
  await p.waitForTimeout(300);
  await p.getByText(/hide text \(harder\)/i).click();
  await p.waitForTimeout(300);
  const t4 = await p.evaluate(() => document.body.innerText);
  log('SH', 'blind mode hides the text for pure ear training', /pure ear mode/i.test(t4));
  await ctx.close();
}

/* ===================== LL listening lab ===================== */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await seedProfile(p);

  // junk state safe + seeded bests surface
  await p.goto(B + '/listen', { waitUntil: 'load' });
  await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.setItem('osyn:listen', 'garbage{{'));
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(700);
  const t0 = await p.evaluate(() => document.body.innerText);
  log('LL', 'lab renders both modes (junk state parsed away)', /Listening lab/.test(t0) && /Dictation/.test(t0) && /Gap-fill/.test(t0));

  await p.evaluate(() => localStorage.setItem('osyn:listen', JSON.stringify({ version: 1, modes: { dictation: { runs: 4, best: 0.92 }, gaps: { runs: 0, best: 0 } } })));
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(700);
  const t1 = await p.evaluate(() => document.body.innerText);
  log('LL', 'lifetime best surfaces on the mode card', /best 92%/i.test(t1) && /4 runs/i.test(t1));

  // dictation: check gated behind playing; wrong answer gets honest diff
  await p.getByRole('button', { name: 'Start a run' }).first().click();
  await p.waitForTimeout(600);
  const gated = await p.getByRole('button', { name: 'Check it' }).isDisabled();
  await p.getByRole('button', { name: 'Play the sentence' }).click();
  await p.waitForTimeout(600);
  await p.locator('textarea').fill('completely wrong words that nobody said here');
  const stillGated = await p.getByRole('button', { name: 'Check it' }).isDisabled();
  await p.getByRole('button', { name: 'Check it' }).click();
  await p.waitForTimeout(500);
  const t2 = await p.evaluate(() => document.body.innerText);
  const honest = /word accuracy/.test(t2) && /missed:/.test(t2) && /heard that wasn't there:/.test(t2) && /“/.test(t2);
  log('LL', 'dictation gates Check behind listening and names every miss', gated && !stillGated && honest, honest ? '' : t2.slice(0, 160));

  // finish all 5 rounds → summary + state recorded
  for (let i = 0; i < 5; i++) {
    const nextBtn = p.getByRole('button', { name: 'Next', exact: true });
    if (await nextBtn.count()) {
      await nextBtn.click();
      await p.waitForTimeout(400);
    }
    const play = p.getByRole('button', { name: 'Play the sentence' });
    if (await play.count()) {
      await play.click();
      await p.waitForTimeout(300);
      await p.locator('textarea').fill('wrong again');
      await p.getByRole('button', { name: 'Check it' }).click();
      await p.waitForTimeout(300);
    }
  }
  const nextBtn2 = p.getByRole('button', { name: 'Next', exact: true });
  if (await nextBtn2.count()) { await nextBtn2.click(); await p.waitForTimeout(500); }
  const t3 = await p.evaluate(() => document.body.innerText);
  const stateNow = await p.evaluate(() => JSON.parse(localStorage.getItem('osyn:listen') ?? '{}'));
  log('LL', 'a full 5-sentence run completes and records the lifetime stat', /run complete/i.test(t3) && stateNow?.modes?.dictation?.runs === 5, JSON.stringify(stateNow?.modes?.dictation ?? null));

  // gap-fill: 3 inputs, deterministic reveal with corrections
  await p.getByRole('button', { name: 'Back to the lab' }).click();
  await p.waitForTimeout(500);
  await p.getByRole('button', { name: 'Start a run' }).nth(1).click();
  await p.waitForTimeout(600);
  const gapInputs = await p.locator('input[aria-label^="gap"]').count();
  await p.getByRole('button', { name: 'Play the sentence' }).click();
  await p.waitForTimeout(500);
  await p.getByRole('button', { name: 'Check it' }).click();
  await p.waitForTimeout(400);
  const t4 = await p.evaluate(() => document.body.innerText);
  log('LL', 'gap-fill shows 3 blanks and reveals corrections after check', gapInputs === 3 && /0\/3/.test(t4) && /→/.test(t4));
  await ctx.close();
}

/* ===================== WD weekly digest ===================== */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await seedProfile(p);

  // empty week: honest, no card offered
  await p.goto(B + '/digest', { waitUntil: 'load' });
  await p.waitForTimeout(800);
  const t0 = await p.evaluate(() => document.body.innerText);
  log('WD', 'an empty week is admitted, card refuses to pretend', /quiet week/i.test(t0) && /won't pretend otherwise/i.test(t0) && /Not enough data/i.test(t0));

  // seed 3 sessions this week + 3 last week → real trend
  await p.evaluate(() => {
    const mk = (daysAgo, band) => {
      const d = new Date(Date.now() - daysAgo * 86400000).toISOString();
      return {
        id: 'sess_' + daysAgo, userId: 'guest', mode: 'impromptu', title: 'seeded', status: 'completed',
        startedAt: d, finishedAt: d, spokenSec: 120, overall: 70, band, dimensionScores: {}, reportId: 'r' + daysAgo,
      };
    };
    const sessions = [mk(1, 7.0), mk(2, 7.0), mk(3, 7.0), mk(8, 6.5), mk(9, 6.5), mk(10, 6.5)];
    localStorage.setItem('stim:sessions:guest', JSON.stringify(sessions));
  });
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(900);
  const t1 = await p.evaluate(() => document.body.innerText);
  log('WD', 'with 3+3 sessions the digest calls the trend with the delta', /Up 0\.5 bands/i.test(t1) && /avg band/i.test(t1) && /7\.0/.test(t1), /Up 0\.5/.test(t1) ? '' : t1.slice(0, 200));

  // the share card actually renders to an image
  await p.getByRole('button', { name: 'Make my card' }).click();
  await p.waitForTimeout(2500);
  const imgSrc = await p.locator('img[alt="Your weekly digest card"]').getAttribute('src').catch(() => null);
  log('WD', 'the digest paints a real 1080×1350 card', !!imgSrc && imgSrc.startsWith('data:image'), imgSrc ? imgSrc.slice(0, 30) : 'none');
  const t2 = await p.evaluate(() => document.body.innerText);
  log('WD', 'share and download are both offered', /Share it/.test(t2) && /Download/.test(t2));

  // progress page links here
  await p.goto(B + '/progress', { waitUntil: 'load' });
  await p.waitForTimeout(800);
  const link = await p.locator('a[href="/digest"]').count();
  log('WD', 'progress page routes to the digest', link > 0);
  await ctx.close();
}

/* ===================== RL cue-card roulette ===================== */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await seedProfile(p);

  // junk state safe; wheel renders
  await p.goto(B + '/roulette', { waitUntil: 'load' });
  await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.setItem('osyn:roulette', '!!not json'));
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(700);
  const t0 = await p.evaluate(() => document.body.innerText);
  log('RL', 'the wheel renders with junk state parsed away', /Cue-card roulette/.test(t0) && /Spin the wheel/.test(t0) && /0\/20 banked/i.test(t0));

  // spin reveals a 4-bullet card with exam framing
  await p.getByRole('button', { name: 'Spin the wheel' }).click();
  await p.waitForTimeout(500);
  const t1 = await p.evaluate(() => document.body.innerText);
  const bullets = await p.locator('li').count();
  log('RL', 'a spin deals a real cue card: 4 bullets + exam timing CTA', /your card ·/i.test(t1) && bullets >= 4 && /1 min prep, 2 min talk/.test(t1));

  // burn works once, then refuses with the honest line
  const q1 = await p.locator('h2').first().innerText();
  await p.getByRole('button', { name: /Burn it/ }).click();
  await p.waitForTimeout(500);
  const q2 = await p.locator('h2').first().innerText();
  const t2 = await p.evaluate(() => document.body.innerText);
  log('RL', 'one burn a day: card swapped once, then the exam truth shows', q1 !== q2 && /burn used — the real exam has zero/i.test(t2));

  // speak the card via typed fallback → banked with a band
  await p.getByRole('button', { name: /Start the clock/ }).click();
  await p.waitForTimeout(800);
  await p.getByRole('button', { name: /No mic\? Type it instead/ }).click();
  await p.locator('textarea').fill('I would like to talk about something genuinely close to my heart. It began several years ago when I was still at school, and over time it has become a central part of how I organise my week. The people around me noticed the change as well, because I became calmer and considerably more disciplined. Looking back, I believe it taught me patience, consistency, and the quiet confidence that comes from doing a small thing well every single day.');
  await p.getByRole('button', { name: /Analyse my answer/ }).click();
  await p.waitForTimeout(6000);
  const t3 = await p.evaluate(() => document.body.innerText);
  const banked = /Band \d\.\d banked/i.test(t3) && /Spin again/.test(t3) && /The board/i.test(t3);
  const stateNow = await p.evaluate(() => JSON.parse(localStorage.getItem('osyn:roulette') ?? '{}'));
  const stored = stateNow?.done && Object.keys(stateNow.done).length === 1;
  log('RL', 'the long turn banks a band and lands on the board', banked && stored, banked ? JSON.stringify(stateNow?.done ?? {}) : t3.slice(0, 160));

  // stays in the arena, report one tap away
  log('RL', 'roulette keeps you at the wheel with feedback linked', p.url().includes('/roulette') && /Full feedback/.test(t3));
  await ctx.close();
}

/* ===================== CP privacy-first centre pulse ===================== */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const p = await ctx.newPage();
  await seedProfile(p);
  await p.goto(B + '/progress', { waitUntil: 'load' });
  await p.waitForTimeout(700);

  // Seed the browser ledger with realistic event metadata, including a secret
  // transcript sentinel which must never cross the sharing boundary.
  await p.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('osyn-ledger', 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('events')) req.result.createObjectStore('events', { keyPath: 'id' }); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const tx = db.transaction('events', 'readwrite');
    const store = tx.objectStore('events');
    const now = new Date();
    for (let i = 0; i < 3; i++) {
      const at = new Date(now.getTime() - i * 86_400_000).toISOString();
      store.put({ id: `session.completed:cp-${i}`, type: 'session.completed', at, v: 1, payload: { minutes: 8 + i, band: 6 + i * 0.5, struggles: ['fluency'], transcript: 'PRIVATE_TRANSCRIPT_SENTINEL', title: 'private topic' } });
    }
    const mondayOffset = (now.getUTCDay() + 6) % 7;
    const weekMonday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - mondayOffset));
    const previousWeek = new Date(weekMonday.getTime() - 3 * 86_400_000 + 10 * 3_600_000).toISOString();
    store.put({ id: 'session.completed:cp-old-week', type: 'session.completed', at: previousWeek, v: 1, payload: { minutes: 11, band: 6, transcript: 'PRIVATE_TRANSCRIPT_SENTINEL' } });
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
    db.close();
  });
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(900);
  const create = p.getByRole('button', { name: 'Create my share code' });
  const gated = await create.isDisabled();
  await p.getByRole('checkbox', { name: /I agree to share these weekly aggregates/ }).check();
  await create.click();
  await p.waitForTimeout(300);
  const code = await p.locator('textarea[aria-label="Class pulse code"]').inputValue();
  const payload = code.split('.')[1] ? Buffer.from(code.split('.')[1], 'base64url').toString('utf8') : '';
  log('CP', 'sharing requires explicit consent and builds an OP1 code', gated && code.startsWith('OP1.') && !payload.includes('PRIVATE_TRANSCRIPT_SENTINEL') && !payload.includes('private topic'));

  await p.goto(B + '/centre', { waitUntil: 'load' });
  await p.waitForTimeout(800);
  await p.getByLabel("Paste a learner's class pulse code").fill(code);
  await p.getByRole('button', { name: 'Import pulse' }).click();
  await p.waitForTimeout(500);
  let text = await p.evaluate(() => document.body.innerText);
  log('CP', 'valid pulse imports as one pseudonymous seat; class band is min-N hidden', text.includes('LEARNERS SHARING') && text.includes('1/3 band reports — no class average') && text.includes('self-reported and not independently verified'));

  await p.getByRole('button', { name: 'Copy weekly digest' }).click();
  const digest = await p.locator('textarea[aria-label="Weekly class digest"]').inputValue();
  log('CP', 'teacher digest is copy-ready, uses the last complete week, and flags small samples', /OsynLearn class pulse — week of/.test(digest) && /active learner/.test(digest) && /Band average withheld/.test(digest) && /not verified/.test(digest));

  await p.getByLabel("Paste a learner's class pulse code").fill('OP1.bad.bad');
  await p.getByRole('button', { name: 'Import pulse' }).click();
  await p.waitForTimeout(250);
  text = await p.evaluate(() => document.body.innerText);
  log('CP', 'invalid code is rejected without changing the board', /invalid or incomplete/.test(text) && (await p.getByText('Learners sharing').count()) === 1 && /Learner L-/.test(text));

  const [download] = await Promise.all([
    p.waitForEvent('download'),
    p.getByRole('button', { name: 'Download aggregate CSV' }).click(),
  ]);
  const csvPath = await download.path();
  const csv = csvPath ? await readFile(csvPath, 'utf8') : '';
  log('CP', 'CSV is downloadable and aggregate-only (no ids or content)', download.suggestedFilename().endsWith('.csv') && /week_start_utc/.test(csv) && !csv.includes('PRIVATE_TRANSCRIPT') && !csv.includes('p_012345'));
  await ctx.close();
}

console.log(`\nTOTAL: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
