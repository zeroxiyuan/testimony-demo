import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = path.resolve('.');
const outDir = path.resolve('external/renders');
fs.mkdirSync(outDir, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.gltf': 'model/gltf+json', '.json': 'application/json', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.hdr': 'application/octet-stream', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': mime[path.extname(p).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const scenes = process.argv.slice(2).length ? process.argv.slice(2) : ['well', 'moved', 'two', 'seventh', 'cabinet', 'lastpage', 'menu'];
for (const scene of scenes) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 600 } });
  page.on('console', m => { if (m.type() === 'error') console.log(`[${scene}] console:`, m.text()); });
  page.on('pageerror', e => console.log(`[${scene}] pageerror:`, e.message));
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${port}/tools/3d/render.html?scene=${scene}`);
  try {
    await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 180000 });
    const err = await page.evaluate(() => window.__error);
    if (err) { console.log(`[${scene}] BUILD ERROR:`, err); await page.close(); continue; }
    await page.waitForTimeout(500);
    const data = await page.evaluate(() => document.getElementById('c').toDataURL('image/png'));
    fs.writeFileSync(path.join(outDir, `case-${scene}.png`), Buffer.from(data.split(',')[1], 'base64'));
    console.log(`rendered ${scene} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  } catch (e) {
    console.log(`[${scene}] timeout/error`, e.message, await page.evaluate(() => window.__error || ''));
  }
  await page.close();
}
await browser.close();
server.close();
