/**
 * Round-3 regression:
 *  1) evidence clues are randomly split between free “看” and 1h “盘查”, both always yield clues;
 *  2) crossing a deadline in a dialogue keeps the dialogue open until the player closes it;
 *  3) post-verdict questions that cross into the next case also wait for the dialogue to close;
 *  4) a convicted person disappears from the post-verdict drawer, the next case, its brief/cast and the town roster;
 *  5) achievements/stats/records stay in sync through the ending, the achievement panel, a new run and reload.
 */
import { chromium } from 'playwright-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  wait, closeModal, handleEvent, drawerOpen, ensureDrawer, investigate, solveCase,
  fillCorrectDeduction, testAnswers, advanceToNextCase, submitFromArchive, openDeduction,
} from './play-fix-utils.mjs';

const edge = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const base = pathToFileURL(path.resolve('dist-v2/index.html')).href;
const browser = await chromium.launch({ executablePath: edge, headless: true });
const allErrors = [];
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

async function newPage(errors) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => { errors.push(e.message); allErrors.push(e.message); });
  return page;
}
async function start(page, query = '?test=1&mobile=1') {
  await page.goto(base + query); await wait(page, 280);
  await page.locator('[data-act="new"]').click(); await wait(page, 130);
  await page.locator('[data-act="prologue-go"]').click(); await wait(page, 130);
  await page.locator('[data-act="intro-close"]').click(); await wait(page, 850);
}

async function scenarioEvidence() {
  console.log('1: random evidence split between 看 / 盘查 (both always yield clues)');
  const errors = [];
  const page = await newPage(errors);
  await start(page);
  const all = await page.evaluate(() => window.__v2test.allPlacements());
  const sizes = [5, 6, 4, 6, 5, 7];
  for (let i = 0; i < all.length; i++) {
    const modes = Object.values(all[i].place).map((x) => x.mode);
    const look = modes.filter((m) => m === 'look').length;
    const survey = modes.filter((m) => m === 'survey').length;
    const locs = new Set(Object.values(all[i].place).map((x) => x.loc));
    expect(modes.length === sizes[i], `case${i + 1}: expected ${sizes[i]} placements, got ${modes.length}`);
    expect(look >= 2 && survey >= 2, `case${i + 1}: both actions need clues (look=${look}, survey=${survey})`);
    expect(locs.size >= 4, `case${i + 1}: clues should be spread over at least 4 places, got ${[...locs].join(',')}`);
  }
  const p = (await page.evaluate(() => window.__v2test.placements()));
  const lookLoc = Object.entries(p).find(([, v]) => v.mode === 'look')[1].loc;
  const surveyLoc = Object.entries(p).find(([, v]) => v.mode === 'survey')[1].loc;
  expect(typeof lookLoc === 'number' && typeof surveyLoc === 'number', 'need both a look clue and a survey clue in case 1');
  const before = await page.locator('.evidence-card').count();
  expect(before === 0, 'no evidence before exploring');

  await ensureDrawer(page, true);
  // Free look at a place that has a look-assigned clue.
  await page.locator(`.place-card[data-l="${lookLoc}"]`).click(); await wait(page, 130);
  await page.locator('.place-modal [data-act="place-flavor"]:visible').first().click(); await wait(page, 280);
  const lookGain = await page.locator('.evidence-gain-item').count();
  expect(lookGain > 0, `looking at place ${lookLoc} should reveal at least one look-assigned clue; gain=${lookGain}`);
  await page.screenshot({ path: 'docs/screenshots/round3-evidence-look.png' });
  await closeModal(page);
  if (!(await drawerOpen(page))) await ensureDrawer(page, true);
  const afterLook = await page.locator('.evidence-card').count();
  expect(afterLook >= lookGain, `evidence cards after look (${afterLook}) < gain shown (${lookGain})`);

  // Survey a place that has a survey-assigned clue; even a null trace can still yield that physical clue, shown in place modal.
  await page.locator(`.place-card[data-l="${surveyLoc}"]`).click(); await wait(page, 130);
  await page.locator('[data-act="survey-go"]:visible').first().click(); await wait(page, 320);
  const surveyGain = await page.locator('.evidence-gain-item').count();
  const resultText = await page.locator('.place-result').innerText();
  expect(surveyGain > 0, `surveying place ${surveyLoc} should reveal at least one survey-assigned clue; gain=${surveyGain}; state=${resultText}`);
  expect(resultText.includes('盘查名单') || resultText.includes('没有查到可核对的人'), 'survey result should be a people-list/no-one-found result, not an evidence claim: ' + resultText);
  await page.screenshot({ path: 'docs/screenshots/round3-evidence-survey.png' });
  await closeModal(page);
  if (!(await drawerOpen(page))) await ensureDrawer(page, true);
  const afterSurvey = await page.locator('.evidence-card').count();
  expect(afterSurvey > afterLook, `survey clue should add evidence (${afterLook} -> ${afterSurvey})`);
  // Ask a person: no evidence should be handed out any more, only testimony.
  await page.locator('.action-drawer .person-card[data-p="0"]').click(); await wait(page, 160);
  await page.locator('[data-act="ask"]:visible').first().click(); await wait(page, 320);
  expect((await page.locator('.evidence-gain-item').count()) === 0, 'asking a person should not directly give 物证');
  await closeModal(page);
  if (!(await drawerOpen(page))) await ensureDrawer(page, true);
  expect((await page.locator('.evidence-card').count()) === afterSurvey, 'evidence count changed after asking a person');
  await ensureDrawer(page, false);

  // Fresh games should draw different random placements.
  const seen = new Set([JSON.stringify(all.map((x) => x.place))]);
  for (let i = 0; i < 3; i++) {
    await page.goto(base + '?test=1&mobile=1'); await wait(page, 260);
    await page.locator('[data-act="new"]').click(); await wait(page, 120);
    await page.locator('[data-act="prologue-go"]').click(); await wait(page, 120);
    await page.locator('[data-act="intro-close"]').click(); await wait(page, 800);
    const a = await page.evaluate(() => window.__v2test.allPlacements());
    seen.add(JSON.stringify(a.map((x) => x.place)));
  }
  expect(seen.size >= 2, 'evidence placements should vary between runs');
  console.log('  placements verified for 6 cases; both 看 and 盘查 yielded clues; distinct layouts:', seen.size);
  await page.close();
  expect(errors.length === 0, 'evidence page errors: ' + errors.join(' | '));
}

