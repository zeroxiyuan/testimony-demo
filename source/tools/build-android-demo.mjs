/**
 * Cross-platform two-day demo APK builder (Windows + Linux/macOS CI).
 *
 * Requirements:
 *   - Node 22+ (web build), JDK 17+ (javac / jar / keytool / d8 / apksigner)
 *   - Android SDK: platforms;android-35 + build-tools;35.0.0
 *   - env ANDROID_SDK_ROOT or ANDROID_HOME
 *
 * Steps: build-v2 → stage only demo assets → aapt2 → javac → d8 → jar →
 *        zipalign → apksigner → verify.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = path.join(root, 'android-demo');
const build = path.join(app, 'build');
const sdk = process.env.ANDROID_SDK_ROOT || process.env.ANDROID_HOME || 'E:\\workplace\\android-sdk';
const bt = path.join(sdk, 'build-tools', '35.0.0');
const androidJar = path.join(sdk, 'platforms', 'android-35', 'android.jar');
const javaHome = process.env.JAVA_HOME || 'C:\\Program Files\\Java\\jdk-22';
const exe = (name) => (process.platform === 'win32' ? `${name}.exe` : name);
const tool = (name) => path.join(bt, process.platform === 'win32' && /^(d8|apksigner)$/.test(name) ? `${name}.bat` : name);
const jbin = (name) => path.join(javaHome, 'bin', exe(name));
const isWin = process.platform === 'win32';

function run(cmd, args, opts = {}) {
  const shell = opts.shell ?? (isWin && /\.(bat|cmd)$/i.test(cmd));
  const res = spawnSync(cmd, args, { cwd: app, stdio: 'inherit', shell, env: { ...process.env, JAVA_HOME: javaHome } });
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error(`${path.basename(cmd)} failed (exit ${res.status}): ${args.join(' ')}`);
}
function mustExist(p, label) {
  if (!fs.existsSync(p)) throw new Error(`missing ${label}: ${p}`);
}
function rm(p) { fs.rmSync(p, { recursive: true, force: true }); }
function copyDir(src, dst) { fs.cpSync(src, dst, { recursive: true }); }

mustExist(androidJar, 'Android platform 35 android.jar');
mustExist(bt, 'Android build-tools 35.0.0');
mustExist(path.join(app, 'AndroidManifest.xml'), 'AndroidManifest.xml');

console.log('== web build ==');
execFileSync(process.execPath, [path.join(root, 'tools', 'build-v2.mjs')], { cwd: root, stdio: 'inherit' });

console.log('== stage demo web assets (two cases only) ==');
const www = path.join(app, 'assets', 'www');
rm(www);
copyDir(path.join(root, 'dist-v2'), www);
const artDir = path.join(www, 'assets', 'art3d');
for (const f of fs.readdirSync(artDir)) {
  if (f.startsWith('case-') && f !== 'case-well.png' && f !== 'case-moved.png') rm(path.join(artDir, f));
}
rm(path.join(www, 'assets', 'art'));
rm(path.join(www, 'assets', 'music-night.mp3'));

console.log('== aapt2 compile/link ==');
rm(build);
fs.mkdirSync(path.join(build, 'classes'), { recursive: true });
fs.mkdirSync(path.join(build, 'dex'), { recursive: true });
run(tool('aapt2'), ['compile', '--dir', 'res', '-o', path.join('build', 'res.zip')]);
// Do NOT pass `-A assets` here. aapt2 on Windows writes nested asset entry names with
// backslashes (assets/www\app.js); Android's AssetManager then lists them as flat names
// at the root and getAssets().open("www/index.html") throws FileNotFoundException,
// producing a black WebView. Add the asset tree with the JDK jar tool instead: Java's
// ZipOutputStream always writes forward-slash entry names, on every build platform.
run(tool('aapt2'), ['link', '-o', path.join('build', 'base.apk'), '-I', androidJar, '--manifest', 'AndroidManifest.xml', '-R', path.join('build', 'res.zip'), '--auto-add-overlay', '--min-sdk-version', '24', '--target-sdk-version', '35']);
run(jbin('jar'), ['uf0', path.join('build', 'base.apk'), '-C', app, 'assets']);
console.log('== assets added with forward-slash paths ==');

console.log('== javac ==');
run(jbin('javac'), ['-nowarn', '-source', '8', '-target', '8', '-encoding', 'UTF-8', '-cp', androidJar, '-d', path.join('build', 'classes'), path.join('src', 'com', 'testimony', 'demo', 'MainActivity.java')]);

console.log('== d8 ==');
const classDir = path.join(build, 'classes', 'com', 'testimony', 'demo');
const classes = fs.readdirSync(classDir).filter((f) => f.endsWith('.class')).map((f) => path.join(classDir, f));
run(tool('d8'), ['--lib', androidJar, '--min-api', '24', '--output', path.join('build', 'dex'), ...classes]);

console.log('== add classes.dex + zipalign ==');
fs.copyFileSync(path.join(build, 'base.apk'), path.join(build, 'with-dex.apk'));
run(jbin('jar'), ['uf', path.join('build', 'with-dex.apk'), '-C', path.join('build', 'dex'), 'classes.dex']);
run(tool('zipalign'), ['-p', '-f', '4', path.join('build', 'with-dex.apk'), path.join(build, 'aligned.apk')]);

console.log('== sign ==');
const ks = path.join(app, 'testimony-demo.keystore');
if (!fs.existsSync(ks)) {
  run(jbin('keytool'), ['-genkeypair', '-keystore', ks, '-alias', 'testimony', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-storepass', 'testimony', '-keypass', 'testimony', '-dname', 'CN=Testimony Demo, OU=Demo, O=Testimony, L=Chengguan, ST=Demo, C=CN', '-storetype', 'PKCS12']);
}
const signed = path.join(build, 'testimony-demo.apk');
run(tool('apksigner'), ['sign', '--ks', ks, '--ks-key-alias', 'testimony', '--ks-pass', 'pass:testimony', '--key-pass', 'pass:testimony', '--out', signed, path.join(build, 'aligned.apk')]);

console.log('== verify ==');
run(tool('apksigner'), ['verify', '--verbose', signed]);

const sha = crypto.createHash('sha256').update(fs.readFileSync(signed)).digest('hex').toUpperCase();
const stat = fs.statSync(signed);
// Regression guard for the Windows aapt2 asset-path bug: every bundled asset must be
// reachable through normal forward-slash paths (assets/www/index.html, assets/www/app.js...).
const listing = execFileSync(jbin('jar'), ['tf', signed], { encoding: 'utf8' });
const assetLines = listing.split(/\r?\n/).filter((l) => l.startsWith('assets/'));
const badAssets = assetLines.filter((l) => l.includes('\\'));
if (badAssets.length) throw new Error('APK has backslash asset paths (Android AssetManager will not find them): ' + badAssets.slice(0, 4).join(', '));
for (const required of [
  'assets/www/index.html', 'assets/www/app.js', 'assets/www/style.css',
  'assets/www/assets/art3d/case-well.png', 'assets/www/assets/music-menu.mp3',
  'assets/www/assets/models/wooden_table_02/wooden_table_02_1k.gltf',
  'assets/www/assets/models/old_tyre/textures/old_tyre_diff_1k.jpg',
]) {
  if (!assetLines.includes(required)) throw new Error('APK is missing required asset: ' + required);
}
console.log('APK asset paths verified: ' + assetLines.length + ' forward-slash entries');
console.log(JSON.stringify({ apk: signed, bytes: stat.size, sha256: sha, sdk, javaHome }, null, 2));
console.log('OK');
