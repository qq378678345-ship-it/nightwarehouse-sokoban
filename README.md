# 夜仓 Sokoban Expert · 推箱子专家

> 一道「网页游戏 · 推箱子 · 专家」级 Visual Coding 题目的完整交付：**原创 12 关（经典 / 冰面 / 传送带 / 综合四个家族）→ 纯函数规则内核 → Canvas2D 手写渲染（20 枚原创 32×32 SVG 图块）→ 独立求解器逐关证明「有解 + 最短步数 + 解序列可回放」**；在经典推箱子之上叠加冰面滑行、单向传送带、撤销 / 重做快照栈、角落与 2×2 冻结死锁提示（只提示、不锁死），并带本地进度、触屏滑动、键盘可达与 WCAG AA 对比度。
>
> 运行时零第三方依赖（Vite 6 + TypeScript 5.6 + Canvas2D，无任何游戏 / 绘图库）｜Apache-2.0（代码）+ CC BY 4.0（文档、图块、关卡、rubric）｜全部关卡、图块、文案均为原创，不含任何现成题库关卡或第三方素材。

![第 7 关角落死锁提示（死锁红角标 + ! 徽标 + 横幅）](reference/evidence/screens/deadlock-L07.png)

- 仓库地址：<https://github.com/qq378678345-ship-it/nightwarehouse-sokoban>
- 在线演示：无托管地址，本地 `cd reference && npm ci && npm run build && npm run preview` 后打开 <http://127.0.0.1:4176/>（`reference/dist/` 已随仓提交，也可用任意静态服务器直接托管）
- 选题唯一标识：`NightWarehouse-Sokoban-Expert-v1`（见 `reference/index.html` 的 `<meta name="topic-id">`）

## 1. 交付物总览（四件套在一个仓库）

```
brief/            原始需求三轮演进：v1 经典推箱子 → v2 冰面滑行 + 单向传送带 + 求解器验证 → v3 撤销重做 / 死锁提示 / 移动端 / 可访问性（每轮含变更单与验收口径）
inputs/           输入素材：levels.json（12 关，含最优步数 / 推箱数 / 解序列 / 求解统计）、levels.schema.json、rules.md（规则与输入字段完整契约）、
                  design-tokens.json（深色仓库主题 22 色 + 26 组对比度对）、tiles/*.svg（20 枚原创 32×32 图块）、wireframe.svg（1280 桌面线框）
reference/        参考成品：Vite 6 + TypeScript 5.6 + Canvas2D 工程（src/、tests/、e2e/、tools/、scripts/、evidence/、dist/）
rubric/           rubric.md + rubric.yaml：视觉 6 + 功能 10 + 定量 8 = 24 条是 / 否判定，每条附检查命令与证据文件
README.md / SOURCES.md / NOTICE / LICENSE
```

### 参考成品内部结构

