/**
 * 把 src/ui 打成 dist：一个静态页 + 一个 IIFE bundle + 一份 CSS。
 * 打出来之后双击 dist/index.html 就能玩，不需要服务器、不需要联网。
 */
import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, context } from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const outdir = path.join(root, 'dist');
const watch = process.argv.includes('--watch');

const options = {
  entryPoints: [path.join(root, 'src/ui/main.ts')],
  bundle: true,
  outfile: path.join(outdir, 'app.js'),
  format: 'iife',
  target: ['es2020'],
  charset: 'utf8',
  legalComments: 'none',
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  logLevel: 'info',
};

async function copyStatic() {
  await mkdir(outdir, { recursive: true });
  await cp(path.join(root, 'src/ui/index.html'), path.join(outdir, 'index.html'));
  await cp(path.join(root, 'src/ui/styles.css'), path.join(outdir, 'styles.css'));
}

if (watch) {
  await copyStatic();
  const ctx = await context({
    ...options,
    plugins: [
      {
        name: 'copy-static',
        setup(b) {
          b.onEnd(async (result) => {
            if (result.errors.length === 0) await copyStatic();
          });
        },
      },
    ],
  });
  await ctx.watch();
  console.log('UI 构建中（watch）。刷新 dist/index.html 看效果。');
} else {
  await rm(outdir, { recursive: true, force: true });
  await mkdir(outdir, { recursive: true });
  await build(options);
  await copyStatic();
  console.log(`已构建：${path.join(outdir, 'index.html')}`);
}