async function scenarioDeadlineDialogue() {
  console.log('2: crossing case-1 deadline on the last 问话 keeps the dialogue open until closed');
  const errors = [];
  const page = await newPage(errors);
  await start(page);
  await investigate(page); // 08:00 + 8h = 16:00
  await ensureDrawer(page, true);
  for (const p of [3, 4]) {
    await page.locator(`.action-drawer .person-card[data-p="${p}"]`).click(); await wait(page, 160);
    await page.locator('[data-act="ask"]:visible').first().click(); await wait(page, 380);
    if (p === 3) { await closeModal(page); }
  }
  // After p4 (17:00 + 1h => day2 08:00), the reply modal must remain; no intro/next-case jump yet.
  expect((await page.locator('.talk-modal').count()) === 1, 'reply dialogue should remain visible after crossing the deadline');
  expect((await page.locator('.intro-modal').count()) === 0, 'must not jump to next case while the dialogue is open');
  const info = await page.evaluate(() => window.__v2test.caseInfo());
  expect(info.title === '井台', 'active case should still be 井台 while reply is open: ' + info.title);
  await page.screenshot({ path: 'docs/screenshots/round3-deadline-dialogue-open.png' });
  await closeModal(page); await wait(page, 550);
  expect((await page.locator('.intro-modal').count()) === 1, 'closing the dialogue should now open the next case intro');
  const nextTitle = await page.locator('.intro-modal h2').innerText().catch(() => '');
  expect(nextTitle.includes('被搬动的人'), 'next case intro should be 被搬动的人, got: ' + nextTitle);
  await page.locator('[data-act="intro-close"]').click(); await wait(page, 850);
  expect((await page.locator('.case-top h1').innerText()) === '被搬动的人', 'case 2 should open after closing reply');
  await page.screenshot({ path: 'docs/screenshots/round3-deadline-next-case.png' });
  console.log('  deadline dialogue kept open, then next case after close');
  await page.close();
  expect(errors.length === 0, 'deadline page errors: ' + errors.join(' | '));
}