```
reference/src/game/
  types.ts       Dir / Family / TileChar / Level / Deadlock / MoveTrace / GameState（含 pushes、lastMove、turn）
  grid.ts        字符表判定：isWall / isGoal / isIce / conveyorDir / isConveyor / stepIndex …
  rules.ts       纯函数内核：createInitialState（严格校验地图）、applyAction(state, dir) → state（同一引用表示无效输入）、replay、stateKey、compact
  deadlock.ts    cornerDeadlocks（只认墙）、freezeDeadlocks（2×2 全为墙或箱且含未入位箱）、detectDeadlocks、deadlockBoxSet
  history.ts     History<T> 快照栈：push / undo / redo / reset / snapshot / canUndo / canRedo / undoDepth / redoDepth
  tiles.ts       20 枚原创 SVG 的单一事实来源（TILE_SVGS）、backgroundTileName、entityTileName、svgDataUri
  layout.ts      TILE_PX=32、computeBoardLayout（只取 1x/2x/3x 整数倍）、pickCell、cellOrigin
  render.ts      loadTileImages（data URI 本地栅格化）、drawBoard（关闭平滑；死锁红角标 + ! 徽标脉冲；最近一步轨迹）、describeState
  input.ts       dirFromKey（方向键 / WASD）、commandFromKey（Z/Y/R 与 Ctrl 组合，Ctrl+R 不拦截）、dirFromSwipe（≥24px 主轴）
  progress.ts    localStorage 封装：PROGRESS_KEY、sanitizeProgress、loadProgress / saveProgress / recordClear / withLastLevel
src/main.ts      编排：pickInitialLevel（#L07 深链 → 上次关卡）、measureLayout / requestDraw / syncPulseLoop、renderAll、buildLevelList、键盘 / dpad / 指针滑动、通关与进度
src/styles.css   深色仓库主题令牌落地、按钮三态、响应式（1040 / 700 断点）、prefers-reduced-motion
index.html       语义结构：skip-link、h1/h2 层级、HUD 5 格、死锁横幅（role=status aria-live）、canvas（tabindex role=application）、通关面板、dpad、历史按钮、关卡列表、本地进度
tools/solver.mjs 独立求解器（仅 Node 标准库，不 import src/）：内联独立模拟器 + BFS + 角落 / 2×2 冻结剪枝；CLI：--verify / --json / --level Lxx / --no-prune
scripts/         export-tiles.ts（图块导出）、size-budget.mjs（体积预算）、startup-probe.mjs（首屏 + 零错误）、fps-probe.mjs（输入延迟 + 持续帧率）
tests/           Vitest 10 个文件 139 条（node 环境）
e2e/             Playwright 11 条（msedge headless，1280×900 + 移动端 390×844）
evidence/        unit.txt / e2e.txt / size.txt / startup.txt / fps.txt / solver-verify.txt / solver-report.json / screens/*.png / SHA256SUMS
```

## 2. 快速开始（Node 22）

```bash
cd reference
npm ci                # 按 package-lock.json 安装（仅开发依赖）
npm run build         # tsc --noEmit && vite build → dist/
npm test              # Vitest：10 文件 139 条
npm run test:e2e      # Playwright：11 条（自动起 vite preview 127.0.0.1:4176）
npm run size          # gzip JS ≤ 60KB、CSS ≤ 16KB
npm run preview       # 另开终端常驻 127.0.0.1:4176；随后：
npm run startup       # 首屏可交互与 console 零错误
npm run fps           # 输入 → 下一帧延迟 + 死锁脉冲期间帧率
npm run solver:verify # 独立求解器 12/12 MATCH（等价于 node tools/solver.mjs --verify）
npm run tiles         # 从 src/game/tiles.ts 重新导出 inputs/tiles/*.svg（幂等）
```

干净环境复现：本机未安装 Docker，未做容器内实测；等价做法是删除 `reference/node_modules` 后重新 `npm ci && npm run build && npm test`（lockfile 锁定 vite 6 / typescript 5.6 / vitest 2.1.9 / playwright 1.49 / esbuild 0.24）。Playwright 使用系统 Edge（`channel: 'msedge'`），无需下载浏览器；Linux 容器内跑 e2e 请改 `channel: 'chromium'` 并 `npx playwright install chromium`。

只看关卡与最优解、不装任何依赖（在仓库根目录执行）：

```bash
node reference/tools/solver.mjs --verify      # 12/12 MATCH，退出码 0
node reference/tools/solver.mjs --json        # 机器可读：每关 optimal_steps / pushes / solution / explored / pruned / ms
node reference/tools/solver.mjs --level L07   # 单关
```

## 3. 这道题目在考什么（场景与题型自检表）

