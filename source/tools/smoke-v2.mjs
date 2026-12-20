import { chromium } from 'playwright-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { wait, solveCase, advanceToNextCase } from './play-fix-utils.mjs';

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

await page.goto(url);
await page.locator('[data-act="new"]').click(); await wait(page);
await page.locator('[data-act="prologue-go"]').click(); await wait(page);
await page.locator('[data-act="intro-close"]').click(); await wait(page, 850);

for (let i = 0; i < 6; i++) {
  const title = await page.locator('.case-top h1').innerText();
  // New flow: look around + ask 3 people acquires evidence & unlocks special/timeline.
  const { evidenceCount } = await solveCase(page);
  if (evidenceCount < 3) throw new Error(`${title}: too little evidence acquired (${evidenceCount})`);
  if (!(await page.locator('.archive-sealed').count())) throw new Error(`${title}: archive sealed notice missing`);
  if (await page.locator('.case-recon').count()) throw new Error(`${title}: full-case recon leaked in per-case archive`);
  if (await page.locator('.archive-truth').count()) throw new Error(`${title}: truth leaked in per-case archive`);
  const review = await page.locator('.deduction-review').innerText();
  if (!review.includes('100%')) throw new Error(`${title}: expected 100% deduction ratio, got: ${review}`);
  if (!(await page.locator('.case-art, .case-visual img').count())) throw new Error(`${title}: missing case art`);
  console.log(`${i + 1} ${title}: evidence=${evidenceCount} ratio=100% archive=ok sealed=ok`);
  if (i < 5) await advanceToNextCase(page);
}

console.log('errors:', errors);
await browser.close();
if (errors.length) process.exit(1);
