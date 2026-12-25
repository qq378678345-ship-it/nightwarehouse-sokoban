import { describe, expect, it } from 'vitest';
import { TILE_PX, cellOrigin, computeBoardLayout, pickCell } from '../src/game/layout';

describe('棋盘布局 · 32px 整数倍缩放', () => {
  it('TILE_PX 固定为 32', () => {
    expect(TILE_PX).toBe(32);
  });

  it('可用区域足够大时取 2x / 3x，封顶 3x', () => {
    const l6 = computeBoardLayout(6, 6, 800, 700, 3);
    expect(l6.cell).toBe(96);
    expect(l6.scale).toBe(3);
    expect(l6.width).toBe(576);
    expect(l6.height).toBe(576);
    expect(l6.cell % 32).toBe(0);

    const l8 = computeBoardLayout(8, 8, 800, 700, 3);
    expect(l8.scale).toBe(2);
    expect(l8.cell).toBe(64);
    expect(l8.width).toBe(512);
    expect(l8.height).toBe(512);

    const l10 = computeBoardLayout(10, 10, 800, 700, 3);
    expect(l10.scale).toBe(2);
    expect(l10.cell).toBe(64);
    expect(l10.width).toBe(640);
  });

  it('永远只向下取整到整数倍：不会出现 1.5x / 2.7x 这类非整数缩放', () => {
    for (const availW of [300, 420, 513, 777, 1001]) {
      for (const availH of [260, 399, 610, 733]) {
        for (const n of [6, 7, 8, 9, 10]) {
          const l = computeBoardLayout(n, n, availW, availH, 3);
          expect(Number.isInteger(l.scale)).toBe(true);
          expect(l.scale).toBeGreaterThanOrEqual(1);
          expect(l.scale).toBeLessThanOrEqual(3);
          expect(l.cell).toBe(32 * l.scale);
          expect(l.width).toBe(n * l.cell);
          expect(l.height).toBe(n * l.cell);
          // 2x 及以上时一定真的放得下（1x 是兜底，允许外层滚动）
          if (l.scale > 1) {
            expect(l.width).toBeLessThanOrEqual(Math.max(n * 32, availW));
            expect(l.height).toBeLessThanOrEqual(Math.max(n * 32, availH));
          }
        }
      }
    }
  });

  it('可用区域比 1x 还小时仍返回 1x（由外层滚动承载），不缩小到 32px 以下', () => {
    const l = computeBoardLayout(10, 10, 100, 80, 3);
    expect(l.scale).toBe(1);
    expect(l.cell).toBe(32);
    expect(l.width).toBe(320);
  });

  it('maxScale 可配置（默认上限 3，可降到 1/2）', () => {
    expect(computeBoardLayout(6, 6, 4000, 4000, 2).scale).toBe(2);
    expect(computeBoardLayout(6, 6, 4000, 4000, 1).scale).toBe(1);
    expect(computeBoardLayout(6, 6, 4000, 4000).scale).toBe(3);
  });

  it('非正方形棋盘按较短边约束', () => {
    const l = computeBoardLayout(10, 6, 640, 600, 3);
    expect(l.scale).toBe(2); // min(640/320=2, 600/192=3.125) → 2
    expect(l.width).toBe(640);
    expect(l.height).toBe(384);
    expect(l.cols).toBe(10);
    expect(l.rows).toBe(6);
  });

  it('非法尺寸抛错', () => {
    expect(() => computeBoardLayout(0, 6, 100, 100)).toThrow(/非法/);
    expect(() => computeBoardLayout(6, -1, 100, 100)).toThrow(/非法/);
    expect(() => computeBoardLayout(6.5, 6, 100, 100)).toThrow(/非法/);
  });

  it('pickCell：像素坐标 → 格下标，边界与越界处理正确', () => {
    const l = computeBoardLayout(6, 6, 800, 700, 3); // cell 96
    expect(pickCell(l, 0, 0)).toBe(0);
    expect(pickCell(l, 95.9, 95.9)).toBe(0);
    expect(pickCell(l, 96, 0)).toBe(1);
    expect(pickCell(l, 0, 96)).toBe(6);
    expect(pickCell(l, l.width - 1, l.height - 1)).toBe(35);
    expect(pickCell(l, -0.1, 10)).toBe(-1);
    expect(pickCell(l, l.width, 0)).toBe(-1);
    expect(pickCell(l, 0, l.height)).toBe(-1);
  });

  it('cellOrigin：格左上角坐标与该格缩放一致', () => {
    const l = computeBoardLayout(8, 8, 800, 700, 3); // cell 64
    expect(cellOrigin(l, 0)).toEqual({ x: 0, y: 0 });
    expect(cellOrigin(l, 5)).toEqual({ x: 5 * 64, y: 0 });
    expect(cellOrigin(l, 8 + 3)).toEqual({ x: 3 * 64, y: 64 });
    // 反查一致
    for (const i of [0, 7, 8, 23, 63]) {
      const o = cellOrigin(l, i);
      expect(pickCell(l, o.x + 1, o.y + 1)).toBe(i);
    }
  });
});