| 维度 | 本交付的做法 |
| --- | --- |
| 题型 | 网页游戏 · 推箱子 · 专家；唯一标识 `topic-id = NightWarehouse-Sokoban-Expert-v1`（`reference/index.html` 的 `<meta>`） |
| 真实复杂度来源 | ① 规则内核是纯函数 `(state, dir) → state`，冰面滑行与传送带嵌入固定回合时序（玩家走 / 推 / 滑 → 传送带结算 → 死锁判定 → 胜负判定），无效输入必须返回同一引用且不计步、不结算传送带；② 「关卡真的有解且最短」由不共享引擎代码的独立求解器逐关证明（BFS 按步数分层，L09 扩展 216,004 状态）；③ 死锁检测要做成实时提示又要零误报、且不得阻断操作；④ 撤销 / 重做要跨越滑行与传送带位移完整快照，界面用画布像素级回环验证 |
| 关卡 | 12 关全部原创：经典 3（L01–L03）/ 冰面 4（L04–L07）/ 传送带 3（L08–L10）/ 综合 2（L11–L12），6×6–10×10，最优 5–54 步 |
| 美术 | 20 枚 32×32 手写 SVG 图块（内联于 `tiles.ts`，同一来源导出到 `inputs/tiles/*.svg`），`imageSmoothingEnabled=false` + 整数倍缩放保持清晰 |
| 省什么 | 不做后端、排行榜、账号、关卡编辑器；不引入任何 UI 框架、游戏引擎或图标库 |
| 为什么难 | 「规则、谜题、界面」三层必须同时自洽：同一份 `levels.json` 既要被引擎回放通关，又要被独立求解器证明最短，还要在真实界面里用真实键盘事件逐关打通（e2e 10 用 `page.keyboard.press` 跑完全部 12 关），任何一处偏差都会被断言抓到 |

## 4. 需求 ↔ 实现 ↔ 断言 对照表

### 4.1 v1 经典推箱子

| 需求 | 实现（文件 / 函数） | 断言 |
| --- | --- | --- |
| REQ-101 方向键 / WASD 移动 | `input.ts dirFromKey`（方向键 + WASD 大小写）；`main.ts bindInput()` 的 window keydown | unit `input.test.ts › 方向键映射…`、`WASD 大小写都可用`；e2e 02、10 |
| REQ-102 触屏滑动 + 屏幕方向键 | `input.ts dirFromSwipe(dx,dy,24)`；`main.ts` canvas pointerdown/up 与 `dpad-U/L/D/R` 按钮 | unit `input.test.ts › 四向识别 / 小于阈值 / 斜向滑动`；e2e 07（<24px 点击不移动、四向滑动）、e2e 11（390×844 `tap()` 生效） |
| REQ-103 推箱规则 | `rules.ts applyAction`（走 / 推；墙、边界、箱挡均返回原状态）；`createInitialState` 严格校验 | unit `rules.test.ts › 向前推箱 / 只能推不能拉 / 可以从箱子右侧 / 不能穿墙 / 箱子被墙挡住 / 每步生成新对象` |
| REQ-104 计步与计数 | `applyAction` 仅有效操作 steps+1、推箱 pushes+1；`GameState.lastMove`、`turn` | unit `rules.test.ts › 向前推箱`、`不能穿墙…不计步`；e2e 02（步数 5、推箱 2） |
| REQ-105 重开本关 | `main.ts resetLevel()`：`game.reset(initial)`，步数 / 推箱 / 位置归零 | unit `history.test.ts › reset 清空双栈`；e2e 03（重开后步数归零再通关）、e2e 11（移动端重开归零） |
| REQ-106 关卡集 | `inputs/levels.json` 12 关 + `inputs/levels.schema.json` | unit `levels.test.ts`（11 条：家族 3/4/3/2、6×6–10×10、外圈全墙、唯一 `@`、`B=G=boxCount`、字段齐全） |
| REQ-107 胜负与提示 | `rules.ts` 胜负判定（全部箱子在 `G` 上）；`main.ts renderAll()` 通关面板 + 星级（★★★ 最优 / ★★ 多 ≤50% / ★ 已通关） | unit `rules.test.ts › 箱子进目标格即通关；通关后所有输入被忽略并返回同一引用`；e2e 02（标题、星级、本地最佳、下一关） |
| REQ-108 原创美术 | `tiles.ts` 20 枚原创 SVG；`render.ts drawBoard` | unit `tiles.test.ts`（10 条）；e2e 01/08（画布非空白、位图 = CSS 尺寸） |

### 4.2 v2 冰面滑行与单向传送带

