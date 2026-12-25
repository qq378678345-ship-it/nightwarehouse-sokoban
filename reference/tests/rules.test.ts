import { describe, expect, it } from 'vitest';
import { applyAction, createInitialState, replay, stateKey } from '../src/game/rules';
import { at, build, LEVELS, levelById, run, snap } from './helpers';
import type { Dir } from '../src/game/types';

describe('规则内核 · 关卡解析与校验', () => {
  const base = { id: 'X', name: 'X', family: 'classic' as const, optimal_steps: 0, boxCount: 1 };

  it('解析 @ / B / G / 墙 / 冰 / 传送带；玩家起点与箱子底格都被视为地板', () => {
    const s = createInitialState({ ...base, width: 6, height: 5, map: ['######', '#@B~G#', '#.^v<#', '#.>..#', '######'] });
    expect(s.player).toBe(at(1, 1, 6));
    expect(s.boxes).toEqual([at(1, 2, 6)]);
    expect(s.tiles[at(1, 1, 6)]).toBe('.');
    expect(s.tiles[at(1, 2, 6)]).toBe('.');
    expect(s.tiles[at(1, 3, 6)]).toBe('~');
    expect(s.tiles[at(1, 4, 6)]).toBe('G');
    expect(s.tiles[at(2, 2, 6)]).toBe('^');
    expect(s.tiles[at(2, 3, 6)]).toBe('v');
    expect(s.tiles[at(2, 4, 6)]).toBe('<');
    expect(s.tiles[at(3, 2, 6)]).toBe('>');
    expect(s.facing).toBe('D');
    expect(s.steps).toBe(0);
    expect(s.pushes).toBe(0);
    expect(s.won).toBe(false);
    expect(s.deadlocks).toEqual([]);
  });

  it('行宽不符报错', () => {
    expect(() => createInitialState({ ...base, width: 5, height: 4, map: ['#####', '#@B.#', '#..G', '#####'] })).toThrow(/长度/);
  });

  it('行数不符报错', () => {
    expect(() => createInitialState({ ...base, width: 5, height: 5, map: ['#####', '#@B.#', '#..G#', '#####'] })).toThrow(/行数/);
  });

  it('缺少玩家起点报错', () => {
    expect(() => createInitialState({ ...base, width: 5, height: 4, map: ['#####', '#.B.#', '#..G#', '#####'] })).toThrow(/玩家起点/);
  });

  it('多个玩家起点报错', () => {
    expect(() => createInitialState({ ...base, width: 5, height: 4, map: ['#####', '#@B@#', '#..G#', '#####'] })).toThrow(/多个玩家/);
  });

  it('箱子数与目标数不等报错', () => {
    expect(() => createInitialState({ ...base, width: 5, height: 4, map: ['#####', '#@B.#', '#...#', '#####'] })).toThrow(/目标格/);
  });

  it('非法字符报错', () => {
    expect(() => createInitialState({ ...base, width: 5, height: 4, map: ['#####', '#@B.#', '#.XG#', '#####'] })).toThrow(/非法字符/);
  });

  it('宽高不足 3 报错', () => {
    expect(() => createInitialState({ ...base, width: 2, height: 3, map: ['##', '@#', '##'] })).toThrow(/宽高/);
  });
});

