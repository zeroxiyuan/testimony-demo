/**
 * Desktop ending review + overall story: early hand-in after case 1.
 * Verifies six review rows/metrics, the combined six-day story with red highlights,
 * and that the per-case archive no longer spoils the truth before the ending.
 */
import { chromium } from 'playwright-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { wait, solveCase, submitFromArchive } from './play-fix-utils.mjs';

const edge = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await chromium.launch({ executablePath: edge, headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(pathToFileURL(path.resolve('dist-v2/index.html')).href + '?test=1');
await page.locator('[data-act="new"]').click(); await wait(page, 100);
await page.locator('[data-act="prologue-go"]').click(); await wait(page, 100);
await page.locator('[data-act="intro-close"]').click(); await wait(page, 800);
await solveCase(page);
if (await page.locator('.case-recon, .archive-truth').count()) throw new Error('per-case truth leaked in archive');
await submitFromArchive(page);
if (!(await page.locator('.ending-review').count())) throw new Error('ending review missing');
if ((await page.locator('.review-row').count()) !== 6) throw new Error('expected six review rows');
const metrics = (await page.locator('.review-metrics').innerText()).replace(/\n/g, ' ');
if (!metrics.includes('推演提示') || !/1 \/ 6/.test(metrics)) throw new Error('unexpected metrics: ' + metrics);
if (!(await page.locator('.ending-story').count())) throw new Error('overall ending story missing');
if ((await page.locator('.story-day').count()) !== 6) throw new Error('ending story should cover all six days');
const reds = await page.locator('.story-red').count();
if (!reds) throw new Error('ending story red highlights missing');
const story = await page.locator('.ending-story').innerText();
if (!story.includes('完整剧情') || !story.includes('人物支线')) throw new Error('ending story should include cases + side stories together');
if (!story.includes('林伯川')) throw new Error('ending story missing case 1 truth');
const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight }));
if (overflow.sw > overflow.iw) throw new Error('ending review horizontal overflow');
const head = await page.locator('.review-head h2').innerText();
await page.screenshot({ path: 'docs/screenshots/full-desktop-ending-review.png', fullPage: true });
await page.locator('.ending-story').scrollIntoViewIfNeeded(); await wait(page, 200);
await page.screenshot({ path: 'docs/screenshots/full-desktop-ending-story.png' });
console.log('desktop ending review:', JSON.stringify({ ...overflow, head, metrics, storyDays: 6, reds }), 'errors:', errors);
await browser.close();
if (errors.length) process.exit(1);
