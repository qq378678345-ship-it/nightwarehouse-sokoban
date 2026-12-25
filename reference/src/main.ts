// 夜仓 Sokoban Expert —— 应用编排层：读入关卡、驱动纯函数规则内核、管理历史与进度、绘制 Canvas、绑定输入。
// 所有规则判断都在 game/rules.ts；本文件只负责「把状态映射到界面」。
import './styles.css';
import levelsJson from '../../inputs/levels.json';
import type { Dir, GameState, Level } from './game/types';
import { applyAction, createInitialState } from './game/rules';
import { History } from './game/history';
import { TILE_SVGS } from './game/tiles';
import { loadTileImages, drawBoard, describeState, type TileImages } from './game/render';
import { computeBoardLayout, type BoardLayout } from './game/layout';
import { dirFromKey, commandFromKey, dirFromSwipe, DIR_GLYPH } from './game/input';
import { loadProgress, saveProgress, recordClear, withLastLevel, PROGRESS_KEY, type Progress } from './game/progress';

const LEVELS = (levelsJson as { title: string; levels: Level[] }).levels;
const FAMILY_LABEL: Record<Level['family'], string> = {
  classic: '经典',
  ice: '冰面',
  conveyor: '传送带',
  mixed: '综合',
};

/** 狭窄断言：按 id 取元素，缺失即抛错（构建期即可发现 index.html 与脚本不同步） */
function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`缺少 DOM 节点 #${id}`);
  return el as T;
}

function getStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function levelIndexFromHash(hash: string): number {
  const m = /^#(L\d{2})$/.exec(hash);
  if (!m) return -1;
  return LEVELS.findIndex((l) => l.id === m[1]);
}

// ---------- DOM 引用 ----------
const canvas = byId<HTMLCanvasElement>('board');
const boardFrame = byId<HTMLDivElement>('board-frame');
const ctx = canvas.getContext('2d');
if (!ctx) throw new Error('Canvas 2D 上下文不可用');

const el = {
  title: byId('level-title'),
  family: byId('level-family'),
  size: byId('level-size'),
  tip: byId('level-tip'),
  steps: byId('hud-steps'),
  optimal: byId('hud-optimal'),
  pushes: byId('hud-pushes'),
  boxes: byId('hud-boxes'),
  deadCount: byId('hud-deadlocks'),
  deadStat: document.querySelector<HTMLElement>('.stat-dead') as HTMLElement,
  deadBanner: byId<HTMLDivElement>('deadlock-banner'),
  deadText: byId('deadlock-text'),
  srSummary: byId('sr-summary'),
  winPanel: byId<HTMLDivElement>('win-panel'),
  winStars: byId('win-stars'),
  winTitle: byId('win-title'),
  winDetail: byId('win-detail'),
  btnReplayWin: byId<HTMLButtonElement>('btn-replay-win'),
  btnNextWin: byId<HTMLButtonElement>('btn-next-win'),
  btnUndo: byId<HTMLButtonElement>('btn-undo'),
  btnRedo: byId<HTMLButtonElement>('btn-redo'),
  btnReset: byId<HTMLButtonElement>('btn-reset'),
  btnPrev: byId<HTMLButtonElement>('btn-prev'),
  btnNext: byId<HTMLButtonElement>('btn-next'),
  btnClear: byId<HTMLButtonElement>('btn-clear-progress'),
  levelList: byId<HTMLOListElement>('level-list'),
  progressText: byId('progress-text'),
};

// ---------- 应用状态 ----------
const reduceMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let progress: Progress = loadProgress(getStorage());
let levelIndex = pickInitialLevel();
let game = new History<GameState>(createInitialState(LEVELS[levelIndex]));
let layout: BoardLayout = { cell: 32, scale: 1, width: 0, height: 0, cols: LEVELS[levelIndex].width, rows: LEVELS[levelIndex].height };
let images: TileImages | null = null;
let rafDraw = 0;
let rafPulse = 0;
let obs: ResizeObserver | null = null;

function pickInitialLevel(): number {
  const fromHash = levelIndexFromHash(window.location.hash);
  if (fromHash >= 0) return fromHash;
  const last = progress.lastLevelId;
  if (last) {
    const i = LEVELS.findIndex((l) => l.id === last);
    if (i >= 0) return i;
  }
  return 0;
}

const currentLevel = (): Level => LEVELS[levelIndex];
const currentState = (): GameState => game.current;

