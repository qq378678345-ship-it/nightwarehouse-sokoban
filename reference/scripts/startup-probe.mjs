// 首屏可交互探针：从 goto 到 html[data-ready="1"] 的耗时（3 次取中位）；同时收集 console error / pageerror / 失败请求。
// 用法：先 npm run build && npm run preview（后台），再 node scripts/startup-probe.mjs [url]
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://127.0.0.1:4176/';
const THRESHOLD_MS = 1500;
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errors = [];
const consoleErrors = [];
const failed = [];

const runs = [];
let readyAt = 0;
for (let i = 0; i < 3; i++) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('requestfailed', (r) => failed.push(`${r.url()} ${r.failure()?.errorText ?? ''}`));
  const t0 = Date.now();
  await page.goto(`${base}?probe=${i}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('html[data-ready="1"]');
  runs.push(Date.now() - t0);
  const info = await page.evaluate(() => {
    const cv = document.querySelector('#board');
    const ctx2 = cv?.getContext('2d');
    let colors = 0;
    if (cv && ctx2) {
      const d = ctx2.getImageData(0, 0, cv.width, cv.height).data;
      const set = new Set();
      for (let k = 0; k < d.length; k += 4 * 53) set.add(`${d[k]},${d[k + 1]},${d[k + 2]}`);
      colors = set.size;
    }
    return {
      now: performance.now(),
      title: document.querySelector('#level-title')?.textContent ?? '',
      optimal: document.querySelector('#hud-optimal')?.textContent ?? '',
      canvas: cv ? `${cv.width}x${cv.height}` : 'none',
      colors,
      junk: /NaN|Infinity|undefined/.test(document.body.innerText),
      buttons: document.querySelectorAll('button').length,
    };
  });
  if (i === 2) readyAt = info.now;
  if (info.title !== 'L01 · 初夜入库') errors.push(`标题不符：${info.title}`);
  if (info.optimal !== '5') errors.push(`最优步数不符：${info.optimal}`);
  if (info.colors < 20) errors.push(`画布疑似空白：${info.colors} 色`);
  if (info.junk) errors.push('页面出现 NaN/Infinity/undefined 文本');
  if (info.canvas !== '576x576') errors.push(`画布尺寸意外：${info.canvas}`);
  await ctx.close();
}
await browser.close();

const sorted = [...runs].sort((a, b) => a - b);
const median = sorted[1];
console.log(`time-to-interactive(ms) runs=${runs.join(',')} median=${median} pageReadyAt=${readyAt.toFixed(1)}ms threshold=${THRESHOLD_MS}ms`);
console.log(`consoleErrors=${consoleErrors.length} pageErrors=${errors.length} failedRequests=${failed.length}`);
if (consoleErrors.length) console.log('CONSOLE:', consoleErrors.join(' | '));
if (errors.length) console.log('ERRORS:', errors.join(' | '));
if (failed.length) console.log('FAILED:', failed.join(' | '));
const ok = median < THRESHOLD_MS && consoleErrors.length === 0 && errors.length === 0 && failed.length === 0;
console.log(ok ? 'PASS 首屏可交互 <1500ms，标题/指标/画布/文本均正常，零 console error / pageerror / 失败请求' : 'FAIL');
process.exit(ok ? 0 : 1);