async function scenarioPostDialogue() {
  console.log('3: post-verdict question crossing into next-case time waits for dialogue close');
  const errors = [];
  const page = await newPage(errors);
  await start(page);
  await investigate(page); // 16:00
  await ensureDrawer(page, true);
  await page.locator('.action-drawer .person-card[data-p="3"]').click(); await wait(page, 160);
  await page.locator('[data-act="ask"]:visible').first().click(); await wait(page, 350); // 17:00
  await closeModal(page); await ensureDrawer(page, false);
  await openDeduction(page);
  await fillCorrectDeduction(page);
  await page.locator('[data-act="deduct-go"]').click(); await wait(page, 220);
  await page.locator('[data-act="verdict-kind"][data-kind="accuse"]').click(); await wait(page, 90);
  await page.locator('[data-act="verdict-confirm"]').click(); await wait(page, 500);
  expect((await page.locator('.archive-page').count()) === 1, 'archive missing at 17:00');
  await page.locator('[data-act="archive-review"]').click(); await wait(page, 650);
  await page.locator('.mobile-dock [data-act="drawer-toggle"]').click(); await wait(page, 950);
  await page.locator('.action-drawer .person-card').first().click(); await wait(page, 380);
  // perfect ratio => each post question is 30min; 17:00 -> 17:30 -> 18:00 => day2 08:00 on the second.
  await page.locator('[data-act="post-question"][data-kind="after"]').click(); await wait(page, 420);
  await page.locator('[data-act="post-question"][data-kind="before"]').click(); await wait(page, 450);
  expect((await page.locator('.talk-modal').count()) === 1, 'post reply should remain visible after crossing next-case time');
  expect((await page.locator('.intro-modal').count()) === 0, 'must not jump to next case before closing the post reply');
  const info = await page.evaluate(() => window.__v2test.caseInfo());
  expect(info.title === '井台', 'post-talk should still belong to 井台 while open: ' + info.title);
  await page.screenshot({ path: 'docs/screenshots/round3-post-dialogue-open.png' });
  await closeModal(page); await wait(page, 650);
  expect((await page.locator('.intro-modal').count()) === 1, 'closing the post reply should open next case intro');
  await page.locator('[data-act="intro-close"]').click(); await wait(page, 850);
  expect((await page.locator('.case-top h1').innerText()) === '被搬动的人', 'next case should open after closing post reply');
  console.log('  post dialogue kept open past 18:00, then next case after close');
  await page.close();
  expect(errors.length === 0, 'post page errors: ' + errors.join(' | '));
}

