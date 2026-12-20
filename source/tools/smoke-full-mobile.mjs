/**
 * Full six-case campaign on a portrait phone viewport.
 * Covers reading screens, drawer bound, evidence display, one-shot deduction,
 * archive (no per-case truth), post-verdict dialogue, archive index, overall ending story.
 */
import { chromium } from 'playwright-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { wait, solveCase, advanceToNextCase, submitFromArchive, ensureDrawer, testAnswers } from './play-fix-utils.mjs';

const edge = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await chromium.launch({ executablePath: edge, headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const url = pathToFileURL(path.resolve('dist-v2/index.html')).href + '?test=1&mobile=1';
const screenshots = [];
const shot = async (name) => {
  const metrics = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight }));
  if (metrics.sw > metrics.iw) throw new Error(`${name}: horizontal overflow ${metrics.sw} > ${metrics.iw}`);
  await page.screenshot({ path: `docs/screenshots/full-mobile-${name}.png` });
  screenshots.push({ name, ...metrics });
};

await page.goto(url); await wait(page, 300); await shot('menu');
await page.locator('[data-act="new"]').click(); await wait(page, 120);
await page.locator('[data-act="prologue-go"]').click(); await wait(page, 120);
await page.locator('[data-act="intro-close"]').click(); await wait(page, 900);

// #2/#1 regression: drawer must open as a viewport-fixed panel even when the dossier is scrolled to the bottom.
await page.locator('.case-foot').scrollIntoViewIfNeeded(); await wait(page, 220);
await page.locator('.mobile-dock [data-act="drawer-toggle"]').click(); await wait(page, 950);
const drawerBox = await page.locator('.action-drawer').evaluate((el) => el.getBoundingClientRect().toJSON());
const footBox = await page.locator('.drawer-foot').evaluate((el) => el.getBoundingClientRect().toJSON());
if (Math.abs(drawerBox.top) > 1 || Math.abs(drawerBox.bottom - 844) > 1) throw new Error('drawer is not viewport-fixed: ' + JSON.stringify(drawerBox));
if (footBox.bottom > 844 + 1 || footBox.bottom < 844 - 3) throw new Error('drawer footer is not bounded to the viewport bottom: ' + JSON.stringify(footBox));
await shot('drawer');
await page.locator('.action-drawer [data-act="drawer-close"]').last().click(); await wait(page, 1080);
await page.evaluate(() => window.scrollTo(0, 0)); await wait(page, 200);

// Confirmation on abandoning a case; cancel keeps the day.
await page.locator('.mobile-dock [data-act="drawer-toggle"]').click(); await wait(page, 900);
await page.locator('.action-drawer [data-act="wait"]').click(); await wait(page, 200);
if (!(await page.locator('.confirm-modal').count())) throw new Error('wait confirmation missing');
const confirmText = await page.locator('.confirm-modal').innerText();
if (!/存疑|归档/.test(confirmText)) throw new Error('wait confirmation does not explain consequence');
await shot('confirm-wait');
await page.locator('.confirm-modal [data-act="close"]').click(); await wait(page, 200);
if (!(await page.locator('.case-top h1').count())) throw new Error('cancelling wait left case page');
await page.locator('.action-drawer [data-act="drawer-close"]').last().click(); await wait(page, 1080);

let flowCases = 0;
for (let i = 0; i < 6; i++) {
  flowCases++;
  const title = await page.locator('.case-top h1').innerText();
  await wait(page, 500);
  await shot(`case${i + 1}-top`);
  const { evidenceCount } = await solveCase(page, { screenshot: i === 0 ? () => shot('deduction') : undefined });
  if (evidenceCount < 3) throw new Error(`${title}: too little evidence (${evidenceCount})`);
  if (!(await page.locator('.archive-sealed').count())) throw new Error(`${title}: no archive sealed notice`);
  if (await page.locator('.case-recon, .archive-truth').count()) throw new Error(`${title}: per-case truth shown too early`);
  await wait(page, 250); await shot(`archive${i + 1}`);
  console.log(`${i + 1} ${title}: evidence=${evidenceCount} archive=ok`);

  if (i === 0) {
    // Post-verdict deep dive: ratio-based discount visible + clock advances only 30min.
    await page.locator('[data-act="archive-review"]').click(); await wait(page, 600);
    if (await page.locator('.case-foot [data-act="wait"]').count()) throw new Error('post-verdict case still offers wait');
    await page.locator('.mobile-dock [data-act="drawer-toggle"]').click(); await wait(page, 950);
    await page.locator('.action-drawer .person-card').first().click(); await wait(page, 450);
    const bonus = await page.locator('.post-bonus').innerText();
    if (!bonus.includes('100%')) throw new Error('post bonus ratio missing: ' + bonus);
    const choices = await page.locator('.talk-modal .choices').innerText();
    if (!choices.includes('30 分钟')) throw new Error('perfect deduction did not discount post question to 30min: ' + choices);
    await shot('post-talk');
    await page.locator('.modal-x:visible').last().click(); await wait(page, 250);
    await page.locator('.action-drawer [data-act="drawer-close"]').last().click(); await wait(page, 1080);
    await page.locator('[data-act="archive-return"]').first().click(); await wait(page, 500);
  }
  if (i < 5) await advanceToNextCase(page);
}
if (flowCases !== 6) throw new Error('not all six cases ran');

await submitFromArchive(page);
const endingTitle = await page.locator('.ending-page h1').innerText();
const endingStats = (await page.locator('.ending-stats').innerText()).replace(/\n/g, ' ');
console.log('ending:', JSON.stringify({ endingTitle, endingStats }));
if (!/卷宗合上|试玩结束/.test(endingTitle)) throw new Error('ending title missing: ' + endingTitle);
if (!(await page.locator('.ending-review').count())) throw new Error('ending review missing');
if ((await page.locator('.review-row').count()) !== 6) throw new Error('ending review row count mismatch');
const reviewMetrics = await page.locator('.review-metrics').innerText();
for (const label of ['判决站得住', '推演成立', '已结案', '已用时间', '推演提示']) {
  if (!reviewMetrics.includes(label)) throw new Error('ending review metric missing: ' + label);
}
if ((await page.locator('.story-day').count()) !== 6) throw new Error('ending overall story should have six days');
if (!(await page.locator('.story-red').count())) throw new Error('ending overall story missing red highlights');
if (!(await page.locator('.ending-story').innerText()).includes('完整剧情')) throw new Error('ending story heading missing');
await shot('ending');
await page.locator('.ending-story').scrollIntoViewIfNeeded(); await wait(page, 250); await shot('ending-story');
await page.screenshot({ path: 'docs/screenshots/full-mobile-ending-full.png', fullPage: true });

await page.locator('[data-act="menu"]').first().click(); await wait(page, 700);
await page.locator('[data-act="archive-index"]').click(); await wait(page, 300);
const cards = await page.locator('.archive-index-card').count();
await shot('archive-index');
if (cards !== 6) throw new Error(`expected 6 archive cards, got ${cards}`);
console.log('screenshots:', screenshots.length, 'errors:', errors);
await browser.close();
if (errors.length) process.exit(1);
