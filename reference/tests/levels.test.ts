import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DIRS, type Dir } from '../src/game/types';
import { at, LEVELS } from './helpers';

const rawPath = fileURLToPath(new URL('../../inputs/levels.json', import.meta.url));
const raw = JSON.parse(readFileSync(rawPath, 'utf8')) as {
  version: number;
  title: string;
  levels: Array<Record<string, unknown>>;
};

const FAMILY_COUNTS: Record<string, number> = { classic: 3, ice: 4, conveyor: 3, mixed: 2 };

describe('关卡集 · inputs/levels.json 结构', () => {
  it('文件版本、标题与 12 关', () => {
    expect(raw.version).toBe(1);
    expect(raw.title).toBe('夜仓 Sokoban Expert');
    expect(raw.levels).toHaveLength(12);
    expect(LEVELS).toHaveLength(12);
  });

  it('编号 L01..L12 连续唯一，名称与提示非空', () => {
    const ids = LEVELS.map((l) => l.id);
    expect(ids).toEqual(['L01', 'L02', 'L03', 'L04', 'L05', 'L06', 'L07', 'L08', 'L09', 'L10', 'L11', 'L12']);
    expect(new Set(ids).size).toBe(12);
    for (const lv of LEVELS) {
      expect(lv.name.length).toBeGreaterThanOrEqual(2);
      expect(lv.tip?.length ?? 0).toBeGreaterThan(4);
    }
  });

  it('家族构成：经典 3 / 冰面 4 / 传送带 3 / 综合 2', () => {
    const counts: Record<string, number> = {};
    for (const lv of LEVELS) counts[lv.family] = (counts[lv.family] ?? 0) + 1;
    expect(counts).toEqual(FAMILY_COUNTS);
    expect(LEVELS.filter((l) => l.family === 'classic').map((l) => l.id)).toEqual(['L01', 'L02', 'L03']);
    expect(LEVELS.filter((l) => l.family === 'ice').map((l) => l.id)).toEqual(['L04', 'L05', 'L06', 'L07']);
    expect(LEVELS.filter((l) => l.family === 'conveyor').map((l) => l.id)).toEqual(['L08', 'L09', 'L10']);
    expect(LEVELS.filter((l) => l.family === 'mixed').map((l) => l.id)).toEqual(['L11', 'L12']);
  });

  it('每关规模在 6×6 至 10×10 之间，map 行宽行数严格匹配 width/height', () => {
    for (const lv of LEVELS) {
      expect(lv.width, lv.id).toBeGreaterThanOrEqual(6);
      expect(lv.width, lv.id).toBeLessThanOrEqual(10);
      expect(lv.height, lv.id).toBeGreaterThanOrEqual(6);
      expect(lv.height, lv.id).toBeLessThanOrEqual(10);
      expect(lv.map).toHaveLength(lv.height);
      for (const row of lv.map) expect(row.length, lv.id).toBe(lv.width);
      // 最外圈全是墙
      const border = [lv.map[0], lv.map[lv.height - 1], ...lv.map.map((r) => r[0] + r[lv.width - 1])].join('');
      expect(border.replace(/#/g, ''), lv.id).toBe('');
    }
    // 至少覆盖 6/7/8/9/10 五种边长
    expect(new Set(LEVELS.map((l) => `${l.width}x${l.height}`))).toEqual(new Set(['6x6', '7x7', '8x8', '9x9', '10x10']));
  });

  it('每关恰有 1 个 @、boxCount 只箱子、等量目标格 G；boxCount 字段与地图一致', () => {
    for (const lv of LEVELS) {
      const flat = lv.map.join('');
      expect((flat.match(/@/g) ?? []).length, lv.id).toBe(1);
      const boxes = (flat.match(/B/g) ?? []).length;
      const goals = (flat.match(/G/g) ?? []).length;
      expect(boxes, lv.id).toBeGreaterThanOrEqual(1);
      expect(lv.boxCount, lv.id).toBe(boxes);
      expect(goals, lv.id).toBe(boxes);
      // 起始箱子与玩家都不落在目标/冰面/传送带字符上（这些只能用对应字符表示）
      expect(flat, lv.id).not.toMatch(/[^#.G~^v<>@B]/);
    }
  });

  it('机制分布：冰面关与综合关有 ~，传送带关与综合关有箭头，经典关两者都没有', () => {
    for (const lv of LEVELS) {
      const flat = lv.map.join('');
      const hasIce = flat.includes('~');
      const hasConv = /[\^v<>]/.test(flat);
      if (lv.family === 'classic') {
        expect(hasIce, lv.id).toBe(false);
        expect(hasConv, lv.id).toBe(false);
      } else if (lv.family === 'ice') {
        expect(hasIce, lv.id).toBe(true);
        expect(hasConv, lv.id).toBe(false);
      } else if (lv.family === 'conveyor') {
        expect(hasIce, lv.id).toBe(false);
        expect(hasConv, lv.id).toBe(true);
      } else {
        expect(hasIce, lv.id).toBe(true);
        expect(hasConv, lv.id).toBe(true);
      }
    }
  });

  it('每关都含冰 / 传送带关四向传送带至少出现两种方向（单向闸口成对）', () => {
    const arrowsOf = (lv: (typeof LEVELS)[number]): Set<string> => new Set(lv.map.join('').match(/[\^v<>]/g) ?? []);
    expect(arrowsOf(LEVELS.find((l) => l.id === 'L09')!).has('v')).toBe(true);
    expect(arrowsOf(LEVELS.find((l) => l.id === 'L09')!).has('^')).toBe(true);
    expect(arrowsOf(LEVELS.find((l) => l.id === 'L10')!).size).toBeGreaterThanOrEqual(2);
    expect(arrowsOf(LEVELS.find((l) => l.id === 'L12')!).size).toBeGreaterThanOrEqual(2);
  });

  it('optimal_steps 与 solution 字段自洽：长度为 optimal_steps，指令均为 U/D/L/R', () => {
    for (const lv of LEVELS) {
      expect(Array.isArray(lv.solution), lv.id).toBe(true);
      expect(lv.solution!.length, lv.id).toBe(lv.optimal_steps);
      for (const d of lv.solution as string[]) expect(DIRS).toContain(d as Dir);
      expect(lv.optimal_steps, lv.id).toBeGreaterThanOrEqual(5);
      expect(lv.optimal_pushes, lv.id).toBeGreaterThanOrEqual(1);
      expect(lv.optimal_pushes!, lv.id).toBeLessThanOrEqual(lv.optimal_steps);
      expect(lv.solver?.algorithm, lv.id).toBe('BFS+deadlock-prune');
      expect(lv.solver?.explored, lv.id).toBeGreaterThan(0);
    }
  });

  it('难度阶梯：首关最优 ≤ 11 步；L09（电梯）为全场最长解；三关经典递增', () => {
    const byId = (id: string) => LEVELS.find((l) => l.id === id)!;
    expect(byId('L01').optimal_steps).toBeLessThanOrEqual(11);
    const maxSteps = Math.max(...LEVELS.map((l) => l.optimal_steps));
    expect(byId('L09').optimal_steps).toBe(maxSteps);
    expect(byId('L01').optimal_steps).toBeLessThan(byId('L02').optimal_steps);
    expect(byId('L02').optimal_steps).toBeLessThan(byId('L03').optimal_steps);
  });

  it('L07 是死锁教学关：左上角 (1,1) 为普通地板而非目标，且第 7 关确为冰面关', () => {
    const l7 = LEVELS.find((l) => l.id === 'L07')!;
    expect(l7.family).toBe('ice');
    expect(l7.map[1][1]).toBe('.');
    expect(l7.map[1][2]).toBe('B');
    // 初始玩家紧邻箱子右侧，按一次 ← 即把箱子推入 (1,1) 角落
    expect(l7.map[1][3]).toBe('@');
    expect(l7.optimal_steps).toBeGreaterThanOrEqual(20);
    void at;
  });

  it('raw JSON 的每关字段齐全（id/name/family/width/height/boxCount/optimal_steps/optimal_pushes/solution/solver/tip/map）', () => {
    const required = ['id', 'name', 'family', 'width', 'height', 'boxCount', 'optimal_steps', 'optimal_pushes', 'solution', 'solver', 'tip', 'map'];
    for (const lv of raw.levels) {
      for (const k of required) expect(lv, `${String(lv.id)}.${k}`).toHaveProperty(k);
    }
  });
});
