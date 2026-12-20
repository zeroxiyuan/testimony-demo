/**
 * Regression coverage for the 12-item demo bug report.
 * Runs multiple isolated pages:
 *  A. gated deduction/hints, evidence extraction display, dialogue scroll,
 *     one-shot deduction + ratio-based post cost, ending overall story.
 *  B. timed-out case reopened on day 2 for 5h, remains interactive, pauses/resumes the current case.
 *  C. timed-out case reopened on day 3 for 3h.
 *  D. force-save on pagehide / __v2SaveNow in non-test mode + reload/continue.
 */
import { chromium } from 'playwright-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  wait, closeModal, handleEvent, drawerOpen, ensureDrawer, askPeople,
  testAnswers, investigate, solveCase, submitFromArchive,
} from './play-fix-utils.mjs';

const edge = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const base = pathToFileURL(path.resolve('dist-v2/index.html')).href;
const browser = await chromium.launch({ executablePath: edge, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const allErrors = [];
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

async function newPage(errors) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => { errors.push(e.message); allErrors.push(e.message); });
  return page;
}

async function start(page, query = '?test=1&mobile=1') {
  await page.goto(base + query);
  await wait(page, 280);
  await page.locator('[data-act="new"]').click(); await wait(page, 120);
  await page.locator('[data-act="prologue-go"]').click(); await wait(page, 120);
  await page.locator('[data-act="intro-close"]').click(); await wait(page, 850);
}

