/**
 * Desktop UX guardrails: keyboard shortcuts and the confirm before
 * abandoning an active case. Runs against the full campaign (not demo).
 */
import { chromium } from 'playwright-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const edge = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await chromium.launch({ executablePath: edge, headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const wait = (ms = 80) => page.waitForTimeout(ms);
const url = pathToFileURL(path.resolve('dist-v2/index.html')).href + '?test=1';

await page.goto(url); await wait(250);
const musicBefore = await page.locator('[data-act="music"]').innerText();
await page.keyboard.press('m'); await wait(120);
const musicAfter = await page.locator('[data-act="music"]').innerText();
if (musicBefore === musicAfter) throw new Error('keyboard M did not toggle music');
await page.keyboard.press('m'); await wait(120);
console.log('keyboard M:', musicBefore, '->', musicAfter);

await page.keyboard.press('?'); await wait(150);
if (!(await page.locator('.help-modal').count())) throw new Error('keyboard ? did not open help');
await page.keyboard.press('Escape'); await wait(120);
if (await page.locator('.help-modal').count()) throw new Error('Escape did not close help');
console.log('keyboard ? / Escape: ok');

await page.locator('[data-act="new"]').click(); await wait(100);
await page.locator('[data-act="prologue-go"]').click(); await wait(100);
await page.locator('[data-act="intro-close"]').click(); await wait(700);
const dayBefore = (await page.locator('.clock').innerText()).split('\n').slice(0, 2).join(' ');

await page.keyboard.press('d'); await wait(1000);
if (!(await page.locator('.action-drawer.open').count())) throw new Error('keyboard D did not open drawer');
await page.keyboard.press('d'); await wait(1000);
if (await page.locator('.action-drawer.open').count()) throw new Error('keyboard D did not close drawer');
console.log('keyboard D: ok');

await page.keyboard.press('v'); await wait(200);
if (!(await page.locator('.deduct-modal').count())) throw new Error('keyboard V did not open deduction');
await page.keyboard.press('Escape'); await wait(150);
if (await page.locator('.deduct-modal').count()) throw new Error('Escape did not close deduction');
console.log('keyboard V / Escape: ok');

await page.locator('[data-act="drawer-toggle"]:visible').first().click(); await wait(1000);
await page.locator('.action-drawer [data-act="wait"]').click(); await wait(220);
if (!(await page.locator('.confirm-modal').count())) throw new Error('wait: confirmation missing');
const confirmText = await page.locator('.confirm-modal').innerText();
if (!/存疑|归档/.test(confirmText)) throw new Error('wait: confirmation does not explain the consequence');
await page.screenshot({ path: 'docs/screenshots/full-ux-confirm-wait.png' });
await page.locator('.confirm-modal [data-act="close"]').click(); await wait(250);
const dayAfter = (await page.locator('.clock').innerText()).split('\n').slice(0, 2).join(' ');
if (dayBefore !== dayAfter) throw new Error(`wait cancel changed day: ${dayBefore} -> ${dayAfter}`);
if (await page.locator('.confirm-modal').count()) throw new Error('wait confirm did not close');
await page.locator('[data-act="drawer-close"]').last().click(); await wait(1100);
console.log('wait confirm cancel:', dayBefore, '=>', dayAfter, 'ok');

console.log('errors:', errors);
await browser.close();
if (errors.length) process.exit(1);
