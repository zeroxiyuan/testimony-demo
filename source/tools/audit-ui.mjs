import { chromium } from 'playwright-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

const out = 'docs/screenshots';
fs.mkdirSync(out, { recursive: true });
const edge = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const baseUrl = pathToFileURL(path.resolve('dist-v2/index.html')).href;
const browser = await chromium.launch({ executablePath: edge, headless: true });
const report = [];
for (const [label, w, h] of [['desktop', 1200, 900], ['small', 960, 640], ['portrait', 390, 844]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const wait = (ms = 80) => page.waitForTimeout(ms);
  async function audit(name) {
    const data = await page.evaluate(() => {
      const vw = innerWidth, vh = innerHeight;
      const over = [...document.querySelectorAll('button,a,.btn,.choice,.person-card,.place-card,.save-slot,.modal-card,.evidence-card,.case-visual')]
        .filter(el => { const r = el.getBoundingClientRect(); const style = getComputedStyle(el); return r.width > 0 && style.visibility !== 'hidden' && style.display !== 'none' && !el.closest('.action-drawer:not(.open)') && !el.closest('.modal-backdrop') && (r.left < -1 || r.right > vw + 1); })
        .map(el => ({ t: (el.innerText || '').replace(/\s+/g, ' ').slice(0, 35), c: el.className, r: Math.round(el.getBoundingClientRect().right) }));
      const clipped = [...document.querySelectorAll('button,.btn,.choice,.save-slot,.person-card,.place-card,.modal-title,.save-slot-info,.menu-foot')]
        .filter(el => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0)
        .map(el => ({ t: (el.innerText || '').replace(/\s+/g, ' ').slice(0, 40), c: el.className, sw: el.scrollWidth, cw: el.clientWidth }));
      return { vw, vh, docW: document.documentElement.scrollWidth, docH: document.documentElement.scrollHeight, over, clipped,
        modal: document.querySelector('.modal-card')?.getBoundingClientRect().toJSON() || null,
        modalScroll: document.querySelector('.modal-card') ? { sh: document.querySelector('.modal-card').scrollHeight, ch: document.querySelector('.modal-card').clientHeight } : null };
    });
    report.push({ view: label, name, errors: [...errors], ...data });
    await page.screenshot({ path: `${out}/audit-${label}-${name}.png` });
  }
  const url = baseUrl + '?test=1' + (w <= 620 ? '&mobile=1' : '');
  await page.goto(url); await wait(300); await audit('menu');
  for (const act of ['ach', 'archive-index', 'town', 'help', 'settings', 'saves']) {
    await page.locator(`[data-act="${act}"]`).first().click(); await wait(150); await audit(`menu-${act}`);
    await page.locator('.modal-x').last().click(); await wait(120);
  }
  await page.locator('[data-act="new"]').click(); await wait(100);
  await audit('prologue');
  await page.locator('[data-act="prologue-go"]').click(); await wait(120);
  await audit('intro');
  await page.locator('[data-act="intro-close"]').click(); await wait(1150);
  await audit('case');
  await page.locator('[data-act="drawer-toggle"]:visible').first().click(); await wait(1050);
  await audit('case-drawer');
  await page.locator('.action-drawer .person-card').first().click(); await wait(150);
  await audit('talk');
  await page.locator('.modal-x').last().click(); await wait(150);
  // Drawer should still be open under the modal.
  const place = page.locator('.place-card[data-l="0"]');
  if (await place.count()) { await place.click(); await wait(150); await audit('place'); await page.locator('.modal-x').last().click(); await wait(150); }
  if (await page.locator('[data-act="drawer-close"]').count()) { await page.locator('[data-act="drawer-close"]').last().click(); await wait(1150); }
  await page.locator('[data-act="verdict"]:visible').first().click(); await wait(200);
  await audit('deduction');
  if (await page.locator('[data-act="deduct-go"]').count()) { await page.locator('[data-act="deduct-go"]').click(); await wait(120); await audit('deduction-error'); }
  if (await page.locator('.modal-x').count()) { await page.locator('.modal-x').last().click(); await wait(120); }

  // Archive index also from inside the archive flows is covered by menu modal.
  const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  report.push({ view: label, name: 'final-overflow', ...overflow, errors: [...errors] });
  await page.close();
}
fs.writeFileSync('docs/ui-audit.json', JSON.stringify(report, null, 2));
for (const r of report) {
  if (r.name === 'final-overflow') { console.log(r.view, 'final overflow', r.sw, r.iw, r.errors); continue; }
  const problems = [];
  if (r.docW > r.vw + 1) problems.push(`docW ${r.docW}>${r.vw}`);
  if (r.over?.length) problems.push('over:' + r.over.map(x => x.t + ' ' + x.r).join('|'));
  if (r.clipped?.length) problems.push('clipped:' + r.clipped.map(x => x.t + ' ' + x.sw + '/' + x.cw).join('|'));
  if (r.errors?.length) problems.push('err:' + r.errors.join('|'));
  if (r.modal && (r.modal.x < -1 || r.modal.right > r.vw + 1)) problems.push('modal-out:' + Math.round(r.modal.x) + '-' + Math.round(r.modal.right));
  console.log(`${r.view} ${r.name}${problems.length ? ' :: ' + problems.join(' ; ') : ' ok'}`);
}
await browser.close();
