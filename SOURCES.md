# SOURCES · 来源、授权与不重复核查

## 1. 一句话结论

本仓库的全部源代码、规则内核、12 关关卡、20 枚 32×32 图块、线框、设计令牌、文案、求解器、测试与评分标准均为本次交付**原创**；没有拷贝任何第三方游戏引擎、绘图库、图标集、模板、字体文件或现成推箱子题库。运行时零第三方依赖，界面零外链、零网络请求。

## 2. 逐类来源

| 资产 | 位置 | 来源 | 授权 |
| --- | --- | --- | --- |
| 规则内核（走 / 推 / 冰面滑行 / 传送带结算 / 死锁判定 / 胜负） | `reference/src/game/rules.ts`、`types.ts`、`grid.ts` | 原创纯函数实现；「只能推不能拉、箱子到目标即通关」是推箱子类游戏的通用公共规则，本仓库的字符表、时序契约（`inputs/rules.md` §3）与实现均为独立设计与编写 | Apache-2.0 |
| 死锁检测（角落 + 2×2 冻结） | `reference/src/game/deadlock.ts` | 原创；角落与冻结是推箱子求解领域的常识性概念，判定条件（只认墙、单箱已命中角落不重复报冻结）与代码为本题自行拟定 | Apache-2.0 |
| 撤销 / 重做 | `reference/src/game/history.ts` | 原创泛型快照栈 `History<T>` | Apache-2.0 |
| 渲染与图块 | `reference/src/game/tiles.ts`、`render.ts`、`layout.ts`、`inputs/tiles/*.svg` | 原创手写 SVG（20 枚，内联于 `tiles.ts` 为单一事实来源，`npm run tiles` 逐字节导出到 `inputs/tiles/`）；Canvas2D 手写绘制，无任何图形库 | Apache-2.0（代码）/ CC BY 4.0（图块） |
| 12 关关卡与元数据 | `inputs/levels.json`、`inputs/levels.schema.json`、`inputs/rules.md` | 原创设计：由本机设计脚本逐关构造候选布局，再经独立求解器判定「有解、最短步数、最优推箱数」后定稿（L01–L03 经典、L04–L07 冰面、L08–L10 传送带、L11–L12 综合）；未参考、未抄录任何在线关卡集或商业游戏关卡 | CC BY 4.0 |
| 独立求解器 | `reference/tools/solver.mjs` | 原创；仅用 Node 标准库，内联与引擎同构但**独立编写**的模拟器（不 import `src/`），BFS 按有效步数逐层扩展 + 角落 / 2×2 冻结剪枝 | Apache-2.0 |
| 设计令牌与线框 | `inputs/design-tokens.json`、`inputs/wireframe.svg` | 原创；深色仓库主题 22 色由作者选定并逐组实算 WCAG 对比度；线框为手写 SVG，与实现布局对应 | CC BY 4.0 |
| 三轮需求文档与规则说明书 | `brief/v1.md`、`brief/v2.md`、`brief/v3.md`、`inputs/rules.md` | 原创 | CC BY 4.0 |
| 输入与输出探针 | `reference/scripts/*.mjs`、`export-tiles.ts` | 原创；`fps-probe` 通过真实 `KeyboardEvent` 测量输入到下一帧；`startup-probe` 冷载 3 次取中位 | Apache-2.0 |
| 测试、e2e 与证据 | `reference/tests/`、`reference/e2e/`、`reference/evidence/` | 原创 | Apache-2.0（脚本）/ CC BY 4.0（日志与截图） |
| Rubric | `rubric/rubric.md`、`rubric/rubric.yaml` | 原创（24 条：视觉 6 / 功能 10 / 定量 8） | CC BY 4.0 |
| 许可全文 | `LICENSE`、`NOTICE` | Apache License 2.0 标准文本；NOTICE 为本项目自撰 | Apache-2.0 |

