import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { wait as waitPage, closeModal, solveCase, ensureDrawer } from './play-fix-utils.mjs';

const edge = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const url = pathToFileURL(path.resolve('dist-v2/index.html')).href + '?test=1';
const browser = await chromium.launch({ executablePath: edge, headless: true });
const report = [];
for (const [label, w, h] of [['desktop', 1200, 900], ['small', 960, 640]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const wait = (ms = 80) => waitPage(page, ms);
  const shot = async (name) => {
    await page.screenshot({ path: `docs/screenshots/audit2-${label}-${name}.png` });
    const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight }));
    report.push({ view: label, name, ...o, errors: [...errors] });
    console.log(label, name, o.sw > o.iw ? 'HOVERFLOW' : 'ok', errors);
  };
  await page.goto(url);
  await page.locator('[data-act="new"]').click(); await wait(80);
  await page.locator('[data-act="prologue-go"]').click(); await wait(80);
  await page.locator('[data-act="intro-close"]').click(); await wait(1100);

  await solveCase(page, { screenshot: async () => shot('archive') });
  if (!(await page.locator('.archive-sealed').count())) throw new Error(label + ': archive sealed note missing');
  if (await page.locator('.case-recon, .archive-truth, .archive-ruling, .archive-body').count()) throw new Error(label + ': per-case truth/ruling leaked before ending');
  if (!(await page.locator('.deduction-review').innerText()).includes('100%')) throw new Error(label + ': ratio missing on archive');
  await shot('archive');

  // post-verdict case
  await page.locator('[data-act="archive-review"]').click(); await wait(550); await shot('post-case');
  await ensureDrawer(page, true); await shot('post-drawer');
  await page.locator('.action-drawer .person-card').first().click(); await wait(350); await shot('post-talk');
  if (!(await page.locator('.post-bonus').innerText()).includes('100%')) throw new Error(label + ': post bonus missing');
  await closeModal(page);
  await ensureDrawer(page, false);
  await page.locator('[data-act="archive-return"]').first().click(); await wait(350);

  // archive index from menu; prior case must not reveal full-case recon
  await page.locator('[data-act="menu"]').first().click(); await wait(400);
  await page.locator('[data-act="archive-index"]').first().click(); await wait(200); await shot('archive-index');
  const card = page.locator('.archive-index-card').first();
  if (!(await card.count())) throw new Error(label + ': archive card missing');
  await card.click(); await wait(250); await shot('prior');
  if (await page.locator('.case-recon').count()) throw new Error(label + ': prior case still leaks 全案还原');
  if (!(await page.locator('.prior-case .case-brief').count())) throw new Error(label + ': prior case file missing');
  await closeModal(page);
  await page.locator('.modal-x').last().click().catch(() => {}); await wait(120);
  await page.locator('[data-act="saves"]').first().click(); await wait(220);
  if (await page.locator('[data-act="save-slot"][data-i="0"]').isEnabled()) {
    await page.locator('[data-act="save-slot"][data-i="0"]').click(); await wait(500); await shot('saves-filled');
  } else { await shot('saves-empty'); }
  await closeModal(page);
  await shot('menu-after');
  await page.close();
}
fs.writeFileSync('docs/ui-audit2.json', JSON.stringify(report, null, 2));
await browser.close();
