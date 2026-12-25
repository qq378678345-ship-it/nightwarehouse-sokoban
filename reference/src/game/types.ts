// 夜仓 Sokoban Expert —— 领域类型（纯数据，不依赖 DOM / Canvas）

export type Dir = 'U' | 'D' | 'L' | 'R';
export const DIRS: readonly Dir[] = ['U', 'D', 'L', 'R'];

export interface Delta {
  dr: number;
  dc: number;
}

/** 行向下增大，列向右增大 */
export const DELTA: Record<Dir, Delta> = {
  U: { dr: -1, dc: 0 },
  D: { dr: 1, dc: 0 },
  L: { dr: 0, dc: -1 },
  R: { dr: 0, dc: 1 },
};

/** 传送带箭头字符 → 方向 */
export const ARROW_OF: Record<Dir, string> = { U: '^', D: 'v', L: '<', R: '>' };

export type Family = 'classic' | 'ice' | 'conveyor' | 'mixed';

/**
 * 静态地块字符：
 *  '#' 墙 · '.' 地板 · 'G' 目标格（地面）· '~' 冰面 · '^' 'v' '<' '>' 单向传送带
 */
export type TileChar = '#' | '.' | 'G' | '~' | '^' | 'v' | '<' | '>';

/**
 * 关卡定义（与 inputs/levels.json 同构）。
 * map 行内：'@' 玩家起点（地面）、'B' 箱子（地面），其余同静态地块。
 */
export interface Level {
  id: string;
  name: string;
  family: Family;
  width: number;
  height: number;
  map: string[];
  boxCount: number;
  optimal_steps: number;
  /** 最优解中的推箱次数（由求解器回放统计） */
  optimal_pushes?: number;
  solution?: Dir[];
  /** 求解器验证记录：算法、扩展状态数、死锁剪枝数 */
  solver?: { algorithm: string; explored: number; pruned: number };
  tip?: string;
}

/** 死锁提示（仅提示，不阻断操作） */
export interface Deadlock {
  /** corner：角落死锁；freeze：2×2 冻结（箱/墙混成 2×2 实心块且含未上目标的箱） */
  type: 'corner' | 'freeze';
  /** 涉及的箱子所在格（扁平下标） */
  boxes: number[];
}

/** 一次有效操作的状态轨迹（供渲染层做高亮 / 后续动画使用） */
export interface MoveTrace {
  dir: Dir;
  pushed: boolean;
  /** 箱子经过的格（含起点被推入的格与滑行终点），未推箱为空 */
  boxPath: number[];
  /** 玩家经过的格（第一步 + 滑行 + 传送带位移） */
  playerPath: number[];
  /** 本回合是否被传送带位移 */
  conveyor: boolean;
}

export interface GameState {
  levelId: string;
  width: number;
  height: number;
  /** 静态地块，长度 width×height，扁平下标 r*width+c */
  tiles: TileChar[];
  /** 箱子所在格，升序去重 */
  boxes: number[];
  /** 玩家所在格 */
  player: number;
  /** 玩家朝向（渲染三态用） */
  facing: Dir;
  /** 有效操作步数 */
  steps: number;
  /** 推箱次数 */
  pushes: number;
  won: boolean;
  deadlocks: Deadlock[];
  /** 最近一次有效操作轨迹；初始为 null，撤销/重做后为 null（避免高亮错位） */
  lastMove: MoveTrace | null;
  /** 已发生的有效操作次数（含撤销前的历史），用于渲染层缓存失效判断 */
  turn: number;
}
