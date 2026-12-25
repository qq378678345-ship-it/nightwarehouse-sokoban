// 纯函数规则内核：(state, dir) -> state。
// 一个有效回合的固定时序：玩家回合（走 / 推 / 冰面滑行）→ 传送带结算 → 死锁判定 → 胜负判定。
import {
  DELTA,
  type Deadlock,
  type Dir,
  type GameState,
  type Level,
  type MoveTrace,
  type TileChar,
} from './types';
import { conveyorDir, isTileChar, stepIndex } from './grid';
import { detectDeadlocks } from './deadlock';

const isBox = (boxes: readonly number[], i: number): boolean => {
  // boxes 为升序，二分即可；数量很小，线性也足够。此处用 includes 保证可读性。
  return boxes.includes(i);
};

/** 解析并校验关卡；任何不合法都抛出带明确原因的错误（便于测试与内容检查） */
export function createInitialState(level: Level): GameState {
  const { width: w, height: h, map } = level;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 3 || h < 3) {
    throw new Error(`关卡 ${level.id}: 宽高必须为 ≥3 的整数`);
  }
  if (map.length !== h) throw new Error(`关卡 ${level.id}: 行数 ${map.length} 与 height ${h} 不符`);
  const tiles: TileChar[] = [];
  const boxes: number[] = [];
  let player = -1;
  for (let r = 0; r < h; r++) {
    const row = map[r];
    if (row.length !== w) throw new Error(`关卡 ${level.id}: 第 ${r} 行长度 ${row.length} 与 width ${w} 不符`);
    for (let c = 0; c < w; c++) {
      const ch = row[c];
      const i = r * w + c;
      if (ch === '@') {
        if (player !== -1) throw new Error(`关卡 ${level.id}: 存在多个玩家起点`);
        player = i;
        tiles.push('.');
      } else if (ch === 'B') {
        boxes.push(i);
        tiles.push('.');
      } else if (isTileChar(ch)) {
        tiles.push(ch);
      } else {
        throw new Error(`关卡 ${level.id}: 非法字符 '${ch}' 于第 ${r} 行第 ${c} 列`);
      }
    }
  }
  if (player === -1) throw new Error(`关卡 ${level.id}: 缺少玩家起点 '@'`);
  if (boxes.length === 0) throw new Error(`关卡 ${level.id}: 至少需要 1 个箱子 'B'`);
  const goals = tiles.filter((t) => t === 'G').length;
  if (goals !== boxes.length) {
    throw new Error(`关卡 ${level.id}: 目标格 ${goals} 个与箱子 ${boxes.length} 个不相等`);
  }
  // 起点不得在墙上（由字符映射保证）、不得与目标重合计数错位；箱子初始也不允许直接压在目标上（map 用 'B' 表示，地面）
  boxes.sort((a, b) => a - b);
  return {
    levelId: level.id,
    width: w,
    height: h,
    tiles,
    boxes,
    player,
    facing: 'D',
    steps: 0,
    pushes: 0,
    won: false,
    deadlocks: detectDeadlocks(boxes, tiles, w, h),
    lastMove: null,
    turn: 0,
  };
}

/** 玩家回合：从 start 出发沿 d 前进一格；若进入的格是冰面则持续滑行，直到下一格越界 / 墙 / 被箱子占据 */
function slideFrom(start: number, d: Dir, tiles: TileChar[], occupied: readonly number[], w: number, h: number, path: number[]): number {
  // 调用方保证 start 本身是「刚进入的格」；仅当它是冰面才触发滑行
  if (tiles[start] !== '~') {
    path.push(start);
    return start;
  }
  let cur = start;
  path.push(cur);
  for (;;) {
    const nxt = stepIndex(cur, d, w, h);
    if (nxt < 0 || tiles[nxt] === '#' || occupied.includes(nxt)) break;
    cur = nxt;
    path.push(cur);
  }
  return cur;
}

