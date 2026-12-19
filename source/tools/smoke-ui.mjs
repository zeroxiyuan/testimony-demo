/**
 * 网页 UI 的冒烟测试：用本机已有的 Edge / Chrome 跑一遍真实点击。
 *
 * 不下载浏览器（playwright-core 只负责驱动）。找不到浏览器就跳过，不算失败。
 * 用法：npm run ui:smoke
 */
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pageUrl = pathToFileURL(path.join(root, 'dist', 'index.html')).href;

const candidates = [
  process.env.TESTIMONY_BROWSER,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

async function findBrowser() {
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      /* 继续找 */
    }
  }
  return null;
}

const executablePath = await findBrowser();
if (!executablePath) {
  console.log('跳过：本机没有找到 Edge / Chrome。');
  process.exit(0);
}

const browser = await chromium.launch({ executablePath, headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

const step = (text) => console.log(`· ${text}`);

try {
  await page.goto(pageUrl);
  await page.waitForSelector('.title-card');
  step('封面打开');

  await page.locator('[data-key="start"]').click();
  await page.waitForSelector('.case-screen');
  assert.match(await page.locator('.quota-text').innerText(), /6 \/ 6/);
  assert.equal(await page.locator('.confession-card').count(), 1, '第 1 案应有自首');
  await page.locator('[data-key="confession-check"]').click();
  await page.waitForTimeout(120);
  assert.match(await page.locator('.confession-flaw').innerText(), /验尸报告/);
  assert.match(await page.locator('.hint-box').innerText(), /调查方向/);
  assert.equal(await page.locator('.dossier .lead').count(), 2, '卷宗里先放两条，全部在弹窗里');
  await page.locator('[data-key="tool-leads"]').click();
  await page.waitForSelector('.leads-modal');
  assert.equal(await page.locator('.leads-modal .lead').count(), 5);
  await page.keyboard.press('Escape');
  await page.locator('.lead-physical button').click();
  await page.waitForTimeout(80);
  assert.match(await page.locator('.quota-text').innerText(), /6 \/ 6/, '看线索不花配额');
  step('进入第 1 案：自首 + 五条线索');

  await page.locator('[data-key="person-0-ask"]').click();
  await page.waitForTimeout(80);
  assert.match(await page.locator('.quota-text').innerText(), /5 \/ 6/);
  assert.equal((await page.locator('[data-person="0"] .claim-quote').count()), 1);
  await page.locator('[data-key="person-0-follow"]').click();
  await page.waitForTimeout(80);
  assert.equal(await page.locator('[data-person="0"] .followup-block').count(), 1);
  assert.match(await page.locator('.quota-text').innerText(), /5 \/ 6/, '追问不花配额');
  step('传唤扣 1 次，追问免费上卡');

  for (let p = 1; p < 5; p++) {
    await page.locator(`[data-key="person-${p}-ask"]`).click();
    await page.waitForTimeout(40);
  }
  const counts = await page.evaluate(() =>
    [...document.querySelectorAll('.place-card')]
      .map((el) => ({ key: el.dataset.loc, n: el.querySelectorAll('.chip').length }))
      .sort((a, b) => b.n - a.n),
  );
  await page.locator(`[data-key="loc-${counts[0].key}-survey"]`).click();
  await page.waitForTimeout(120);
  assert.ok((await page.locator('[data-key$="-confront"]').count()) >= 1, 'A 型第一案应能对质');
  step('盘查兑现，出现对质入口');

  await page.keyboard.press('b');
  await page.waitForSelector('.board-table');
  assert.equal(await page.locator('.board-table tbody tr').count(), 5);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.modal').count(), 0);
  step('推理板 / Esc 关闭');

  await page.locator('[data-key="verdict"]').click();
  await page.locator('[data-key="verdict-suspend"]').click();
  await page.locator('[data-key="verdict-confirm"]').click();
  await page.waitForSelector('.epilogue-screen');
  assert.ok((await page.locator('.verdict-note p').innerText()).length > 0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('testimony.save.v1') ?? '{}'));
  assert.equal(saved.archive.length, 1);
  assert.equal(saved.nextIndex, 1);
  step('结案、写档');

  await page.locator('[data-key="next-case"]').click();
  await page.waitForSelector('.case-screen');
  assert.match(await page.locator('.case-no').first().innerText(), /02/);
  assert.match(await page.locator('.chapter').innerText(), /上一案你放了人/);
  assert.equal(await page.locator('.confession-card').count(), 0);
  const target = await page.locator('.lead-physical').getAttribute('data-target-index');
  assert.ok(target !== null, '第 2 案应有现场线索');
  for (let p = 0; p < 5; p++) {
    await page.locator(`[data-key="person-${p}-ask"]`).click();
    await page.waitForTimeout(35);
  }
  await page.locator('.lead-physical button').click();
  await page.locator(`[data-key="loc-${target}-survey"]`).click();
  await page.waitForTimeout(120);
  assert.match(await page.locator('.quota-text').innerText(), /0 \/ 6/);
  assert.equal(await page.locator('.person-card.is-refuted').count(), 1, 'S 型应有一人被物证钉住');
  step('第 2 案 S 型：跟拖痕查 M，出现证伪');

  const refuted = await page.locator('.person-card.is-refuted').getAttribute('data-person');
  await page.locator(`[data-key="person-${refuted}-confront"]`).click();
  await page.waitForTimeout(80);
  const before = await page.locator('.quota-text').innerText();
  await page.reload();
  await page.waitForSelector('.case-screen');
  assert.equal(await page.locator('.quota-text').innerText(), before);
  assert.equal(await page.locator('.person-card.is-refuted').count(), 1);
  assert.equal(await page.locator('.dossier .lead').count(), 2);
  step('中途刷新恢复：配额 / 证伪 / 线索都在');

  await page.locator('[data-key="verdict"]').click();
  await page.locator('[data-key="verdict-accuse"]').click();
  await page.locator(`[data-key="accuse-${refuted}"]`).click();
  await page.locator('[data-key="verdict-confirm"]').click();
  await page.waitForSelector('.epilogue-screen');
  assert.ok((await page.locator('.truth-lines').innerText()).includes('第一现场'));
  step('S 型结案：复盘写明尸体被移动过');
} finally {
  await browser.close();
}

if (errors.length > 0) {
  console.error('页面报错：', errors);
  process.exit(1);
}
console.log('UI 冒烟测试通过。');
