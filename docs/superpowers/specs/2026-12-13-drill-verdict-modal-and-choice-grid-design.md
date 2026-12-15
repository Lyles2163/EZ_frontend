# 专注练习页结果弹窗自动切题与短选项自适应网格设计

- **日期**：2026-12-13
- **范围**：`EZ_frontend` 刷题模块专注练习页（`/practice/drill`）
- **目标文件**：`src/views/Practice/Drill.vue`、`src/components/practice/QuestionBody.vue`、`src/stores/practice.ts` 及新增配套纯逻辑与 UI 组件

---

## 1. 背景与目标

当前专注练习页（`Drill.vue`）存在两项明显的交互与排版痛点：

1. **做完题必须向下滚动才能看到答案与解析**：`.verdict-card` 静态排在 `.question-card` 下方，每次提交答案后用户都要下滑查看对错、正确答案与解析，再找「下一题」按钮，刷题节奏割裂。
2. **短选项被拉成超长通栏横条**：`QuestionBody.vue` 中单选与多选的 `.choice-list` 固定为单列 100% 宽度堆叠；面对单词、数字、短词组等选项（例如 `spit / spill / slip / slide`），在宽屏下会出现 4 条近千像素宽的空旷长条，既不美观又拉长页面高度，把「提交答案」按钮推离首屏。

本次改动要一并解决这两个问题：
- 提交答案后弹出居中玻璃拟态结果弹窗，直接呈现结果、正确答案与解析，**不再需要下滑页面**；
- **仅答对时**按用户可配秒数（默认 `3s`，支持关闭手动与自定义 `1~30s`，`localStorage` 持久化）倒计时自动关闭并进入下一题；**答错时**弹窗停留等待用户看完解析后手动切题；
- 简答题自评同样收敛进弹窗，严格维持现有「裁定七」（自评前隐藏参考答案与解析），自评为「答对」后展开答案并开始倒计时，自评为「答错」后展开答案并停留；
- 单选 / 多选选项区按内容视觉宽度自动切换紧凑 2 列、等宽 2 列、全宽单列三档布局，使短选项排成清爽均衡的网格。

---

## 2. 核心交互与状态流

### 2.1 三种弹窗结果态

结果弹窗 `DrillVerdictModal.vue` 承载刷题提交与自评的完整反馈，移除 `Drill.vue` 题目卡片下方的原 `.verdict-card`：

| 弹窗态 | 触发条件 | 展示内容 | 自动跳转行为 | 底部主要操作 |
|---|---|---|---|---|
| **待自评态 (`pending`)** | `drill.canJudge === true`（简答题刚提交或用户点「去完成自评」） | 提示“这道题需对照标准思路自行判分”；**不渲染正确答案与解析（裁定七）** | **不倒计时**，等待用户自评 | 「✓ 我答对了」「✕ 我答错了」 |
| **答对态 (`correct`)** | 客观题提交答对，或简答题自评点「我答对了」 | 绿色语义顶栏、正确答案、题目解析（长内容独立滚动）、科目累计统计；若是刷新后历史待自评题则显示自评结果文案与统计 | 当 `allowAutoNext === true` 且 `autoNextSeconds > 0` 时启动倒计时，归零后自动关闭弹窗并进入下一题 | 倒计时进度条 + 快捷秒数切换 + 「暂停 / 继续」「留在此题」「立即下一题 →」 |
| **答错态 (`wrong`)** | 客观题提交答错，或简答题自评点「我答错了」 | 红色语义顶栏、累计答错次数与掌握状态、正确答案、题目解析、科目累计统计 | **不启动倒计时**，弹窗停留便于仔细阅读错因 | 快捷秒数入口（可选查看/修改）+ 「留在此题」「收藏 / 已收藏」「下一题 →」 |

### 2.2 弹窗触发、回看与刷新边界

1. **新提交触发**：在 `Drill.vue` 点击「提交答案」等待 `drill.submit()` 完成；若仍处于同一题且 `drill.result.value !== null`，置 `verdictAllowAutoNext = true` 并打开弹窗。
2. **自评流转**：在弹窗内点击「我答对了」/「我答错了」等待 `drill.judge(isCorrect)` 完成且无报错后，弹窗**原地平滑切换**为答对态或答错态（不闪退、不二次弹出）。其中 `isCorrect === true` 时 `verdictAllowAutoNext = true` 启动倒计时；`isCorrect === false` 时 `verdictAllowAutoNext = false` 保持停留。
3. **关闭并留在此题**：用户点击「留在此题」、右上角关闭按钮、遮罩层或按 `Esc` 时，立即取消倒计时并关闭弹窗；题目卡片底部操作区显示「查看结果与解析」按钮。
4. **回看模式不重复自动跳**：用户点击「查看结果与解析」重开弹窗时，设置 `verdictAllowAutoNext = false`，即使该题原本答对也不会再次触发自动跳题。
5. **刷新命中历史待自评题**：当页面初始加载或切题后命中 `drill.canJudge === true && drill.result === null`（刷新前的待自评记录），**不在首屏强制弹窗**；改为在题目卡片操作区高亮显示「待自评：去完成自评」按钮，点击后再以弹窗形式完成自评。
6. **键盘交互**：
   - 弹窗打开且焦点不在 `<input>` / `<textarea>` 上时：
     - `Esc`：取消倒计时并关闭弹窗（留在此题）；
     - `Enter`（仅非 `pending` 态且非提交中）：立即关闭弹窗并进入下一题。
   - 若焦点在自定义秒数输入框内，按 `Enter` 仅应用新秒数，不误触发下一题。

