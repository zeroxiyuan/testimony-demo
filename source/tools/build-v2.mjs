import { build } from 'esbuild';
import { cp, mkdir, rm, readdir } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const out = path.join(root, 'dist-v2');
await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, 'assets'), { recursive: true });
await build({
  entryPoints: [path.join(root, 'src/v2/main.ts')],
  bundle: true,
  format: 'iife',
  // Android System WebView on older phones can be much older than the desktop browsers we
  // test on. Optional chaining / nullish coalescing (Chrome 80+) and async syntax (Chrome 55+)
  // made the page a black screen on those WebViews, so emit ES2015-compatible output.
  // Runtime polyfills for padStart / Object.entries / toggleAttribute live in src/v2/index.html.
  target: ['chrome51'],
  outfile: path.join(out, 'app.js'),
  sourcemap: false,
  minify: false,
});
// 现场模式（2D 主页 + 第一人称 3D）单独成包：经典界面/旧 WebView 不需要加载 three.js。
await build({
  entryPoints: [path.join(root, 'src/v2/field.ts')],
  bundle: true,
  format: 'iife',
  target: ['chrome51'],
  outfile: path.join(out, 'field.js'),
  sourcemap: false,
  minify: false,
});
await cp(path.join(root, 'src/v2/index.html'), path.join(out, 'index.html'));
await cp(path.join(root, 'src/v2/style.css'), path.join(out, 'style.css'));
await cp(path.join(root, 'src/v2/field.css'), path.join(out, 'field.css'));
for (const f of ['music-menu.mp3','music-case.mp3','music-night.mp3']) {
  await cp(path.join(root, 'src/v2/assets', f), path.join(out, 'assets', f));
}
for (const dir of ['art', 'art3d', 'portraits']) {
  await mkdir(path.join(out, 'assets', dir), { recursive: true });
  for (const f of await readdir(path.join(root, 'src/v2/assets', dir))) {
    if (f.endsWith('.svg') || f.endsWith('.png')) await cp(path.join(root, 'src/v2/assets', dir, f), path.join(out, 'assets', dir, f));
  }
}
// Poly Haven CC0 glTF 道具（木桌/椅子/书/提灯/木桶/轮胎等）：整目录递归复制，保留 textures/ 相对路径。
await cp(path.join(root, 'src/v2/assets/models'), path.join(out, 'assets', 'models'), { recursive: true });
console.log('已构建 v2：dist-v2/index.html');
