/**
 * 《证词》现场模式（2D 主页 + 第一人称 3D 现场）冒烟测试。
 * 用 ?field=1&test=1 强制进入新体验；经典界面仍由其它 smoke-*.mjs 覆盖。
 */
import { chromium } from 'playwright-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { wait } from './play-fix-utils.mjs';

const edge = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const base = pathToFileURL(path.resolve('dist-v2/index.html')).href;
const browser = await chromium.launch({ executablePath: edge, headless: true, args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'] });
const errors = [];
const must = (cond, msg) => { if (!cond) throw new Error(msg); };

async function boot(page) {
  await page.goto(base + '?field=1&test=1'); await wait(page, 500);
  await page.locator('[data-act="new"]').click(); await wait(page, 400);
  await page.locator('[data-act="prologue-go"]').click(); await wait(page, 3500);
  must(await page.locator('.intro-modal').count(), '案卷 intro missing after prologue');
  await page.locator('[data-act="intro-close"]').click(); await wait(page, 950);
  must(await page.locator('.fx-hub').count(), '2D hub missing after intro');
}

const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 240)); });
await boot(page);
must((await page.locator('.fx-case').count()) === 6, 'case rail should have 6 case buttons');
must((await page.locator('.fx-pin').count()) === 5, '2D scene should have 5 place hotspots');
must((await page.locator('.fx-person').count()) === 5, '2D scene should have 5 people');
must((await page.locator('.fx-case.on').innerText()).includes('井台'), 'case 1 should be active');
console.log('1 2D 主页：6 案按钮 + 5 地方 + 5 人物 · ok');

// 3D 现场
await page.locator('.fx-pin[data-l="0"]').click(); await wait(page, 2000);
must(await page.locator('.fx-room').count(), '3D room missing');
must(await page.locator('.fx-canvas').count(), 'WebGL canvas missing');
must((await page.evaluate(() => window.__v2Aim?.entities?.length)) === 2, '3D room should expose 2 interactable 3D entities');
must((await page.evaluate(() => window.__v2Models?.enabled)) === false, 'plain file:// should keep the programmatic fallback (models disabled)');
must((await page.evaluate(() => window.__v2Models?.loaded?.().length)) === 0, 'plain file:// should not register GLTF models');
must((await page.locator('.fx-hot').count()) === 0, 'old DOM hotspots should be gone');
const box = await page.locator('.fx-canvas').boundingBox();
const before = await page.screenshot();
await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.5);
await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.38, box.y + box.height * 0.48, { steps: 8 });
await page.mouse.up(); await wait(page, 350);
must(Buffer.compare(before, await page.screenshot()) !== 0, 'drag-look should change the first-person view');
await page.locator('[data-dir="reset"]').click(); await wait(page, 500);
// 准心跟随鼠标（自由瞄准），并命中 3D 实体
const lookAt = await page.evaluate(() => window.__v2Aim.screen('look'));
await page.mouse.move(lookAt.x, lookAt.y); await wait(page, 500);
const cross = await page.evaluate(() => window.__v2Aim.crosshair());
must(Math.abs(cross.x - lookAt.x) < 7 && Math.abs(cross.y - lookAt.y) < 7, 'crosshair should follow the mouse pointer');
must((await page.evaluate(() => window.__v2Aim.focused())) === 'look', 'aiming at the window should focus the look 3D entity');
must((await page.locator('.fx-crosshair').getAttribute('class')).includes('on'), 'crosshair should highlight a focused entity');
must((await page.locator('#fx-interact').innerText()).includes('看 · 窗边'), 'F interaction prompt should show the focused look entity');
console.log('2 第一人称 3D：准心跟鼠标 / 3D 实体命中 / F 提示 / 拖动环顾 / 回正 · ok');

// 瞄准窗边 + F 键 -> 弹层 -> 状态回写
await page.keyboard.press('f'); await wait(page, 700);
must(await page.locator('.place-modal').count(), 'place modal missing after F on look entity');
await page.locator('.modal-card [data-act="close"]').last().click(); await wait(page, 750);
await page.mouse.move(lookAt.x, lookAt.y); await wait(page, 450); // 关卷纸时光标移到了“关闭”，重新用准心瞄准窗边
must((await page.locator('#fx-interact').innerText()).includes('已看过'), 'look state not reflected on the F prompt');
console.log('3 3D 实体调查：瞄准窗边 → F → 现场卷纸 → 状态回写 · ok');