### 2.3 定时器与竞态防护

- 自动跳转决策由纯函数 `shouldAutoAdvanceVerdict` 统一判定：
  ```ts
  open && allowAutoNext && !canJudge && isCorrect === true && autoNextSeconds > 0
  ```
- 任何以下事件发生时，立即取消倒计时且确保回调最多触发一次：
  - 关闭弹窗 / 暂停倒计时；
  - 倒计时归零前用户已手动点击「立即下一题」；
  - 切换题目（`drill.currentId` 变化）、切换练习模式（`seq` / `smart` / `memorize`）、切换科目（`currentSubject.id` 变化）；
  - 组件卸载（离开 `/practice/drill` 路由）。
- 防重入：通过 `advancing` 保护标志，避免在倒计时归零瞬间与手动点击「下一题」并发触发两次 `nextQuestion()`。

---

## 3. 自动跳转秒数设置与持久化

### 3.1 Store 与纯解析规范（`src/stores/practice.ts`）

在 `usePracticeStore` 中新增 `autoNextSeconds` 状态与 `setAutoNextSeconds(value: number)` 方法，沿用与 `currentSubjectId` 一致的 `try/catch` 安全存储风格（兼容 node 测试环境与隐私模式）：

- **Storage Key**：`practice:autoNextSeconds`
- **默认值**：`DEFAULT_AUTO_NEXT_SECONDS = 3`
- **合法范围**：`0`（表示关闭自动切题，纯手动）或 `1 ~ 30` 的整数秒
- **预设档位常量**：`AUTO_NEXT_PRESETS = [0, 1, 2, 3, 5, 8] as const`
- **导出纯函数**：
  - `clampAutoNextSeconds(value: number): number`：非有限数或 `NaN` 回退默认 `3`；`<= 0` 归一为 `0`；正数四舍五入并裁剪至 `[1, 30]`。
  - `readStoredAutoNextSeconds(raw: string | null): number`：`null` / 空串 / 非合法数字串一律回退 `3`；合法数值交给 `clampAutoNextSeconds`（`0` 合法保留为关闭态，负数回退默认 `3` 避免脏串误关功能）。

### 3.2 双入口同步调节（`AutoNextControl.vue`）

抽取轻量设置组件 `AutoNextControl.vue`，在两处复用同一套预设 + 自定义输入交互，直接读写 `practiceStore.autoNextSeconds`：

1. **顶部工具栏入口（`Drill.vue` 的 `.bar-right`）**：
   - 在顺序练习 / 智能练习模式下显示紧凑胶囊按钮（如 `自动切题 3s`；关闭时显示 `手动切题`）；
   - 点击展开锚定浮层面板，包含：
     - 标题说明「答对后自动进入下一题（答错保持停留）」；
     - 6 个预设档位按钮：`关闭` / `1s` / `2s` / `3s` / `5s` / `8s`；
     - 自定义秒数输入（`1 ~ 30` 秒整数）与「应用」按钮（回车或失焦亦可生效）；
   - 点击面板外部或按 `Esc` 收起浮层。
2. **结果弹窗内快捷调节**：
   - 弹窗底栏或设置折叠行内嵌紧凑档位与自定义秒数入口；
   - 若修改发生于**答对倒计时运行中**：
     - 改为 `0`（关闭）：立即停止倒计时并切为手动状态；
     - 改为新的正整数（如 `3s → 5s` 或 `3s → 1s`）：立即按新秒数重置剩余时长；若倒计时正在运行则立即重新开始计时，若当前已手动暂停则刷新为新时长并保持暂停态，待点击「继续」后生效。

---

## 4. 选择题短选项自适应网格布局

### 4.1 纯布局判定逻辑（`src/components/practice/choiceLayout.ts`）

抽离零 DOM 依赖的纯函数，支持单选（`TYPE_SINGLE`）与多选（`TYPE_MULTI`）统一复用，并由 Vitest 全量覆盖边界用例：