async function scenarioA() {
  console.log('A: gated hints, evidence display, dialogue scroll, one-shot, post discount, ending story');
  const errors = [];
  const page = await newPage(errors);
  await start(page);

  // Background music pauses (and resumes) via the native/visibility bridge.
  const audio0 = await page.evaluate(() => window.__v2test.audioState());
  expect(audio0.has, 'music element not created');
  await page.evaluate(() => window.__v2AppBackground(true)); await wait(page, 180);
  const audio1 = await page.evaluate(() => window.__v2test.audioState());
  expect(audio1.background && audio1.paused === true, 'music did not pause in background: ' + JSON.stringify(audio1));
  await page.evaluate(() => window.__v2AppBackground(false)); await wait(page, 260);
  const audio2 = await page.evaluate(() => window.__v2test.audioState());
  expect(!audio2.background && audio2.paused === false, 'music did not resume after background: ' + JSON.stringify(audio2));
  console.log('  audio background pause/resume:', JSON.stringify(audio0), '->', JSON.stringify(audio2));

  // Before any investigation: special / timeline are locked, evidence list empty, hints must not leak.
  await page.locator('[data-act="verdict"]:visible').first().click(); await wait(page, 230);
  expect((await page.locator('.deduct-locked').count()) >= 2, 'special/timeline should be locked before investigation');
  expect((await page.locator('[data-act="deduct-special"]').count()) === 0, 'special options leaked before investigation');
  expect((await page.locator('[data-act="deduct-timeline"]').count()) === 0, 'timeline leaked before investigation');
  expect((await page.locator('[data-act="deduct-evidence"]').count()) === 0, 'evidence leaked before investigation');
  const preAns = await testAnswers(page);
  for (const [act, key] of [['deduct-time', 'time'], ['deduct-scene', 'scene'], ['deduct-method', 'method']]) {
    await page.locator(`[data-act="${act}"][data-v="${preAns[key]}"]`).click(); await wait(page, 80);
  }
  const usesBefore = (await testAnswers(page)).hintUses;
  await page.locator('.deduct-hint-trigger').click(); await wait(page, 220);
  const lockedHint = await page.locator('.deduct-hint.locked').innerText();
  expect(lockedHint.includes('线索还不够') && lockedHint.includes('先回卷宗'), 'blocked hint should tell player to investigate: ' + lockedHint);
  expect(!/沈玉兰|林伯川|账页|旧算盘|乌头碱/.test(lockedHint), 'blocked hint leaked an uninvestigated answer: ' + lockedHint);
  expect((await testAnswers(page)).hintUses === usesBefore, 'blocked hint should not consume a hint use');
  await page.screenshot({ path: 'docs/screenshots/fix-hint-locked-before-investigation.png' });
  await closeModal(page);

  // Surveying a null trace must NOT produce evidence; looking around explicitly does, and shows it.
  await ensureDrawer(page, true);
  await page.locator('.place-card[data-l="0"]').click(); await wait(page, 130);
  await page.locator('[data-act="survey-go"]').click(); await wait(page, 300);
  const placeResult = await page.locator('.place-result').innerText();
  expect(placeResult.includes('没有查到可核对的人'), 'null trace copy should say no one was found: ' + placeResult);
  expect((await page.locator('.evidence-gain-item').count()) === 0, 'null trace silently produced evidence');
  expect((await page.locator('.evidence-card').count()) === 0, 'evidence appeared without an explicit extraction');
  await page.locator('.place-modal [data-act="place-flavor"]').click(); await wait(page, 300);
  expect((await page.locator('.evidence-gain-item').count()) === 3, 'looking around 客厅 should reveal and display 3 evidence items');
  const gainNames = await page.locator('.evidence-gain-item b').allInnerTexts();
  expect(gainNames.some((x) => x.includes('药碗')), 'evidence gain display missing 药碗: ' + gainNames.join(','));
  await page.screenshot({ path: 'docs/screenshots/fix-evidence-extracted-modal.png' });
  await closeModal(page);
  if (!(await drawerOpen(page))) await ensureDrawer(page, true);
  expect((await page.locator('.evidence-card').count()) === 3, 'evidence should persist in dossier after extraction');

  // Ask p0: evidence is displayed, and the dialogue auto-scrolls to the latest line.
  await page.locator('.action-drawer .person-card[data-p="0"]').click(); await wait(page, 160);
  await page.locator('[data-act="ask"]').click(); await wait(page, 360);
  expect((await page.locator('.evidence-gain-item').count()) === 2, 'asking 林伯川 should display the 2 evidence items obtained');
  const bottomGap = async () => page.locator('.modal-card').evaluate((el) => Math.round(el.scrollHeight - el.clientHeight - el.scrollTop));
  const logGap = async () => page.locator('.dialogue-log').evaluate((el) => Math.round(el.scrollHeight - el.clientHeight - el.scrollTop));
  expect((await bottomGap()) <= 2, 'dialogue modal did not auto-scroll to the bottom');
  if (await page.locator('[data-act="follow"]:visible').count()) {
    await page.locator('[data-act="follow"]:visible').click(); await wait(page, 320);
    expect((await bottomGap()) <= 2, 'dialogue modal did not stay at the bottom after follow-up');
    expect((await logGap()) <= 2, 'dialogue log not at the bottom after follow-up');
  }
  await page.screenshot({ path: 'docs/screenshots/fix-dialogue-bottom.png' });
  await closeModal(page);
  await askPeople(page, 2, 1);
  await ensureDrawer(page, false);
  expect((await page.locator('.evidence-card').count()) === 5, 'look + ask 3 should yield 5 evidence items');
  const ans = await testAnswers(page);
  expect(ans.specialReady, 'special should unlock after 3 asks');

  // Walk a deliberately wrong complete deduction: wrong special/method/culprit/timeline/evidence, right time/scene => 2/7.
  await page.locator('[data-act="verdict"]:visible').first().click(); await wait(page, 230);
  expect((await page.locator('.deduct-locked').count()) === 0, 'special/timeline should unlock after investigation');
  const specialVals = await page.locator('[data-act="deduct-special"]').evaluateAll((els) => els.map((e) => Number(e.dataset.v)));
  const methodVals = await page.locator('[data-act="deduct-method"]').evaluateAll((els) => els.map((e) => Number(e.dataset.v)));
  const culpritVals = await page.locator('[data-act="deduct-culprit"]').evaluateAll((els) => els.map((e) => Number(e.dataset.v)));
  const evIds = await page.locator('[data-act="deduct-evidence"]').evaluateAll((els) => els.map((e) => e.dataset.id));
  await page.locator(`[data-act="deduct-special"][data-v="${specialVals.find((v) => v !== ans.special)}"]`).click(); await wait(page, 80);
  await page.locator(`[data-act="deduct-method"][data-v="${methodVals.find((v) => v !== ans.method)}"]`).click(); await wait(page, 80);
  await page.locator(`[data-act="deduct-culprit"][data-v="${culpritVals.find((v) => v !== ans.culprit)}"]`).click(); await wait(page, 80);
  for (const i of [...ans.timeline].reverse()) { await page.locator(`[data-act="deduct-timeline"][data-v="${i}"]`).click(); await wait(page, 90); }
  await page.locator(`[data-act="deduct-evidence"][data-id="${evIds.find((id) => id !== ans.evidence)}"]`).click(); await wait(page, 100);
  await page.locator('[data-act="deduct-go"]').click(); await wait(page, 260);
  expect((await page.locator('.verdict-modal').count()) === 1, 'one-shot complete (even wrong) deduction should open the verdict');
  // Closing the verdict must not roll back to an editable deduction.
  await closeModal(page); await wait(page, 150);
  await page.locator('[data-act="verdict"]:visible').first().click(); await wait(page, 220);
  expect((await page.locator('.verdict-modal').count()) === 1 && (await page.locator('.deduct-modal').count()) === 0, 'deduction was editable after being finalized');
  await page.locator('[data-act="verdict-kind"][data-kind="accuse"]').click(); await wait(page, 90);
  await page.locator('[data-act="verdict-confirm"]').click(); await wait(page, 500);
  expect((await page.locator('.archive-page').count()) === 1, 'archive missing');
  const review = await page.locator('.deduction-review').innerText();
  expect(review.includes('29%'), 'expected 2/7 = 29% deduction ratio, got: ' + review);
  expect((await page.locator('.archive-sealed').count()) === 1, 'archive sealed notice missing');
  expect((await page.locator('.case-recon, .archive-truth').count()) === 0, 'per-case truth must not appear in archive');
  console.log('  one-shot wrong deduction archived; ratio:', review.replace(/\s+/g, ' ').slice(0, 80));

  // Post-verdict cost: ratio 29% => before(base2h) ≈ 1h30m, after(base1h) => 30min; minimum 30min.
  await page.locator('[data-act="archive-review"]').click(); await wait(page, 650);
  const clockBefore = (await page.locator('.clock').innerText()).replace(/\n/g, ' ');
  await page.locator('.mobile-dock [data-act="drawer-toggle"]').click(); await wait(page, 950);
  await page.locator('.action-drawer .person-card').first().click(); await wait(page, 450);
  const bonus = await page.locator('.post-bonus').innerText();
  expect(bonus.includes('29%'), 'post bonus should show 29% ratio: ' + bonus);
  const postChoices = await page.locator('.talk-modal .choices').innerText();
  expect(postChoices.includes('1 小时 30 分钟'), 'partial ratio should cost 1h30m for a 2h base: ' + postChoices);
  expect(postChoices.includes('30 分钟'), 'post cost should bottom out at 30min: ' + postChoices);
  await page.locator('[data-act="post-question"][data-kind="before"]').click(); await wait(page, 450);
  await closeModal(page); await wait(page, 220);
  const clockAfter = (await page.locator('.clock').innerText()).replace(/\n/g, ' ');
  expect(clockAfter.includes('13:30'), '1h30m post question should advance 12:00 -> 13:30: ' + clockBefore + ' => ' + clockAfter);
  console.log('  post cost with 29% ratio:', clockBefore, '=>', clockAfter, '|', bonus.replace(/\s+/g, ' '));
  await page.locator('.action-drawer [data-act="drawer-close"]').last().click(); await wait(page, 1080);
  await page.locator('[data-act="archive-return"]').first().click(); await wait(page, 500);
  await submitFromArchive(page);
  expect((await page.locator('.story-day').count()) === 6, 'ending story should cover six days');
  expect((await page.locator('.story-red').count()) > 0, 'ending story should mark red highlights');
  expect((await page.locator('.review-row').first().innerText()).includes('推演还原 29%'), 'ending review should show ratio');
  await page.screenshot({ path: 'docs/screenshots/fix-ending-story-ratio.png' });
  console.log('  ending story: 6 days, red highlights:', await page.locator('.story-red').count(), '| errors:', errors.length);
  await page.close();
  expect(errors.length === 0, 'scenario A page errors: ' + errors.join(' | '));
}