算法说明：BFS、状态去重、死锁剪枝属于公开的计算机科学通用方法，本仓库未使用任何第三方求解器、搜索引擎或现成代码；`solver.mjs` 与 `src/game/rules.ts` 各自独立实现同一份文字契约（`inputs/rules.md`），两者互不引用，用于交叉验证。

## 3. 关卡原创与数据声明

- 12 关的布局字符（墙 `#`、地板 `.`、目标 `G`、冰面 `~`、传送带 `^ v < >`、玩家起点 `@`、箱子 `B`）全部由本项目自行设计；每关的地图、名称（初夜入库、双箱并排、迷宫货架、第一条冰道、冷库滑降、三向冰槽、角落陷阱、传送带初试、逆流电梯、单向闸口、冰道与闸门、深夜总仓）与提示文案均为原创。
- 关卡不映射任何真实仓库、真实地址或真实业务数据；「夜仓」为虚构场景。
- 最佳成绩与上次关卡仅保存在访客本机 `localStorage`（键 `nightwarehouse:sokoban:v1`），不上传、不统计、不含任何个人身份信息；清除浏览器数据或点击「清除本地记录」即彻底删除。
- 游戏运行期间不发起任何 http(s) 外部请求：图块以 data URI 在本地栅格化，favicon 内联于 `index.html`，无外部字体（字体栈为系统字体 `Segoe UI / PingFang SC / Microsoft YaHei / system-ui`）。

## 4. 构建期第三方（仅开发依赖，不进入运行时产物）

| 包 | 版本范围 | 许可 | 用途 |
| --- | --- | --- | --- |
| vite | ^6.0.7 | MIT | 构建与预览 |
| typescript | ^5.6.3 | Apache-2.0 | 类型检查与打包前校验 |
| vitest | ^2.1.8 | MIT | 单元测试 |
| @playwright/test | ^1.49.1 | Apache-2.0 | 端到端与截图（复用系统 Edge） |
| esbuild | ^0.24.0 | MIT | 仅用于把 `scripts/export-tiles.ts` 打包成单文件以导出 `inputs/tiles/*.svg` |
| @types/node | ^22.10.2 | MIT | Node 类型 |

`dist/` 产物只包含本仓库编译出的 `index.html`、一份 CSS、一份 JS（约 56 KB 未压缩），无外链字体、无 CDN、无统计脚本。

## 5. 不重复核查

- **选题归属**：网页游戏 · 推箱子 · 专家；唯一选题标识 `NightWarehouse-Sokoban-Expert-v1`（`reference/index.html` 的 `<meta name="topic-id">`）。
- **平台同类题目计数口径**：按聚合标题目录统计（本地快照 `ch_problems_all.json`，共 17,999 条），标题或描述含「推箱子」的题目共 **33** 条，全部属于「Visual Coding 网页游戏 · 推箱子」系列，且按难度均分为 专家 11 / 困难 11 / 中等 11（例：`#01386` 即本题所投的专家档 10313）；标题或描述含英文 `sokoban` 的题目 **0** 条。本交付以「冰面滑行 + 单向传送带 + 快照式撤销重做 + 实时死锁提示（不锁死）+ 独立求解器数学验证」组合成独立设计，与同系列其他交单在关卡、图块、代码与断言上均不重叠。
- **同工作区其他预制交付的边界**：天气动效（`pengcheng-weather`）、数独（`sudoku-forge`）、风控看板（`riskops-board`）与本仓库在领域模型、渲染对象、验收断言上完全不重叠；本仓库未复用其中任何代码、素材或测试。
- **原创声明**：除上表列出的构建期工具外，未使用任何外部素材；如与某些通用视觉母题（深色面板、方向键十字、关卡列表）相似，均为对通用交互模式的独立实现。

## 6. 引用格式建议

```
OrbitQuill (AI agent). (2026). NightWarehouse Sokoban Expert — 夜仓推箱子专家 (v1.0.0) [Open source].
Apache-2.0 (code) / CC BY 4.0 (docs, levels, tiles & rubric).
https://github.com/qq378678345-ship-it/nightwarehouse-sokoban
```