```ts
export type ChoiceLayoutMode = 'compact-2' | 'wide-2' | 'stack'

export function visualTextWidth(text: string): number
export function resolveChoiceLayout(options: ReadonlyArray<{ content: string }>): ChoiceLayoutMode
```

**视觉宽度计算规则**：
- 先 `trim()`；
- 对每个码点（code point）累加宽度：全角/中日韩统一表意文字、全角标点与中文标点（如 `[\u2e80-\u9fff\uf900-\ufaff\ufe10-\ufe6f\uff00-\uffef]` 及常见中文引号/书名号/顿号/破折号等非 ASCII 宽字符）计 `2`，其余半角 ASCII 字符计 `1`。

**三档判定规则**：
1. 若 `options.length < 2`：返回 `'stack'`；
2. 若任意选项包含换行符（`\n` 或 `\r`）：返回 `'stack'`；
3. 计算所有选项中的最大视觉宽度 `maxWidth`：
   - `maxWidth <= 16` → `'compact-2'`（例如 `spit / spill / slip / slide` 最大宽 5；`吐（唾液等）` 宽 12；常见 2~8 字中文词条或简短英文单词）
   - `maxWidth <= 36` → `'wide-2'`（例如 9~18 字中文短语或 17~36 字符英文短语）
   - `maxWidth > 36` → `'stack'`（长句、多条件表述、代码段，维持全宽单列避免挤折）

### 4.2 CSS 网格与卡片精修（`QuestionBody.vue`）

- `.choice-list--compact-2`：
  - `display: grid;`
  - `grid-template-columns: repeat(2, minmax(0, 320px));`
  - `gap: 12px 14px;`
  - 与现行判断题 `.judge-grid`（`repeat(2, minmax(0, 220px))`）保持一致的收敛比例，左对齐紧贴题干下方，4 个单词选项以整齐的 `2×2` 卡片呈现，彻底消除右侧大段空白，选项区高度直接减半。
  - 短选项卡片内部 `.choice-card` 使用 `align-items: center; padding: 14px 16px;`，让圆形/方形选项徽标与单行文字垂直居中，观感更利落。
- `.choice-list--wide-2`：
  - `display: grid;`
  - `grid-template-columns: repeat(2, minmax(0, 1fr));`
  - `gap: 12px 14px;`
  - 选项卡片占满两列等宽空间，避免两行并排时留白不均。
- `.choice-list--stack`：
  - 维持原有 `display: flex; flex-direction: column; gap: 12px;` 全宽单列。
- **响应式降级**：
  - `@media (max-width: 640px)`：`.choice-list--wide-2` 降级为 `grid-template-columns: minmax(0, 1fr)`；`.choice-list--compact-2` 降级为 `grid-template-columns: repeat(2, minmax(0, 1fr))`；
  - `@media (max-width: 480px)`：`.choice-list--compact-2` 降级为 `grid-template-columns: minmax(0, 1fr)`。

---

## 5. 模块结构、视觉令牌与层级

### 5.1 文件清单

| 文件路径 | 类型 | 职责 |
|---|---|---|
| `src/stores/practice.ts` | 修改 | 新增 `autoNextSeconds` 状态、`setAutoNextSeconds`、`readStoredAutoNextSeconds`、`clampAutoNextSeconds`、`DEFAULT_AUTO_NEXT_SECONDS`、`AUTO_NEXT_PRESETS` |
| `src/components/practice/choiceLayout.ts` | 新增 | 纯函数 `visualTextWidth`、`resolveChoiceLayout`（单/多选自适应三档布局判定） |
| `src/components/practice/verdictCountdown.ts` | 新增 | 纯逻辑 `shouldAutoAdvanceVerdict` 与可测倒计时控制器 `createVerdictCountdown`（启动、暂停、恢复、改时长重置、取消、防重复触发） |
| `src/components/practice/AutoNextControl.vue` | 新增 | 顶部工具栏胶囊 + 浮层面板（预设档位 + 自定义 1~30s 输入）；支持 `variant="toolbar" \| "inline"` 分别用于顶部栏与结果弹窗内 |
| `src/components/practice/DrillVerdictModal.vue` | 新增 | 居中玻璃拟态结果弹窗（`<Teleport to="body">`，`z-index: 160`），处理待自评/答对/答错三态、平滑进度条、暂停/继续、快捷键、收藏与快捷切秒数 |
| `src/components/practice/QuestionBody.vue` | 修改 | 接入 `resolveChoiceLayout`，为单选与多选 `.choice-list` 动态绑定 `--compact-2` / `--wide-2` / `--stack` 样式与短选项垂直居中对齐 |
| `src/views/Practice/Drill.vue` | 修改 | 顶部栏接入 `AutoNextControl`；移除底部 `.verdict-card`；提交后拉起 `DrillVerdictModal`；关闭后在 `.actions` 提供「查看结果与解析」及历史待自评「去完成自评」按钮；切题/切模式/切科时强制关闭弹窗 |
| `src/stores/__tests__/practice.spec.ts` | 修改 | 补充 `readStoredAutoNextSeconds`、`clampAutoNextSeconds` 与 store 持久化单测 |
| `src/components/practice/__tests__/choiceLayout.spec.ts` | 新增 | 覆盖空/单选项、极短英中选项、中短选项、长选项、含换行、边界阈值 `16/17/36/37` 单测 |
| `src/components/practice/__tests__/verdictCountdown.spec.ts` | 新增 | 覆盖 `shouldAutoAdvanceVerdict` 矩阵与 `createVerdictCountdown`（正常倒计时、暂停/继续、途中改秒数、改为 0 停止、取消后不触发、仅触发一次） |