async function waitToNextDay(page) {
  await ensureDrawer(page, true);
  await page.locator('.action-drawer [data-act="wait"]').click(); await wait(page, 250);
  await page.locator('.confirm-modal [data-act="confirm-yes"]').click(); await wait(page, 500);
  await handleEvent(page); await wait(page, 350);
  if (await page.locator('.intro-modal').count()) { await page.locator('[data-act="intro-close"]').click(); await wait(page, 850); }
}

async function scenarioB() {
  console.log('B: timed-out case reopened on day 2 for 5h; stays interactive; pauses and resumes current case');
  const errors = [];
  const page = await newPage(errors);
  await start(page);
  await waitToNextDay(page);
  expect((await page.locator('.case-top h1').innerText()) === '被搬动的人', 'case 2 should start after case 1 times out');
  await page.locator('[data-act="menu"]:visible').first().click(); await wait(page, 350);
  await page.locator('[data-act="archive-index"]').click(); await wait(page, 300);
  const row = await page.locator('.reopen-row').first().innerText();
  expect(row.includes('5 小时'), 'day-2 reopen should cost 5h: ' + row);
  await page.locator('[data-act="reopen-timed"]').first().click(); await wait(page, 250);
  const confirm = await page.locator('.confirm-modal').innerText();
  expect(confirm.includes('5 小时') && confirm.includes('不再限时') && confirm.includes('被搬动的人'), 'reopen confirmation missing consequences: ' + confirm);
  await page.locator('.confirm-modal [data-act="confirm-yes"]').click(); await wait(page, 500);
  await handleEvent(page); await wait(page, 300);
  expect((await page.locator('.case-top h1').innerText()) === '井台', 'reopened case should be 井台');
  let clock = (await page.locator('.clock').innerText()).replace(/\n/g, ' ');
  expect(clock.includes('第 2 天') && clock.includes('13:00'), 'reopen at day2 08:00 +5h should be 13:00: ' + clock);
  expect((await page.locator('.case-deadline').innerText()).includes('不再限时'), 'reopened case must show no deadline');
  const clockAtReopen = clock;
  await solveCase(page); // look+ask3 = 3h -> 16:00; still interactive and spending time as usual
  const resume = page.locator('[data-act="archive-resume"]');
  expect((await resume.count()) === 1 && (await resume.innerText()).includes('被搬动的人'), 'paused current case should be offered after the reopened case is judged');
  await resume.click(); await wait(page, 650); await handleEvent(page); await wait(page, 350);
  expect((await page.locator('.case-top h1').innerText()) === '被搬动的人', 'should resume the paused case 2');
  clock = (await page.locator('.clock').innerText()).replace(/\n/g, ' ');
  expect(clock.includes('16:00'), 'reopened case investigation should have advanced the clock to 16:00: ' + clock);
  console.log('  reopened at', clockAtReopen, '=> after 3h investigation + judged:', clock);
  await page.screenshot({ path: 'docs/screenshots/fix-reopen-resumed.png' });
  await page.close();
  expect(errors.length === 0, 'scenario B page errors: ' + errors.join(' | '));
}