// ---------- 布局 ----------
function measureLayout(): BoardLayout {
  const level = currentLevel();
  const frameW = boardFrame.clientWidth > 0 ? boardFrame.clientWidth : 720;
  const availW = Math.max(level.width * 32, frameW - 24);
  const availH = Math.max(level.height * 32, Math.min(window.innerHeight - 250, 720));
  return computeBoardLayout(level.width, level.height, availW, availH, 3);
}

function applyLayout(): void {
  const next = measureLayout();
  if (next.width === layout.width && next.height === layout.height && next.cell === layout.cell && next.cols === layout.cols) {
    layout = next;
    return;
  }
  layout = next;
  canvas.width = layout.width;
  canvas.height = layout.height;
  canvas.style.width = `${layout.width}px`;
  canvas.style.height = `${layout.height}px`;
  drawNow(performance.now());
}

// ---------- 绘制 ----------
function drawNow(ts: number): void {
  if (!images) return;
  const state = currentState();
  const animated = state.deadlocks.length > 0 && !reduceMotion;
  const pulse = animated ? 0.5 + 0.5 * Math.sin(ts / 420) : 0.5;
  drawBoard(ctx as CanvasRenderingContext2D, state, images, layout, { pulse, showDeadlocks: true, showLastMove: true });
}

function requestDraw(): void {
  if (rafDraw) return;
  rafDraw = requestAnimationFrame((ts) => {
    rafDraw = 0;
    drawNow(ts);
  });
}

/** 死锁高亮呼吸动画：只在存在死锁且未开启减少动态效果时运行 */
function syncPulseLoop(): void {
  const need = currentState().deadlocks.length > 0 && !reduceMotion;
  if (need && !rafPulse) {
    const loop = (ts: number): void => {
      rafPulse = 0;
      drawNow(ts);
      if (currentState().deadlocks.length > 0 && !reduceMotion) {
        rafPulse = requestAnimationFrame(loop);
      }
    };
    rafPulse = requestAnimationFrame(loop);
  } else if (!need && rafPulse) {
    cancelAnimationFrame(rafPulse);
    rafPulse = 0;
  }
}

// ---------- 界面同步 ----------
function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

function renderAll(): void {
  const level = currentLevel();
  const state = currentState();

  setText(el.title, `${level.id} · ${level.name}`);
  setText(el.family, `${FAMILY_LABEL[level.family]}关`);
  el.family.dataset.family = level.family;
  setText(el.size, `${level.width}×${level.height} · ${level.boxCount} 箱`);
  setText(el.tip, level.tip ?? '');

  setText(el.steps, String(state.steps));
  setText(el.optimal, String(level.optimal_steps));
  setText(el.pushes, String(state.pushes));
  const onGoal = state.boxes.filter((b) => state.tiles[b] === 'G').length;
  setText(el.boxes, `${onGoal}/${state.boxes.length}`);
  setText(el.deadCount, String(state.deadlocks.length));
  el.deadStat.classList.toggle('is-dead', state.deadlocks.length > 0);

  // 死锁横幅
  const corner = state.deadlocks.filter((d) => d.type === 'corner').length;
  const freeze = state.deadlocks.filter((d) => d.type === 'freeze').length;
  if (state.deadlocks.length > 0) {
    el.deadBanner.hidden = false;
    const rc = (i: number): string => `第 ${Math.floor(i / state.width) + 1} 行第 ${(i % state.width) + 1} 列`;
    const parts: string[] = [];
    if (corner > 0) {
      const where = state.deadlocks.filter((d) => d.type === 'corner').map((d) => rc(d.boxes[0])).join('、');
      parts.push(`角落死锁 ×${corner}：${where} 的箱子被墙夹住，无法再推动`);
    }
    if (freeze > 0) {
      const where = state.deadlocks.filter((d) => d.type === 'freeze').map((d) => d.boxes.map(rc).join(' + ')).join('；');
      parts.push(`2×2 冻结 ×${freeze}：${where} 结成的实心块无法拆开`);
    }
    setText(el.deadText, parts.join('；'));
  } else {
    el.deadBanner.hidden = true;
    setText(el.deadText, '');
  }

  // 按钮状态
  el.btnUndo.disabled = !game.canUndo;
  el.btnRedo.disabled = !game.canRedo;
  el.btnReset.disabled = state.steps === 0 && !state.won;
  el.btnPrev.disabled = levelIndex === 0;
  el.btnNext.disabled = levelIndex === LEVELS.length - 1;

  // 通关面板
  if (state.won) {
    const diff = state.steps - level.optimal_steps;
    let stars = '★';
    let verdict = '已通关';
    if (diff <= 0) {
      stars = '★★★';
      verdict = '完美通关';
    } else if (diff <= Math.ceil(level.optimal_steps * 0.5)) {
      stars = '★★';
      verdict = '干得漂亮';
    }
    setText(el.winStars, stars);
    setText(el.winTitle, `${verdict}！${level.id} ${level.name}`);
    const diffText = diff <= 0 ? '正好等于最优步数' : `比最优多 ${diff} 步`;
    setText(el.winDetail, `步数 ${state.steps}（最优 ${level.optimal_steps}，${diffText}）· 推箱 ${state.pushes} 次 · 本地最佳 ${progress.cleared[level.id]?.bestSteps ?? state.steps} 步`);
    el.winPanel.hidden = false;
    el.btnNextWin.disabled = levelIndex === LEVELS.length - 1;
  } else {
    el.winPanel.hidden = true;
  }

  // 屏幕阅读器摘要 + canvas 文本替代
  const summary = `第 ${levelIndex + 1} 关，共 ${LEVELS.length} 关，${level.name}。${describeState(state)}。最优 ${level.optimal_steps} 步。`;
  setText(el.srSummary, summary);
  canvas.setAttribute('aria-label', `推箱子棋盘 ${level.width} 乘 ${level.height}。${describeState(state)}`);

  // 进度
  const clearedCount = LEVELS.filter((l) => progress.cleared[l.id]).length;
  const bestSum = LEVELS.reduce((sum, l) => sum + (progress.cleared[l.id]?.bestSteps ?? 0), 0);
  setText(el.progressText, `已通关 ${clearedCount} / ${LEVELS.length}${clearedCount > 0 ? ` · 最佳步数合计 ${bestSum}` : ''}`);
  el.btnClear.disabled = clearedCount === 0 && progress.lastLevelId === null;

  syncLevelList();
  syncPulseLoop();
  requestDraw();
}

