// 帧率与输入延迟探针（验收点 3 定量：「60fps 下 input-to-next-frame p95 ≤ 33ms」）
// 用法：先 npm run build && npm run preview（后台），再 node scripts/fps-probe.mjs [url]
//
// 指标：
//  1) input-to-next-frame：在真实键盘事件（window keydown）派发后，到下一次 requestAnimationFrame 回调的时间；
//     期间应用会同步走完规则 → 历史 → HUD → 调度重绘，所以该值覆盖「输入 → 下一帧」全链路。
//  2) 持续帧间隔：在第 7 关触发死锁脉冲动画（持续 rAF 重绘）时连续采样 180 帧的间隔分布。
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://127.0.0.1:4176/';
const P95_LIMIT_MS = 33;
const FPS_MIN = 55;
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(`${base}?fps=1#L01`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('html[data-ready="1"]');

const input = await page.evaluate(async () => {
  const fire = (key) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  };
  const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
  // 预热：在 L01 初始局面反复 下/上 交替（两步都合法：人从 (1,1) 到 (2,1) 再回 (1,1)）
  for (let i = 0; i < 10; i++) {
    fire(i % 2 === 0 ? 'ArrowDown' : 'ArrowUp');
    await nextFrame();
  }
  const warmSteps = Number(document.querySelector('#hud-steps')?.textContent ?? '-1');
  const samples = [];
  for (let i = 0; i < 240; i++) {
    await nextFrame(); // 对齐到帧起点，减少测量抖动
    const t0 = performance.now();
    fire(i % 2 === 0 ? 'ArrowDown' : 'ArrowUp');
    await nextFrame();
    samples.push(performance.now() - t0);
  }
  const steps = Number(document.querySelector('#hud-steps')?.textContent ?? '-1');
  return { samples, warmSteps, steps, pushes: document.querySelector('#hud-pushes')?.textContent };
});

// 死锁脉冲动画下的持续帧率（L07 按 ← 触发角落死锁 → 应用启动 rAF 呼吸高亮）
await page.goto(`${base}?fps=2#L07`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('html[data-ready="1"]');
await page.keyboard.press('ArrowLeft');
const dead = await page.evaluate(async () => {
  const deadlocks = document.querySelector('#hud-deadlocks')?.textContent;
  const intervals = [];
  await new Promise((resolve) => {
    let n = 0;
    let last = 0;
    const tick = (t) => {
      if (last) intervals.push(t - last);
      last = t;
      if (++n >= 181) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  return { deadlocks, intervals };
});
await browser.close();

function stats(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const at = (p) => s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))];
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  return { n: s.length, mean, p50: at(0.5), p95: at(0.95), max: s[s.length - 1], min: s[0] };
}

const st = stats(input.samples);
const fr = stats(dead.intervals);
const avgFps = 1000 / fr.mean;
const expectedSteps = input.warmSteps + 240;
console.log(`[input-to-next-frame] n=${st.n} min=${st.min.toFixed(2)}ms p50=${st.p50.toFixed(2)}ms p95=${st.p95.toFixed(2)}ms max=${st.max.toFixed(2)}ms  (阈值 p95 ≤ ${P95_LIMIT_MS}ms)`);
console.log(`[步数核对] warmSteps=${input.warmSteps} finalSteps=${input.steps} expected=${expectedSteps} pushes=${input.pushes}`);
console.log(`[持续帧率 · 死锁脉冲动画] deadlocks=${dead.deadlocks} frames=${fr.n} mean=${fr.mean.toFixed(2)}ms p50=${fr.p50.toFixed(2)}ms p95=${fr.p95.toFixed(2)}ms max=${fr.max.toFixed(2)}ms avgFps=${avgFps.toFixed(1)} (下限 ${FPS_MIN} fps)`);
console.log(`console/page errors = ${errors.length}${errors.length ? ' → ' + errors.join(' | ') : ''}`);
const ok = st.p95 <= P95_LIMIT_MS && avgFps >= FPS_MIN && fr.p95 <= P95_LIMIT_MS && input.steps === expectedSteps && input.pushes === '0' && dead.deadlocks === '1' && errors.length === 0;
console.log(ok ? 'PASS 输入延迟 p95 ≤ 33ms，持续帧率 ≥ 55fps，交替按键 250 步全部计入且推箱 0' : 'FAIL');
process.exit(ok ? 0 : 1);
