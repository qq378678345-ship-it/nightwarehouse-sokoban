import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LEVELS } from './helpers';

const solverPath = fileURLToPath(new URL('../tools/solver.mjs', import.meta.url));
const levelsPath = fileURLToPath(new URL('../../inputs/levels.json', import.meta.url));

interface SolverLevel {
  id: string;
  optimal_steps: number;
  pushes: number;
  solution: string[];
  explored: number;
  pruned: number;
  ms: number;
  status: string;
}
interface SolverReport {
  algorithm: string;
  verify: boolean;
  allMatch: boolean;
  totalMs: number;
  levels: SolverLevel[];
}

function runSolver(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const r = spawnSync(process.execPath, [solverPath, ...args], { encoding: 'utf8', timeout: 30_000 });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

describe('独立求解器 tools/solver.mjs', () => {
  it('只依赖 Node 标准库与 levels.json，文件存在且可执行', () => {
    expect(existsSync(solverPath)).toBe(true);
    expect(existsSync(levelsPath)).toBe(true);
    const src = readFileSync(solverPath, 'utf8');
    expect(src).toContain("from 'node:fs'");
    expect(src).not.toContain('../src/');
    expect(src).not.toMatch(/from ['"]\.\.\/src/);
  });

  it('--verify：退出码 0，12/12 关 MATCH，声明最优 = 求解器最优 = 解序列回放长度', () => {
    const r = runSolver(['--verify']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('12/12');
    expect(r.stdout).toContain('PASS');
    // 逐关必须出现 MATCH 且与 levels.json 中的声明值一致
    const lines = r.stdout.split(/\r?\n/).filter((l) => /^L\d{2} /.test(l));
    expect(lines).toHaveLength(12);
    for (const lv of LEVELS) {
      const line = lines.find((l) => l.startsWith(`${lv.id} `));
      expect(line, `缺少 ${lv.id} 的输出行`).toBeTruthy();
      expect(line).toContain('MATCH');
      expect(line).toContain(`声明 ${String(lv.optimal_steps).padStart(2)}`);
      expect(line).toContain((lv.solution as string[]).join(''));
    }
  });

  it('--verify --json：机器可读输出包含每关扩展/剪枝/耗时，solution 与 levels.json 完全相同', () => {
    const r = runSolver(['--verify', '--json']);
    expect(r.status).toBe(0);
    const rep = JSON.parse(r.stdout) as SolverReport;
    expect(rep.verify).toBe(true);
    expect(rep.allMatch).toBe(true);
    expect(rep.algorithm).toContain('BFS');
    expect(rep.levels).toHaveLength(12);
    for (const row of rep.levels) {
      const lv = LEVELS.find((l) => l.id === row.id);
      expect(lv, row.id).toBeTruthy();
      expect(row.status).toBe('MATCH');
      expect(row.optimal_steps).toBe(lv!.optimal_steps);
      expect(row.optimal_steps).toBe(lv!.solution!.length);
      expect(row.pushes).toBe(lv!.optimal_pushes);
      expect(row.solution.join('')).toBe((lv!.solution as string[]).join(''));
      expect(row.explored).toBeGreaterThan(0);
      expect(row.ms).toBeGreaterThanOrEqual(0);
    }
    // 最难的 L09 在合理状态数内完成（BFS 可行性的证据）
    const l09 = rep.levels.find((l) => l.id === 'L09')!;
    expect(l09.explored).toBeGreaterThan(100_000);
    expect(l09.explored).toBeLessThan(1_000_000);
  });

  it('关闭死锁剪枝（--no-prune）时代表关卡的最优步数不变 → 剪枝不改变最优性', () => {
    const r = runSolver(['--verify', '--json', '--no-prune', '--level', 'L01', '--level', 'L04', '--level', 'L08', '--level', 'L10']);
    expect(r.status).toBe(0);
    const rep = JSON.parse(r.stdout) as SolverReport & { prune: boolean };
    expect(rep.prune).toBe(false);
    expect(rep.levels.map((l) => l.id)).toEqual(['L01', 'L04', 'L08', 'L10']);
    for (const row of rep.levels) {
      const lv = LEVELS.find((l) => l.id === row.id)!;
      expect(row.status).toBe('MATCH');
      expect(row.optimal_steps).toBe(lv.optimal_steps);
    }
  });

  it('未知关卡 id 退出码 2 并给出错误信息', () => {
    const r = runSolver(['--verify', '--level', 'L99']);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('L99');
  });

  it('默认输出（不带 --verify）只列出每关最优步数与解，不修改任何文件', () => {
    const before = readFileSync(levelsPath, 'utf8');
    const r = runSolver(['--level', 'L01']);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/L01\s+classic\s+5 步/);
    expect(r.stdout).toContain('DRURD');
    expect(readFileSync(levelsPath, 'utf8')).toBe(before);
  });
});
