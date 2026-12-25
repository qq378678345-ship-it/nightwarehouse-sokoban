// 死锁提示：角落死锁 + 2×2 冻结。只读 (tiles, boxes)，返回死锁列表；不修改任何状态。
import type { Deadlock, TileChar } from './types';
import { stepIndex } from './grid';

const isWallAt = (tiles: TileChar[], i: number): boolean => tiles[i] === '#';

/**
 * 角落死锁：箱不在目标格上，且其上下至少一侧是墙/边界、左右至少一侧是墙/边界。
 * 只把「墙/边界」算作阻挡（其他箱子不算，避免与 2×2 冻结重复判定）。
 */
export function cornerDeadlocks(boxes: number[], tiles: TileChar[], w: number, h: number): Deadlock[] {
  const out: Deadlock[] = [];
  for (const b of boxes) {
    if (tiles[b] === 'G') continue;
    const up = stepIndex(b, 'U', w, h);
    const down = stepIndex(b, 'D', w, h);
    const left = stepIndex(b, 'L', w, h);
    const right = stepIndex(b, 'R', w, h);
    const vBlocked = up < 0 || down < 0 || isWallAt(tiles, up) || isWallAt(tiles, down);
    const hBlocked = left < 0 || right < 0 || isWallAt(tiles, left) || isWallAt(tiles, right);
    if (vBlocked && hBlocked) out.push({ type: 'corner', boxes: [b] });
  }
  return out;
}

/**
 * 2×2 冻结：某个 2×2 方块内每格都是「墙或箱」，且其中至少有一个箱不在目标格上。
 * 这些箱永远无法再被推动（2×2 内无空位可供玩家站位）。
 * 去重规则：若块内只有 1 只箱且它已被角落死锁命中，则不再重复报为冻结
 * （例如外圈墙角处的单箱：3 格外墙 + 1 箱也构成实心 2×2，但语义上归为角落死锁）。
 */
export function freezeDeadlocks(boxes: number[], tiles: TileChar[], w: number, h: number): Deadlock[] {
  if (boxes.length === 0) return [];
  const cornerBoxes = new Set(cornerDeadlocks(boxes, tiles, w, h).flatMap((d) => d.boxes));
  const boxSet = new Set(boxes);
  const out: Deadlock[] = [];
  const seen = new Set<string>();
  for (const b of boxes) {
    const r = Math.floor(b / w);
    const c = b % w;
    for (const top of [r - 1, r]) {
      for (const left of [c - 1, c]) {
        if (top < 0 || left < 0 || top + 1 >= h || left + 1 >= w) continue;
        const cells = [top * w + left, top * w + left + 1, (top + 1) * w + left, (top + 1) * w + left + 1];
        const solid = cells.every((i) => tiles[i] === '#' || boxSet.has(i));
        if (!solid) continue;
        const inBoxes = cells.filter((i) => boxSet.has(i));
        if (inBoxes.length === 0) continue;
        if (!inBoxes.some((i) => tiles[i] !== 'G')) continue;
        if (inBoxes.length === 1 && cornerBoxes.has(inBoxes[0])) continue;
        const key = inBoxes.slice().sort((a, b2) => a - b2).join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ type: 'freeze', boxes: inBoxes.slice().sort((a, b2) => a - b2) });
      }
    }
  }
  return out;
}

/** 全部死锁：先角落后冻结；同一箱可能同时出现在两类里 */
export function detectDeadlocks(boxes: number[], tiles: TileChar[], w: number, h: number): Deadlock[] {
  return [...cornerDeadlocks(boxes, tiles, w, h), ...freezeDeadlocks(boxes, tiles, w, h)];
}

/** 把死锁列表折算成需要高亮的箱子格集合（去重、升序） */
export function deadlockBoxSet(deadlocks: Deadlock[]): number[] {
  const s = new Set<number>();
  for (const d of deadlocks) for (const b of d.boxes) s.add(b);
  return [...s].sort((a, b) => a - b);
}
