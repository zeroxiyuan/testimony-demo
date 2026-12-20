/**
 * Three-step deduction hints on a portrait phone viewport.
 * Case 1 is investigated first (look around + ask 3) so every hint target is unlocked;
 * walks all seven targets, 1→2→3, labels "发现地" (not 第一现场), resets after each fix.
 * The blocked-before-investigation path lives in tools/smoke-bugfix.mjs.
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { wait, ensureDrawer, lookAtAllPlaces, askPeople, testAnswers } from './play-fix-utils.mjs';

const smoke = fs.readFileSync('tools/smoke-v2.mjs', 'utf8');
const cases = Function('return ' + smoke.match(/const cases = (\[[\s\S]*?\]);/)[1])();
const first = cases[0];
const edge = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await chromium.launch({ executablePath: edge, headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = async (name) => {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  if (m.sw > m.iw) throw new Error(`${name}: horizontal overflow`);
  await page.screenshot({ path: `docs/screenshots/full-mobile-${name}.png` });
};
const url = pathToFileURL(path.resolve('dist-v2/index.html')).href + '?test=1&mobile=1';
await page.goto(url); await wait(page, 250);
await page.locator('[data-act="new"]').click(); await wait(page, 100);
await page.locator('[data-act="prologue-go"]').click(); await wait(page, 100);
await page.locator('[data-act="intro-close"]').click(); await wait(page, 800);

// Investigation: look at 客厅 (scene evidence + key evidence basis) and ask three people
// (unlocks special / culprit / timeline; key evidence is obtained by asking p0).
await ensureDrawer(page, true);
await page.locator('.place-card[data-l="0"]').click(); await wait(page, 140);
await page.locator('.place-modal [data-act="place-flavor"]').click(); await wait(page, 280);
if ((await page.locator('.evidence-gain-item').count()) < 3) throw new Error('looking around 客厅 should show the three scene evidence items');
await page.locator('.modal-x:visible').last().click(); await wait(page, 180);
await askPeople(page, 3);
await ensureDrawer(page, false); await wait(page, 250);
if ((await page.locator('.evidence-card').count()) < 5) throw new Error('expected at least 5 evidence after look + 3 asks');
const facts = await page.locator('.facts dt').allInnerTexts();
const values = await page.locator('.facts dd').allInnerTexts();
const time = values[facts.indexOf('死亡时刻')];
const scene = values[facts.indexOf('发现地')];
const clockBefore = (await page.locator('.clock').innerText()).split('\n').slice(0, 2).join(' ');
const ans = await testAnswers(page);
if (!ans.specialReady) throw new Error('special should unlock after asking three people');

await page.locator('[data-act="verdict"]:visible').first().click(); await wait(page, 200);
if (!/卡住了/.test(await page.locator('.deduct-hint-trigger').innerText())) throw new Error('unexpected initial hint label');

const checkHint = async (label, expected, firstTarget) => {
  const trigger = page.locator('.deduct-hint-trigger');
  if (await trigger.isDisabled()) throw new Error(`${label}: hint disabled before use`);
  for (let level = 1; level <= 3; level++) {
    await trigger.click(); await wait(page, 180);
    const title = await page.locator('.deduct-hint-title').innerText();
    if (!title.includes(`提示 ${level} / 3`) || !title.includes(label)) throw new Error(`${label}: bad level/title: ${title}`);
    const text = await page.locator('.deduct-hint').innerText();
    if (!text.trim()) throw new Error(`${label}: empty hint`);
    if (firstTarget && level === 1 && !/卷宗|验尸/.test(text)) throw new Error('hint 1 should point back to the dossier');
    if (firstTarget && level === 2 && text.includes(time)) throw new Error('hint 2 should not reveal the exact time yet');
    if (level === 3) {
      if (!text.includes(expected)) throw new Error(`${label}: level 3 should reveal ${expected}: ${text}`);
      if (!(await trigger.isDisabled())) throw new Error(`${label}: hint should lock at level 3`);
    }
    if (firstTarget && level <= 2) await shot(`hint${level}`);
  }
};

// 1) 死亡时刻
await checkHint('死亡时刻', time, true);
await page.locator('[data-act="deduct-time"]').filter({ hasText: time }).click(); await wait(page, 220);
if (await page.locator('.deduct-hint').count()) throw new Error('hint should reset after fixing 死亡时刻');

// 2) 发现地 (was mislabeled 第一现场; the moved-body first scene is a separate special question)
await checkHint('发现地', scene, false);
await page.locator('[data-act="deduct-scene"]').filter({ hasText: scene }).click(); await wait(page, 220);
if (await page.locator('.deduct-hint').count()) throw new Error('hint should reset after fixing 发现地');

// 3) 案件特殊判断 — case 1: the person covering for the killer
const specialLabel = await page.locator(`[data-act="deduct-special"][data-v="${ans.special}"]`).innerText();
await checkHint('案件特殊判断', specialLabel, false);
await page.locator(`[data-act="deduct-special"][data-v="${ans.special}"]`).click(); await wait(page, 220);

// 4) 作案方式
await checkHint('作案方式', first.method, false);
await page.locator('[data-act="deduct-method"]').filter({ hasText: first.method }).click(); await wait(page, 220);

// 5) 真凶
const culpritLabel = await page.locator(`[data-act="deduct-culprit"][data-v="${ans.culprit}"]`).innerText();
await checkHint('真凶', culpritLabel, false);
await page.locator(`[data-act="deduct-culprit"][data-v="${ans.culprit}"]`).click(); await wait(page, 220);

// 6) 事件顺序
await checkHint('事件顺序', first.timeline[first.timeline.length - 1], false);
for (const text of first.timeline) { await page.locator('[data-act="deduct-timeline"]').filter({ hasText: text }).click(); await wait(page, 100); }

// 7) 物证
await checkHint('物证', first.evidence, false);
await page.locator(`[data-act="deduct-evidence"][data-id="${ans.evidence}"]`).click(); await wait(page, 250);

if (!(await page.locator('.deduct-ready-note').count())) throw new Error('ready note missing after solving all items');
if (await page.locator('.deduct-hint-trigger').count()) throw new Error('hint trigger should disappear when deduction is ready');
await shot('hint-ready');
await page.locator('[data-act="deduct-go"]').click(); await wait(page, 220);
if (!(await page.locator('.verdict-modal').count())) throw new Error('verdict should open after hinted deduction');
// Hints and selections are free: the clock must be unchanged on the archive page.
await page.locator('[data-act="verdict-kind"][data-kind="accuse"]').click(); await wait(page, 80);
await page.locator('[data-act="verdict-confirm"]').click(); await wait(page, 450);
if (!(await page.locator('.archive-page').count())) throw new Error('archive missing after hinted verdict');
const clockAfter = (await page.locator('.clock').innerText()).split('\n').slice(0, 2).join(' ');
if (clockBefore !== clockAfter) throw new Error(`hints cost time: ${clockBefore} -> ${clockAfter}`);
console.log('all 7 hint targets passed (case 1); free, clock unchanged:', clockBefore);

// Early submission must show the ending review, including 21 hint uses on case 1.
await page.locator('[data-act="archive-submit"]').click(); await wait(page, 250);
await page.locator('.confirm-modal [data-act="confirm-yes"]').click(); await wait(page, 550);
if (!(await page.locator('.ending-review').count())) throw new Error('ending review missing');
if ((await page.locator('.review-row').count()) !== 6) throw new Error('ending review should list all six cases');
const metrics = (await page.locator('.review-metrics').innerText()).replace(/\n/g, ' ');
if (!/21\s*次/.test(metrics)) throw new Error('ending review should show 21 hint uses: ' + metrics);
const firstRow = await page.locator('.review-row').first().innerText();
if (!/提示 21 次/.test(firstRow)) throw new Error('case review row should show hint uses: ' + firstRow);
if (!/推演还原 100%/.test(firstRow)) throw new Error('case review row should show deduction ratio: ' + firstRow);
if ((await page.locator('.story-day').count()) !== 6) throw new Error('ending overall story should cover six days');
if (!(await page.locator('.story-red').count())) throw new Error('ending story missing red highlights');
await shot('hint-ending-review');
console.log('ending review:', metrics);
console.log('errors:', errors);
await browser.close();
if (errors.length) process.exit(1);