function syncLevelList(): void {
  const buttons = el.levelList.querySelectorAll<HTMLButtonElement>('button.level-btn');
  buttons.forEach((b, i) => {
    const id = b.dataset.id as string;
    const active = i === levelIndex;
    const best = progress.cleared[id];
    b.classList.toggle('is-current', active);
    b.classList.toggle('is-cleared', Boolean(best));
    if (active) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
    const bestEl = b.querySelector<HTMLElement>('.lv-best');
    if (bestEl) bestEl.textContent = best ? `★ ${best.bestSteps}` : '—';
    b.setAttribute('aria-label', `${LEVELS[i].id} ${LEVELS[i].name}，${FAMILY_LABEL[LEVELS[i].family]}，${LEVELS[i].width}×${LEVELS[i].height}${best ? `，已通关最佳 ${best.bestSteps} 步` : '，未通关'}`);
  });
}

function buildLevelList(): void {
  el.levelList.textContent = '';
  LEVELS.forEach((lv, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'level-btn';
    b.dataset.id = lv.id;
    b.dataset.testid = `level-item-${lv.id}`;
    const idSpan = document.createElement('span');
    idSpan.className = 'lv-id';
    idSpan.textContent = lv.id;
    const nameSpan = document.createElement('span');
    nameSpan.className = 'lv-name';
    nameSpan.textContent = lv.name;
    const famSpan = document.createElement('span');
    famSpan.className = `lv-fam fam-${lv.family}`;
    famSpan.textContent = FAMILY_LABEL[lv.family];
    const bestSpan = document.createElement('span');
    bestSpan.className = 'lv-best';
    bestSpan.textContent = '—';
    b.append(idSpan, nameSpan, famSpan, bestSpan);
    b.addEventListener('click', () => loadLevel(i));
    li.append(b);
    el.levelList.append(li);
  });
}

function renderDpadLabels(): void {
  document.querySelectorAll<HTMLButtonElement>('.dpad-btn').forEach((b) => {
    const d = b.dataset.dir as Dir;
    b.textContent = DIR_GLYPH[d];
  });
}

// ---------- 行为 ----------
function persist(): void {
  saveProgress(getStorage(), progress);
}

function syncHash(): void {
  try {
    window.history.replaceState(null, '', `#${currentLevel().id}`);
  } catch {
    /* file:// 等环境忽略 */
  }
}