// 瞄准茶桌 + F 盘查 -> 弹层 -> 状态回写 -> 回 2D 已盘查
const surveyAt = await page.evaluate(() => window.__v2Aim.screen('survey'));
await page.mouse.move(surveyAt.x, surveyAt.y); await wait(page, 500);
must((await page.evaluate(() => window.__v2Aim.focused())) === 'survey', 'aiming at the tea table should focus the survey 3D entity');
must((await page.locator('#fx-interact').innerText()).includes('查 · 茶桌'), 'F interaction prompt should show the focused survey entity');
await page.keyboard.press('f'); await wait(page, 1000);
must(await page.locator('.modal-card').count(), 'place result modal missing after survey');
if (await page.locator('.modal-card [data-act="close"]').count()) { await page.locator('.modal-card [data-act="close"]').last().click(); await wait(page, 750); }
for (let i = 0; i < 3 && await page.locator('.modal-card [data-act="event-choice"]').count(); i++) {
  await page.locator('.modal-card [data-act="event-choice"]').first().click(); await wait(page, 450);
  if (await page.locator('.modal-card [data-act="close"]').count()) { await page.locator('.modal-card [data-act="close"]').last().click(); await wait(page, 500); }
}
await page.mouse.move(surveyAt.x, surveyAt.y); await wait(page, 450); // 重新瞄准茶桌
must((await page.locator('#fx-interact').innerText()).includes('已盘查'), 'survey state not reflected on the F prompt');
await page.locator('.fx-back').click(); await wait(page, 800);
must((await page.locator('.fx-pin[data-l="0"]').innerText()).includes('已盘查'), 'place pin not updated to 已盘查');
console.log('4 第一人称 3D 盘查：瞄准茶桌 → F → 结果 → 2D 标记已盘查 · ok');

// 3D 问话（右侧卷纸）
await page.locator('.fx-person[data-p="0"]').click(); await wait(page, 1800);
must(await page.locator('.fx-talk').count(), '3D talk stage missing');
must(await page.locator('.modal-card .talk-modal').count(), 'talk panel missing');
const pos = await page.locator('.modal-card').boundingBox();
must(pos && pos.x > 500, 'desktop talk panel should dock to the right, leaving 3D visible');
await page.locator('.modal-card [data-act="ask"]').first().click(); await wait(page, 1000);
if (await page.locator('.modal-card [data-act="event-choice"]').count()) {
  await page.locator('.modal-card [data-act="event-choice"]').first().click(); await wait(page, 450);
}
if (await page.locator('.modal-card [data-act="close"]').count()) { await page.locator('.modal-card [data-act="close"]').last().click(); await wait(page, 850); }
must(await page.locator('.fx-hub').count(), 'should return to 2D hub after talk');
must((await page.locator('.fx-person[data-p="0"]').innerText()).includes('已问'), 'person state not updated to 已问');
console.log('5 3D 问话：人物立于书桌后/右侧卷纸/已问回写 · ok');

// 卷宗 → 经典；返回现场；写判决书弹层
await page.locator('[data-fx="classic"]').first().click(); await wait(page, 1200);
must(await page.locator('.case-page').count(), 'classic case page missing via 卷宗');
must(await page.locator('[data-act="field-return"]').count(), '3D 现场 return button missing in classic case page');
await page.locator('[data-act="field-return"]').click(); await wait(page, 1100);
must(await page.locator('.fx-hub').count(), 'return to field hub failed');
await page.locator('[data-fx="verdict"]').first().click(); await wait(page, 850);
must(await page.locator('.modal-card').count(), 'deduction/verdict modal missing');
await page.locator('.modal-card [data-act="close"]').last().click(); await wait(page, 750);
must(await page.locator('.fx-hub').count(), 'field hub missing after closing deduction');
console.log('6 卷宗/写判决书/返回现场 · ok');

// 手机视口
const mp = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
mp.on('pageerror', (e) => errors.push(e.message));
await mp.goto(base + '?field=1&test=1&mobile=1'); await wait(mp, 500);
await mp.locator('[data-act="new"]').click(); await wait(mp, 400);
await mp.locator('[data-act="prologue-go"]').click(); await wait(mp, 3200);
await mp.locator('[data-act="intro-close"]').click(); await wait(mp, 950);
must((await mp.locator('.fx-pin-card').first().evaluate((el) => getComputedStyle(el).display)) !== 'none', 'mobile place labels should stay visible');
must((await mp.locator('.fx-person').last().boundingBox())?.x < 390, 'all five people should fit on mobile hub');
await mp.locator('.fx-pin[data-l="0"]').click(); await wait(mp, 1800);
must((await mp.locator('.fx-dpad').evaluate((el) => getComputedStyle(el).display)) !== 'none', 'mobile dpad should be visible');
await mp.locator('.fx-back').click(); await wait(mp, 700);
await mp.locator('.fx-person[data-p="0"]').click(); await wait(mp, 1800);
const mpos = await mp.locator('.modal-card').boundingBox();
must(mpos && mpos.y > 300, 'mobile talk panel should be a bottom sheet');
console.log('7 手机 390×844：地名常驻/五人一排/方向键/底部问话卷纸 · ok');

must(errors.length === 0, 'console errors: ' + errors.slice(0, 4).join(' | '));
console.log('errors: 0');
await browser.close();
