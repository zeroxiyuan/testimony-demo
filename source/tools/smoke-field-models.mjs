/**
 * v2.6.0 现场模式「写实模型 + 场景精修」冒烟测试。
 *
 * 与 smoke-field.mjs 的区别：本脚本通过本地 HTTP 打开 dist-v2（Electron/Android WebView 同路径），
 * 因此 Poly Haven glTF 会真正加载；逐间房断言 11 个模型都落地、没有 pending、没有 console error，
 * 并重新验证 3D 实体的看/查仍可被准心命中。普通 file:// 的程序化回退由 smoke-field.mjs 覆盖。
 *
 * 运行：node tools/build-v2.mjs && node tools/smoke-field-models.mjs
 */
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const edge = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const root = path.resolve('dist-v2');
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.woff': 'font/woff',
};
const must = (cond, msg) => { if (!cond) throw new Error(msg); };

// 五间房各自应当加载的模型 key（模型按 template 缓存，重复使用只 load 一次）。
const ROOMS = [
  { name: '客厅', pin: 0, want: ['table', 'chair', 'lamp', 'books', 'binder'] },
  { name: '书房', pin: 1, want: ['table', 'chair', 'books', 'binder'] },
  { name: '厨房', pin: 2, want: ['table', 'bucket', 'crate'] },
  { name: '花园', pin: 3, want: ['lantern', 'bucket', 'chair', 'crate'] },
  { name: '车库', pin: 4, want: ['table', 'tyre', 'crate', 'lantern', 'truck', 'crowbar'] },
];

const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'content-type': mime[path.extname(f).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

const browser = await chromium.launch({ executablePath: edge, headless: true, args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 240)); });

try {
  await page.goto(`http://127.0.0.1:${port}/index.html?field=1&test=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.locator('[data-act="new"]').click(); await page.waitForTimeout(400);
  await page.locator('[data-act="prologue-go"]').click(); await page.waitForTimeout(3400);
  await page.locator('[data-act="intro-close"]').click(); await page.waitForTimeout(900);

  for (const room of ROOMS) {
    await page.locator(`.fx-pin[data-l="${room.pin}"]`).click();
    await page.waitForSelector('.fx-room', { timeout: 30000 });
    let ok = true;
    try {
      await page.waitForFunction((want) => {
        const got = window.__v2Models?.loaded?.() || [];
        return want.every((k) => got.includes(k)) && (window.__v2Models?.pending?.() || []).length === 0;
      }, room.want, { timeout: 45000 });
    } catch { ok = false; }
    const state = await page.evaluate(() => ({ enabled: window.__v2Models?.enabled, loaded: window.__v2Models?.loaded?.() || [], pending: window.__v2Models?.pending?.() || [] }));
    must(ok, `${room.name} models missing: want=${room.want.join(',')} got=${state.loaded.join(',')} pending=${state.pending.join(',')}`);
    must(state.enabled === true, `${room.name}: models should be enabled`);
    must(state.pending.length === 0, `${room.name}: models still pending: ${state.pending.join(',')}`);
    for (const key of room.want) must(state.loaded.includes(key), `${room.name}: model not loaded: ${key}`);
    await page.waitForTimeout(650); // 等首帧投影/尺寸稳定，再取 3D 标记的屏幕坐标

    // 模型落地后，准心仍能命中 3D 实体的“看/查”标记（新增陈设没有挡住碰撞体或标记）。
    for (const kind of ['look', 'survey']) {
      const s = await page.evaluate((k) => window.__v2Aim.screen(k), kind);
      await page.mouse.move(s.x, s.y); await page.waitForTimeout(550);
      const focus = await page.evaluate(() => window.__v2Aim.focused());
      must(focus === kind, `${room.name}: aiming at ${kind} marker focused ${focus || 'nothing'}`);
    }
    console.log(`${room.name}：模型 ${state.loaded.join(' / ')} · 看/查实体命中 · ok`);
    await page.locator('.fx-back').click(); await page.waitForTimeout(850);
  }

  must(errors.length === 0, 'console errors: ' + errors.slice(0, 4).join(' | '));
  console.log(`模型冒烟通过：${ROOMS.reduce((n, r) => n + r.want.length, 0)} 次模型加载 · 5 间房 · 看/查 10 个实体 · errors: 0`);
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
