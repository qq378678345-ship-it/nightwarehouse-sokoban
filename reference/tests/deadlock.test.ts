import { describe, expect, it } from 'vitest';
import { cornerDeadlocks, deadlockBoxSet, detectDeadlocks, freezeDeadlocks } from '../src/game/deadlock';
import type { TileChar } from '../src/game/types';

/** 用字符网格 + 箱子坐标构造输入（箱子只放在非墙格上） */
function grid(rows: string[], boxes: [number, number][]): { tiles: TileChar[]; boxes: number[]; w: number; h: number } {
  const h = rows.length;
  const w = rows[0].length;
  const tiles: TileChar[] = [];
  for (const row of rows) {
    if (row.length !== w) throw new Error('row width');
    for (const ch of row) tiles.push(ch as TileChar);
  }
  const idxs = boxes.map(([r, c]) => {
    const i = r * w + c;
    if (tiles[i] === '#') throw new Error(`箱子不能放在墙上 (${r},${c})`);
    return i;
  });
  idxs.sort((a, b) => a - b);
  return { tiles, boxes: idxs, w, h };
}

const emptyRing = [
  '#######',
  '#.....#',
  '#.....#',
  '#.....#',
  '#.....#',
  '#.....#',
  '#######',
];

describe('死锁检测 · 角落死锁', () => {
  it('正例 1：左上角 (1,1) 的箱子被上、左两面墙夹住 → corner', () => {
    const g = grid(emptyRing, [[1, 1]]);
    expect(cornerDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([{ type: 'corner', boxes: [8] }]);
    // 单箱角落只归为 corner，不同时重复报 freeze
    expect(freezeDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([]);
  });

  it('正例 2：右上角 (1,5) 被上、右墙夹住 → corner', () => {
    const g = grid(emptyRing, [[1, 5]]);
    expect(cornerDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([{ type: 'corner', boxes: [12] }]);
  });

  it('正例 3：左下角 (5,1) 被下、左墙夹住 → corner', () => {
    const g = grid(emptyRing, [[5, 1]]);
    expect(cornerDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([{ type: 'corner', boxes: [36] }]);
  });

  it('正例 4：右下角 (5,5) 被下、右墙夹住 → corner', () => {
    const g = grid(emptyRing, [[5, 5]]);
    expect(cornerDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([{ type: 'corner', boxes: [40] }]);
  });

  it('正例 5（内凹角）：仓库内部 L 形墙形成的夹角同样识别', () => {
    const rows = ['#######', '#.....#', '#..#..#', '#.....#', '#.....#', '#.....#', '#######'];
    // 在 (2,3) 放墙，其下方 (3,3) 的箱子：上方是墙；再把 (3,4) 设为墙 → 右方是墙 → 内角
    const w = 7;
    const tiles = rows.join('').split('') as TileChar[];
    tiles[3 * w + 4] = '#';
    const g = { tiles, boxes: [3 * w + 3], w, h: 7 };
    expect(cornerDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([{ type: 'corner', boxes: [24] }]);
    expect(detectDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([{ type: 'corner', boxes: [24] }]);
  });

  it('反例 1：角落格是目标格（箱子已入位）→ 不算死锁', () => {
    const rows = ['#######', '#G....#', '#.....#', '#.....#', '#.....#', '#.....#', '#######'];
    const g = grid(rows, [[1, 1]]);
    expect(cornerDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([]);
    expect(detectDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([]);
  });

  it('反例 2：箱子贴着上墙但不在角落 (1,3) → 左右仍可推，不算角落死锁', () => {
    const g = grid(emptyRing, [[1, 3]]);
    expect(cornerDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([]);
  });

  it('反例 3：箱子在内部、只是斜靠着另一只箱子 → 角落只认墙，不误报', () => {
    const g = grid(emptyRing, [[2, 2], [2, 3], [3, 2]]);
    expect(cornerDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([]);
    expect(detectDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([]);
  });

  it('反例 4：箱子靠单侧墙 (2,1) 但上下通畅 → 不算角落死锁', () => {
    const g = grid(emptyRing, [[2, 1]]);
    expect(cornerDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([]);
  });
});

describe('死锁检测 · 2×2 冻结', () => {
  it('正例 1：2×2 四只箱子互相堵死（均不在目标上）→ freeze，含四只箱', () => {
    const g = grid(emptyRing, [[2, 2], [2, 3], [3, 2], [3, 3]]);
    expect(freezeDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([{ type: 'freeze', boxes: [16, 17, 23, 24] }]);
    expect(cornerDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([]);
  });

  it('正例 2：2×2 里 2 只箱 + 2 面墙 → freeze', () => {
    const w = 7;
    const tiles = emptyRing.join('').split('') as TileChar[];
    tiles[2 * w + 2] = '#';
    tiles[2 * w + 3] = '#';
    const g = { tiles, boxes: [3 * w + 2, 3 * w + 3], w, h: 7 };
    expect(freezeDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([{ type: 'freeze', boxes: [23, 24] }]);
  });

  it('正例 3：2×2 里 3 只箱 + 1 面墙 → freeze 含三只箱', () => {
    const w = 7;
    const tiles = emptyRing.join('').split('') as TileChar[];
    tiles[2 * w + 2] = '#';
    const g = { tiles, boxes: [2 * w + 3, 3 * w + 2, 3 * w + 3], w, h: 7 };
    expect(freezeDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([{ type: 'freeze', boxes: [17, 23, 24] }]);
  });

  it('正例 4：2×2 中一只箱在目标上、其余不在 → 仍冻结，且列出块内全部箱子', () => {
    const w = 7;
    const tiles = emptyRing.join('').split('') as TileChar[];
    tiles[2 * w + 2] = 'G';
    const g = { tiles, boxes: [2 * w + 2, 2 * w + 3, 3 * w + 2, 3 * w + 3], w, h: 7 };
    expect(freezeDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([{ type: 'freeze', boxes: [16, 17, 23, 24] }]);
    expect(cornerDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([]);
  });

  it('反例 1：2×2 四只箱全部在目标上 → 没有死锁', () => {
    const w = 7;
    const tiles = emptyRing.join('').split('') as TileChar[];
    for (const i of [16, 17, 23, 24]) tiles[i] = 'G';
    const g = { tiles, boxes: [16, 17, 23, 24], w, h: 7 };
    expect(freezeDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([]);
    expect(detectDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([]);
  });

  it('反例 2：2×2 里三只箱 + 一格地板 → 仍可推动，不算冻结', () => {
    const g = grid(emptyRing, [[2, 2], [2, 3], [3, 2]]);
    expect(freezeDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([]);
  });

  it('反例 3：只有并排两只箱（1×2）→ 不算 2×2 冻结', () => {
    const g = grid(emptyRing, [[2, 2], [2, 3]]);
    expect(freezeDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([]);
  });

  it('反例 4：2×2 里 1 箱 + 2 墙 + 1 地板 → 不构成实心块', () => {
    const w = 7;
    const tiles = emptyRing.join('').split('') as TileChar[];
    tiles[2 * w + 2] = '#';
    tiles[2 * w + 3] = '#';
    const g = { tiles, boxes: [3 * w + 2], w, h: 7 };
    expect(freezeDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([]);
  });

  it('只有墙没有箱的 2×2 不产生死锁', () => {
    const w = 7;
    const tiles = emptyRing.join('').split('') as TileChar[];
    for (const i of [16, 17, 23, 24]) tiles[i] = '#';
    const g = { tiles, boxes: [1 * w + 1], w, h: 7 };
    expect(freezeDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([]);
  });
});

describe('死锁检测 · 汇总与高亮集合', () => {
  it('角落与冻结可同时存在；deadlockBoxSet 去重升序', () => {
    const w = 7;
    const tiles = emptyRing.join('').split('') as TileChar[];
    tiles[2 * w + 2] = '#';
    tiles[2 * w + 3] = '#';
    // 左上角单箱 (1,1) → corner；下方 (3,2)(3,3) 两箱被 (2,2)(2,3) 两墙压住 → freeze
    const g = { tiles, boxes: [1 * w + 1, 3 * w + 2, 3 * w + 3], w, h: 7 };
    const all = detectDeadlocks(g.boxes, g.tiles, g.w, g.h);
    expect(all).toEqual([
      { type: 'corner', boxes: [8] },
      { type: 'freeze', boxes: [23, 24] },
    ]);
    expect(deadlockBoxSet(all)).toEqual([8, 23, 24]);
  });

  it('无关箱子不影响判定；无箱子返回空', () => {
    const g = grid(emptyRing, [[2, 3]]);
    expect(detectDeadlocks(g.boxes, g.tiles, g.w, g.h)).toEqual([]);
    expect(detectDeadlocks([], g.tiles, g.w, g.h)).toEqual([]);
  });
});
