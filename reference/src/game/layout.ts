// 棋盘像素布局：图块固定设计尺寸 32×32，画布只允许整数倍缩放（1x/2x/3x），保证边缘锐利不拉伸。
export const TILE_PX = 32;

export interface BoardLayout {
  /** 每格实际像素边长（必为 32 的整数倍） */
  cell: number;
  /** 整数缩放倍率 1..maxScale */
  scale: number;
  /** 画布位图宽高（像素） */
  width: number;
  height: number;
  cols: number;
  rows: number;
}

/**
 * 计算整数倍缩放：取可用区域能放下的最大整数倍（封顶 maxScale，至少 1x；放不下时 1x 并由外层滚动）。
 */
export function computeBoardLayout(cols: number, rows: number, availW: number, availH: number, maxScale = 3): BoardLayout {
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols <= 0 || rows <= 0) {
    throw new Error(`非法棋盘尺寸 ${cols}×${rows}`);
  }
  const fitW = Math.floor(availW / (cols * TILE_PX));
  const fitH = Math.floor(availH / (rows * TILE_PX));
  const scale = Math.max(1, Math.min(maxScale, Math.min(fitW, fitH)));
  const cell = TILE_PX * scale;
  return { cell, scale, width: cols * cell, height: rows * cell, cols, rows };
}

/** 屏幕坐标（相对画布左上角）→ 格扁平下标；越界返回 -1 */
export function pickCell(layout: BoardLayout, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= layout.width || y >= layout.height) return -1;
  const c = Math.floor(x / layout.cell);
  const r = Math.floor(y / layout.cell);
  return r * layout.cols + c;
}

/** 某格左上角像素坐标 */
export function cellOrigin(layout: BoardLayout, index: number): { x: number; y: number } {
  return { x: (index % layout.cols) * layout.cell, y: Math.floor(index / layout.cols) * layout.cell };
}