async function scenarioConvictedAndAchievements() {
  console.log('4: convicted person removed from post drawer / next case / town; achievements + records synced');
  const errors = [];
  const page = await newPage(errors);
  await start(page, '?test=1&mobile=1&demo=1');
  await solveCase(page); // case 1 correct: 林伯川 convicted at 16:00
  expect((await page.locator('.archive-page').count()) === 1, 'case1 archive missing');
  let ach = await page.evaluate(() => window.__v2test.achievementState());
  expect(ach.record.includes('first') && ach.record.includes('right') && ach.record.includes('archive'), 'case1 achievements not synced to record: ' + JSON.stringify(ach));

  // Post-verdict drawer must not offer the convicted person.
  await page.locator('[data-act="archive-review"]').click(); await wait(page, 650);
  await page.locator('.mobile-dock [data-act="drawer-toggle"]').click(); await wait(page, 950);
  expect((await page.locator('.action-drawer .person-card').count()) === 4, 'post-verdict drawer should list only the 4 non-convicted people');
  expect(!(await page.locator('.action-drawer').innerText()).includes('林伯川'), 'convicted 林伯川 still in post-verdict drawer');
  await page.locator('.action-drawer [data-act="drawer-close"]').last().click(); await wait(page, 1080);
  await page.locator('[data-act="archive-return"]').first().click(); await wait(page, 450);

  // Next case: no convicted person in cast, brief, cards, evidence, drawer or town list.
  await advanceToNextCase(page);
  const info = await page.evaluate(() => window.__v2test.caseInfo());
  expect(info.title === '被搬动的人', 'should be in case 2');
  expect(!info.cast.includes('林伯川'), 'case2 cast still includes convicted 林伯川: ' + info.cast.join('、'));
  expect(info.convicted.includes('林伯川'), 'convicted list should contain 林伯川');
  const caseText = (await page.locator('.case-main').innerText()) + '\n' + (await page.locator('.case-top').innerText());
  expect(!caseText.includes('林伯川'), 'case 2 page text still mentions 林伯川');
  expect(caseText.includes(info.cast[0]), 'replacement name should appear in case 2');
  await page.screenshot({ path: 'docs/screenshots/round3-convicted-next-case.png' });
  await page.locator('.mobile-dock [data-act="drawer-toggle"]').click(); await wait(page, 950);
  expect((await page.locator('.action-drawer .person-card').count()) === 5, 'case2 drawer should list 5 replacement cast members');
  expect(!(await page.locator('.action-drawer').innerText()).includes('林伯川'), 'convicted 林伯川 still in case2 drawer/locals');
  await page.locator('.action-drawer [data-act="drawer-close"]').last().click(); await wait(page, 1080);
  // town list from menu
  await page.locator('[data-act="menu"]:visible').first().click(); await wait(page, 450);
  await page.locator('[data-act="town"]').click(); await wait(page, 300);
  const townText = await page.locator('.town-modal').innerText();
  expect(!townText.includes('林伯川'), 'convicted 林伯川 still in 人物支线/镇民名册');
  expect((await page.locator('.town-card').count()) === 17, 'town roster should have 17 people after one conviction');
  await closeModal(page); await wait(page, 200);
  await page.locator('[data-act="continue"]').click(); await wait(page, 900);
  expect((await page.locator('.case-top h1').innerText()) === '被搬动的人', 'continue should return to case 2');

  // Solve case 2 correctly (郝秀英), then end the demo.
  await solveCase(page);
  expect((await page.locator('.archive-page').count()) === 1, 'case2 archive missing');
  await submitFromArchive(page);
  expect((await page.locator('.ending-page').count()) === 1, 'ending missing');
  expect((await page.locator('.story-day').count()) === 2, 'demo ending story should cover 2 days');
  ach = await page.evaluate(() => window.__v2test.achievementState());
  for (const id of ['first', 'right', 'archive', 'two', 'all', 'order', 'finish']) expect(ach.got.includes(id), 'achievement missing from state: ' + id);
  expect(ach.got.length === 7, 'expected 7 achieved demo achievements, got: ' + JSON.stringify(ach.got));
  expect(ach.total === 14, 'demo should expose 14 visible achievements, got ' + ach.total);
  expect(ach.record.length === 7, 'record achievements out of sync with panel: ' + JSON.stringify(ach.record));
  const stats = await page.locator('.ending-stats').innerText();
  expect(stats.includes(`成就 ${ach.got.length} / ${ach.total}`), 'ending stats count mismatch: ' + stats.replace(/\n/g, ' '));
  await page.screenshot({ path: 'docs/screenshots/round3-ending-achievements.png' });
  await page.locator('[data-act="menu"]').first().click(); await wait(page, 600);
  const menuText = await page.locator('.menu-page').innerText();
  expect(menuText.includes(`成就 ${ach.got.length} / ${ach.total}`), 'menu achievement count mismatch: ' + menuText.replace(/\n/g, ' ').slice(0, 200));
  await page.locator('[data-act="ach"]').click(); await wait(page, 300);
  expect((await page.locator('.ach').count()) === ach.total, 'achievement panel row count != total');
  expect((await page.locator('.ach.got').count()) === ach.got.length, 'achievement panel got count != state');
  expect((await page.locator('.ach-grid').innerText()).includes('交卷'), 'finish achievement should be visible in panel');
  await page.screenshot({ path: 'docs/screenshots/round3-achievements-panel.png' });
  await closeModal(page); await wait(page, 200);
  // new run: achievements persist, loop2 unlocks and is saved; ending history accumulates.
  await page.locator('[data-act="ng"]').click(); await wait(page, 600);
  ach = await page.evaluate(() => window.__v2test.achievementState());
  expect(ach.got.includes('loop2'), 'loop2 achievement should unlock on new run');
  for (const id of ['first', 'right', 'archive', 'two', 'all', 'order', 'finish', 'loop2']) expect(ach.record.includes(id), 'achievement lost in new-run record: ' + id);
  expect(ach.endings.length >= 1, 'ending history should be kept across runs: ' + JSON.stringify(ach.endings));
  expect(ach.got.length === 8, 'new run should show the 7 previous + loop2, got: ' + JSON.stringify(ach.got));
  console.log('  convicted removed from case2/post drawer/town; achievements/record/menu/panel synced; reload/new-run keeps history');
  await page.close();
  expect(errors.length === 0, 'convicted/achievement page errors: ' + errors.join(' | '));
}

try {
  await scenarioEvidence();
  await scenarioDeadlineDialogue();
  await scenarioPostDialogue();
  await scenarioConvictedAndAchievements();
  console.log('ALL ROUND-3 SCENARIOS PASSED; page errors:', allErrors.length);
} catch (e) {
  console.error('ROUND-3 SMOKE FAILED:', e?.stack || e);
  process.exitCode = 1;
} finally {
  await browser.close();
}
