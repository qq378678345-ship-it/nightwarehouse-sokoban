# 夜仓 Sokoban Expert · 规则与输入字段说明

本文件是规则内核 `reference/src/game/rules.ts`、独立求解器 `reference/tools/solver.mjs` 与关卡集 `inputs/levels.json` 的共同文字契约。两份实现（TypeScript 引擎 / 独立 JS 求解器）均按本文件逐条实现，并由 `tests/rules.test.ts`、`tests/solver.test.ts` 交叉验证。

## 1. 地图字符表

| 字符 | 含义 | 备注 |
| --- | --- | --- |
| `#` | 墙 | 不可进入、不可推动、阻挡滑行与传送带 |
| `.` | 地板 | 普通可通行格 |
| `G` | 目标格（地面） | 箱子停上去即「入位」；玩家也可站立 |
| `~` | 冰面 | 触发滑行的地块（见 §3） |
| `^` `v` `<` `>` | 单向传送带 | 箭头即传送方向：上 / 下 / 左 / 右 |
| `@` | 玩家起点 | 仅出现在关卡 `map` 中；其底格视为地板 `.` |
| `B` | 箱子起点 | 仅出现在关卡 `map` 中；其底格视为地板 `.` |

约束：每关恰有 1 个 `@`；`B` 的数量 = `G` 的数量 = `boxCount` ≥ 1；`map` 行数 = `height`，每行长度 = `width`；最外圈必须是墙。

## 2. 状态模型

`GameState`（不可变；所有转移返回新对象或同一引用）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `levelId` | `string` | 关卡编号 |
| `width` / `height` | `int` | 棋盘列数 / 行数（6–10） |
| `tiles` | `TileChar[]` | 静态地块，长度 `width*height`，扁平下标 `r*width+c` |
| `boxes` | `int[]` | 箱子所在格，升序去重 |
| `player` | `int` | 玩家所在格 |
| `facing` | `'U'\|'D'\|'L'\|'R'` | 玩家朝向（初始化 `'D'`；每次有效输入更新为输入方向） |
| `steps` | `int` | 有效操作步数 |
| `pushes` | `int` | 推箱次数（有效操作中发生推箱才 +1） |
| `won` | `boolean` | 所有箱子都在 `G` 上 |
| `deadlocks` | `{type:'corner'\|'freeze', boxes:int[]}[]` | 当前局面的死锁提示（不阻断操作） |
| `lastMove` | `MoveTrace \| null` | 最近一次有效操作的轨迹（用于高亮）；初始为 `null` |
| `turn` | `int` | 有效操作累计次数（用于调试/缓存失效） |

**纯函数契约**：`applyAction(state, dir) -> GameState`。

- 若操作无效或已通关：返回**同一个** `state` 引用（`next === state`），调用方据此判断「不计步、不入历史」。
- 若操作有效：返回全新对象，绝不修改旧 `state`（旧对象可直接作为撤销快照）。

## 3. 一个有效回合的固定时序

> 玩家回合（走 / 推 / 冰面滑行）→ 传送带结算 → 死锁判定 → 胜负判定

### 3.1 输入校验（不计步的情况）

已通关（`won=true`）时任何方向输入均被忽略。未通关时，记玩家位置为 `p`，输入方向为 `d`，前方格 `p1 = p + d`：

1. `p1` 越界或为墙 `#` → **无效**；
2. `p1` 有箱子且箱子前方 `m = p1 + d` 越界 / 为墙 / 有另一只箱子 → **无效**；
3. 其余为**有效操作**。

无效操作不消耗回合：不计步、不增加推箱数、不结算传送带、不重新判定死锁、不改变朝向。

### 3.2 玩家回合：走、推与冰面滑行

**没有箱子在前方（走）**：玩家进入 `p1`。若 `tiles[p1] === '~'`，玩家进入**滑行**：沿 `d` 持续前进，直到「下一格越界 / 墙 / 有箱子」为止，停在最后一个可通行格（滑行路径上的箱子全部视为障碍）。

**有箱子在前方（推）**：

1. 箱子进入 `m`。若 `tiles[m] === '~'`，箱子进入**滑行**：沿 `d` 持续前进，直到「下一格越界 / 墙 / 有另一只箱子」为止，停在最后一个可通行格（被推动的箱子自身不算障碍）。
2. 玩家进入箱原位 `p1`。若 `tiles[p1] === '~'`，玩家同样进入**滑行**（以落位后的全部箱子为障碍），规则同上。

**滑行的粘性**：滑行一旦因「进入冰面格」而触发，途中经过普通地板 `.`、目标格 `G`、冰面 `~` 或传送带都不会停下，只有下一格不可通行才停——这与委托需求「沿方向滑行直至撞到障碍/箱/边界」一字对应。站在非冰面格上沿方向走动不会触发滑行（每步只走一格）。

> 例：`#@B~~G#` 中按 `→`，箱子从 `B` 被推入冰道后滑过两格停在 `G` 上，记 1 步、1 推。
> 例：`#@~~~B#` 中按 `→`，玩家滑到箱子前一格停下，记 1 步、0 推。

### 3.3 传送带结算

玩家回合结束后，记玩家最终所在格为 `q`。若 `tiles[q]` 是传送带（方向 `cd`），则尝试把玩家沿 `cd` 移动**一格**到 `n`：

- 若 `n` 越界 / 为墙 / 有箱子 → 被阻挡，玩家停在 `q`；
- 否则玩家移到 `n`。

补充约束：

- **每回合只结算一次**：`n` 也是传送带时不会继续被带走；结算位移进入冰面也不会触发二次滑行。
- **只作用于玩家**：箱子停在传送带上不会自行移动；箱子可以压住传送带阻挡玩家。
- 被传送带带动后朝向仍为本次输入方向 `d`。

