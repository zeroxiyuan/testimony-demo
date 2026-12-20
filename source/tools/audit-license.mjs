/**
 * Static release/license checks for report item 12 (FFmpeg) and the native save/background hooks.
 * Run before publishing; also re-run after electron-builder/Android builds to inspect packaged files.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(root, p));
const checks = [];
const check = (cond, label) => { checks.push({ ok: Boolean(cond), label }); if (!cond) console.error('FAIL:', label); else console.log('ok  :', label); };

// 1) FFmpeg/Electron licensing.
check(exists('THIRD_PARTY_NOTICES.md'), 'THIRD_PARTY_NOTICES.md exists');
const notice = exists('THIRD_PARTY_NOTICES.md') ? read('THIRD_PARTY_NOTICES.md') : '';
check(/ffmpeg\.dll/i.test(notice), 'notice names Electron ffmpeg.dll');
check(/LGPL-2\.1\+|LGPL v2\.1|GNU Lesser General Public License/i.test(notice), 'notice explains FFmpeg LGPL');
check(/LICENSES\.chromium\.html/.test(notice) && /LICENSE\.electron\.txt/.test(notice), 'notice points to bundled Electron/Chromium license texts');
check(/Android/i.test(notice) && /没有打包 FFmpeg|no bundled FFmpeg/i.test(notice), 'notice covers Android (no bundled FFmpeg)');
check(/没有使用 ffmpeg|没有使用.*ffmpeg|构建管线没有使用 ffmpeg/i.test(notice), 'notice says build pipeline does not call ffmpeg');
const pkg = JSON.parse(read('package.json'));
const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
check(!Object.keys(deps).some((k) => /ffmpeg|ffprobe/i.test(k)), 'package.json has no ffmpeg/ffprobe dependency');
const lock = read('package-lock.json');
check(!/"node_modules\/(ffmpeg-static|ffprobe-static|@ffmpeg\/)/.test(lock), 'package-lock has no bundled ffmpeg-static/ffprobe-static');
for (const f of ['electron-builder.yml', 'electron-builder.demo.yml']) {
  const cfg = read(f);
  check(/extraResources:/.test(cfg) && /THIRD_PARTY_NOTICES\.md/.test(cfg), `${f} ships THIRD_PARTY_NOTICES.md`);
}
check(/FFmpeg/.test(read('CREDITS.md')), 'CREDITS.md links FFmpeg notice');
check(/THIRD_PARTY_NOTICES\.md/.test(read('README.md')), 'README links THIRD_PARTY_NOTICES.md');

// 2) Electron hard-save + background hooks.
const preload = read('electron/preload.cjs');
check(/saveSync/.test(preload) && /v2OnBackground/.test(preload), 'preload exposes saveSync and v2OnBackground');
for (const f of ['electron/main.cjs', 'electron/main-demo.cjs']) {
  const s = read(f);
  check(/v2:save-sync/.test(s) && /fs\.writeFileSync/.test(s), `${f} handles synchronous save IPC`);
  check(/v2:background/.test(s) && /minimize/.test(s) && /restore/.test(s), `${f} sends background/foreground events`);
}

// 3) Android edge-back / force-save / audio hooks.
const java = read('android-demo/src/com/testimony/demo/MainActivity.java');
for (const token of ['__v2HandleBack', '__v2SaveNow', '__v2AppBackground', 'onPause', 'onResume', 'onStop', 'showExitDialog']) {
  check(java.includes(token), `MainActivity handles ${token}`);
}
check(/evaluateJavascript\([^\n]*__v2SaveNow/.test(java), 'Android calls forced save JS');
check(/onPause\(\)[^}]*__v2AppBackground\(true\)/s.test(java), 'Android pauses audio onPause');
check(/onResume\(\)[^}]*__v2AppBackground\(false\)/s.test(java), 'Android resumes audio onResume');

// 4) Optional packaged-output checks (after build).
if (exists('release-demo/win-unpacked')) {
  for (const f of ['release-demo/win-unpacked/ffmpeg.dll', 'release-demo/win-unpacked/LICENSE.electron.txt', 'release-demo/win-unpacked/LICENSES.chromium.html', 'release-demo/win-unpacked/resources/THIRD_PARTY_NOTICES.md']) {
    check(exists(f), `packaged: ${f}`);
  }
  check(!exists('release-demo/win-unpacked/ffmpeg.exe') && !exists('release-demo/win-unpacked/ffprobe.exe'), 'packaged: no standalone ffmpeg.exe/ffprobe.exe');
  if (exists('release-demo/win-unpacked/LICENSES.chromium.html')) {
    const lic = read('release-demo/win-unpacked/LICENSES.chromium.html');
    check(/<span class="title">ffmpeg<\/span>/i.test(lic) && /GNU Lesser General Public License/i.test(lic), 'packaged Chromium notices contain FFmpeg LGPL text');
  }
}
if (exists('release/win-unpacked')) {
  for (const f of ['release/win-unpacked/ffmpeg.dll', 'release/win-unpacked/LICENSE.electron.txt', 'release/win-unpacked/LICENSES.chromium.html', 'release/win-unpacked/resources/THIRD_PARTY_NOTICES.md']) {
    check(exists(f), `full packaged: ${f}`);
  }
  check(!exists('release/win-unpacked/ffmpeg.exe') && !exists('release/win-unpacked/ffprobe.exe'), 'full packaged: no standalone ffmpeg.exe/ffprobe.exe');
}

// 5) GitHub demo repo workflow (when sibling repo exists).
const wfPath = path.resolve(root, '..', 'testimony-demo-repo', '.github', 'workflows', 'build-demo.yml');
if (fs.existsSync(wfPath)) {
  const wf = fs.readFileSync(wfPath, 'utf8');
  check(/THIRD_PARTY_NOTICES\.md/.test(wf), 'release workflow ships THIRD_PARTY_NOTICES.md');
  check(/LICENSES\.chromium\.html/.test(wf) && /ffmpeg\.dll/.test(wf), 'release workflow verifies Electron/Chromium/FFmpeg files');
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} license/static checks passed`);
if (failed.length) { console.error('FAILED:', failed.map((f) => f.label)); process.exit(1); }