describe('规则内核 · 经典推箱', () => {
  const classic = build([
    '######',
    '#@B.G#',
    '#....#',
    '#....#',
    '#....#',
    '######',
  ]);

  it('向前推箱：箱子进一格、玩家进箱原位、步数与推箱数各 +1', () => {
    const s = run(classic, 'R');
    expect(snap(s)).toEqual({ p: [1, 2], b: [[1, 3]], steps: 1, pushes: 1, won: false });
    expect(s.facing).toBe('R');
    expect(s.lastMove?.pushed).toBe(true);
    expect(s.lastMove?.boxPath).toEqual([at(1, 3, 6)]);
    expect(s.lastMove?.playerPath).toEqual([at(1, 2, 6)]);
  });

  it('箱子进目标格即通关；通关后所有输入被忽略并返回同一引用', () => {
    const s = run(classic, 'RR');
    expect(snap(s)).toEqual({ p: [1, 3], b: [[1, 4]], steps: 2, pushes: 2, won: true });
    for (const d of ['U', 'D', 'L', 'R'] as Dir[]) {
      expect(applyAction(s, d)).toBe(s);
    }
  });

  it('只能推不能拉：人向左离开箱子时箱子原地不动', () => {
    const s = run(classic, 'RL');
    expect(snap(s)).toEqual({ p: [1, 1], b: [[1, 3]], steps: 2, pushes: 1, won: false });
  });

  it('可以从箱子右侧向左推箱（方向由玩家站位决定）', () => {
    const m = build(['######', '#@B..#', '#...G#', '#....#', '#....#', '######']);
    const s = run(m, 'DRRUL');
    expect(snap(s)).toEqual({ p: [1, 2], b: [[1, 1]], steps: 5, pushes: 1, won: false });
    expect(s.deadlocks).toEqual([{ type: 'corner', boxes: [at(1, 1, 6)] }]);
  });

  it('人物不能穿墙、不能走出边界：无效操作返回同一引用且不计步', () => {
    expect(applyAction(classic, 'U')).toBe(classic);
    expect(applyAction(classic, 'L')).toBe(classic);
    expect(applyAction(classic, 'D')).not.toBe(classic);
  });

  it('箱子被墙挡住时无效；箱子被另一只箱子挡住时无效', () => {
    const wall = build(['#####', '#@B##', '#..G#', '#...#', '#####']);
    expect(applyAction(wall, 'R')).toBe(wall);
    const chain = build(['######', '#@BB.#', '#...G#', '#...G#', '#....#', '######']);
    expect(applyAction(chain, 'R')).toBe(chain);
  });

  it('每步生成新对象，旧状态不被修改（可安全作为历史快照）', () => {
    const s1 = run(classic, 'R');
    const before = JSON.stringify(classic);
    const s2 = run(s1, 'R');
    expect(JSON.stringify(classic)).toBe(before);
    expect(s1.steps).toBe(1);
    expect(s2.steps).toBe(2);
    expect(stateKey(s1)).not.toBe(stateKey(s2));
  });
});

describe('规则内核 · 冰面滑行（停点 4 例）', () => {
  it('例 1：箱入冰道一路滑到目标格（目标紧邻墙），一步到位', () => {
    const s = build(['######', '#@B~G#', '#....#', '#....#', '#....#', '######']);
    const s1 = run(s, 'R');
    expect(snap(s1)).toEqual({ p: [1, 2], b: [[1, 4]], steps: 1, pushes: 1, won: true });
    expect(s1.lastMove?.boxPath).toEqual([at(1, 3, 6), at(1, 4, 6)]);
  });

  it('例 2：箱滑行途中被另一只箱挡住，停在它前面一格', () => {
    const s = build(['#######', '#@B~~B#', '#G...G#', '#.....#', '#.....#', '#.....#', '#######']);
    const s1 = run(s, 'R');
    expect(s1.boxes).toEqual([at(1, 4, 7), at(1, 5, 7)]);
    expect(s1.player).toBe(at(1, 2, 7));
    expect(s1.won).toBe(false);
    expect(s1.lastMove?.boxPath).toEqual([at(1, 3, 7), at(1, 4, 7)]);
  });

  it('例 3：冰道尽头是普通地板时，箱子仍滑过冰面停在地板上（紧贴墙）', () => {
    const s = build(['#######', '#@B~~.#', '#.....#', '#G....#', '#.....#', '#.....#', '#######']);
    const s1 = run(s, 'R');
    expect(s1.boxes).toEqual([at(1, 5, 7)]);
    expect(s1.tiles[at(1, 5, 7)]).toBe('.');
    expect(s1.won).toBe(false);
    expect(s1.lastMove?.boxPath).toEqual([at(1, 3, 7), at(1, 4, 7), at(1, 5, 7)]);
  });

  it('例 4：玩家进入冰面滑行，被箱子挡住停在箱子前一格', () => {
    const s = build(['#######', '#@~~~B#', '#....G#', '#.....#', '#.....#', '#.....#', '#######']);
    const s1 = run(s, 'R');
    expect(s1.player).toBe(at(1, 4, 7));
    expect(s1.boxes).toEqual([at(1, 5, 7)]);
    expect(s1.steps).toBe(1);
    expect(s1.pushes).toBe(0);
    expect(s1.lastMove?.playerPath).toEqual([at(1, 2, 7), at(1, 3, 7), at(1, 4, 7)]);
  });

  it('玩家滑出冰面后继续在普通地板上滑到墙前才停；停住后可沿垂直方向离开，每回合只计 1 步', () => {
    const s = build(['#######', '#@~~..#', '#.....#', '#B...G#', '#.....#', '#.....#', '#######']);
    const s1 = run(s, 'R');
    expect(s1.player).toBe(at(1, 5, 7));
    expect(s1.steps).toBe(1);
    expect(s1.lastMove?.playerPath).toEqual([at(1, 2, 7), at(1, 3, 7), at(1, 4, 7), at(1, 5, 7)]);
    const s2 = run(s1, 'D');
    expect(s2.player).toBe(at(2, 5, 7));
    expect(s2.steps).toBe(2);
  });

  it('非冰面逐格走：每步只走一格，不触发滑行', () => {
    const s = build(['######', '#@...#', '#....#', '#...G#', '#B...#', '######']);
    expect(snap(run(s, 'R'))).toEqual({ p: [1, 2], b: [[4, 1]], steps: 1, pushes: 0, won: false });
  });

  it('普通地面上的箱子被推时只进一格（不滑行）', () => {
    const s = build(['######', '#@B..#', '#...G#', '#....#', '#....#', '######']);
    const s1 = run(s, 'R');
    expect(s1.boxes).toEqual([at(1, 3, 6)]);
    expect(s1.lastMove?.boxPath).toEqual([at(1, 3, 6)]);
  });
});