async function scenarioC() {
  console.log('C: case 1 reopened on day 3 (second day after the case) costs 3h');
  const errors = [];
  const page = await newPage(errors);
  await start(page);
  await waitToNextDay(page); // day 2: 井台 failed, 被搬动的人 starts
  expect((await page.locator('.case-top h1').innerText()) === '被搬动的人', 'case 2 should start');
  await waitToNextDay(page); // day 3: 被搬动的人 failed, 两个人 starts
  expect((await page.locator('.case-top h1').innerText()) === '两个人', 'case 3 should start');
  await page.locator('[data-act="menu"]:visible').first().click(); await wait(page, 350);
  await page.locator('[data-act="archive-index"]').click(); await wait(page, 300);
  const rows = await page.locator('.reopen-row').allInnerTexts();
  expect(rows.length === 2, 'expected two timed-out cases: ' + rows.join(' || '));
  expect(rows[0].includes('3 小时'), 'case 1 on day 3 should cost 3h: ' + rows[0]);
  expect(rows[1].includes('5 小时'), 'case 2 on day 3 should cost 5h: ' + rows[1]);
  await page.locator('[data-act="reopen-timed"]').first().click(); await wait(page, 250);
  await page.locator('.confirm-modal [data-act="confirm-yes"]').click(); await wait(page, 500);
  await handleEvent(page); await wait(page, 300);
  expect((await page.locator('.case-top h1').innerText()) === '井台', 'day-3 reopen should open case 1');
  const clock = (await page.locator('.clock').innerText()).replace(/\n/g, ' ');
  expect(clock.includes('第 3 天') && clock.includes('11:00'), 'day3 08:00 +3h should be 11:00: ' + clock);
  expect((await page.locator('.case-deadline').innerText()).includes('不再限时'), 'reopened case should have no deadline');
  await page.screenshot({ path: 'docs/screenshots/fix-reopen-day3-3h.png' });
  console.log('  day-3 reopen rows:', rows.map((x) => x.replace(/\s+/g, ' ').trim()).join(' || '), '=>', clock);
  await page.close();
  expect(errors.length === 0, 'scenario C page errors: ' + errors.join(' | '));
}

