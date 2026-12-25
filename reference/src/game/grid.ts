// 网格基础工具：所有函数都是纯函数，不读写任何外部状态。
import { DELTA, type Dir, type TileChar } from './types';

export const idx = (r: number, c: number, w: number): number => r * w + c;
export const rowOf = (i: number, w: number): number => Math.floor(i / w);
export const colOf = (i: number, w: number): number => i % w;

/** 沿方向走一步；越界返回 -1（不回绕） */
export function stepIndex(i: number, d: Dir, w: number, h: number): number {
  const r = Math.floor(i / w) + DELTA[d].dr;
  const c = (i % w) + DELTA[d].dc;
  if (r < 0 || r >= h || c < 0 || c >= w) return -1;
  return r * w + c;
}

export const isWall = (t: TileChar | string): boolean => t === '#';
export const isGoal = (t: TileChar | string): boolean => t === 'G';
export const isIce = (t: TileChar | string): boolean => t === '~';

const CONVEYOR: Record<string, Dir> = { '^': 'U', v: 'D', '<': 'L', '>': 'R' };

export function conveyorDir(t: TileChar | string): Dir | null {
  return Object.prototype.hasOwnProperty.call(CONVEYOR, t) ? CONVEYOR[t] : null;
}

export const isConveyor = (t: TileChar | string): boolean => conveyorDir(t) !== null;

/** 是否是合法的静态地块字符 */
export const isTileChar = (ch: string): ch is TileChar =>
  ch === '#' || ch === '.' || ch === 'G' || ch === '~' || ch === '^' || ch === 'v' || ch === '<' || ch === '>';
