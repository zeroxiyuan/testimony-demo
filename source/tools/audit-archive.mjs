import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const smoke = fs.readFileSync('tools/smoke-v2.mjs', 'utf8');
const arr = smoke.match(/const cases = (\[[\s\S]*?\]);/);
const cases = Function('return ' + arr[1])();
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const url = pathToFileURL(path.resolve('dist-v2/index.html')).href + '?test=1';
const browser = await chromium.launch({ executablePath: edge, headless: true });
const report = [];
for (const [label, w, h] of [['desktop', 1200, 900], ['small', 960, 640]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const wait = (ms = 80) => page.waitForTimeout(ms);
  const shot = async (name) => { await page.screenshot({ path: `docs/screenshots/audit2-${label}-${name}.png` }); const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight })); report.push({ view: label, name, ...o, errors: [...errors] }); console.log(label, name, o.sw > o.iw ? 'HOVERFLOW' : 'ok', errors); };
  const close = async () => { const x = page.locator('.modal-x').last(); if (await x.count()) { await x.click({ force: true }); await wait(80); } };
  await page.goto(url); await page.locator('[data-act="new"]').click(); await wait(80); await page.locator('[data-act="prologue-go"]').click(); await wait(80); await page.locator('[data-act="intro-close"]').click(); await wait(1150);
  const c = cases[0];
  const facts = await page.locator('.facts dt').allInnerTexts(); const values = await page.locator('.facts dd').allInnerTexts();
  const time = values[facts.indexOf('死亡时刻')]; const scene = values[facts.indexOf('发现地')];
  await page.locator('[data-act="drawer-toggle"]:visible').first().click(); await wait(500);
  await page.locator('.action-drawer .person-card').first().click(); await wait(80); await page.locator('[data-act="ask"]').click(); await wait(100); await close();
  for (let L = 0; L < 5; L++) { const card = page.locator(`.place-card[data-l="${L}"]`); if (!(await card.count())) continue; await card.click(); await wait(40); const go = page.locator(`[data-act="survey-go"][data-l="${L}"]`); if (await go.count()) { await go.click(); await wait(80); await close(); } }
  await page.locator('[data-act="drawer-close"]').last().click(); await wait(1150);
  await page.locator('[data-act="verdict"]:visible').first().click(); await wait(80);
  await page.locator('[data-act="deduct-time"]').filter({ hasText: time }).click();
  await page.locator('[data-act="deduct-scene"]').filter({ hasText: scene }).click();
  await page.locator('[data-act="deduct-method"]').filter({ hasText: c.method }).click();
  await page.locator('[data-act="deduct-evidence"]').filter({ hasText: c.evidence }).click();
  for (const text of c.timeline) await page.locator('[data-act="deduct-timeline"]').filter({ hasText: text }).click();
  let opened = false;
  for (let si = 0; si < 3; si++) { const sp = page.locator('[data-act="deduct-special"]'); if (si < await sp.count()) await sp.nth(si).click(); await page.locator('[data-act="deduct-culprit"]').first().click(); await page.locator('[data-act="deduct-go"]').click(); await wait(60); if (await page.locator('.verdict-modal').count()) { opened = true; break; } const err = await page.locator('.deduct-error').innerText().catch(() => ''); if (!err.includes('案件特殊判断')) break; }
  for (let p = 0; p < 5 && !opened; p++) { await page.locator('[data-act="deduct-culprit"]').nth(p).click(); await page.locator('[data-act="deduct-go"]').click(); await wait(60); if (await page.locator('.verdict-modal').count()) opened = true; }
  if (!opened) throw new Error('no verdict');
  await shot('verdict');
  await page.locator('[data-act="verdict-kind"][data-kind="accuse"]').click(); await wait(50);
  await page.locator('[data-act="verdict-confirm"]').click(); await wait(250);
  await shot('archive');
  // post-verdict case
  await page.locator('[data-act="archive-review"]').click(); await wait(500); await shot('post-case');
  await page.locator('[data-act="drawer-toggle"]:visible').first().click(); await wait(950); await shot('post-drawer');
  await page.locator('.action-drawer .person-card').first().click(); await wait(160); await shot('post-talk');
  await close(); await wait(150);
  if (await page.locator('[data-act="drawer-close"]').count()) { await page.locator('[data-act="drawer-close"]').last().click(); await wait(1150); }
  // archive index from menu
  if (await page.locator('[data-act="archive-return"]').count()) { await page.locator('[data-act="archive-return"]').first().click(); await wait(250); }
  await page.locator('[data-act="menu"]').first().click(); await wait(400);
  await page.locator('[data-act="archive-index"]').first().click(); await wait(160); await shot('archive-index');
  const card = page.locator('.archive-index-card').first();
  if (await card.count()) { await card.click(); await wait(160); await shot('prior'); await close(); await wait(100); } else { await close(); }
  // filled save slots
  await page.locator('.modal-x').last().click().catch(() => {}); await wait(100);
  await page.locator('[data-act="saves"]').first().click(); await wait(150);
  if (await page.locator('[data-act="save-slot"][data-i="0"]').isEnabled()) { await page.locator('[data-act="save-slot"][data-i="0"]').click(); await wait(500); await shot('saves-filled'); } else { await shot('saves-empty'); }
  await close(); await wait(100);
  await shot('menu-after');
  await page.close();
}
fs.writeFileSync('docs/ui-audit2.json', JSON.stringify(report, null, 2));
await browser.close();
