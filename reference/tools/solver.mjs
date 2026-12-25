#!/usr/bin/env node
// 夜仓 Sokoban Expert —— 独立求解器（仅依赖 Node 22 标准库，不引用 src/ 下任何 TypeScript 代码）
//
// 目的：作为「独立校验器」证明 inputs/levels.json 的每一关都「有解、最短步数正确、解序列可回放」。
// 为避免与被测引擎共用代码而产生「同错同对」，本文件内联了一份按 inputs/rules.md 文字规则独立实现的模拟器。
//
// 用法：
//   node tools/solver.mjs                列出 12 关的最优步数与解序列（不写文件）
//   node tools/solver.mjs --verify       与 levels.json 的 optimal_steps 逐关比对，并回放解序列；不一致则退出码 1
//   node tools/solver.mjs --json         机器可读输出（供证据脚本落盘）
//   node tools/solver.mjs --level L07    只求解指定关卡（可重复）
//   node tools/solver.mjs --no-prune     关闭死锁剪枝（用于对照）
//
// 算法：BFS 按「有效操作步数」逐层扩展（每层即一步），因此首次抵达胜利态的路径必为最少步数；
//       扩展时用角落死锁与 2×2 冻结死锁剪枝（这些状态已证明不可能通关，剪掉不影响最优性）。
// 状态规范化：玩家位置 + 升序箱子位置。传送带结算与冰面滑行都是确定性的，包含在一步转移内。

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DIRS = ['U', 'D', 'L', 'R'];
export const DELTA = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] };
const CONVEYOR = { '^': 'U', v: 'D', '<': 'L', '>': 'R' };

/** 解析关卡文本（与 inputs/levels.json 的字符约定一致；越界返回 -1） */
export function parse(level) {
  const { width: w, height: h, map } = level;
  if (!Number.isInteger(w) || !Number.isInteger(h) || map.length !== h) throw new Error(`${level.id}: 尺寸不符`);
  const tiles = new Array(w * h);
  const boxes = [];
  let player = -1;
  for (let r = 0; r < h; r++) {
    const row = map[r];
    if (row.length !== w) throw new Error(`${level.id}: 第 ${r} 行长度不符`);
    for (let c = 0; c < w; c++) {
      const ch = row[c];
      const i = r * w + c;
      if (ch === '@') {
        if (player !== -1) throw new Error(`${level.id}: 多个玩家起点`);
        player = i;
        tiles[i] = '.';
      } else if (ch === 'B') {
        boxes.push(i);
        tiles[i] = '.';
      } else if ('#.G~^v<>'.includes(ch)) {
        tiles[i] = ch;
      } else throw new Error(`${level.id}: 非法字符 ${ch}`);
    }
  }
  if (player < 0) throw new Error(`${level.id}: 缺少玩家起点`);
  if (boxes.length === 0) throw new Error(`${level.id}: 缺少箱子`);
  boxes.sort((a, b) => a - b);
  return { w, h, tiles, boxes, player };
}

function step(i, d, w, h) {
  const r = Math.floor(i / w) + DELTA[d][0];
  const c = (i % w) + DELTA[d][1];
  if (r < 0 || r >= h || c < 0 || c >= w) return -1;
  return r * w + c;
}

/** 滑行：从刚进入的格 start 沿 d 前进；仅当 start 是冰面时触发，一直滑到「下一格越界/墙/被占据」为止 */
function slide(start, d, w, h, tiles, occupied) {
  if (tiles[start] !== '~') return start;
  let cur = start;
  for (;;) {
    const nxt = step(cur, d, w, h);
    if (nxt < 0 || tiles[nxt] === '#' || occupied.has(nxt)) break;
    cur = nxt;
  }
  return cur;
}

/** 角落死锁：不在目标上且上下被墙/边界夹住、左右被墙/边界夹住 */
function hasCornerDeadlock(boxes, tiles, w, h) {
  for (const b of boxes) {
    if (tiles[b] === 'G') continue;
    const up = step(b, 'U', w, h);
    const down = step(b, 'D', w, h);
    const left = step(b, 'L', w, h);
    const right = step(b, 'R', w, h);
    const v = up < 0 || down < 0 || tiles[up] === '#' || tiles[down] === '#';
    const hh = left < 0 || right < 0 || tiles[left] === '#' || tiles[right] === '#';
    if (v && hh) return true;
  }
  return false;
}

/** 2×2 冻结：2×2 内全是墙或箱，且至少有一个箱不在目标上 */
function hasFreezeDeadlock(boxes, tiles, w, h) {
  const set = new Set(boxes);
  for (const b of boxes) {
    const r = Math.floor(b / w);
    const c = b % w;
    for (const top of [r - 1, r]) {
      for (const left of [c - 1, c]) {
        if (top < 0 || left < 0 || top + 1 >= h || left + 1 >= w) continue;
        const cells = [top * w + left, top * w + left + 1, (top + 1) * w + left, (top + 1) * w + left + 1];
        let solid = true;
        let bad = false;
        let cnt = 0;
        for (const i of cells) {
          if (tiles[i] === '#') continue;
          if (set.has(i)) {
            cnt++;
            if (tiles[i] !== 'G') bad = true;
            continue;
          }
          solid = false;
          break;
        }
        if (solid && cnt > 0 && bad) return true;
      }
    }
  }
  return false;
}