| 需求 | 实现 | 断言 |
| --- | --- | --- |
| REQ-201 冰面滑行 | `rules.ts applyAction` 滑行阶段：进入 `~` 后沿方向持续前进，直到下一格越界 / 墙 / 被占；途中经地板、目标、冰面、传送带不停 | unit `rules.test.ts` 冰面 7 条（含停点 4 例：目标格紧邻墙 / 被另一箱挡住 / 尽头是地板仍滑过冰面 / 玩家滑行被箱挡住）；e2e 03（L04 单次推箱滑行多格直达目标） |
| REQ-202 滑行不改变计数 | 整段滑行是「该回合」的一部分，只记 1 步、1 推 | unit `rules.test.ts › 例 1…`（steps +1、pushes +1）；e2e 03 |
| REQ-203 单向传送带 | `rules.ts` 传送带结算：玩家所在格为 `^ v < >` 时沿箭头移一格，被墙 / 边界 / 箱挡则不动；每回合一次、不连锁、只作用于玩家、送到冰面不二次滑行 | unit `rules.test.ts` 传送带 8 条；e2e 06（L08 真实界面 15 步通关） |
| REQ-204 回合时序 | `applyAction` 固定四阶段：玩家回合 → 传送带结算 → 死锁判定 → 胜负判定 | unit `rules.test.ts › 站在传送带旁推箱…是传送带时才结算`、`玩家被带到冰面上不再触发二次滑行`、`无效操作不结算传送带` |
| REQ-205 无效操作不消耗回合 | 输入校验失败直接 `return state`（同一引用） | unit `rules.test.ts › 不能穿墙…返回同一引用且不计步`、`通关后所有输入被忽略`；`history.test.ts › push 相同引用被忽略` |
| REQ-206 关卡家族 | `levels.json` family 字段：经典 3 / 冰面 4 / 传送带 3 / 综合 2 | unit `levels.test.ts › 家族构成`、`机制分布`、`四向传送带至少出现两种方向` |
| REQ-207 独立求解器 | `tools/solver.mjs`（内联独立模拟器，不 import `src/`）；BFS + 角落 / 2×2 冻结剪枝 | unit `solver.test.ts`（6 条，含 `--verify` 12/12 MATCH、`--json` 解序列逐字符一致、`--no-prune` 对照、`--level` 未知退出码 2）；`evidence/solver-verify.txt` |

### 4.3 v3 撤销重做、死锁提示与可访问性

