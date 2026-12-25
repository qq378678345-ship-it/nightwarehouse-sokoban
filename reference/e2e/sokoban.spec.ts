import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

interface Level {
  id: string;
  name: string;
  family: string;
  width: number;
  height: number;
  boxCount: number;
  optimal_steps: number;
  optimal_pushes: number;
  solution: string[];
}
const LEVELS: Level[] = (
  JSON.parse(readFileSync(fileURLToPath(new URL('../../inputs/levels.json', import.meta.url)), 'utf8')) as { levels: Level[] }
).levels;
const lv = (id: string): Level => {
  const l = LEVELS.find((x) => x.id === id);
  if (!l) throw new Error(`no level ${id}`);
  return l;
};

const KEY: Record<string, string> = { U: 'ArrowUp', D: 'ArrowDown', L: 'ArrowLeft', R: 'ArrowRight' };
const screensDir = fileURLToPath(new URL('../evidence/screens', import.meta.url));
mkdirSync(screensDir, { recursive: true });

function watchErrors(page: Page): { errors: string[]; pageErrors: string[] } {
  const errors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  return { errors, pageErrors };
}

async function open(page: Page, hash = ''): Promise<void> {
  await page.goto(`/${hash}`);
  await page.waitForSelector('html[data-ready="1"]');
}

async function pressAll(page: Page, moves: string[]): Promise<void> {
  for (const m of moves) await page.keyboard.press(KEY[m]);
}

/** 等两帧，确保 rAF 调度的重绘已落到 canvas 位图 */
async function settle(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
}

const T = (id: string): string => `[data-testid="${id}"]`;