export function isDead(boxes, tiles, w, h) {
  return hasCornerDeadlock(boxes, tiles, w, h) || hasFreezeDeadlock(boxes, tiles, w, h);
}

/**
 * 单步转移（与 reference/src/game/rules.ts::applyAction 的文字规则逐条对应）。
 * @returns {{player:number, boxes:number[], pushed:boolean, conveyor:boolean}|null} null 表示无效操作
 */
export function simulate(map, player, boxes, d) {
  const { w, h, tiles } = map;
  const boxSet = new Set(boxes);
  const p1 = step(player, d, w, h);
  if (p1 < 0 || tiles[p1] === '#') return null;
  let nextBoxes = boxes;
  let pushed = false;
  let p;
  if (boxSet.has(p1)) {
    const m = step(p1, d, w, h);
    if (m < 0 || tiles[m] === '#' || boxSet.has(m)) return null;
    pushed = true;
    const rest = boxes.filter((b) => b !== p1);
    const restSet = new Set(rest);
    const finalBox = slide(m, d, w, h, tiles, restSet);
    nextBoxes = [...rest, finalBox].sort((a, b) => a - b);
    p = slide(p1, d, w, h, tiles, new Set(nextBoxes));
  } else {
    p = slide(p1, d, w, h, tiles, boxSet);
  }
  // 传送带结算（仅玩家，一次性）
  let conveyor = false;
  const cd = CONVEYOR[tiles[p]];
  if (cd) {
    const n = step(p, cd, w, h);
    if (n >= 0 && tiles[n] !== '#' && !nextBoxes.includes(n)) {
      p = n;
      conveyor = true;
    }
  }
  return { player: p, boxes: nextBoxes, pushed, conveyor };
}

const keyOf = (player, boxes) => `${player}|${boxes.join(',')}`;

/**
 * BFS 求最少步数。
 * @returns {{solved:boolean, optimal_steps:number|null, pushes:number|null, solution:string[]|null, explored:number, pruned:number}}
 */
export function solve(level, opts = {}) {
  const { prune = true, maxStates = 4_000_000 } = opts;
  const map = parse(level);
  const { w, h, tiles } = map;
  const startKey = keyOf(map.player, map.boxes);
  // 使用平行数组存节点，避免为每个状态建对象
  const players = [map.player];
  const boxesArr = [map.boxes];
  const parent = [-1];
  const moveOf = [''];
  const depth = [0];
  let explored = 0;
  let pruned = 0;
  const seen = new Set([startKey]);

  // 起点已通关（备课用例）或已死锁
  if (map.boxes.every((b) => tiles[b] === 'G')) {
    return { solved: true, optimal_steps: 0, pushes: 0, solution: [], explored: 0, pruned: 0 };
  }

  for (let head = 0; head < players.length; head++) {
    const pl = players[head];
    const bx = boxesArr[head];
    explored++;
    for (const d of DIRS) {
      const r = simulate(map, pl, bx, d);
      if (!r) continue;
      const key = keyOf(r.player, r.boxes);
      if (seen.has(key)) continue;
      seen.add(key);
      if (prune && !r.boxes.every((b) => tiles[b] === 'G') && isDead(r.boxes, tiles, w, h)) {
        pruned++;
        continue;
      }
      const idx = players.length;
      players.push(r.player);
      boxesArr.push(r.boxes);
      parent.push(head);
      moveOf.push(d);
      depth.push(depth[head] + 1);
      if (r.boxes.every((b) => tiles[b] === 'G')) {
        const solution = [];
        let cur = idx;
        while (parent[cur] !== -1) {
          solution.push(moveOf[cur]);
          cur = parent[cur];
        }
        solution.reverse();
        // 回放统计推箱次数（只用独立模拟器）
        let pp = map.player;
        let bb = map.boxes;
        let pushes = 0;
        for (const mv of solution) {
          const s = simulate(map, pp, bb, mv);
          if (!s) throw new Error(`内部错误：解序列在 ${mv} 处无效`);
          if (s.pushed) pushes++;
          pp = s.player;
          bb = s.boxes;
        }
        const finalOk = bb.every((b) => tiles[b] === 'G');
        if (!finalOk) throw new Error('内部错误：解序列回放未通关');
        return { solved: true, optimal_steps: solution.length, pushes, solution, explored, pruned };
      }
      if (players.length > maxStates) {
        return { solved: false, optimal_steps: null, pushes: null, solution: null, explored, pruned, aborted: true };
      }
    }
  }
  return { solved: false, optimal_steps: null, pushes: null, solution: null, explored, pruned };
}

