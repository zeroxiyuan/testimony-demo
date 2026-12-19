/**
 * Full six-case campaign on a portrait phone viewport.
 * Covers reading screens, drawer, deduction, archive, post-verdict review,
 * archive index and the final ending. Demo builds cannot run this.
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const smoke = fs.readFileSync('tools/smoke-v2.mjs', 'utf8');
const cases = Function('return ' + smoke.match(/const cases = (\[[\s\S]*?\]);/)[1])();
const edge = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await chromium.launch({ executablePath: edge, headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const url = pathToFileURL(path.resolve('dist-v2/index.html')).href + '?test=1&mobile=1';
const wait = (ms = 80) => page.waitForTimeout(ms);
const screenshots = [];
const shot = async (name) => {
  const metrics = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight }));
  if (metrics.sw > metrics.iw) throw new Error(`${name}: horizontal overflow ${metrics.sw} > ${metrics.iw}`);
  await page.screenshot({ path: `docs/screenshots/full-mobile-${name}.png` });
  screenshots.push({ name, ...metrics });
};
const close = async () => {
  const x = page.locator('.modal-x').last();
  if (await x.count()) { await x.click({ force: true }); await wait(120); }
};
const visible = (sel) => page.locator(sel).filter({ visible: true });

await page.goto(url);
await wait(300);
await shot('menu');
await page.locator('[data-act="new"]').click(); await wait(120);
await page.locator('[data-act="prologue-go"]').click(); await wait(120);
await page.locator('[data-act="intro-close"]').click(); await wait(900);

// Abandoning an active case must pass a confirmation; cancelling keeps the day.
await page.locator('[data-act="drawer-toggle"]:visible').first().click(); await wait(950);
await page.locator('.drawer-foot [data-act="wait"]').click(); await wait(250);
if (!(await page.locator('.confirm-modal').count())) throw new Error('wait: confirmation missing');
await shot('confirm-wait');
await page.locator('.confirm-modal [data-act="close"]').click(); await wait(250);
if (!(await page.locator('.case-top h1').count())) throw new Error('wait: cancelling left case page');
if (await page.locator('.confirm-modal').count()) throw new Error('wait: confirmation did not close');
await page.locator('[data-act="drawer-close"]').last().click(); await wait(1200);

for (let i = 0; i < cases.length; i++) {
  const c = cases[i];
  const facts = await page.locator('.facts dt').allInnerTexts();
  const values = await page.locator('.facts dd').allInnerTexts();
  const time = values[facts.indexOf('死亡时刻')];
  const scene = values[facts.indexOf('发现地')];
  const title = await page.locator('.case-top h1').innerText();
  await wait(700);
  await shot(`case${i + 1}-top`);
  // scroll into the dossier's cast / evidence to inspect long-form mobile layout
  if (i === 0) {
    await page.locator('.cast-grid').scrollIntoViewIfNeeded(); await wait(200); await shot('case1-cast');
    await page.locator('.leads').scrollIntoViewIfNeeded(); await wait(200); await shot('case1-leads');
    await page.evaluate(() => window.scrollTo(0, 0)); await wait(150);
  }

  await page.locator('[data-act="drawer-toggle"]:visible').first().click(); await wait(950);
  if (i === 0) await shot('drawer');
  await page.locator('.action-drawer .person-card').first().click(); await wait(150);
  if (i === 0) await shot('talk');
  await page.locator('[data-act="ask"]').click(); await wait(120); await close();
  for (let L = 0; L < 5; L++) {
    const card = page.locator(`.place-card[data-l="${L}"]`);
    if (!(await card.count())) continue;
    await card.click(); await wait(70);
    const go = page.locator(`[data-act="survey-go"][data-l="${L}"]`);
    if (await go.count()) { await go.click(); await wait(100); await close(); }
  }
  await page.locator('[data-act="drawer-close"]').last().click(); await wait(1200);
  const evCount = await page.locator('.evidence-card').count();
  if (i === 0 && evCount > 0) {
    await page.locator('.evidence-grid').scrollIntoViewIfNeeded(); await wait(250); await shot('case1-evidence');
    await page.evaluate(() => window.scrollTo(0, 0)); await wait(150);
  }

  await page.locator('[data-act="verdict"]:visible').first().click(); await wait(200);
  if (i === 0) await shot('deduction');
  await page.locator('[data-act="deduct-time"]').filter({ hasText: time }).click();
  await page.locator('[data-act="deduct-scene"]').filter({ hasText: scene }).click();
  await page.locator('[data-act="deduct-method"]').filter({ hasText: c.method }).click();
  await page.locator('[data-act="deduct-evidence"]').filter({ hasText: c.evidence }).click();
  for (const text of c.timeline) await page.locator('[data-act="deduct-timeline"]').filter({ hasText: text }).click();
  let opened = false;
  for (let s = 0; s < 3; s++) {
    const sp = page.locator('[data-act="deduct-special"]');
    if (s < await sp.count()) await sp.nth(s).click();
    await page.locator('[data-act="deduct-culprit"]').first().click();
    await page.locator('[data-act="deduct-go"]').click(); await wait(100);
    if (await page.locator('.verdict-modal').count()) { opened = true; break; }
    const err = await page.locator('.deduct-error').innerText().catch(() => '');
    if (!err.includes('案件特殊判断')) break;
  }
  for (let p = 0; p < 5 && !opened; p++) {
    await page.locator('[data-act="deduct-culprit"]').nth(p).click();
    await page.locator('[data-act="deduct-go"]').click(); await wait(100);
    if (await page.locator('.verdict-modal').count()) opened = true;
  }
  if (!opened) throw new Error(`${title}: verdict did not open`);
  if (i === 0) await shot('verdict');
  await page.locator('[data-act="verdict-kind"][data-kind="accuse"]').click(); await wait(70);
  await page.locator('[data-act="verdict-confirm"]').click(); await wait(450);
  if (!(await page.locator('.archive-page').count())) throw new Error(`${title}: archive missing`);
  await wait(400);
  await shot(`archive${i + 1}`);
  console.log(`${i + 1} ${title}: evidence=${evCount} archive=ok`);

  if (i === 0) {
    // post-verdict case page + talk, then back to archive
    await page.locator('[data-act="archive-review"]').click(); await wait(600);
    await shot('post-case');
    if (await page.locator('.case-foot [data-act="wait"]').count()) throw new Error('post-verdict case still offers wait');
    await page.locator('[data-act="drawer-toggle"]:visible').first().click(); await wait(1000);
    await shot('post-drawer');
    await page.locator('.action-drawer .person-card').first().click(); await wait(500);
    await shot('post-talk');
    await close(); await wait(250);
    if (await page.locator('[data-act="drawer-close"]').count()) { await page.locator('[data-act="drawer-close"]').last().click(); await wait(1200); }
    await page.locator('[data-act="archive-return"]').first().click(); await wait(500);
  }

  if (i < cases.length - 1) {
    await page.locator('[data-act="archive-wait"]').click(); await wait(450);
    if (!(await page.locator('.intro-modal').count())) throw new Error(`${title}: next intro missing`);
    await page.locator('[data-act="intro-close"]').click(); await wait(900);
  }
}

await page.locator('[data-act="archive-submit"]').click(); await wait(300);
if (!(await page.locator('.confirm-modal').count())) throw new Error('submit: confirmation missing');
await shot('confirm-submit');
await page.locator('.confirm-modal [data-act="confirm-yes"]').click(); await wait(700);
const endingTitle = await page.locator('.ending-page h1').innerText().catch(() => '');
const endingStats = (await page.locator('.ending-stats').innerText().catch(() => '')).replace(/\n/g, ' ');
await shot('ending');
console.log('ending:', JSON.stringify({ endingTitle, endingStats }));
if (!/卷宗合上|试玩结束/.test(endingTitle)) throw new Error('ending title missing: ' + endingTitle);
if (!(await page.locator('.ending-review').count())) throw new Error('ending review missing');
if ((await page.locator('.review-row').count()) !== cases.length) throw new Error('ending review row count mismatch');
const reviewMetrics = await page.locator('.review-metrics').innerText();
for (const label of ['判决站得住', '推演成立', '已结案', '已用时间', '推演提示']) {
  if (!reviewMetrics.includes(label)) throw new Error('ending review metric missing: ' + label);
}
console.log('ending review:', reviewMetrics.replace(/\n/g, ' '));
await page.locator('[data-act="menu"]').first().click(); await wait(700);
await page.locator('[data-act="archive-index"]').click(); await wait(300);
const cards = await page.locator('.archive-index-card').count();
await shot('archive-index');
console.log('archive cards:', cards);
if (cards !== 6) throw new Error(`expected 6 archive cards, got ${cards}`);
console.log('screenshots:', screenshots.length, 'errors:', errors);
await browser.close();
if (errors.length) process.exit(1);