async function scenarioD() {
  console.log('D: force-save in non-test mode (explicit + pagehide) survives reload and Continue');
  const errors = [];
  const page = await newPage(errors);
  await page.goto(base + '?demo=1&mobile=1'); await wait(page, 300);
  await page.evaluate(() => localStorage.clear());
  await page.reload(); await wait(page, 300);
  await page.locator('[data-act="new"]').click(); await wait(page, 120);
  await page.locator('[data-act="prologue-go"]').click(); await wait(page, 120);
  await page.locator('[data-act="intro-close"]').click(); await wait(page, 850);
  await ensureDrawer(page, true);
  await page.locator('.action-drawer .person-card[data-p="0"]').click(); await wait(page, 160);
  await page.locator('[data-act="ask"]').click(); await wait(page, 350);
  await closeModal(page);
  await ensureDrawer(page, false);
  expect((await page.locator('.clock').innerText()).includes('09:00'), 'ask one person should advance 08:00 -> 09:00');
  await page.evaluate(() => window.__v2SaveNow());
  await page.reload(); await wait(page, 450);
  await page.locator('[data-act="continue"]').click(); await wait(page, 900);
  expect((await page.locator('.case-top h1').innerText()) === '井台', 'Continue after force-save should restore case 1');
  expect((await page.locator('.clock').innerText()).includes('09:00'), 'Continue should restore the 09:00 clock');
  expect((await page.locator('.evidence-card').count()) >= 2, 'Continue should restore obtained evidence');
  // Second action, then only pagehide (as when a browser/tab is dismissed) -> still saved.
  await ensureDrawer(page, true);
  await page.locator('.action-drawer .person-card[data-p="1"]').click(); await wait(page, 160);
  await page.locator('[data-act="ask"]').click(); await wait(page, 350);
  await closeModal(page);
  await ensureDrawer(page, false);
  expect((await page.locator('.clock').innerText()).includes('10:00'), 'second ask should advance to 10:00');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload(); await wait(page, 450);
  await page.locator('[data-act="continue"]').click(); await wait(page, 900);
  expect((await page.locator('.clock').innerText()).includes('10:00'), 'pagehide force-save should survive reload');
  console.log('  force-save + pagehide both restored 09:00 / 10:00 and evidence; errors:', errors.length);
  await page.close();
  expect(errors.length === 0, 'scenario D page errors: ' + errors.join(' | '));
}

try {
  await scenarioA();
  await scenarioB();
  await scenarioC();
  await scenarioD();
  console.log('ALL BUGFIX SCENARIOS PASSED; page errors:', allErrors.length);
} catch (e) {
  console.error('BUGFIX SMOKE FAILED:', e?.stack || e);
  process.exitCode = 1;
} finally {
  await browser.close();
}