| 需求 | 实现 | 断言 |
| --- | --- | --- |
| REQ-301 撤销 / 重做 | `history.ts History<T>`（past / present / future，push 同引用忽略、清空 future）；`main.ts undo/redo/resetLevel` | unit `history.test.ts` 9 条（5 步撤销回初始逐字段相等、重做复原、新分支清空重做栈、跨机制快照）；e2e 04（5 步撤销 5 次画布 `toDataURL()` 与初始逐像素相等、重做 5 次复原） |
| REQ-302 角落死锁 | `deadlock.ts cornerDeadlocks`：箱不在 `G` 且上下被墙/越界且左右被墙/越界（只认墙） | unit `deadlock.test.ts` 正例 5（含内凹角）/ 反例 4（目标格上、贴单墙、靠另一箱、单侧墙）；e2e 05 |
| REQ-303 2×2 冻结 | `deadlock.ts freezeDeadlocks`：2×2 全为墙或箱且含未入位箱；块内仅 1 箱且已命中角落时不重复报 | unit `deadlock.test.ts` 正例 4 / 反例 4 + 汇总 2（去重升序、无箱返回空、纯墙不报） |
| REQ-304 提示不锁死操作 | `applyAction` 只把死锁写入状态、不拦截输入；`main.ts` 仅渲染横幅与 HUD 计数 | e2e 05：L07 按 ← 出现「角落死锁 ×1」→ 按 → 步数 1→2 → 撤销两次提示消失 → 22 步解序列通关且全程零死锁；unit `rules.test.ts › 死锁…` 2 条 |
| REQ-305 按钮三态 + 快捷键 | `styles.css .btn`（hover / focus-visible / disabled，撤销 / 重做 / 重开 / 方向键共用）、`input.ts commandFromKey`（Z / Y / R、Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z，Ctrl+R 与 Alt 组合不拦截）；`main.ts renderAll()` 同步 disabled（0 步时三键均禁用，走一步后重开可用，再撤销后重做可用） | e2e 04（`btn-undo` 禁用态计算样式 `opacity:0.42`、`cursor:not-allowed`；启用中的 `dpad-R` hover 后 `backgroundImage` 变化且 `cursor:pointer`；走 5 步后 Tab 聚焦已启用的 `btn-undo`，`outline: 3px solid rgb(255, 209, 102)`；Z / Y / R 快捷键）；unit `input.test.ts`、`contrast.test.ts › 焦点环…` |
| REQ-306 移动端手势与方向键 | 同 REQ-102；`styles.css` 700px 断点单列、按钮最小 44px | e2e 07、e2e 11；unit `input.test.ts`、`contrast.test.ts › 布局与交互常量…`（32px、1–3x、关闭平滑、24px、≥44px） |
| REQ-307 键盘可达与语义 | `index.html`：skip-link、h1/h2、`role="group"` HUD、`role="status" aria-live="polite"` 横幅、canvas `tabindex="0" role="application"` + 初始 `aria-label`、`#sr-summary` aria-live、原生 `<button>`；`main.ts renderAll()` 每次状态变化写入画布 `aria-label`（`describeState`）与 12 个关卡按钮 `aria-label` | e2e 04（Tab 聚焦出现 3px 焦点外框）、e2e 11（移动端按钮可点按）；`index.html` 与 `main.ts` 源码（`skip-link` / `role="application"` / `aria-live` / `setAttribute('aria-label'`） |
| REQ-308 对比度（WCAG AA） | `inputs/design-tokens.json` 22 色 + 26 组对比度对；`styles.css` 全部引用令牌；死锁 `!` 图形 + 文案双编码 | unit `contrast.test.ts` 9 条（26 组达标、最低 5.02:1、正文类 ≥ 6.5:1、死锁双编码、色值不漂移、规则存在）；e2e 05 截图 `deadlock-L07.png` |
| REQ-309 零外链 / 零运行时依赖 | `package.json` 仅 devDependencies；`index.html` 内联 favicon；图块走 `svgDataUri` data URI | `evidence/size.txt`（JS gzip 11,029 B ≤ 61,440 B）；e2e 08（无 http(s) 请求、零 console error / pageerror）；unit `tiles.test.ts › svgDataUri…` |
| REQ-310 性能 | `main.ts requestDraw / syncPulseLoop`（rAF，`prefers-reduced-motion` 停用脉冲）；`scripts/startup-probe.mjs`、`scripts/fps-probe.mjs` | `evidence/startup.txt`（中位 262ms < 1500ms，零错误）；`evidence/fps.txt`（240 次真实 keydown p95 9.50ms ≤ 33ms；死锁脉冲 180 帧 avgFps 118.7 ≥ 55） |
| REQ-311 本地进度 | `progress.ts`：`PROGRESS_KEY = nightwarehouse:sokoban:v1`、`sanitizeProgress`、`recordClear`（只保留更优，同成绩返回原对象）、`withLastLevel`；`main.ts clearProgress()` | unit `progress.test.ts` 10 条；e2e 09（通关刷新后保留最佳与上次关卡、清除记录回到 0/12） |
| REQ-312 可复现验证链 | `tools/solver.mjs --verify`、`npm test / test:e2e / size / startup / fps`、`evidence/SHA256SUMS`（41 个文件） | 全部日志在 `reference/evidence/`；`sha256sum -c evidence/SHA256SUMS` 41/41 OK |

### 4.4 标书验收口径落点

