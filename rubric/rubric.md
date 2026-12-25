# 夜仓 Sokoban Expert · 验收 Rubric（24 条是 / 否判定）

> 判定基准：本仓库提交时的 `reference/` 构建产物与 `reference/evidence/` 日志（`SHA256SUMS` 固化）。
> 全部检查均可本地复现：`cd reference && npm ci && npm run build && npm test && npm run test:e2e && npm run size`；`npm run preview` 另开终端常驻后 `npm run startup && npm run fps`；求解器 `node tools/solver.mjs --verify`。
> 结构化版本见 `rubric.yaml`（同 24 条，字段 `id / category / criterion / expected / check / evidence`）。共 24 条：视觉 6、功能 10、定量 8，全部预期为「是」。

## 视觉（6 条）

| 编号 | 判定项（是 / 否） | 预期 | 检查方式 | 证据 |
| --- | --- | --- | --- | --- |
| V-01 | 原创图块体系：恰 20 枚 32×32 自包含 SVG（墙 / 地板 / 目标 / 冰面 ×2 / 传送带 ×4 / 箱子 ×3 / 玩家 ×4 / 玩家在目标上 ×4），名称与内容全部唯一、无外链或脚本，与 `tiles.ts` 单一事实来源逐字节一致 | 是 | `npx vitest run tests/tiles.test.ts`（10 条） | `evidence/unit.txt`、`inputs/tiles/*.svg`（20 枚） |
| V-02 | 关键状态可区分：空目标格（环形准星）、箱在目标上、玩家在目标上（四向）与各自普通态不同；箱子三态（普通 / 在目标上 / 在冰面上）互不相同；四向玩家与四向传送带各自互不相同 | 是 | `npx vitest run tests/tiles.test.ts -t "三种状态\|目标上的玩家\|四个朝向\|四向传送带"`；`npx playwright test -g "03 冰面关\|05 第 7 关"` | `evidence/unit.txt`、`evidence/e2e.txt`、`evidence/screens/level01-initial.png`、`evidence/screens/win-L07.png` |
| V-03 | 32px 图块仅按 1x / 2x / 3x 整数倍缩放（无非整数倍、不缩小到 32px 以下），Canvas 位图尺寸 = CSS 尺寸不被拉伸，关闭图像平滑；L01 6×6 在 1280×900 为 576×576、390×844 为 192×192 | 是 | `npx vitest run tests/layout.test.ts`（9 条）；`npx playwright test -g "01 首屏\|08 无外部网络\|11 移动端"` | `evidence/unit.txt`、`evidence/e2e.txt`、`evidence/screens/level01-initial.png`、`evidence/screens/mobile-390-L01.png` |
| V-04 | 撤销 / 重做 / 重开本关共用 `.btn` 三态样式并在初始态（0 步）均为禁用：disabled 计算样式 `opacity: 0.42`、`cursor: not-allowed` 且带 `disabled` 属性；启用后 hover 背景与边框变化且 `cursor:pointer`（e2e 以启用中的方向键按钮验证）；5 步后键盘 Tab 聚焦已启用的「撤销」，`focus-visible` 为 `3px solid rgb(255, 209, 102)` 实线外框 | 是 | `npx playwright test -g "04 撤销"`；`npx vitest run tests/contrast.test.ts -t "焦点环"` | `evidence/e2e.txt`、`evidence/unit.txt`、`evidence/screens/level01-initial.png` |
| V-05 | 死锁提示色彩与图形双编码（色盲安全）：画布上箱子格红色角标 + `!` 徽标 + 脉冲描边；横幅含 `!` 圆形图标与「角落死锁 ×N」「2×2 冻结 ×N」文字及行列坐标；`prefers-reduced-motion` 下停用脉冲动画 | 是 | `npx vitest run tests/contrast.test.ts -t "死锁提示"`；`npx playwright test -g "05 第 7 关"` | `evidence/unit.txt`、`evidence/e2e.txt`、`evidence/screens/deadlock-L07.png` |
| V-06 | 深色仓库主题对比度：令牌内 26 组前景/背景全部达标（正文 ≥ 4.5:1，大字与焦点环 ≥ 3:1），实测最低 5.02:1（白字对绿色入位徽标），正文类最低 6.56:1；界面色值全部出自令牌 / 图块源码不漂移；桌面 1280 无横向溢出，390 单列堆叠 | 是 | `npx vitest run tests/contrast.test.ts`（9 条）；`npx playwright test -g "01 首屏\|11 移动端"` | `evidence/unit.txt`、`evidence/e2e.txt`、`evidence/screens/mobile-390-L01.png` |