### 5.2 视觉令牌与 z-index 层级

- `DrillVerdictModal.vue` 经 `<Teleport to="body">` 挂载，脱离 `.practice-shell` 作用域，因此在弹窗根节点显式绑定 `:class="theme === 'dark' ? 'is-dark' : 'is-light'"` 并镜像 `.practice-shell` 的 `--p-surface`、`--p-surface-2`、`--p-border`、`--p-border-strong`、`--p-accent`、`--p-correct`、`--p-wrong`、`--p-pending`、`--text-primary`、`--text-secondary`、`--text-muted` 令牌，确保暗色午夜青灰与亮色白绿毛玻璃视觉完全统一。
- **层级关系**：
  - `.studio-bar` 设置 `position: relative; z-index: 20;`（高于 `.stage-main` 与右侧 `.rail`，避免 `backdrop-filter` 独立层叠上下文导致浮层被答题卡盖住）；
  - `AutoNextControl` 顶部浮层：`z-index: 40`（位于练习内容与答题卡之上、低于 `AppHeader: 100`）；
  - `DrillVerdictModal` 遮罩层：`z-index: 160`（位于 `AppHeader: 100` 与 `RouteTransitionVeil: 110` 之上，低于 `PetWidget: 9999` 与 `#ez-boot-splash: 20000`）。
- **动效降级**：在 `@media (prefers-reduced-motion: reduce)` 下关闭弹窗缩放位移与进度条过度动画，仅保留简洁淡入淡出。

---

## 6. 边界情况清单

1. **空作答拦截**：未选/未填直接点提交时，`useDrill.submit()` 在前端拦住并设置 `drill.error`，`drill.result` 仍为 `null`，**不弹出结果弹窗**。
2. **提交请求在途切题**：沿用 `useDrill` 既有 `flowGuard`，旧结果被丢弃，弹窗不会误弹到新题上。
3. **答对本题已是该科最后一题**：倒计时结束触发 `nextQuestion()` 后，`useDrill.open` 返回 `finished: true`，弹窗已关闭，页面自然落入「这一科已经全部作答」空态页。
4. **从错题本/收藏本通过 `?questionId=X` 进入重做**：提交答对后自动触发 `nextQuestion()`，按当前模式（`seq` 或 `smart`）继续进入下一题，与原本手动点「下一题 →」行为完全一致。
5. **弹窗内收藏按钮**：支持在答错/答对查看解析时直接点收藏，复用 `drill.toggleFav()`，状态与顶部栏收藏按钮实时同步。
6. **倒计时中按 `Esc` 或点遮罩**：只关闭弹窗留在此题，绝不误跳转下一题。
7. **自定义秒数输入非法值**（空、非数字、负数、小数、`0`、`> 30`）：输入为空、非数字或负数时不改动偏好并还原为当前已保存值；输入 `0` 视为关闭自动切题；正小数四舍五入；`> 30` 自动裁剪为 `30`。

---

## 7. 验收标准

1. **单元测试全绿**：`npm test`（含 `test:node` 与 `test:vitest`）全部通过，新增的偏好存储、选项布局、倒计时控制单测全绿。
2. **类型检查与构建全绿**：`npm run build`（含 `vue-tsc --build && vue-tsc --noEmit -p tsconfig.vitest.json` 与 `vite build`）零错误通过。
3. **功能核对**：
   - 短选项（如 `spit / spill / slip / slide`）自动排成 `2×2` 紧凑卡片，长选项自动保持单列；
   - 答对自动弹出结果窗并按设定秒数（默认 3s）倒计时进入下一题，支持暂停、立即下一题、留在此题、回看不再自动跳；
   - 答错弹出结果窗停留不跳；
   - 简答题自评遵守裁定七，自评对则展开解析并倒计时，自评错则展开解析并停留；
   - 顶部工具栏与弹窗内修改秒数实时生效且刷新页面后持久化保留。