| 标书口径 | 落点 | 证据 |
| --- | --- | --- |
| 视觉：图块边缘清晰、无拉伸模糊（32px 整数倍缩放） | V-03；`layout.test.ts`；e2e 01 / 08 / 11 | `unit.txt`、`e2e.txt`、`level01-initial.png`、`mobile-390-L01.png` |
| 视觉：目标格、箱在目标上、玩家朝向三态可区分 | V-02；`tiles.test.ts` | `unit.txt`、`level01-initial.png`、`win-L07.png` |
| 视觉：撤销 / 重做按钮 hover / focus / disabled 三态 | V-04；e2e 04（三键共用 `.btn`：禁用态 opacity .42 / not-allowed、hover 变色、Tab 聚焦 3px 琥珀外框） | `e2e.txt`、`level01-initial.png` |
| 功能：冰面上推箱，箱滑到撞墙才停，滑行期间输入不改变方向 | F-02；`rules.test.ts` 冰面 7 条；e2e 03（滑行是单次输入的原子结果，中途无输入口） | `unit.txt`、`e2e.txt` |
| 功能：传送带结算后玩家位置与规则手算一致 | F-03；`rules.test.ts` 传送带 8 条 | `unit.txt`、`e2e.txt` |
| 功能：连续 5 步后撤销 5 次回到初始状态、再重做 5 次复原 | F-06；`history.test.ts`；e2e 04 | `unit.txt`、`e2e.txt` |
| 功能：第 7 关角落死锁触发提示且不锁死操作 | F-05；e2e 05 | `e2e.txt`、`deadlock-L07.png`、`win-L07.png` |
| 功能：方向键可完成全关 | F-08；e2e 10 逐关 `page.keyboard.press`；e2e 02 | `e2e.txt`、`all-clear-L12.png`（移动键为方向键 / WASD；Enter 不绑定移动——推箱子的四向移动没有 Enter 语义，投标文案中的「Enter/方向键」以方向键口径交付） |
| 定量：solver.mjs 输出与 levels.json 的 optimal_steps 完全一致 | Q-01 / Q-02 / Q-03；`solver.test.ts` | `solver-verify.txt`、`solver-report.json` |
| 定量：首关可解且 ≤ 11 步 | Q-03；L01 最优 5 步；`levels.test.ts › 难度阶梯` | `unit.txt`、`solver-verify.txt` |
| 定量：JS gzip ≤ 60KB | Q-04；实测 11,029 B | `size.txt` |
| 定量：input-to-next-frame p95 ≤ 33ms | Q-06；实测 9.50ms | `fps.txt` |
| 定量：无 console error、无外网请求 | Q-05 / Q-07；e2e 08、startup、fps 全程监听 console / pageerror / request | `e2e.txt`、`startup.txt`、`fps.txt` |
| 干净环境 `npm ci && npm run build && npm test` 全绿 | `unit.txt`（10 文件 139 / 139 通过）；本机 Node v22.23.4 / npm 10.9.9 | `unit.txt` |
| dist 产物 SHA-256 | `evidence/SHA256SUMS` 含 `dist/index.html`、`dist/assets/*.js`、`dist/assets/*.css` | `SHA256SUMS` |

> 注：投标文案提到大关可用「IDA* + 曼哈顿剪枝」；最终实现为 **BFS 按有效步数逐层扩展 + 角落 / 2×2 冻结剪枝**，L09（全场最难）仅扩展 216,004 状态、耗时约 0.8s，无需引入 IDA* 即已证明最短；`--no-prune` 对照证明剪枝不改变最优性。

## 5. 规格速查

- **字符表**：`#` 墙 · `.` 地板 · `G` 目标 · `~` 冰面 · `^ v < >` 传送带 · `@` 玩家起点 · `B` 箱子起点。详见 `inputs/rules.md`。
- **回合时序**：输入校验（无效 → 原引用返回）→ 玩家走 / 推 → 冰面滑行（玩家进入冰面滑；推箱后箱子进入冰面则以落位后的箱子为障碍滑）→ 传送带结算（仅玩家、一格、不连锁、不二次滑行）→ 死锁判定 → 胜负判定。
- **死锁**：角落 = 箱不在 `G` 且上下被墙/边界且左右被墙/边界；2×2 冻结 = 2×2 全为墙或箱且含未入位箱（块内仅 1 箱且已命中角落时不重复报）。只提示、不阻断。
- **撤销 / 重做**：快照式 `History<GameState>`（不可变状态可直接共享引用）；同引用 push 忽略；新分支清空 future；重开清空双栈。
- **输入**：方向键 / WASD；Z 撤销、Y 重做、R 重开（Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z 等效；Ctrl+R 与 Alt 组合不拦截）；滑屏阈值 24px，斜向取主轴、相等取水平。
- **布局**：32px 图块，整数倍 1x / 2x / 3x（封顶 3x，不缩到 1x 以下）；位图尺寸 = CSS 尺寸；平滑关闭。
- **进度**：`localStorage['nightwarehouse:sokoban:v1'] = {version:1, cleared:{Lxx:{bestSteps,bestPushes}}, lastLevelId}`。
- **深链**：地址栏 `#L07` 直接定位；否则回到上次关卡，首次为 L01。