## 功能（10 条）

| 编号 | 判定项（是 / 否） | 预期 | 检查方式 | 证据 |
| --- | --- | --- | --- | --- |
| F-01 | 经典推箱规则正确：只能推不能拉、人物不能穿墙 / 越界 / 穿箱、箱子被墙或另一箱挡住时无效；无效操作返回同一状态引用（不计步、不改朝向、不触发传送带）；每步生成新对象不修改旧状态 | 是 | `npx vitest run tests/rules.test.ts -t "向前推箱\|只能推不能拉\|可以从箱子右侧\|不能穿墙\|箱子被墙挡住\|每步生成新对象"` | `evidence/unit.txt` |
| F-02 | 冰面滑行与手算一致：箱子或玩家进入 `~` 后沿方向一直滑到「下一格越界 / 墙 / 被占」为止，途中经过地板、目标、冰面、传送带都不停，滑行途中不可转向（一次输入原子完成整段滑行）；一次滑动只记 1 步；普通地面逐格不滑行；玩家滑出冰面可继续滑到墙前，停住后沿垂直方向离开 | 是 | `npx vitest run tests/rules.test.ts -t "冰面\|冰道\|滑行\|滑出冰面\|非冰面\|普通地面"`；`npx playwright test -g "03 冰面关"` | `evidence/unit.txt`、`evidence/e2e.txt`、`evidence/screens/win-L07.png` |
| F-03 | 传送带结算与手算逐格一致：回合结束时站在 `^ v < >` 上沿箭头移一格，被墙 / 边界 / 箱子挡住则原地不动；每回合只结算一次不连锁；只作用于玩家（箱子停在传送带上不动）；无效操作不结算；被传送带送到冰面不再触发二次滑行 | 是 | `npx vitest run tests/rules.test.ts -t "传送带"`（8 条）；`npx playwright test -g "06 传送带关"` | `evidence/unit.txt`、`evidence/e2e.txt`、`evidence/screens/win-L08.png` |
| F-04 | 死锁判定完整且不误报：角落死锁要求箱子不在目标上且上下被墙/边界且左右被墙/边界（只认墙，不把另一只箱或目标格当墙）；2×2 冻结要求 2×2 全为墙或箱且含未入位箱；块内仅 1 箱且已命中角落时不重复报冻结；无箱 / 纯墙 2×2 不报；结果去重升序 | 是 | `npx vitest run tests/deadlock.test.ts`（20 条） | `evidence/unit.txt` |
| F-05 | 死锁只是提示、不锁死操作：提示出现后仍可继续移动、推箱、撤销、重开，无弹窗或输入拦截；通关判定仍只看箱子是否全部入位。第 7 关开局按 ← 出现「角落死锁 ×1」且红角标可见，按 → 步数 1→2，撤销两次提示消失，随后按 22 步解序列通关且全程零死锁 | 是 | `npx playwright test -g "05 第 7 关"`；`npx vitest run tests/rules.test.ts -t "死锁"` | `evidence/e2e.txt`、`evidence/unit.txt`、`evidence/screens/deadlock-L07.png`、`evidence/screens/win-L07.png` |
| F-06 | 撤销 / 重做快照回环：连续 5 步后撤销 5 次逐一回到先前状态并最终与初始态逐字段相等（界面画布 `toDataURL()` 像素级一致），再重做 5 次完全复原；撤销后走新分支清空重做栈；重开清空双栈；Z / Y / R 与 Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z 等效，Ctrl+R 不拦截 | 是 | `npx playwright test -g "04 撤销"`；`npx vitest run tests/history.test.ts`（9 条）；`npx vitest run tests/input.test.ts`（10 条） | `evidence/e2e.txt`、`evidence/unit.txt` |
| F-07 | 输入方式全覆盖：方向键与 WASD（大小写）映射为 U/D/L/R；棋盘上指针 / 触屏滑动位移 ≥24px 触发方向（斜向取主轴、相等取水平），<24px 视为点击不移动；屏幕方向键按钮可点按、可键盘聚焦；移动端 390×844 下触摸点按方向键生效且重开归零 | 是 | `npx playwright test -g "07 触屏\|11 移动端"`；`npx vitest run tests/input.test.ts` | `evidence/e2e.txt`、`evidence/unit.txt`、`evidence/screens/mobile-390-L01.png` |
| F-08 | 12 关齐全且用键盘可全部通关：L01–L12 家族分布 经典 3 / 冰面 4 / 传送带 3 / 综合 2，尺寸 6×6–10×10、外圈全墙、每关恰 1 个 `@`、`B` 数 = `G` 数 = `boxCount`；界面点选每一关后按该关解序列逐键真实 keydown 通关，且步数 = 声明最优（移动键为方向键 / WASD；Enter 不绑定移动） | 是 | `npx playwright test -g "10 全部 12 关\|02 真实键盘"`；`npx vitest run tests/levels.test.ts`（11 条） | `evidence/e2e.txt`、`evidence/unit.txt`、`evidence/screens/all-clear-L12.png` |
| F-09 | 本地进度：最佳步数 / 推箱只保留更优（更差或相同返回原对象）、相同步数推箱更少会刷新、上次关卡持久化并在刷新后恢复；非法 / 脏数据安全降级为空进度；一键清除记录后回到 0 / 12；不收集、不上传任何个人信息 | 是 | `npx playwright test -g "09 本地进度"`；`npx vitest run tests/progress.test.ts`（10 条） | `evidence/e2e.txt`、`evidence/unit.txt` |
| F-10 | 键盘可达与语义：所有交互控件为原生 `<button>` 或带 `tabindex`；`index.html` 含跳过链接、画布 `role="application"` + `tabindex="0"`、横幅 `role="status" aria-live="polite"`、`#sr-summary` 播报区；`main.ts renderAll()` 每次状态变化写入画布 `aria-label`（含 `describeState`）与关卡按钮 `aria-label`；5 步后 Tab 可聚焦已启用的「撤销」并出现 3px 焦点外框；`prefers-reduced-motion` 下停止脉冲与过渡 | 是 | `npx playwright test -g "04 撤销"`；`npx vitest run tests/contrast.test.ts -t "焦点环\|布局与交互常量"`；`grep -n "skip-link\|role=\"application\"\|aria-live" reference/index.html` | `evidence/e2e.txt`、`evidence/unit.txt`、`index.html`、`src/main.ts`（后两者位于 `reference/`） |

