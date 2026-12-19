/** 用系统默认浏览器打开 dist/index.html（Windows / macOS / Linux）。 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.resolve(here, '..', 'dist', 'index.html');
const url = pathToFileURL(file).href;

if (process.platform === 'win32') {
  spawn('cmd', ['/c', 'start', '""', `"${file}"`], { stdio: 'ignore', detached: true }).unref();
} else if (process.platform === 'darwin') {
  spawn('open', [file], { stdio: 'ignore', detached: true }).unref();
} else {
  spawn('xdg-open', [file], { stdio: 'ignore', detached: true }).unref();
}

console.log(`在浏览器里打开：${url}`);