/** 用独立模拟器回放解序列，返回是否通关与步数 */
export function replaySolution(level, solution) {
  const map = parse(level);
  let p = map.player;
  let b = map.boxes;
  let steps = 0;
  let pushes = 0;
  for (const mv of solution) {
    const r = simulate(map, p, b, mv);
    if (!r) return { ok: false, steps, reason: `无效指令 ${mv}` };
    p = r.player;
    b = r.boxes;
    steps++;
    if (r.pushed) pushes++;
  }
  const won = b.every((x) => map.tiles[x] === 'G');
  return { ok: won, steps, pushes, won, finalPlayer: p, finalBoxes: b };
}

export function loadLevels() {
  const here = dirname(fileURLToPath(import.meta.url));
  return JSON.parse(readFileSync(join(here, '..', '..', 'inputs', 'levels.json'), 'utf8'));
}

function main(argv) {
  const here = dirname(fileURLToPath(import.meta.url));
  const levelsPath = join(here, '..', '..', 'inputs', 'levels.json');
  const data = JSON.parse(readFileSync(levelsPath, 'utf8'));
  const verify = argv.includes('--verify');
  const asJson = argv.includes('--json');
  const prune = !argv.includes('--no-prune');
  const only = [];
  for (let i = 0; i < argv.length; i++) if (argv[i] === '--level' && argv[i + 1]) only.push(argv[i + 1]);
  const levels = only.length ? data.levels.filter((l) => only.includes(l.id)) : data.levels;
  if (only.length && levels.length !== only.length) {
    console.error(`未知关卡：${only.filter((id) => !data.levels.some((l) => l.id === id)).join(',')}`);
    process.exit(2);
  }

  const report = [];
  let allMatch = true;
  const t0 = Date.now();
  for (const level of levels) {
    const t = Date.now();
    const res = solve(level, { prune });
    const ms = Date.now() - t;
    let status = 'SOLVED';
    if (!res.solved) {
      status = 'UNSOLVED';
      allMatch = false;
    } else if (verify) {
      const declared = level.optimal_steps;
      const replay = replaySolution(level, res.solution);
      const stepsOk = declared === res.optimal_steps;
      const replayOk = replay.ok && replay.steps === res.optimal_steps;
      const declaredSolOk = !Array.isArray(level.solution) || level.solution.join('') === res.solution.join('');
      if (!(stepsOk && replayOk)) {
        status = 'MISMATCH';
        allMatch = false;
      } else if (!declaredSolOk) {
        status = 'SOLUTION-DIFF';
        allMatch = false;
      } else {
        status = 'MATCH';
      }
      report.push({
        id: level.id,
        name: level.name,
        family: level.family,
        declared,
        optimal_steps: res.optimal_steps,
        pushes: res.pushes,
        solution: res.solution,
        explored: res.explored,
        pruned: res.pruned,
        ms,
        status,
      });
      if (!asJson) {
        console.log(
          `${level.id} ${level.family.padEnd(8)} ${String(res.optimal_steps).padStart(2)} 步 (推箱 ${res.pushes}) | 声明 ${String(declared).padStart(2)} | 扩展 ${String(res.explored).padStart(6)} 剪枝 ${String(res.pruned).padStart(5)} | ${String(ms).padStart(4)}ms | ${status} | ${res.solution.join('')}`,
        );
      }
    } else {
      report.push({
        id: level.id,
        name: level.name,
        family: level.family,
        optimal_steps: res.optimal_steps,
        pushes: res.pushes,
        solution: res.solution,
        explored: res.explored,
        pruned: res.pruned,
        ms,
        status,
      });
      if (!asJson) {
        console.log(
          `${level.id} ${level.family.padEnd(8)} ${String(res.optimal_steps).padStart(2)} 步 (推箱 ${res.pushes}) | 扩展 ${String(res.explored).padStart(6)} 剪枝 ${String(res.pruned).padStart(5)} | ${String(ms).padStart(4)}ms | ${res.solution.join('')}`,
        );
      }
    }
  }
  const totalMs = Date.now() - t0;
  if (asJson) {
    console.log(JSON.stringify({ generatedBy: 'tools/solver.mjs', algorithm: 'BFS+deadlock-prune', prune, verify, allMatch, totalMs, levels: report }, null, 2));
    process.exit(verify && !allMatch ? 1 : 0);
  }
  if (verify) {
    const okCount = report.filter((r) => r.status === 'MATCH').length;
    console.log(`\n验证结果：${okCount}/${levels.length} 关 MATCH（声明 optimal_steps ↔ 求解器最优 ↔ 解序列回放一致），总耗时 ${totalMs}ms`);
    console.log(allMatch ? 'PASS 全部关卡有解、最短步数正确、解序列可回放' : 'FAIL 存在不一致');
    process.exit(allMatch ? 0 : 1);
  }
  console.log(`\n总耗时 ${totalMs}ms（提示：加 --verify 与 levels.json 的 optimal_steps 比对）`);
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) main(process.argv.slice(2));