/** 传送带结算：若玩家当前站在传送带上，沿箭头尝试移动一格；墙 / 边界 / 箱阻挡则不动。只结算一次。 */
function settleConveyor(player: number, tiles: TileChar[], boxes: readonly number[], w: number, h: number, path: number[]): { player: number; moved: boolean } {
  const cd = conveyorDir(tiles[player]);
  if (cd === null) return { player, moved: false };
  const nxt = stepIndex(player, cd, w, h);
  if (nxt < 0 || tiles[nxt] === '#' || boxes.includes(nxt)) return { player, moved: false };
  path.push(nxt);
  return { player: nxt, moved: true };
}

/**
 * 施加一次方向输入。
 * - 无效操作（撞墙 / 越界 / 箱子被堵住）原样返回同一个 state 引用：不计步、不触发传送带。
 * - 已通关后忽略所有输入。
 * - 有效操作返回新对象；旧 state 不被修改（可安全作为历史快照）。
 */
export function applyAction(state: GameState, d: Dir): GameState {
  if (state.won) return state;
  const { width: w, height: h, tiles, boxes } = state;
  const p = state.player;
  const p1 = stepIndex(p, d, w, h);
  if (p1 < 0 || tiles[p1] === '#') return state;

  const pushed = isBox(boxes, p1);
  const playerPath: number[] = [];
  const boxPath: number[] = [];
  let nextBoxes: number[] = boxes;
  let nextPlayer: number;

  if (pushed) {
    const m = stepIndex(p1, d, w, h);
    if (m < 0 || tiles[m] === '#') return state;
    if (isBox(boxes, m)) return state;
    // 箱子被推入 m；若 m 是冰面则沿 d 滑行到被挡前的最后一格
    const rest = boxes.filter((b) => b !== p1);
    const finalBox = slideFrom(m, d, tiles, rest, w, h, boxPath);
    nextBoxes = [...rest, finalBox].sort((a, b) => a - b);
    // 玩家进入箱原位 p1；若 p1 是冰面则继续滑行（此时把落位后的箱子当作障碍）
    nextPlayer = slideFrom(p1, d, tiles, nextBoxes, w, h, playerPath);
  } else {
    // 玩家直接前进；若进入冰面则滑行（此时所有箱子原地不动）
    nextPlayer = slideFrom(p1, d, tiles, boxes, w, h, playerPath);
  }

  // 传送带结算（仅玩家，一次性位移；不触发二次滑行 / 二次传送）
  const settled = settleConveyor(nextPlayer, tiles, nextBoxes, w, h, playerPath);
  nextPlayer = settled.player;

  // 死锁判定 → 胜负判定
  const deadlocks: Deadlock[] = detectDeadlocks(nextBoxes, tiles, w, h);
  const won = nextBoxes.every((b) => tiles[b] === 'G');
  const lastMove: MoveTrace = {
    dir: d,
    pushed,
    boxPath,
    playerPath,
    conveyor: settled.moved,
  };

  return {
    levelId: state.levelId,
    width: w,
    height: h,
    tiles,
    boxes: nextBoxes,
    player: nextPlayer,
    facing: d,
    steps: state.steps + 1,
    pushes: state.pushes + (pushed ? 1 : 0),
    won,
    deadlocks,
    lastMove,
    turn: state.turn + 1,
  };
}

/**
 * 兼容入口：把一串方向指令折叠为终态（等价于连续 applyAction）。
 * 遇到无效指令时按规则原样跳过，不报错。
 */
export function replay(state: GameState, moves: readonly Dir[]): GameState {
  let s = state;
  for (const d of moves) s = applyAction(s, d);
  return s;
}

/** 玩家朝向对应的位移（供测试 / 渲染） */
export const facingDelta = (facing: Dir): DeltaLike => DELTA[facing];
interface DeltaLike {
  dr: number;
  dc: number;
}

/**
 * 面向调试 / 证据输出的紧凑快照：{p, b, s, w}，其中 p 为玩家扁平下标，b 为箱子扁平下标。
 */
export function compact(state: GameState): { p: number; b: number[]; steps: number; won: boolean } {
  return { p: state.player, b: [...state.boxes], steps: state.steps, won: state.won };
}

/** 规范化状态键（求解器同构）：玩家 + 升序箱子 */
export function stateKey(state: Pick<GameState, 'player' | 'boxes'>): string {
  return `${state.player}|${state.boxes.join(',')}`;
}
