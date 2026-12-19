/**
 * Desktop ending review: early hand-in after case 1.
 * Verifies the review block, six-case rows and metrics at 1200×900.
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const smoke = fs.readFileSync('tools/smoke-v2.mjs', 'utf8');
const cases = Function('return ' + smoke.match(/const cases = (\[[\s\S]*?\]);/)[1])();
const c = cases[0];
const edge = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await chromium.launch({ executablePath: edge, headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const wait = (ms = 80) => page.waitForTimeout(ms);
const close = async () => { const x = page.locator('.modal-x').last(); if (await x.count()) { await x.click({ force: true }); await wait(80); } };
await page.goto(pathToFileURL(path.resolve('dist-v2/index.html')).href + '?test=1');
await page.locator('[data-act="new"]').click(); await wait(100);
await page.locator('[data-act="prologue-go"]').click(); await wait(100);
await page.locator('[data-act="intro-close"]').click(); await wait(800);
const facts = await page.locator('.facts dt').allInnerTexts();
const values = await page.locator('.facts dd').allInnerTexts();
const time = values[facts.indexOf('死亡时刻')];
const scene = values[facts.indexOf('发现地')];
await page.locator('[data-act="drawer-toggle"]:visible').first().click(); await wait(1000);
await page.locator('.action-drawer .person-card').first().click(); await wait(150);
await page.locator('[data-act="ask"]').click(); await wait(120); await close();
for (let L = 0; L < 5; L++) {
  const card = page.locator(`.place-card[data-l="${L}"]`);
  if (!(await card.count())) continue;
  await card.click(); await wait(70);
  const go = page.locator(`[data-act="survey-go"][data-l="${L}"]`);
  if (await go.count()) { await go.click(); await wait(100); await close(); }
}
await page.locator('[data-act="drawer-close"]').last().click(); await wait(1200);
await page.locator('[data-act="verdict"]:visible').first().click(); await wait(150);
await page.locator('[data-act="deduct-time"]').filter({ hasText: time }).click();
await page.locator('[data-act="deduct-scene"]').filter({ hasText: scene }).click();
await page.locator('[data-act="deduct-method"]').filter({ hasText: c.method }).click();
await page.locator('[data-act="deduct-evidence"]').filter({ hasText: c.evidence }).click();
for (const text of c.timeline) await page.locator('[data-act="deduct-timeline"]').filter({ hasText: text }).click();
let opened = false;
for (let s = 0; s < 3 && !opened; s++) {
  const sp = page.locator('[data-act="deduct-special"]');
  if (s < await sp.count()) await sp.nth(s).click();
  await page.locator('[data-act="deduct-culprit"]').first().click();
  await page.locator('[data-act="deduct-go"]').click(); await wait(80);
  if (await page.locator('.verdict-modal').count()) opened = true;
  else if (!(await page.locator('.deduct-error').innerText().catch(() => '')).includes('案件特殊判断')) break;
}
for (let p = 0; p < 5 && !opened; p++) {
  await page.locator('[data-act="deduct-culprit"]').nth(p).click();
  await page.locator('[data-act="deduct-go"]').click(); await wait(80);
  if (await page.locator('.verdict-modal').count()) opened = true;
}
if (!opened) throw new Error('no verdict');
await page.locator('[data-act="verdict-kind"][data-kind="accuse"]').click(); await wait(70);
await page.locator('[data-act="verdict-confirm"]').click(); await wait(450);
await page.locator('[data-act="archive-submit"]').click(); await wait(220);
await page.locator('.confirm-modal [data-act="confirm-yes"]').click(); await wait(600);
if (!(await page.locator('.ending-review').count())) throw new Error('ending review missing');
if ((await page.locator('.review-row').count()) !== 6) throw new Error('expected six review rows');
const metrics = (await page.locator('.review-metrics').innerText()).replace(/\n/g, ' ');
if (!metrics.includes('推演提示') || !/1 \/ 6/.test(metrics)) throw new Error('unexpected metrics: ' + metrics);
const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight }));
if (overflow.sw > overflow.iw) throw new Error('ending review horizontal overflow');
const head = await page.locator('.review-head h2').innerText();
await page.screenshot({ path: 'docs/screenshots/full-desktop-ending-review.png', fullPage: true });
console.log('desktop ending review:', JSON.stringify({ ...overflow, head, metrics }), 'errors:', errors);
await browser.close();
if (errors.length) process.exit(1);