### 12 关一览（数值与 `inputs/levels.json`、`evidence/solver-verify.txt` 一致）

| 关 | 名称 | 家族 | 尺寸 | 箱 | 最优步 | 推箱 | 求解扩展 | 剪枝 | 解序列 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| L01 | 初夜入库 | 经典 | 6×6 | 1 | 5 | 2 | 24 | 0 | `DRURD` |
| L02 | 双箱并排 | 经典 | 7×7 | 2 | 9 | 4 | 539 | 18 | `LUUDDRRUU` |
| L03 | 迷宫货架 | 经典 | 8×8 | 3 | 13 | 6 | 6,769 | 208 | `DRRULUUDDLLUU` |
| L04 | 第一条冰道 | 冰面 | 7×7 | 2 | 5 | 2 | 34 | 1 | `RDLDR` |
| L05 | 冷库滑降 | 冰面 | 8×8 | 2 | 14 | 2 | 98 | 6 | `RRRDLULLURDLDR` |
| L06 | 三向冰槽 | 冰面 | 9×9 | 3 | 13 | 3 | 1,932 | 17 | `DRURRRRDDLDDL` |
| L07 | 角落陷阱 | 冰面 | 8×8 | 2 | 22 | 9 | 3,262 | 65 | `DDLDLDRRRDRULULUUURRRR` |
| L08 | 传送带初试 | 传送带 | 8×8 | 2 | 15 | 6 | 1,381 | 50 | `DDLDRRRDLLLDRRR` |
| L09 | 逆流电梯 | 传送带 | 9×9 | 3 | 54 | 25 | 216,004 | 6,180 | `RRRDRRDDDDRDLLUULLLLUURRRRURDDDDRDLLLLULDULURRRRURDDDD` |
| L10 | 单向闸口 | 传送带 | 8×8 | 2 | 17 | 9 | 1,607 | 25 | `RRRDLLULDDDDRRURD` |
| L11 | 冰道与闸门 | 综合 | 9×9 | 2 | 10 | 4 | 268 | 3 | `RRDLLDDRRR` |
| L12 | 深夜总仓 | 综合 | 10×10 | 3 | 15 | 3 | 2,043 | 38 | `DRRDLLDDDRUURRD` |

笔误防线：L07 的 `map[1]` 为 `#.B@..G#`，左上角 `(1,1)` 是普通地板而不是目标——开局按 ← 把箱子推入 `(1,1)` 即触发角落死锁提示；`levels.test.ts › L07 是死锁教学关` 锁定这一设计。L09 的解序列长度为 54，可在 `evidence/solver-report.json` 的 `solution` 数组逐项核对。

## 6. 实测结果（本机 Windows 11 · Node v22.23.4 · Edge headless；均为本次提交 `evidence/` 内最终采集值）

