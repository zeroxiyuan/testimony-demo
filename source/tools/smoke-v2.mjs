import { chromium } from 'playwright-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const edge = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const cases = [
  {
    "method": "掺在饭碗里",
    "evidence": "被撕的账页",
    "timeline": [
      "傍晚，死者喝下那碗粥",
      "夜里，乌头碱发作",
      "林伯川撕下账页",
      "清晨，井台发现尸体"
    ]
  },
  {
    "method": "死后被搬进车库",
    "evidence": "车库钥匙",
    "timeline": [
      "陈敬和在别处中毒身亡",
      "半夜，尸体被搬进车库",
      "有人把车库门从外面带上",
      "清晨，车库发现尸体"
    ]
  },
  {
    "method": "勒死",
    "evidence": "两封自首信",
    "timeline": [
      "孙聘之被勒死",
      "两个人写下自首信",
      "两个人抢着到法院认罪",
      "法院收下两封自首信"
    ]
  },
  {
    "method": "煤气",
    "evidence": "被涂改的救济粮表",
    "timeline": [
      "十二年前，石场塌方",
      "救济粮表上的第七个名字被涂掉",
      "祝小满开始查那张粮表",
      "祝小满死在车库"
    ]
  },
  {
    "method": "死后才被烧",
    "evidence": "烧焦的纸片",
    "timeline": [
      "十二年前，旧卷宗被藏进柜子夹层",
      "祝小满来法院查十二年前的名单",
      "祝小满死后被烧",
      "车库发现焦尸，夹层被撬空"
    ]
  },
  {
    "method": "掺在茶里",
    "evidence": "半张旧存单",
    "timeline": [
      "下午，韩素梅把户口底册锁进抽屉",
      "傍晚，邵明远提着保温壶走进客厅",
      "傍晚七点，乌头碱发作",
      "有人从抽屉里撕走最后一页"
    ]
  }
];

const browser = await chromium.launch({ executablePath: edge, headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const url = pathToFileURL(path.resolve('dist-v2/index.html')).href + '?test=1';

async function wait(ms = 50) { await page.waitForTimeout(ms); }
async function closeModal() {
  const x = page.locator('.modal-x').last();
  if (await x.count()) { await x.click({ force: true }); await wait(60); }
}

await page.goto(url);
await page.locator('[data-act="new"]').click(); await wait();
await page.locator('[data-act="prologue-go"]').click(); await wait();
await page.locator('[data-act="intro-close"]').click(); await wait(80);

for (let i = 0; i < cases.length; i++) {
  const c = cases[i];
  const facts = await page.locator('.facts dt').allInnerTexts();
  const values = await page.locator('.facts dd').allInnerTexts();
  const time = values[facts.indexOf('死亡时刻')];
  const scene = values[facts.indexOf('发现地')];
  const title = await page.locator('.case-top h1').innerText();

  // Ask p0 and survey every room to acquire evidence.
  await page.locator('[data-act="drawer-toggle"]:visible').first().click(); await wait(330);
  await page.locator('.action-drawer .person-card').first().click(); await wait();
  await page.locator('[data-act="ask"]').click(); await wait(70); await closeModal();
  for (let L = 0; L < 5; L++) {
    const card = page.locator(`.place-card[data-l="${L}"]`);
    if (!(await card.count())) continue;
    await card.click(); await wait(40);
    const go = page.locator(`[data-act="survey-go"][data-l="${L}"]`);
    if (await go.count()) { await go.click(); await wait(60); await closeModal(); }
  }
  await page.locator('[data-act="drawer-close"]').last().click(); await wait(300);
  const evCount = await page.locator('.evidence-card').count();

  await page.locator('[data-act="verdict"]:visible').first().click(); await wait(70);
  await page.locator('[data-act="deduct-time"]').filter({ hasText: time }).click();
  await page.locator('[data-act="deduct-scene"]').filter({ hasText: scene }).click();
  await page.locator('[data-act="deduct-method"]').filter({ hasText: c.method }).click();
  await page.locator('[data-act="deduct-evidence"]').filter({ hasText: c.evidence }).click();
  for (const text of c.timeline) {
    await page.locator('[data-act="deduct-timeline"]').filter({ hasText: text }).click();
  }

  // Try special choices; culprit 0 is enough to clear the special-category error.
  let opened = false;
  for (let s = 0; s < 3; s++) {
    const sp = page.locator('[data-act="deduct-special"]');
    if (s < await sp.count()) await sp.nth(s).click();
    await page.locator('[data-act="deduct-culprit"]').first().click();
    await page.locator('[data-act="deduct-go"]').click(); await wait(45);
    if (await page.locator('.verdict-modal').count()) { opened = true; break; }
    const err = await page.locator('.deduct-error').innerText().catch(() => '');
    if (!err.includes('案件特殊判断')) break;
  }
  // Try culprit choices.
  for (let p = 0; p < 5 && !opened; p++) {
    await page.locator('[data-act="deduct-culprit"]').nth(p).click();
    await page.locator('[data-act="deduct-go"]').click(); await wait(45);
    if (await page.locator('.verdict-modal').count()) { opened = true; break; }
    const err = await page.locator('.deduct-error').innerText().catch(() => '');
    if (err.includes('死亡时刻') || err.includes('第一现场') || err.includes('作案方式') || err.includes('事件顺序') || err.includes('物证')) {
      throw new Error(`${title}: unexpected deduction error: ${err}`);
    }
  }
  if (!opened) throw new Error(`${title}: verdict modal did not open`);
  await page.locator('[data-act="verdict-kind"][data-kind="accuse"]').click(); await wait(40);
  if (!(await page.locator('.verdict-choice.selected').count())) throw new Error(`${title}: culprit not preselected`);
  await page.locator('[data-act="verdict-confirm"]').click(); await wait(100);
  if (!(await page.locator('.archive-page').count())) throw new Error(`${title}: archive did not open`);
  if (!(await page.locator('.case-art, .case-visual img').count())) throw new Error(`${title}: missing case art`);
  console.log(`${i + 1} ${title}: evidence=${evCount} verdict-target-auto archive=ok`);

  if (i < cases.length - 1) {
    await page.locator('[data-act="archive-wait"]').click(); await wait(160);
    if (!(await page.locator('.intro-modal').count())) throw new Error(`${title}: next case intro missing`);
    await page.locator('[data-act="intro-close"]').click(); await wait(70);
  }
}

console.log('errors:', errors);
await browser.close();
if (errors.length) process.exit(1);