## 定量（8 条）

| 编号 | 判定项（是 / 否） | 预期 | 检查方式 | 证据 |
| --- | --- | --- | --- | --- |
| Q-01 | 独立求解器与声明最优完全一致：`tools/solver.mjs` 只依赖 Node 标准库且不 import `src/`；`--verify` 退出码 0、输出「12/12 MATCH」、总耗时 < 5s（实测约 0.9–1.1s，本次提交 911ms）；每关 `optimal_steps` = 求解器最优 = 解序列回放长度，`solution` 逐字符一致 | 是 | `node tools/solver.mjs --verify`；`npx vitest run tests/solver.test.ts`（6 条） | `evidence/solver-verify.txt`、`evidence/solver-report.json`、`evidence/unit.txt` |
| Q-02 | 死锁剪枝不改变最优性：关闭剪枝（`--no-prune`）时代表关卡 L01 / L04 / L08 / L10 的最优步数与声明一致；默认运行不修改 `levels.json` | 是 | `npx vitest run tests/solver.test.ts -t "no-prune\|默认输出"` | `evidence/unit.txt` |
| Q-03 | 关卡难度与自洽：首关 L01 最优 5 步 ≤ 11 步且可解；三关经典 5 < 9 < 13 严格递增；L09 为全场最长（54 步 / 25 推 / 扩展 216,004 状态）；每关 `optimal_steps` 等于 `solution` 长度，且 12 关最优推箱数均经求解器复算 | 是 | `npx vitest run tests/levels.test.ts -t "难度阶梯\|optimal_steps 与 solution"`；`node tools/solver.mjs --verify` | `evidence/unit.txt`、`evidence/solver-verify.txt`、`evidence/solver-report.json` |
| Q-04 | 体积预算：生产构建 JS gzip ≤ 60KB（实测 11,029 B）、CSS gzip ≤ 16KB（实测 3,425 B）；运行时零第三方依赖（`package.json` 仅 devDependencies）；产物只有本站 `index.html` + 1 JS + 1 CSS，无外链字体 / CDN / 统计脚本 | 是 | `npm run build && npm run size` | `evidence/size.txt` |
| Q-05 | 首屏可交互 < 1500ms：3 次冷载中位 262ms（runs 677 / 262 / 247ms，pageReadyAt 267.3ms），首屏标题为「L01 · 初夜入库」、最优步数 5、画布 576×576、色彩数 ≥ 20、页面文本无 NaN / Infinity / undefined；零 console error / pageerror / 失败请求 | 是 | `npm run preview`（另开终端）后 `npm run startup` | `evidence/startup.txt` |
| Q-06 | 帧率与输入延迟：240 次真实 keydown 交替上下，input-to-next-frame p95 ≤ 33ms（实测 9.50ms，p50 9.00ms，max 79.90ms 为单帧系统抖动），步数核对 250 且推箱 0；死锁脉冲期间 180 帧平均帧率 ≥ 55fps（实测 118.7fps，p95 8.60ms）；零错误 | 是 | `npm run preview`（另开终端）后 `npm run fps` | `evidence/fps.txt` |
| Q-07 | 端到端全绿与零外网：Playwright（msedge headless，1280×900）11 条全部通过；全程除本站静态资源外无任何 http(s) 请求，零 console error / pageerror；截图 6 张留存 | 是 | `npm run test:e2e` | `evidence/e2e.txt`、`evidence/screens/*.png` |
| Q-08 | 可复现验证链：Vitest 10 个文件 139 条单测全部通过；`--verify --json` 输出每关扩展 / 剪枝 / 耗时与解序列；evidence 下全部日志可由 README 命令原样重放，并以 `SHA256SUMS`（路径相对仓库根目录）固化输入、产物与证据哈希 | 是 | `npm test`；在仓库根目录 `sha256sum -c reference/evidence/SHA256SUMS` | `evidence/unit.txt`、`evidence/solver-report.json`、`evidence/SHA256SUMS` |

## 使用说明

- 每条只需回答「是 / 否」；上表「预期」列即验收方应得到的唯一答案。任何一条为「否」，对应证据文件（`evidence/` 下日志或截图）可定位到具体的测试名称与断言行。
- 标书验收口径与条目的对应：视觉三条 → V-01–V-04；功能 → F-01–F-10；定量 → Q-01–Q-06、Q-07（零错误 / 零外网）、Q-08（验证链）。
- 所有证据均在提交前于本机重新采集（Node v22.23.4 / Windows 11 / Edge headless），并经 `reference/evidence/SHA256SUMS` 固化；如哈希不符即视为交付物被改动，需重跑 README「快速开始」全部命令。