| 项目 | 结果 | 证据 |
| --- | --- | --- |
| 单元测试 | 10 文件 **139 / 139** 通过（progress 10、deadlock 20、contrast 9、input 10、history 9、layout 9、levels 11、rules 45、tiles 10、solver 6；约 6.0s） | `reference/evidence/unit.txt` |
| 端到端 | **11 / 11** 通过（16.8s；msedge headless） | `reference/evidence/e2e.txt` |
| 独立求解器 | `--verify` 退出码 0：**12 / 12 MATCH**，总耗时 **911ms**（L09 扩展 216,004 状态 / 784ms）；`--json` 总耗时 993ms | `reference/evidence/solver-verify.txt`、`solver-report.json` |
| gzip 体积 | JS **11,029 B**（29,219 raw，预算 61,440 B）· CSS **3,425 B**（11,370 raw，预算 16,384 B）· HTML 3,073 B（8,907 raw） | `reference/evidence/size.txt` |
| 首屏可交互 | 3 次冷载 677 / **262** / 247 ms，中位 **262 ms**（阈值 1,500 ms），pageReadyAt 267.3ms；console error 0 / pageerror 0 / 失败请求 0 | `reference/evidence/startup.txt` |
| 输入延迟 | 240 次真实 keydown 交替上下：min 7.80 / p50 9.00 / **p95 9.50** / max 79.90 ms（阈值 p95 ≤ 33 ms）；步数 250/250，推箱 0 | `reference/evidence/fps.txt` |
| 持续帧率 | L07 死锁脉冲期间 180 帧：mean 8.42ms、p50 8.30、p95 8.60、max 25.00、**avgFps 118.7**（下限 55）；console / page error 0 | `reference/evidence/fps.txt` |
| 对比度 | 令牌 26 组全部达标，最低 **5.02:1**（白字对绿色入位徽标），正文类最低 **6.56:1** | `reference/evidence/unit.txt` |
| 截图证据 | `level01-initial` / `deadlock-L07` / `win-L07` / `win-L08` / `all-clear-L12` / `mobile-390-L01`（桌面 1280×900 fullPage，移动端 390×844） | `reference/evidence/screens/` |
| 产物哈希 | 输入 25 个（含 20 枚图块、线框、规则、令牌、关卡、schema）+ dist 3 个 + 日志 7 个 + 截图 6 个 = **41** 个文件 SHA-256；在仓库根目录执行 `sha256sum -c reference/evidence/SHA256SUMS` 得 41/41 OK（路径相对仓库根目录） | `reference/evidence/SHA256SUMS` |

## 7. 验收自检（24 条）

| 类别 | 条数 | 条目 | 结果 |
| --- | --- | --- | --- |
| 视觉 | 6 | V-01 20 枚原创图块 · V-02 目标 / 箱在目标上 / 玩家朝向可区分 · V-03 32px 整数倍无拉伸 · V-04 撤销/重做/重开按钮三态（初始禁用 / hover / focus-visible） · V-05 死锁 `!` 图形 + 色彩双编码 · V-06 26 组对比度与响应式 | 全部「是」 |
| 功能 | 10 | F-01 经典推箱规则 · F-02 冰面滑行 · F-03 传送带手算一致 · F-04 死锁判定零误报 · F-05 死锁只提示不锁死 · F-06 撤销重做 5 步回环 · F-07 键盘 / 滑动 / 点按全覆盖 · F-08 12 关键盘全通 · F-09 本地进度 · F-10 键盘可达与语义 | 全部「是」 |
| 定量 | 8 | Q-01 求解器 12/12 MATCH · Q-02 剪枝不改变最优性 · Q-03 首关 ≤11 步与难度阶梯 · Q-04 JS gzip 11.0KB ≤60KB · Q-05 首屏 262ms · Q-06 p95 9.50ms / 118.7fps · Q-07 e2e 11 条零外网零错误 · Q-08 139 单测与 SHA256SUMS | 全部「是」 |

逐条判定标准与检查命令见 `rubric/rubric.md` 与 `rubric/rubric.yaml`。

## 8. 来源、授权与边界

- 全部代码、关卡、图块、线框、文案、令牌与 rubric 为本交付原创；第三方仅出现在构建期工具链（Vite / TypeScript / Vitest / Playwright / esbuild），运行时零依赖。详见 `SOURCES.md`。
- 许可：代码 Apache-2.0；文档、图块、关卡、线框与 rubric CC BY 4.0。作者明确授予 AI 模型训练、评测、改写与再分发权（保留署名与本声明即可）。见 `NOTICE`、`LICENSE`。
- 已知边界：纯前端离线单机游戏，不含后端、账号、云存档、排行榜、关卡编辑器；不追求商业游戏级美术与音效（无音频资源）；求解器为单线程 BFS，最坏情况随箱子数指数增长（当前 12 关最大 10×10 / 3 箱，最慢 L09 约 0.8s）。
- 可扩展方向（不在本次范围）：更多关卡包与每日挑战、关卡编辑器与分享码、音效与手柄支持、把求解器迁移到 Web Worker 做任意局面可解性提示。