describe('规则内核 · 单向传送带', () => {
  it('例 1：踩上传送带，回合结束沿箭头移动一格', () => {
    const s = build(['#######', '#@>...#', '#.....#', '#.B..G#', '#.....#', '#.....#', '#######']);
    const s1 = run(s, 'R');
    expect(s1.player).toBe(at(1, 3, 7));
    expect(s1.steps).toBe(1);
    expect(s1.lastMove?.conveyor).toBe(true);
    expect(s1.lastMove?.playerPath).toEqual([at(1, 2, 7), at(1, 3, 7)]);
  });

  it('例 2：传送带方向被墙挡住时原地不动', () => {
    const s = build(['#######', '#@>#..#', '#.....#', '#.B..G#', '#.....#', '#.....#', '#######']);
    const s1 = run(s, 'R');
    expect(s1.player).toBe(at(1, 2, 7));
    expect(s1.steps).toBe(1);
    expect(s1.lastMove?.conveyor).toBe(false);
  });

  it('例 3：传送带方向被箱子挡住时原地不动', () => {
    const s = build(['#######', '#@>B..#', '#.....#', '#....G#', '#.....#', '#.....#', '#######']);
    const s1 = run(s, 'R');
    expect(s1.player).toBe(at(1, 2, 7));
    expect(s1.boxes).toEqual([at(1, 3, 7)]);
    expect(s1.pushes).toBe(0);
    expect(s1.lastMove?.conveyor).toBe(false);
  });

  it('例 4：每回合只结算一格，连续传送带不会连锁', () => {
    const s = build(['########', '#@>>>>.#', '#......#', '#.B...G#', '#......#', '#......#', '#......#', '########']);
    const a = run(s, 'R');
    expect(a.player).toBe(at(1, 3, 8));
    const b = run(a, 'R');
    expect(b.player).toBe(at(1, 5, 8));
    const c = run(b, 'R');
    expect(c.player).toBe(at(1, 6, 8));
    expect(c.lastMove?.conveyor).toBe(false);
  });

  it('传送带只作用于玩家：箱子停在传送带上不会自己移动', () => {
    const s = build(['#######', '#@.B>.#', '#....G#', '#.....#', '#.....#', '#.....#', '#######']);
    const a = run(s, 'R');
    expect(a.player).toBe(at(1, 2, 7));
    expect(a.boxes).toEqual([at(1, 3, 7)]);
    expect(a.lastMove?.conveyor).toBe(false);
    const b = run(a, 'R');
    expect(b.boxes).toEqual([at(1, 4, 7)]);
    expect(b.player).toBe(at(1, 3, 7));
    expect(b.lastMove?.conveyor).toBe(false);
    const c = run(b, 'R');
    expect(c.boxes).toEqual([at(1, 5, 7)]);
    expect(c.player).toBe(at(1, 4, 7));
    expect(c.lastMove?.conveyor).toBe(false);
    expect(c.won).toBe(false);
  });

  it('无效操作不结算传送带：站在传送带上撞墙返回同一引用', () => {
    const s = build(['#######', '#@>B..#', '#.....#', '#....G#', '#.....#', '#.....#', '#######']);
    const a = run(s, 'R');
    expect(a.player).toBe(at(1, 2, 7));
    const up = applyAction(a, 'U');
    expect(up).toBe(a);
    expect(up.steps).toBe(1);
    expect(up.lastMove?.conveyor).toBe(false);
  });

  it('玩家被带到冰面上不再触发二次滑行（传送带位移是一次性的）', () => {
    const s = build(['#######', '#@>~..#', '#.....#', '#.B..G#', '#.....#', '#.....#', '#######']);
    const s1 = run(s, 'R');
    expect(s1.player).toBe(at(1, 3, 7));
    expect(s1.tiles[s1.player]).toBe('~');
    expect(s1.steps).toBe(1);
    expect(s1.lastMove?.conveyor).toBe(true);
  });

  it('站在传送带旁推箱：推完进入的箱原位是地板时不会被带走，是传送带时才结算', () => {
    const s = build(['#######', '#@>.B.#', '#....G#', '#.....#', '#.....#', '#.....#', '#######']);
    const a = run(s, 'R'); // 踩 c2 传送带 → 被带到 c3（普通地板）
    expect(a.player).toBe(at(1, 3, 7));
    expect(a.boxes).toEqual([at(1, 4, 7)]);
    expect(a.lastMove?.conveyor).toBe(true);
    const b = run(a, 'R'); // 从 c3 推箱到 c5；玩家进 c4（B 的底格 '.'）
    expect(b.boxes).toEqual([at(1, 5, 7)]);
    expect(b.player).toBe(at(1, 4, 7));
    expect(b.pushes).toBe(1);
    expect(b.lastMove?.conveyor).toBe(false);
  });
});

