/**
 * Electron runtime smoke (desktop, requires a GUI or offscreen capable Electron):
 *  - v2Record.saveSync writes the record synchronously (IPC v2:save-sync);
 *  - minimizing pauses background music, restoring resumes it.
 * Uses a temp record dir so the user's real record is untouched.
 */
import { _electron as electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const tmp = path.join(root, 'tmp-electron-record');
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
env.PORTABLE_EXECUTABLE_DIR = tmp;
const app = await electron.launch({ args: ['.', '--test'], cwd: root, env, timeout: 60000 });
const page = await app.firstWindow();
await page.waitForTimeout(1500);
const audio0 = await page.evaluate(() => window.__v2test?.audioState?.() ?? null);
if (!audio0?.has || audio0.paused !== false) throw new Error('menu music not playing: ' + JSON.stringify(audio0));
const res = await page.evaluate(() => window.v2Record.saveSync({ probe: 'electron-sync', at: 123 }));
if (!res?.ok) throw new Error('saveSync failed: ' + JSON.stringify(res));
const rec = path.join(tmp, '证词记录.json');
if (!fs.existsSync(rec) || !fs.readFileSync(rec, 'utf8').includes('electron-sync')) throw new Error('sync record file missing');
await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].minimize(); });
await page.waitForTimeout(700);
const audio1 = await page.evaluate(() => window.__v2test?.audioState?.() ?? null);
if (!(audio1?.background && audio1.paused === true)) throw new Error('music did not pause on minimize: ' + JSON.stringify(audio1));
await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.restore(); w.show(); w.focus(); });
await page.waitForTimeout(900);
const audio2 = await page.evaluate(() => window.__v2test?.audioState?.() ?? null);
if (!(!audio2?.background && audio2.paused === false)) throw new Error('music did not resume on restore: ' + JSON.stringify(audio2));
await app.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log('Electron sync save + background audio: ok', JSON.stringify({ audio0, audio1, audio2, sync: res.path }));
