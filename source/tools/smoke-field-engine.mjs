/**
 * Fieldlight 3D 渲染引擎接入冒烟（v2.7.0）。
 *
 * 在 HTTP 下以显式 ?quality=high&visual=fieldlight 打开客厅，验证：
 *  - 本地 FieldlightRenderer 接管画布：版本 0.7.0、三档画质、Bloom 后期、统计接口；
 *  - 1:1 画布分辨率（抵消 body zoom:1.2，1440×900 视口缓冲也是 1440×900）；
 *  - ue4 预设的调色通道与 CSS 暗角让位；low/medium/high 切换与阴影预算 512/1024 联动；
 *  - WebGL 上下文丢失提示、恢复后的新画布与输入/瞄准链路；
 *  - 全程 console/page error 为 0。
 *
 * 运行：node tools/smoke-field-engine.mjs（先 node tools/build-v2.mjs）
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
page.on('pageerror', (e) => { errors.push(e.message); console.log('PAGEERROR', (e.stack || e.message).slice(0, 700)); });
page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text().slice(0, 240)); console.log('CONSOLEERROR', m.text().slice(0, 300), JSON.stringify(m.location())); } });

const waitFor = (fn, arg, timeout = 45000) => page.waitForFunction(fn, arg, { timeout });
try {
  await page.goto(`http://127.0.0.1:${port}/index.html?field=1&test=1&quality=high&visual=fieldlight`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.locator('[data-act="new"]').click(); await page.waitForTimeout(400);
  await page.locator('[data-act="prologue-go"]').click(); await page.waitForTimeout(3400);
  await page.locator('[data-act="intro-close"]').click(); await page.waitForTimeout(900);
  await page.locator('.fx-pin[data-l="0"]').click();
  await page.waitForSelector('.fx-room');
  await waitFor(() => (window.__v2Models?.loaded?.() || []).length >= 5);
  await waitFor(() => (window.__v2Render?.stats?.()?.calls || 0) > 0);

  const high = await page.evaluate(() => {
    const r = window.__v2Render; const st = r.stats(); const c = document.querySelector('.fx-canvas'); const host = document.getElementById('fx-room-stage'); const rect = c?.getBoundingClientRect();
    return { version: r.version, quality: r.quality(), visual: r.visual(), stats: st, canvas: c ? [c.width, c.height, Math.round(rect.width), Math.round(rect.height)] : null, client: [host.clientWidth, host.clientHeight], canvasClass: c?.className || '', pinned: r.autoQuality().pinned, vignette: getComputedStyle(document.querySelector('.fx-vignette')).display };
  });
  must(high.version === '0.7.0', `Fieldlight engine version expected 0.7.0, got ${high.version}`);
  must(high.quality === 'high', `quality should be high, got ${high.quality}`);
  must(high.visual === 'fieldlight', `visual should be fieldlight, got ${high.visual}`);
  must(high.stats && high.stats.post === true && high.stats.grade === false, 'high/fieldlight should enable Bloom post without grade');
  must(high.canvas && high.canvas[0] === 1440 && high.canvas[1] === 900, `canvas buffer should be 1440x900 under body zoom, got ${high.canvas}`);
  must(high.canvasClass.split(/\s+/).includes('fx-canvas'), 'engine canvas should carry fx-canvas class for game CSS/tests');
  must(high.pinned === true, 'explicit quality=high should pin adaptive quality');
  must(high.vignette !== 'none', 'fieldlight preset should keep CSS vignette');
  console.log(`1 FieldlightRenderer 接管画布：v${high.version} / high / Bloom / ${high.canvas[0]}×${high.canvas[1]} 缓冲 · ok`);

  // ue4 视觉预设：调色通道 + 着色器暗角 + CSS 暗角让位
  await page.evaluate(() => window.__v2Render.setVisual('ue4'));
  await waitFor(() => { const s = window.__v2Render.stats(); return s && s.visual === 'ue4' && s.grade === true; });
  const ue4 = await page.evaluate(() => ({ stats: window.__v2Render.stats(), shaderVig: window.__v2Render.usesShaderVignette(), cssVig: getComputedStyle(document.querySelector('.fx-vignette')).display }));
  must(ue4.stats.post === true && ue4.stats.grade === true && ue4.shaderVig === true, 'ue4 should enable grade + shader vignette');
  must(ue4.cssVig === 'none', 'CSS vignette should be hidden while shader vignette is active');
  console.log('2 ue4 预设：Bloom + 调色通道 + 着色器暗角，CSS 暗角自动隐藏 · ok');
  await page.evaluate(() => window.__v2Render.setVisual('fieldlight'));
  await waitFor(() => window.__v2Render.stats().grade === false);

  // 三档画质：后期开关 + 阴影预算 512/1024 联动
  await page.evaluate(() => window.__v2Render.setQuality('low'));
  await waitFor(() => window.__v2Render.quality() === 'low' && window.__v2Render.stats().post === false);
  const low = await page.evaluate(() => ({ q: window.__v2Render.quality(), post: window.__v2Render.stats().post, maps: window.__v2Render.shadowMaps(), profile: window.__v2Render.qualityProfile().shadowMapSize }));
  must(low.q === 'low' && low.post === false, 'low should disable post');
  must(low.profile === 512 && low.maps.length > 0 && low.maps.every((m) => m && m[0] === 512 && m[1] === 512), `low should apply 512 shadow budget, got ${JSON.stringify(low.maps)}`);
  await page.evaluate(() => window.__v2Render.setQuality('medium'));
  await waitFor(() => window.__v2Render.quality() === 'medium' && window.__v2Render.shadowMaps().every((m) => m && m[0] === 1024));
  const med = await page.evaluate(() => ({ q: window.__v2Render.quality(), post: window.__v2Render.stats().post, maps: window.__v2Render.shadowMaps() }));
  must(med.q === 'medium' && med.post === false, 'medium should disable post');
  await page.evaluate(() => window.__v2Render.setQuality('high'));
  await waitFor(() => window.__v2Render.quality() === 'high' && window.__v2Render.stats().post === true && window.__v2Render.stats().calls > 0);
  console.log(`3 画质档切换：high(Bloom) / medium / low(512 阴影) 实时生效，${low.maps.length} 盏投影灯预算联动 · ok`);

  // 上下文丢失 → 提示 → 恢复 → 新画布 → 瞄准仍可用
  const lostReq = await page.evaluate(() => window.__v2Render.loseContext());
  must(lostReq === true, 'loseContext() should be available under WebGL2');
  await waitFor(() => window.__v2Render.contextLost() === true && document.querySelectorAll('.fx-canvas').length === 0);
  const lost = await page.evaluate(() => { const n = document.querySelector('.fx-render-notice'); return { lost: window.__v2Render.contextLost(), notice: n ? { hidden: n.hidden, text: n.textContent } : null }; });
  must(lost.lost === true && lost.notice && lost.notice.hidden === false && lost.notice.text.includes('恢复'), 'context-lost notice should be visible');
  const restoredReq = await page.evaluate(() => window.__v2Render.restoreContext());
  must(restoredReq === true, 'restoreContext() should be callable');
  await waitFor(() => window.__v2Render.contextLost() === false && document.querySelectorAll('.fx-canvas').length === 1 && (window.__v2Render.stats()?.calls || 0) > 0, null, 30000);
  await page.waitForTimeout(700);
  const restored = await page.evaluate(() => ({ lost: window.__v2Render.contextLost(), count: document.querySelectorAll('.fx-canvas').length, cls: document.querySelector('.fx-canvas')?.className || '', notice: (() => { const n = document.querySelector('.fx-render-notice'); return n ? n.hidden : null; })() }));
  must(restored.lost === false && restored.count === 1 && restored.cls.split(/\s+/).includes('fx-canvas'), 'restored canvas should exist and carry fx-canvas');
  must(restored.notice === true || restored.notice === null, 'context notice should be hidden after restore');
  const s = await page.evaluate(() => window.__v2Aim.screen('survey'));
  await page.mouse.move(s.x, s.y); await page.waitForTimeout(900);
  const focus = await page.evaluate(() => window.__v2Aim.focused());
  must(focus === 'survey', `after context restore, aiming survey should still work, got ${focus}`);
  console.log('4 WebGL 上下文丢失/恢复：提示 → 新画布 → 输入与 3D 实体瞄准继续可用 · ok');

  must(errors.length === 0, 'console errors: ' + errors.slice(0, 4).join(' | '));
  console.log('Fieldlight 引擎冒烟通过：三档画质 / UE4 调色 / Bloom / 上下文恢复 / errors: 0');
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
