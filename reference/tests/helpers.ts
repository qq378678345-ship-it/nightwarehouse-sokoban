import { createInitialState, applyAction, replay } from '../src/game/rules';
import type { Dir, GameState, Level } from '../src/game/types';
import levelsJson from '../../inputs/levels.json';

export const LEVELS = (levelsJson as { levels: Level[] }).levels;

/** 用紧凑地图建一个测试关卡（宽高自动推导，id=T） */
export function build(map: string[], id = 'T'): GameState {
  const height = map.length;
  const width = map[0].length;
  for (const row of map) {
    if (row.length !== width) throw new Error(`测试地图行宽不一致：${row.length} != ${width}`);
  }
  const boxCount = map.join('').split('B').length - 1;
  return createInitialState({ id, name: id, family: 'classic', width, height, map, boxCount, optimal_steps: 0 });
}

/** 依次施加方向；返回终态 */
export function run(state: GameState, moves: string): GameState {
  let s = state;
  for (const ch of moves) s = applyAction(s, ch as Dir);
  return s;
}

/** 扁平下标：r 行 c 列 */
export const at = (r: number, c: number, w: number): number => r * w + c;

/** 紧凑描述：玩家 [r,c]，箱子 [[r,c],...]，便于断言 */
export function snap(state: GameState): { p: [number, number]; b: [number, number][]; steps: number; pushes: number; won: boolean } {
  const w = state.width;
  const rc = (i: number): [number, number] => [Math.floor(i / w), i % w];
  return { p: rc(state.player), b: state.boxes.map(rc), steps: state.steps, pushes: state.pushes, won: state.won };
}

export function levelById(id: string): Level {
  const lv = LEVELS.find((l) => l.id === id);
  if (!lv) throw new Error(`缺少关卡 ${id}`);
  return lv;
}

export { replay };