describe('规则内核 · 死锁提示不锁死操作', () => {
  it('把箱子推进墙角后立即出现角落死锁提示，且仍可继续移动 / 无效推仍只是无效', () => {
    const s = build(['######', '#....#', '#.B..#', '#@...#', '#...G#', '######']);
    const pushed = run(s, 'RURU'); // 推箱到 (1,2)，玩家绕到其右侧
    expect(pushed.boxes).toEqual([at(1, 2, 6)]);
    expect(pushed.player).toBe(at(1, 3, 6));
    expect(pushed.deadlocks).toEqual([]);
    const left = applyAction(pushed, 'L'); // 向左推入左上角 (1,1)
    expect(left.boxes).toEqual([at(1, 1, 6)]);
    expect(left.deadlocks).toEqual([{ type: 'corner', boxes: [at(1, 1, 6)] }]);
    // 提示不锁操作：还能走开，步数继续增加
    const away = applyAction(left, 'D');
    expect(away.player).toBe(at(2, 2, 6));
    expect(away.steps).toBe(left.steps + 1);
    expect(away.deadlocks).toEqual([{ type: 'corner', boxes: [at(1, 1, 6)] }]);
    // 向上推不动（墙），仍是普通无效操作
    expect(applyAction(left, 'U')).toBe(left);
  });

  it('第 7 关：开局向左一步触发角落死锁；提示不锁死操作，从初始局面按正确解仍可通关', () => {
    const lv = levelById('L07');
    const init = createInitialState(lv);
    expect(init.deadlocks).toEqual([]);
    const bad = applyAction(init, 'L');
    expect(bad.boxes).toEqual([at(1, 1, 8), at(4, 2, 8)]);
    expect(bad.deadlocks).toEqual([{ type: 'corner', boxes: [at(1, 1, 8)] }]);
    expect(bad.won).toBe(false);
    // 还能向右走开
    const back = applyAction(bad, 'R');
    expect(back.player).toBe(at(1, 3, 8));
    expect(back.steps).toBe(2);
    // 初始快照未被修改：按正确解可完整通关且全程不再有死锁
    expect(init.steps).toBe(0);
    const solved = replay(init, lv.solution as Dir[]);
    expect(solved.won).toBe(true);
    expect(solved.steps).toBe(lv.optimal_steps);
    expect(solved.deadlocks).toEqual([]);
  });
});

describe('规则内核 · 12 关解序列回放与最优步数', () => {
  for (const lv of LEVELS) {
    it(`${lv.id} ${lv.name}：回放 ${lv.solution?.length ?? 0} 步通关，步数 = 声明最优 ${lv.optimal_steps}`, () => {
      expect(Array.isArray(lv.solution)).toBe(true);
      const init = createInitialState(lv);
      expect(init.won).toBe(false);
      expect(init.deadlocks).toEqual([]);
      const end = replay(init, lv.solution as Dir[]);
      expect(end.won).toBe(true);
      expect(end.steps).toBe(lv.optimal_steps);
      expect(end.boxes.every((b) => end.tiles[b] === 'G')).toBe(true);
    });
  }

  it('每关解序列的每个前缀都是有效操作（步数严格递增 1）', () => {
    for (const lv of LEVELS) {
      let s = createInitialState(lv);
      let expectSteps = 0;
      for (const d of lv.solution as Dir[]) {
        const next = applyAction(s, d);
        expect(next).not.toBe(s);
        expectSteps++;
        expect(next.steps).toBe(expectSteps);
        expect(next.deadlocks, `${lv.id} 解序列不应走入死锁`).toEqual([]);
        s = next;
      }
      expect(s.won).toBe(true);
    }
  });
});