function loadLevel(i: number): void {
  if (i < 0 || i >= LEVELS.length) return;
  levelIndex = i;
  const lv = currentLevel();
  game.reset(createInitialState(lv));
  progress = withLastLevel(progress, lv.id);
  persist();
  syncHash();
  applyLayout();
  renderAll();
}

function onWin(state: GameState): void {
  const lv = currentLevel();
  progress = recordClear(progress, lv.id, state.steps, state.pushes);
  persist();
}

function handleDir(d: Dir): void {
  const cur = currentState();
  if (cur.won) return;
  const next = applyAction(cur, d);
  if (next === cur) return; // 无效操作：不计步、不触发传送带
  game.push(next);
  if (next.won) onWin(next);
  renderAll();
}

function undo(): void {
  if (game.undo()) renderAll();
}

function redo(): void {
  if (game.redo()) renderAll();
}

function resetLevel(): void {
  game.reset(createInitialState(currentLevel()));
  renderAll();
}

function nextLevel(): void {
  if (levelIndex < LEVELS.length - 1) loadLevel(levelIndex + 1);
}

function clearProgress(): void {
  progress = { version: 1, cleared: {}, lastLevelId: null };
  persist();
  renderAll();
}

// ---------- 输入绑定 ----------
function bindInput(): void {
  // 键盘（全局）
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented) return;
    const target = e.target as HTMLElement | null;
    if (target) {
      const tag = target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    }
    const cmd = commandFromKey(e);
    if (cmd) {
      e.preventDefault();
      if (cmd === 'undo') undo();
      else if (cmd === 'redo') redo();
      else resetLevel();
      return;
    }
    const d = dirFromKey(e.key);
    if (d) {
      e.preventDefault();
      handleDir(d);
    }
  });

  // 屏幕方向键
  document.querySelectorAll<HTMLButtonElement>('.dpad-btn').forEach((b) => {
    b.addEventListener('click', () => handleDir(b.dataset.dir as Dir));
  });

  el.btnUndo.addEventListener('click', undo);
  el.btnRedo.addEventListener('click', redo);
  el.btnReset.addEventListener('click', resetLevel);
  el.btnPrev.addEventListener('click', () => loadLevel(levelIndex - 1));
  el.btnNext.addEventListener('click', () => loadLevel(levelIndex + 1));
  el.btnReplayWin.addEventListener('click', resetLevel);
  el.btnNextWin.addEventListener('click', nextLevel);
  el.btnClear.addEventListener('click', clearProgress);

  // 触屏 / 鼠标滑动
  let swipeId: number | null = null;
  let sx = 0;
  let sy = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    swipeId = e.pointerId;
    sx = e.clientX;
    sy = e.clientY;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* 忽略 */
    }
  });
  const finishSwipe = (e: PointerEvent): void => {
    if (swipeId !== e.pointerId) return;
    swipeId = null;
    const d = dirFromSwipe(e.clientX - sx, e.clientY - sy, 24);
    if (d) handleDir(d);
  };
  canvas.addEventListener('pointerup', finishSwipe);
  canvas.addEventListener('pointercancel', () => {
    swipeId = null;
  });
  // 防止拖拽选中 / 触屏滚动干扰
  canvas.addEventListener('dragstart', (e) => e.preventDefault());
}

// ---------- 启动 ----------
async function boot(): Promise<void> {
  buildLevelList();
  renderDpadLabels();
  bindInput();

  // 进度里记录的 lastLevelId 若已不存在则忽略
  if (currentLevel() === undefined) levelIndex = 0;
  game = new History<GameState>(createInitialState(currentLevel()));

  // 首次布局：等一帧确保容器宽度已确定
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  applyLayout();
  renderAll();

  try {
    images = await loadTileImages(TILE_SVGS);
  } catch (err) {
    el.tip.textContent = `图块加载失败：${err instanceof Error ? err.message : String(err)}`;
    throw err;
  }
  drawNow(performance.now());

  // 外部变更（如另一个标签页改了进度）时同步
  window.addEventListener('storage', (e) => {
    if (e.key === PROGRESS_KEY) {
      progress = loadProgress(getStorage());
      renderAll();
    }
  });

  window.addEventListener('resize', () => applyLayout());
  if (typeof ResizeObserver !== 'undefined') {
    obs = new ResizeObserver(() => applyLayout());
    obs.observe(boardFrame);
  }

  document.documentElement.dataset.ready = '1';
}

void boot();
