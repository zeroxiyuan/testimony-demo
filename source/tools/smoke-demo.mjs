import { chromium } from 'playwright-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { wait, solveCase, advanceToNextCase, submitFromArchive } from './play-fix-utils.mjs';

const edge = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await chromium.launch({ executablePath: edge, headless: true });
for (const [label, w, h, mobile] of [['desktop', 1200, 900, false], ['landscape', 844, 390, true], ['portrait', 390, 844, true]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const shot = async (name) => { await page.screenshot({ path: `docs/screenshots/demo-${label}-${name}.png` }); };
  const url = pathToFileURL(path.resolve('dist-v2/index.html')).href + `?demo=1${mobile ? '&mobile=1' : ''}&test=1`;
  await page.goto(url); await wait(page, 250); await shot('menu');
  console.log(label, 'menu', await page.locator('.demo-chip').innerText());
  await page.locator('[data-act="new"]').click(); await wait(page, 100); await page.locator('[data-act="prologue-go"]').click(); await wait(page, 100); await page.locator('[data-act="intro-close"]').click(); await wait(page, 850);
  for (let i = 0; i < 2; i++) {
    const title = await page.locator('.case-top h1').innerText();
    const clock = (await page.locator('.clock').innerText()).replace(/\n/g, ' | ');
    console.log(label, 'case', i + 1, title, '::', clock);
    if (i === 1) await shot('case2');
    const { evidenceCount } = await solveCase(page);
    await shot(`archive${i + 1}`);
    if (!(await page.locator('.archive-sealed').count())) throw new Error(label + ': archive sealed notice missing');
    if (await page.locator('.case-recon, .archive-truth').count()) throw new Error(label + ': per-case truth leak');
    const bar = (await page.locator('.archive-bar').innerText()).replace(/\n/g, ' / ');
    console.log(label, 'archive', i + 1, 'evidence=' + evidenceCount, 'bar:', bar);
    if (i === 0) {
      await advanceToNextCase(page);
      const t2 = await page.locator('.case-top h1').innerText().catch(() => 'no case');
      console.log(label, 'next case', t2);
      if (!/被搬动的人/.test(t2)) throw new Error(label + ': wrong next case');
    } else {
      if (await page.locator('[data-act="archive-wait"]').count()) throw new Error(label + ': wait exists on last case');
      await submitFromArchive(page);
      await shot('ending');
      const h1 = await page.locator('.ending-page h1').innerText();
      const stats = (await page.locator('.ending-stats').innerText()).replace(/\n/g, ' ');
      console.log(label, 'ending', h1, stats);
      if ((await page.locator('.story-day').count()) !== 2) throw new Error(label + ': ending story must cover two days');
      if (!(await page.locator('.story-red').count())) throw new Error(label + ': ending story has no red highlights');
      if (!(await page.locator('.ending-review').count())) throw new Error(label + ': ending review missing');
    }
  }
  await page.locator('[data-act="menu"]').first().click(); await wait(page, 300);
  const menuBtns = await page.locator('.menu-actions .btn').allInnerTexts();
  console.log(label, 'menu after ending', menuBtns.join(','));
  await page.locator('[data-act="archive-index"]').click(); await wait(page, 200); await shot('archive-index');
  const cards = await page.locator('.archive-index-card').count();
  console.log(label, 'archive cards', cards);
  if (cards !== 2) throw new Error(label + ': expected 2 archive cards, got ' + cards);
  console.log(label, 'errors:', errors);
  await page.close();
  if (errors.length) process.exitCode = 1;
}
await browser.close();