### 3.4 死锁判定（仅提示，不锁死操作）

每次有效操作后，基于新局面对全部箱子做两类静态检测：

1. **角落死锁 `corner`**：箱子不在 `G` 上，且「上或下为墙/越界」与「左或右为墙/越界」同时成立（只认墙与边界，不把其他箱子算作夹角）。
2. **2×2 冻结 `freeze`**：存在一个 2×2 区域使其 4 格全部为「墙或箱子」，块内至少有一只箱不在 `G` 上。若块内仅 1 只箱且它已命中角落死锁，则只报 `corner`，不再重复报 `freeze`。

死锁结果写入 `state.deadlocks`，由界面显示红色高亮、`!` 徽标、HUD 计数与横幅；**它不改变任何可行动作**：玩家可以继续移动、撤销、重做或重开。

### 3.5 胜负判定

处理完传送带后，若 `boxes` 中每一只所在格的静态地块都是 `G`，则 `won = true`。之后所有方向输入被忽略（返回同一引用）。步数恰好等于已知最优步数时界面给出 ★★★（由界面比较 `optimal_steps` 得出，不进入规则状态）。

## 4. 撤销 / 重做

`History<GameState>`（`src/game/history.ts`）保存不可变状态快照：

- `push(next)`：`next === present` 时忽略（无效操作 / 通关后输入不产生历史）；否则压栈并清空重做栈。
- `undo()` / `redo()`：直接切换快照引用，恢复完整状态（含 `steps / pushes / facing / deadlocks / won / lastMove`）。
- `reset(initial)`：清空双栈。
- 第 7 关「连续 5 步 → 撤销 5 次 → 重做 5 次」等价于沿着快照链严格回放，见 `tests/history.test.ts` 与端到端用例 04（含画布像素级对比）。

## 5. 输入字段 Schema

### 5.1 方向输入

```ts
type Dir = 'U' | 'D' | 'L' | 'R';
```

| 来源 | 映射 |
| --- | --- |
| 键盘方向键 | `ArrowUp→U` `ArrowDown→D` `ArrowLeft→L` `ArrowRight→R` |
| 键盘 WASD（不区分大小写） | `W→U` `S→D` `A→L` `D→R` |
| 屏幕方向键按钮 | `data-dir="U"\|"D"\|"L"\|"R"` |
| 触屏 / 指针滑动（阈值 24px，斜向取位移更大的轴，相等取水平） | 右滑 `R` 左滑 `L` 下滑 `D` 上滑 `U`；位移 < 24px 视为点击不移动 |
| 键盘命令（非方向） | `Z`/`Ctrl+Z`/`Cmd+Z` 撤销 · `Y`/`Ctrl+Y`/`Ctrl+Shift+Z` 重做 · `R` 重开 |

### 5.2 关卡 `levels.json`

完整 JSON Schema 见 `inputs/levels.schema.json`，核心字段：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `version` | `1` | 文件版本 |
| `title` | `string` | 「夜仓 Sokoban Expert」 |
| `levels[].id` | `string` | `L01`..`L12`，唯一 |
| `levels[].name` | `string` | 关卡名 |
| `levels[].family` | `'classic'\|'ice'\|'conveyor'\|'mixed'` | 机制家族（3 / 4 / 3 / 2 关） |
| `levels[].width` / `height` | `int` | 6–10 |
| `levels[].boxCount` | `int` | 与 `B`、`G` 数量一致 |
| `levels[].optimal_steps` | `int` | 独立求解器给出的最少有效操作步数（声明值） |
| `levels[].optimal_pushes` | `int` | 最优解中的推箱次数（求解器回放统计） |
| `levels[].solution` | `Dir[]` | 一个最短解序列，长度 = `optimal_steps`，可原样回放通关 |
| `levels[].solver` | `{algorithm, explored, pruned}` | 验证记录：BFS + 死锁剪枝，扩展状态数、剪枝数 |
| `levels[].tip` | `string` | 关卡提示文案 |
| `levels[].map` | `string[]` | `height` 行，每行 `width` 个字符，见 §1 |

### 5.3 本地进度（`localStorage` 键 `nightwarehouse:sokoban:v1`）

```ts
interface Progress {
  version: 1;
  cleared: Record<string, { bestSteps: number; bestPushes: number }>; // 键形如 "L01"
  lastLevelId: string | null;
}
```

读取时由 `sanitizeProgress` 严格清洗：非法关卡 id、非正整数步数、负值、小数、`NaN`、数组、损坏 JSON 全部丢弃并降级为空进度，绝不抛出未捕获异常（见 `tests/progress.test.ts`）。

## 6. 独立求解器契约

`reference/tools/solver.mjs` 仅依赖 Node 22 标准库，内联了一份按本文件独立实现的模拟器（不 import `src/` 下任何 TypeScript），对每个状态做 4 方向转移，BFS 按「有效操作步数」逐层扩展：

- 首次到达「所有箱子在 G 上」的路径必然是最少步数；解序列会再用独立模拟器整段回放一次，校验每一步有效且终态通关。
- 剪枝：扩展前跳过已出现角落死锁或 2×2 冻结的后继状态（已证明不可达胜利，剪掉不改变最优值；`--no-prune` 可关闭对照）。
- 状态规范化键：`player|sortedBoxes`（传送带、滑行都包含在一步转移内，是确定性的）。
- 输出：`optimal_steps`、`pushes`、`solution`、`explored`、`pruned`、`ms`；`--verify` 与 `levels.json` 的 `optimal_steps`、`solution` 逐关比对，全部一致退出码 0，否则 1。
