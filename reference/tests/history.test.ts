import { describe, expect, it } from 'vitest';
import { History } from '../src/game/history';
import { applyAction, createInitialState, replay } from '../src/game/rules';
import { build, levelById } from './helpers';
import type { Dir, GameState } from '../src/game/types';

function mkGame(map: string[]): GameState {
  return build(map);
}

describe('History<T> 通用历史栈', () => {
  it('初始不可撤销、不可重做；push 后可撤销', () => {
    const h = new History(0);
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
    expect(h.undo()).toBe(false);
    expect(h.redo()).toBe(false);
    expect(h.push(1)).toBe(true);
    expect(h.current).toBe(1);
    expect(h.canUndo).toBe(true);
    expect(h.current).toBe(1);
  });

  it('push 相同引用被忽略，不产生历史', () => {
    const h = new History('a');
    expect(h.push('a')).toBe(false);
    expect(h.undoDepth).toBe(0);
  });

  it('撤销后重做栈被填充；推入新状态会清空重做栈', () => {
    const h = new History(0);
    h.push(1);
    h.push(2);
    h.push(3);
    expect(h.undo()).toBe(true);
    expect(h.current).toBe(2);
    expect(h.redoDepth).toBe(1);
    h.push(9);
    expect(h.current).toBe(9);
    expect(h.canRedo).toBe(false);
    expect(h.snapshot().past).toEqual([0, 1, 2]);
  });

  it('reset 清空双栈', () => {
    const h = new History(0);
    h.push(1);
    h.push(2);
    h.undo();
    h.reset(100);
    expect(h.current).toBe(100);
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
  });

  it('snapshot 返回只读副本，修改副本不影响内部状态', () => {
    const h = new History('x');
    h.push('y');
    const snap = h.snapshot();
    (snap.past as string[]).push('hack');
    expect(h.undoDepth).toBe(1);
    expect(h.undo()).toBe(true);
    expect(h.current).toBe('x');
  });
});

describe('撤销 / 重做 · 连续 5 步回环', () => {
  it('连续 5 步后撤销 5 次回到初始状态，再重做 5 次完全复原（逐字段相等 + 像素级同引用）', () => {
    const level = levelById('L06');
    const init = createInitialState(level);
    const dirs = (level.solution as Dir[]).slice(0, 5);
    expect(dirs).toHaveLength(5);
    const h = new History<GameState>(init);
    const states: GameState[] = [init];
    for (const d of dirs) {
      const next = applyAction(h.current, d);
      expect(next).not.toBe(h.current);
      h.push(next);
      states.push(next);
    }
    expect(h.current.steps).toBe(5);
    expect(h.current).not.toEqual(init);
    // 撤销 5 次
    for (let i = 4; i >= 0; i--) {
      expect(h.undo()).toBe(true);
      expect(h.current).toBe(states[i]);
      expect(h.current.steps).toBe(i);
    }
    expect(h.current).toBe(init);
    expect(h.canUndo).toBe(false);
    expect(h.redoDepth).toBe(5);
    // 再重做 5 次
    for (let i = 1; i <= 5; i++) {
      expect(h.redo()).toBe(true);
      expect(h.current).toBe(states[i]);
      expect(h.current.steps).toBe(i);
    }
    expect(h.current).toBe(states[5]);
    expect(h.canRedo).toBe(false);
    expect(h.undoDepth).toBe(5);
    // 终态与「从初始直接重放 5 步」逐字段一致
    const direct = replay(init, dirs);
    expect(h.current).toEqual(direct);
    // 初始快照从未被修改
    expect(init.steps).toBe(0);
    expect(init.boxes).toEqual(states[0].boxes);
  });

  it('撤回到初始再改走另一条分支：重做栈被清空，分支结果正确', () => {
    const init = mkGame(['######', '#@B.G#', '#....#', '#....#', '#....#', '######']);
    const h = new History<GameState>(init);
    const first = applyAction(init, 'R');
    h.push(first);
    const second = applyAction(first, 'R'); // 通关
    h.push(second);
    expect(h.current.won).toBe(true);
    h.undo();
    expect(h.current).toBe(first);
    h.undo();
    expect(h.current).toBe(init);
    // 改走 D：从 (1,1) 向下
    const branch = applyAction(init, 'D');
    h.push(branch);
    expect(h.current.player).toBe(branch.player);
    expect(h.canRedo).toBe(false);
    expect(h.current.steps).toBe(1);
  });

  it('通关后的无效输入不产生历史；撤销通关后 canRedo 为真、可重做到通关态', () => {
    const init = mkGame(['######', '#@B.G#', '#....#', '#....#', '#....#', '######']);
    const h = new History<GameState>(init);
    h.push(applyAction(init, 'R'));
    const win = applyAction(h.current, 'R');
    h.push(win);
    expect(win.won).toBe(true);
    // 通关后的输入返回同一引用，push 应为 false
    expect(h.push(applyAction(win, 'D'))).toBe(false);
    expect(h.undoDepth).toBe(2);
    h.undo();
    expect(h.current.won).toBe(false);
    expect(h.canRedo).toBe(true);
    h.redo();
    expect(h.current).toBe(win);
    expect(h.current.won).toBe(true);
  });

  it('跨机制回放状态快照：冰面滑行与传送带位移产生的中间态也能完整撤销 / 重做', () => {
    const lv = levelById('L05');
    const init = createInitialState(lv);
    const h = new History<GameState>(init);
    const seq = (lv.solution as Dir[]).slice(0, 6);
    const snaps: GameState[] = [init];
    for (const d of seq) {
      h.push(applyAction(h.current, d));
      snaps.push(h.current);
    }
    // 逐个撤销并核对每个快照（含 lastMove 轨迹、facing、pushes）
    for (let i = snaps.length - 2; i >= 0; i--) {
      h.undo();
      expect(h.current).toEqual(snaps[i]);
    }
    expect(h.current.player).toBe(init.player);
    // 再逐个重做
    for (let i = 1; i < snaps.length; i++) {
      h.redo();
      expect(h.current).toEqual(snaps[i]);
    }
  });
});
