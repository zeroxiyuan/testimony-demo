import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const smoke = fs.readFileSync('tools/smoke-v2.mjs', 'utf8');
const cases = Function('return ' + smoke.match(/const cases = (\[[\s\S]*?\]);/)[1])();
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await chromium.launch({ executablePath: edge, headless: true });
for (const [label, w, h, mobile] of [['desktop', 1200, 900, false], ['landscape', 844, 390, true], ['portrait', 390, 844, true]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const wait = (ms = 80) => page.waitForTimeout(ms);
  const shot = async (name) => { await page.screenshot({ path: `docs/screenshots/demo-${label}-${name}.png` }); };
  const close = async () => { const x = page.locator('.modal-x').last(); if (await x.count()) { await x.click({ force: true }); await wait(100); } };
  const url = pathToFileURL(path.resolve('dist-v2/index.html')).href + `?demo=1${mobile ? '&mobile=1' : ''}&test=1`;
  await page.goto(url); await wait(250); await shot('menu');
  console.log(label, 'menu', await page.locator('.demo-chip').innerText());
  await page.locator('[data-act="new"]').click(); await wait(100); await page.locator('[data-act="prologue-go"]').click(); await wait(100); await page.locator('[data-act="intro-close"]').click(); await wait(750);
  for (let i = 0; i < 2; i++) {
    const c = cases[i];
    const facts = await page.locator('.facts dt').allInnerTexts(); const values = await page.locator('.facts dd').allInnerTexts();
    const time = values[facts.indexOf('死亡时刻')]; const scene = values[facts.indexOf('发现地')];
    const title = await page.locator('.case-top h1').innerText();
    const clock = (await page.locator('.clock').innerText()).replace(/\n/g, ' | ');
    console.log(label, 'case', i + 1, title, '::', clock);
    if (i === 1) await shot('case2');
    await page.locator('[data-act="drawer-toggle"]:visible').first().click(); await wait(mobile ? 1150 : 600);
    await page.locator('.action-drawer .person-card').first().click(); await wait(100); await page.locator('[data-act="ask"]').click(); await wait(100); await close();
    for (let L = 0; L < 5; L++) { const card = page.locator(`.place-card[data-l="${L}"]`); if (!(await card.count())) continue; await card.click(); await wait(50); const go = page.locator(`[data-act="survey-go"][data-l="${L}"]`); if (await go.count()) { await go.click(); await wait(90); await close(); } }
    await page.locator('[data-act="drawer-close"]').last().click(); await wait(mobile ? 1150 : 600);
    await page.locator('[data-act="verdict"]:visible').first().click(); await wait(150);
    if (i === 0) await shot('deduction');
    await page.locator('[data-act="deduct-time"]').filter({ hasText: time }).click();
    await page.locator('[data-act="deduct-scene"]').filter({ hasText: scene }).click();
    await page.locator('[data-act="deduct-method"]').filter({ hasText: c.method }).click();
    await page.locator('[data-act="deduct-evidence"]').filter({ hasText: c.evidence }).click();
    for (const text of c.timeline) await page.locator('[data-act="deduct-timeline"]').filter({ hasText: text }).click();
    let opened = false;
    for (let si = 0; si < 3; si++) { const sp = page.locator('[data-act="deduct-special"]'); if (si < await sp.count()) await sp.nth(si).click(); await page.locator('[data-act="deduct-culprit"]').first().click(); await page.locator('[data-act="deduct-go"]').click(); await wait(70); if (await page.locator('.verdict-modal').count()) { opened = true; break; } const err = await page.locator('.deduct-error').innerText().catch(() => ''); if (!err.includes('案件特殊判断')) break; }
    for (let p = 0; p < 5 && !opened; p++) { await page.locator('[data-act="deduct-culprit"]').nth(p).click(); await page.locator('[data-act="deduct-go"]').click(); await wait(70); if (await page.locator('.verdict-modal').count()) opened = true; }
    if (!opened) throw new Error(label + ' no verdict case ' + (i + 1));
    await page.locator('[data-act="verdict-kind"][data-kind="accuse"]').click(); await wait(60); await page.locator('[data-act="verdict-confirm"]').click(); await wait(250);
    await shot(`archive${i + 1}`);
    const bar = (await page.locator('.archive-bar').innerText()).replace(/\n/g, ' / ');
    console.log(label, 'archive', i + 1, 'bar:', bar);
    if (i === 0) { await page.locator('[data-act="archive-wait"]').click(); await wait(350); await shot('intro2'); const t2 = await page.locator('.intro-modal h2').innerText().catch(() => 'no intro'); console.log(label, 'next intro', t2); await page.locator('[data-act="intro-close"]').click(); await wait(700); }
    else { console.log(label, 'wait exists', await page.locator('[data-act="archive-wait"]').count()); await page.locator('[data-act="archive-submit"]').click(); await wait(250); if (await page.locator('.confirm-modal').count()) { await page.locator('.confirm-modal [data-act="confirm-yes"]').click(); await wait(350); } await shot('ending'); const h1 = await page.locator('.ending-page h1').innerText(); const stats = (await page.locator('.ending-stats').innerText()).replace(/\n/g, ' '); console.log(label, 'ending', h1, stats); }
  }
  await page.locator('[data-act="menu"]').first().click(); await wait(300);
  const menuBtns = await page.locator('.menu-actions .btn').allInnerTexts();
  console.log(label, 'menu after ending', menuBtns.join(','));
  await page.locator('[data-act="archive-index"]').click(); await wait(200); await shot('archive-index'); console.log(label, 'archive cards', await page.locator('.archive-index-card').count());
}
await browser.close();
