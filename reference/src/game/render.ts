// Canvas2D 渲染层：只读 GameState，不修改任何状态。图块由 tiles.ts 的 20 枚原创 SVG 栅格化得到。
import type { GameState } from './types';
import { deadlockBoxSet } from './deadlock';
import type { BoardLayout } from './layout';
import { TILE_NAMES, backgroundTileName, entityTileName, type TileName } from './tiles';

export type TileImages = Record<TileName, CanvasImageSource>;

/** 把内联 SVG 转成 data URI（纯本地，无网络请求） */
export function svgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * 预加载全部 20 枚图块为 Image。若某枚解码失败会 reject，调用方显示错误而不是静默画空。
 * 浏览器环境使用；单元测试直接测 SVG 字符串，不依赖 DOM。
 */
export async function loadTileImages(svgs: Record<TileName, string>): Promise<TileImages> {
  const entries = await Promise.all(
    TILE_NAMES.map(
      (name) =>
        new Promise<[TileName, HTMLImageElement]>((resolve, reject) => {
          const img = new Image();
          img.decoding = 'sync';
          img.onload = () => resolve([name, img]);
          img.onerror = () => reject(new Error(`图块加载失败：${name}`));
          img.src = svgDataUri(svgs[name]);
        }),
    ),
  );
  return Object.fromEntries(entries) as TileImages;
}

export interface DrawOptions {
  /** 是否叠加死锁高亮（默认 true） */
  showDeadlocks?: boolean;
  /** 是否叠加最近一步高亮（默认 true） */
  showLastMove?: boolean;
  /** 死锁高亮的呼吸相位 0..1（由调用方在 rAF 中推进；默认 0.5 静态） */
  pulse?: number;
}

const DEAD_RED = '#ff6b6b';
const DEAD_FILL = 'rgba(255, 77, 77, 0.22)';
const MOVE_TINT = 'rgba(255, 209, 102, 0.16)';

/**
 * 绘制整个棋盘。布局 cell 为 32 的整数倍；关闭图像平滑，保证像素级清晰。
 */
export function drawBoard(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  images: TileImages,
  layout: BoardLayout,
  opts: DrawOptions = {},
): void {
  const { cell, cols, rows } = layout;
  const showDeadlocks = opts.showDeadlocks !== false;
  const showLastMove = opts.showLastMove !== false;
  const pulse = opts.pulse ?? 0.5;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, layout.width, layout.height);

  // 1) 背景层
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const name = backgroundTileName(state.tiles[i], r, c);
      ctx.drawImage(images[name], c * cell, r * cell, cell, cell);
    }
  }

  // 2) 最近一步轨迹高亮（玩家 / 箱子经过的格）
  if (showLastMove && state.lastMove) {
    ctx.fillStyle = MOVE_TINT;
    for (const i of state.lastMove.boxPath) {
      const x = (i % cols) * cell;
      const y = Math.floor(i / cols) * cell;
      ctx.fillRect(x, y, cell, cell);
    }
    for (const i of state.lastMove.playerPath) {
      const x = (i % cols) * cell;
      const y = Math.floor(i / cols) * cell;
      ctx.fillRect(x, y, cell, cell);
    }
  }

  // 3) 箱子
  for (const b of state.boxes) {
    const name = entityTileName('box', state.facing, state.tiles[b]);
    const x = (b % cols) * cell;
    const y = Math.floor(b / cols) * cell;
    ctx.drawImage(images[name], x, y, cell, cell);
  }

  // 4) 玩家
  {
    const name = entityTileName('player', state.facing, state.tiles[state.player]);
    const x = (state.player % cols) * cell;
    const y = Math.floor(state.player / cols) * cell;
    ctx.drawImage(images[name], x, y, cell, cell);
  }

  // 5) 死锁高亮：红色角标 + 半透明底 + 脉冲描边；不遮挡箱子本体，仅作提示
  if (showDeadlocks && state.deadlocks.length > 0) {
    const dead = new Set(deadlockBoxSet(state.deadlocks));
    const alpha = 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, Math.max(0, pulse)));
    for (const i of dead) {
      const x = (i % cols) * cell;
      const y = Math.floor(i / cols) * cell;
      ctx.fillStyle = DEAD_FILL;
      ctx.fillRect(x, y, cell, cell);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = DEAD_RED;
      ctx.lineWidth = Math.max(2, Math.round(cell * 0.1));
      const pad = ctx.lineWidth / 2 + 1;
      ctx.strokeRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2);
      ctx.globalAlpha = 1;
      // 右下角感叹号徽标（图形 + 符号双编码，不依赖颜色单独传达）
      const br = Math.max(8, Math.round(cell * 0.28));
      const cx = x + cell - br - 2;
      const cy = y + cell - br - 2;
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.arc(cx, cy, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, br * 0.18);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.round(br * 1.5)}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', cx, cy + br * 0.06);
    }
  }

  ctx.restore();
}

/** 供 aria-label 读取的棋盘文字摘要（不依赖 Canvas） */
export function describeState(state: GameState): string {
  const boxesOnGoal = state.boxes.filter((b) => state.tiles[b] === 'G').length;
  const total = state.boxes.length;
  const dead = state.deadlocks.length > 0 ? `，死锁提示 ${state.deadlocks.length} 处` : '';
  return `步数 ${state.steps}，推箱 ${state.pushes}，箱子入位 ${boxesOnGoal}/${total}${dead}${state.won ? '，已通关' : ''}`;
}