test.describe('夜仓 Sokoban Expert · 端到端', () => {
  test('01 首屏：关卡 1 初始态、12 关列表、画布按 32 整数倍渲染且非空白、零 console error', async ({ page }) => {
    const { errors, pageErrors } = watchErrors(page);
    await open(page);
    await expect(page).toHaveTitle(/夜仓 Sokoban Expert/);
    await expect(page.locator('#level-title')).toHaveText('L01 · 初夜入库');
    await expect(page.locator(T('level-family'))).toHaveText('经典关');
    await expect(page.locator(T('level-size'))).toContainText('6×6');
    await expect(page.locator(T('hud-steps'))).toHaveText('0');
    await expect(page.locator(T('hud-optimal'))).toHaveText('5');
    await expect(page.locator(T('hud-pushes'))).toHaveText('0');
    await expect(page.locator(T('hud-boxes'))).toHaveText('0/1');
    await expect(page.locator(T('hud-deadlocks'))).toHaveText('0');
    await expect(page.locator(T('deadlock-banner'))).toBeHidden();
    await expect(page.locator(T('win-panel'))).toBeHidden();
    await expect(page.locator(T('btn-undo'))).toBeDisabled();
    await expect(page.locator(T('btn-redo'))).toBeDisabled();
    await expect(page.locator(T('btn-reset'))).toBeDisabled();
    await expect(page.locator('#level-list button.level-btn')).toHaveCount(12);
    await expect(page.locator(T('level-item-L01'))).toHaveAttribute('aria-current', 'true');
    await expect(page.locator(T('level-item-L01'))).toHaveClass(/is-current/);
    await expect(page.locator(T('level-item-L05'))).not.toHaveClass(/is-current/);

    // 画布：32px 图块的整数倍；位图尺寸 = CSS 像素尺寸（无拉伸）；确有绘制内容（非单色/空白）
    const c = await page.locator('#board').evaluate((el) => {
      const cv = el as HTMLCanvasElement;
      const r = cv.getBoundingClientRect();
      const ctx = cv.getContext('2d')!;
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const colors = new Set<string>();
      for (let i = 0; i < d.length; i += 4 * 37) colors.add(`${d[i]},${d[i + 1]},${d[i + 2]},${d[i + 3]}`);
      return { w: cv.width, h: cv.height, cssW: r.width, cssH: r.height, colors: colors.size, cell: cv.width / 6 };
    });
    expect(c.w).toBe(c.h);
    expect(c.w % 32).toBe(0);
    expect(c.cell % 1).toBe(0);
    expect(c.cell % 32).toBe(0);
    expect(c.cssW).toBe(c.w);
    expect(c.cssH).toBe(c.h);
    expect(c.colors).toBeGreaterThan(30);
    expect(errors).toEqual([]);
    expect(pageErrors).toEqual([]);

    // 1280×900 桌面视口：无横向溢出；舞台与侧栏均在视口内
    const layoutInfo = await page.evaluate(() => {
      const stage = document.querySelector('.stage')!.getBoundingClientRect();
      const side = document.querySelector('.side')!.getBoundingClientRect();
      return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, stageRight: stage.right, sideRight: side.right, sideLeft: side.left, gap: side.left - stage.right };
    });
    expect(layoutInfo.sw).toBeLessThanOrEqual(layoutInfo.iw);
    expect(layoutInfo.stageRight).toBeLessThanOrEqual(layoutInfo.iw);
    expect(layoutInfo.sideRight).toBeLessThanOrEqual(layoutInfo.iw);
    expect(layoutInfo.sideLeft).toBeGreaterThanOrEqual(layoutInfo.stageRight - 1);

    await page.screenshot({ fullPage: true, path: `${screensDir}/level01-initial.png` });
  });

  test('02 真实键盘事件通关第 1 关：步数 / 推箱 / 星级 / 本地最佳 / 下一关', async ({ page }) => {
    const { errors, pageErrors } = watchErrors(page);
    const l1 = lv('L01');
    await open(page, '#L01');
    await pressAll(page, l1.solution);
    await expect(page.locator(T('win-panel'))).toBeVisible();
    await expect(page.locator(T('win-title'))).toContainText('完美通关');
    await expect(page.locator(T('win-stars'))).toHaveText('★★★');
    await expect(page.locator(T('win-detail'))).toContainText('步数 5（最优 5，正好等于最优步数）');
    await expect(page.locator(T('win-detail'))).toContainText('推箱 2 次');
    await expect(page.locator(T('hud-steps'))).toHaveText('5');
    await expect(page.locator(T('hud-pushes'))).toHaveText('2');
    await expect(page.locator(T('hud-boxes'))).toHaveText('1/1');
    // 通关后的按键被忽略（状态不变）
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await expect(page.locator(T('hud-steps'))).toHaveText('5');

    await expect(page.locator(T('progress-text'))).toContainText('已通关 1 / 12');
    await expect(page.locator(T('level-item-L01'))).toHaveClass(/is-cleared/);
    await expect(page.locator(T('level-item-L01'))).toContainText('★ 5');
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('nightwarehouse:sokoban:v1') ?? '{}'));
    expect(stored.cleared.L01).toEqual({ bestSteps: 5, bestPushes: 2 });

    await page.locator(T('btn-next-win')).click();
    await expect(page.locator('#level-title')).toHaveText('L02 · 双箱并排');
    await expect(page.locator(T('hud-steps'))).toHaveText('0');
    await expect(page.locator(T('win-panel'))).toBeHidden();
    await expect(page.locator(T('level-item-L02'))).toHaveAttribute('aria-current', 'true');
    expect(errors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('03 冰面关 L04：单次推箱滑行多格直达目标；重开后按解序列通关', async ({ page }) => {
    const { errors } = watchErrors(page);
    const l4 = lv('L04');
    await open(page, `#${l4.id}`);
    await expect(page.locator('#level-title')).toHaveText('L04 · 第一条冰道');
    await expect(page.locator(T('hud-boxes'))).toHaveText('0/2');
    await expect(page.locator(T('hud-optimal'))).toHaveText(String(l4.optimal_steps));
    // 一次 →：箱子从 (1,2) 被推入冰道，滑过 2 格停在 (1,4) 目标上（走了 2 格但只记 1 步 1 推）
    await page.keyboard.press('ArrowRight');
    await expect(page.locator(T('hud-steps'))).toHaveText('1');
    await expect(page.locator(T('hud-pushes'))).toHaveText('1');
    await expect(page.locator(T('hud-boxes'))).toHaveText('1/2');
    await expect(page.locator(T('hud-deadlocks'))).toHaveText('0');

    // 重开回到初始（步数/推箱/入位清零，面板隐藏）
    await page.locator(T('btn-reset')).click();
    await expect(page.locator(T('hud-steps'))).toHaveText('0');
    await expect(page.locator(T('hud-pushes'))).toHaveText('0');
    await expect(page.locator(T('hud-boxes'))).toHaveText('0/2');

    await pressAll(page, l4.solution);
    await expect(page.locator(T('win-panel'))).toBeVisible();
    await expect(page.locator(T('win-title'))).toContainText('完美通关');
    await expect(page.locator(T('hud-steps'))).toHaveText('5');
    await expect(page.locator(T('hud-pushes'))).toHaveText('2');
    await expect(page.locator(T('hud-boxes'))).toHaveText('2/2');
    expect(errors).toEqual([]);
  });

  test('04 撤销 / 重做 5 步回环（像素级复原）+ 按钮 disabled / hover / focus 三态', async ({ page }) => {
    const { errors } = watchErrors(page);
    const l5 = lv('L05');
    await open(page, `#${l5.id}`);
    await settle(page);
    const initialPng = await page.locator('#board').evaluate((el) => (el as HTMLCanvasElement).toDataURL());

    // disabled 态
    const undo = page.locator(T('btn-undo'));
    const redo = page.locator(T('btn-redo'));
    await expect(undo).toBeDisabled();
    await expect(redo).toBeDisabled();
    const dis = await undo.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { opacity: cs.opacity, cursor: cs.cursor };
    });
    expect(dis).toEqual({ opacity: '0.42', cursor: 'not-allowed' });

    // hover 态（启用中的「向右」方向键）
    const hoverTarget = page.locator(T('dpad-R'));
    const bgBefore = await hoverTarget.evaluate((el) => getComputedStyle(el).backgroundImage);
    await hoverTarget.hover();
    await settle(page);
    const hovered = await hoverTarget.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundImage, cursor: cs.cursor, border: cs.borderColor };
    });
    expect(hovered.bg).not.toBe(bgBefore);
    expect(hovered.cursor).toBe('pointer');

    // 前 5 步
    const five = l5.solution.slice(0, 5);
    await pressAll(page, five);
    await settle(page);
    await expect(page.locator(T('hud-steps'))).toHaveText('5');
    const after5 = {
      steps: '5',
      pushes: await page.locator(T('hud-pushes')).innerText(),
      boxes: await page.locator(T('hud-boxes')).innerText(),
    };
    const after5Png = await page.locator('#board').evaluate((el) => (el as HTMLCanvasElement).toDataURL());
    expect(after5Png).not.toBe(initialPng);

    // focus-visible 态：键盘 Tab 导航到撤销按钮，应出现 3px 琥珀色实线外框
    let focused = false;
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab');
      const id = await page.evaluate(() => document.activeElement?.id ?? '');
      if (id === 'btn-undo') {
        focused = true;
        break;
      }
    }
    expect(focused).toBe(true);
    const fv = await undo.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth, outlineColor: cs.outlineColor, cursor: cs.cursor };
    });
    expect(fv.outlineStyle).toBe('solid');
    expect(fv.outlineWidth).toBe('3px');
    expect(fv.outlineColor).toBe('rgb(255, 209, 102)');

    // 撤销 5 次：逐步回到 0，画布像素与初始态完全一致
    for (let i = 4; i >= 0; i--) {
      await undo.click();
      await expect(page.locator(T('hud-steps'))).toHaveText(String(i));
    }
    await settle(page);
    await expect(undo).toBeDisabled();
    await expect(redo).toBeEnabled();
    await expect(page.locator(T('hud-pushes'))).toHaveText('0');
    await expect(page.locator(T('hud-boxes'))).toHaveText('0/2');
    const undonePng = await page.locator('#board').evaluate((el) => (el as HTMLCanvasElement).toDataURL());
    expect(undonePng).toBe(initialPng);

    // 重做 5 次：逐步回到 5，画布像素与第 5 步终态完全一致
    for (let i = 1; i <= 5; i++) {
      await redo.click();
      await expect(page.locator(T('hud-steps'))).toHaveText(String(i));
    }
    await settle(page);
    await expect(redo).toBeDisabled();
    await expect(undo).toBeEnabled();
    await expect(page.locator(T('hud-pushes'))).toHaveText(after5.pushes);
    await expect(page.locator(T('hud-boxes'))).toHaveText(after5.boxes);
    const redonePng = await page.locator('#board').evaluate((el) => (el as HTMLCanvasElement).toDataURL());
    expect(redonePng).toBe(after5Png);

    // 键盘快捷键：Z 撤销 → 4，Y 重做 → 5，R 重开 → 0 且双栈清空
    await page.keyboard.press('z');
    await expect(page.locator(T('hud-steps'))).toHaveText('4');
    await page.keyboard.press('y');
    await expect(page.locator(T('hud-steps'))).toHaveText('5');
    await page.keyboard.press('r');
    await expect(page.locator(T('hud-steps'))).toHaveText('0');
    await expect(undo).toBeDisabled();
    await expect(redo).toBeDisabled();
    expect(errors).toEqual([]);
  });

  test('05 第 7 关角落死锁：提示出现但不锁死操作；撤销后按解序列 22 步通关', async ({ page }) => {
    const { errors } = watchErrors(page);
    const l7 = lv('L07');
    await open(page, '#L07');
    await expect(page.locator('#level-title')).toHaveText('L07 · 角落陷阱');
    await expect(page.locator(T('hud-optimal'))).toHaveText('22');
    await expect(page.locator(T('deadlock-banner'))).toBeHidden();
    await settle(page);
    const cleanPng = await page.locator('#board').evaluate((el) => (el as HTMLCanvasElement).toDataURL());

    // 开局向左一步：把箱子推入左上角 (1,1)
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator(T('hud-deadlocks'))).toHaveText('1');
    await expect(page.locator(T('deadlock-banner'))).toBeVisible();
    await expect(page.locator(T('deadlock-text'))).toContainText('角落死锁 ×1');
    await expect(page.locator(T('deadlock-text'))).toContainText('无法再推动');
    await expect(page.locator('.stat-dead')).toHaveClass(/is-dead/);
    await settle(page);
    const deadPng = await page.locator('#board').evaluate((el) => (el as HTMLCanvasElement).toDataURL());
    expect(deadPng).not.toBe(cleanPng);
    await page.screenshot({ fullPage: true, path: `${screensDir}/deadlock-L07.png` });

    // 操作没有被锁死：还能向右走开，步数继续增加，死锁提示仍在（箱子还卡在角落）
    await page.keyboard.press('ArrowRight');
    await expect(page.locator(T('hud-steps'))).toHaveText('2');
    await expect(page.locator(T('hud-deadlocks'))).toHaveText('1');
    await expect(page.locator(T('deadlock-banner'))).toBeVisible();

    // 撤销两次回到干净初始态：提示消失、画布与初始像素一致
    await page.keyboard.press('z');
    await page.keyboard.press('z');
    await expect(page.locator(T('hud-steps'))).toHaveText('0');
    await expect(page.locator(T('hud-deadlocks'))).toHaveText('0');
    await expect(page.locator(T('deadlock-banner'))).toBeHidden();
    await settle(page);
    expect(await page.locator('#board').evaluate((el) => (el as HTMLCanvasElement).toDataURL())).toBe(cleanPng);

    // 按正确解序列通关：全程不出现死锁
    await pressAll(page, l7.solution);
    await expect(page.locator(T('win-panel'))).toBeVisible();
    await expect(page.locator(T('win-title'))).toContainText('完美通关');
    await expect(page.locator(T('hud-steps'))).toHaveText('22');
    await expect(page.locator(T('hud-deadlocks'))).toHaveText('0');
    await expect(page.locator(T('deadlock-banner'))).toBeHidden();
    await page.screenshot({ fullPage: true, path: `${screensDir}/win-L07.png` });
    expect(errors).toEqual([]);
  });

  test('06 传送带关 L08：解序列在真实界面上 15 步通关（含传送带位移）', async ({ page }) => {
    const { errors } = watchErrors(page);
    const l8 = lv('L08');
    await open(page, '#L08');
    await expect(page.locator('#level-title')).toHaveText('L08 · 传送带初试');
    await pressAll(page, l8.solution);
    await expect(page.locator(T('win-panel'))).toBeVisible();
    await expect(page.locator(T('win-title'))).toContainText('完美通关');
    await expect(page.locator(T('hud-steps'))).toHaveText('15');
    await expect(page.locator(T('hud-pushes'))).toHaveText('6');
    await expect(page.locator(T('hud-boxes'))).toHaveText('2/2');
    await page.screenshot({ fullPage: true, path: `${screensDir}/win-L08.png` });
    expect(errors).toEqual([]);
  });

  test('07 触屏 / 指针滑动模拟与屏幕方向键：点击（<24px）不移动、四向滑动与点击按钮均生效', async ({ page }) => {
    const { errors } = watchErrors(page);
    await open(page, '#L01');
    const box = await page.locator('#board').boundingBox();
    expect(box).not.toBeNull();
    const cx = box!.x + box!.width / 2;
    const cy = box!.y + box!.height / 2;

    // 轻微拖动（< 24px 阈值）视为点击：不移动
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 6, cy + 4, { steps: 3 });
    await page.mouse.up();
    await expect(page.locator(T('hud-steps'))).toHaveText('0');

    // 向右滑 80px：L01 玩家 (1,1)→(1,2)，合法
    await page.mouse.move(cx - 40, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 40, cy, { steps: 8 });
    await page.mouse.up();
    await expect(page.locator(T('hud-steps'))).toHaveText('1');
    await expect(page.locator(T('hud-pushes'))).toHaveText('0');

    // 向下滑：从 (1,2) 推箱 (2,2)→(3,2)
    await page.mouse.move(cx, cy - 40);
    await page.mouse.down();
    await page.mouse.move(cx, cy + 40, { steps: 8 });
    await page.mouse.up();
    await expect(page.locator(T('hud-steps'))).toHaveText('2');
    await expect(page.locator(T('hud-pushes'))).toHaveText('1');
    await expect(page.locator(T('hud-boxes'))).toHaveText('0/1');

    // 向上滑：回到 (1,2)
    await page.mouse.move(cx, cy + 40);
    await page.mouse.down();
    await page.mouse.move(cx, cy - 40, { steps: 8 });
    await page.mouse.up();
    await expect(page.locator(T('hud-steps'))).toHaveText('3');

    // 向左滑：回到 (1,1)
    await page.mouse.move(cx + 40, cy);
    await page.mouse.down();
    await page.mouse.move(cx - 40, cy, { steps: 8 });
    await page.mouse.up();
    await expect(page.locator(T('hud-steps'))).toHaveText('4');

    // 屏幕方向键按钮 → 也生效
    await page.locator(T('dpad-R')).click();
    await expect(page.locator(T('hud-steps'))).toHaveText('5');
    await page.locator(T('dpad-U')).click(); // 从 (1,2) 向上是墙 → 无效，不计步
    await expect(page.locator(T('hud-steps'))).toHaveText('5');
    expect(errors).toEqual([]);
  });

  test('08 无外部网络请求、零 console error / pageerror；画布位图与 CSS 尺寸一致不被拉伸', async ({ page }) => {
    const { errors, pageErrors } = watchErrors(page);
    const requests: Array<{ url: string; type: string }> = [];
    page.on('request', (r) => requests.push({ url: r.url(), type: r.resourceType() }));
    await open(page, '#L09');
    await expect(page.locator(T('hud-optimal'))).toHaveText('54');
    // 走两步触发重绘
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator(T('hud-steps'))).toHaveText('2');

    expect(errors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(requests.length).toBeGreaterThanOrEqual(2);
    for (const r of requests) {
      expect(r.url.startsWith('http://127.0.0.1:4176/'), r.url).toBe(true);
      expect(['document', 'script', 'stylesheet']).toContain(r.type);
    }
    // 页面里没有任何指向外部的资源引用
    const ext = await page.evaluate(() =>
      [...document.querySelectorAll('[src],[href]')]
        .map((el) => el.getAttribute('src') ?? el.getAttribute('href') ?? '')
        .filter((u) => /^https?:/i.test(u)),
    );
    expect(ext).toEqual([]);

    // 9×9 棋盘：2x 整数缩放 → 每格 64px，画布 576×576，且 CSS 尺寸与位图一致
    const c = await page.locator('#board').evaluate((el) => {
      const cv = el as HTMLCanvasElement;
      const r = cv.getBoundingClientRect();
      return { w: cv.width, h: cv.height, cssW: r.width, cssH: r.height, cell: cv.width / 9 };
    });
    expect(c).toEqual({ w: 576, h: 576, cssW: 576, cssH: 576, cell: 64 });
    expect(c.cell % 32).toBe(0);
  });

  test('09 本地进度持久化：刷新保留最佳成绩与上次关卡；可一键清除记录', async ({ page }) => {
    const { errors } = watchErrors(page);
    await open(page, '#L01');
    await pressAll(page, lv('L01').solution);
    await expect(page.locator(T('progress-text'))).toContainText('已通关 1 / 12');
    await expect(page.locator(T('level-item-L01'))).toContainText('★ 5');

    // 刷新后成绩还在，关卡回到初始态
    await page.reload();
    await page.waitForSelector('html[data-ready="1"]');
    await expect(page.locator(T('progress-text'))).toContainText('已通关 1 / 12');
    await expect(page.locator(T('level-item-L01'))).toHaveClass(/is-cleared/);
    await expect(page.locator(T('level-item-L01'))).toContainText('★ 5');
    await expect(page.locator(T('hud-steps'))).toHaveText('0');
    await expect(page.locator(T('win-panel'))).toBeHidden();

    // 切到 L02 后，不带 hash 重新打开仍回到上次关卡 L02
    await page.locator(T('level-item-L02')).click();
    await expect(page.locator('#level-title')).toHaveText('L02 · 双箱并排');
    await page.goto('/?reopen=1');
    await page.waitForSelector('html[data-ready="1"]');
    await expect(page.locator('#level-title')).toHaveText('L02 · 双箱并排');

    // 清除本地记录：进度归零，刷新后回到默认 L01
    await page.locator(T('btn-clear-progress')).click();
    await expect(page.locator(T('progress-text')).first()).toContainText('已通关 0 / 12');
    await expect(page.locator(T('level-item-L01'))).not.toHaveClass(/is-cleared/);
    await expect(page.locator(T('level-item-L01'))).toContainText('—');
    await page.goto('/?reopen=2');
    await page.waitForSelector('html[data-ready="1"]');
    await expect(page.locator('#level-title')).toHaveText('L01 · 初夜入库');
    await expect(page.locator(T('progress-text')).first()).toContainText('已通关 0 / 12');
    expect(errors).toEqual([]);
  });

  test('10 全部 12 关：点选关卡后按解序列真实按键，逐关通关且步数 = 声明最优', async ({ page }) => {
    test.setTimeout(180_000);
    const { errors, pageErrors } = watchErrors(page);
    await open(page);
    for (const l of LEVELS) {
      await page.locator(T(`level-item-${l.id}`)).click();
      await expect(page.locator('#level-title')).toHaveText(`${l.id} · ${l.name}`);
      await expect(page.locator(T('hud-optimal'))).toHaveText(String(l.optimal_steps));
      await expect(page.locator(T('win-panel'))).toBeHidden();
      await pressAll(page, l.solution);
      await expect(page.locator(T('win-panel'))).toBeVisible();
      await expect(page.locator(T('win-title'))).toContainText('完美通关');
      await expect(page.locator(T('win-stars'))).toHaveText('★★★');
      await expect(page.locator(T('hud-steps'))).toHaveText(String(l.optimal_steps));
      await expect(page.locator(T('hud-boxes'))).toHaveText(`${l.boxCount}/${l.boxCount}`);
      await expect(page.locator(T('deadlock-banner'))).toBeHidden();
    }
    await expect(page.locator(T('progress-text')).first()).toContainText('已通关 12 / 12');
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('nightwarehouse:sokoban:v1') ?? '{}'));
    expect(Object.keys(stored.cleared).sort()).toEqual(LEVELS.map((l) => l.id).sort());
    for (const l of LEVELS) {
      expect(stored.cleared[l.id].bestSteps).toBe(l.optimal_steps);
    }
    await page.screenshot({ fullPage: true, path: `${screensDir}/all-clear-L12.png` });
    expect(errors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('11 移动端视口 390×844：单列堆叠、无横向溢出、方向键按钮可触摸点击生效', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto('/#L01');
    await page.waitForSelector('html[data-ready="1"]');
    await expect(page.locator('#level-title')).toHaveText('L01 · 初夜入库');

    const m = await page.evaluate(() => {
      const stage = document.querySelector('.stage')!.getBoundingClientRect();
      const side = document.querySelector('.side')!.getBoundingClientRect();
      const cv = document.querySelector('#board') as HTMLCanvasElement;
      const r = cv.getBoundingClientRect();
      return {
        sw: document.documentElement.scrollWidth,
        iw: window.innerWidth,
        sideTop: side.top,
        stageBottom: stage.bottom,
        canvasW: cv.width,
        canvasCssW: r.width,
        canvasRight: r.right,
        iwRight: window.innerWidth,
      };
    });
    // 单列：侧栏在舞台下方
    expect(m.sideTop).toBeGreaterThanOrEqual(m.stageBottom - 1);
    expect(m.sw).toBeLessThanOrEqual(m.iw + 1);
    // 窄屏下仍按 32px 整数倍渲染（6 列 × 32 = 192），且不被拉伸
    expect(m.canvasW).toBe(192);
    expect(m.canvasCssW).toBe(192);
    expect(m.canvasRight).toBeLessThanOrEqual(m.iwRight + 1);

    // 触摸点击屏幕方向键「→」：L01 玩家从 (1,1) 走到 (1,2)
    await page.locator(T('dpad-R')).scrollIntoViewIfNeeded();
    await page.locator(T('dpad-R')).tap();
    await expect(page.locator(T('hud-steps'))).toHaveText('1');
    // 触摸点击「重开本关」：步数归零
    await page.locator(T('btn-reset')).tap();
    await expect(page.locator(T('hud-steps'))).toHaveText('0');
    expect(errors).toEqual([]);
    await page.screenshot({ fullPage: true, path: `${screensDir}/mobile-390-L01.png` });
    await ctx.close();
  });
});
