# 专注练习页结果弹窗自动切题与短选项自适应网格 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 `/practice/drill` 专注练习页增加居中玻璃拟态判分结果弹窗（仅答对按用户可配秒数默认 3s 自动切题，答错停留手动切题，简答题自评遵守裁定七），并把单/多选短选项改造为自适应 2 列网格。

**Architecture:** 遵循 `EZ_frontend` 纯逻辑与 Vue 视图解耦原则：将偏好持久化放入 `src/stores/practice.ts`，将视觉宽度与选项三档布局判定抽为 `src/components/practice/choiceLayout.ts`，将自动跳转判定与防竞态倒计时抽为 `src/components/practice/verdictCountdown.ts`（均在 node 环境 Vitest 全覆盖），再由 `AutoNextControl.vue`、`DrillVerdictModal.vue`、`QuestionBody.vue` 与 `Drill.vue` 完成 UI 装配。

**Tech Stack:** Vue 3.5 (Composition API + `<script setup>`), TypeScript 6, Pinia 4, Vite 8, Vitest 5 (node env)

---

### Task 1: 扩展 `usePracticeStore` 自动切题秒数偏好与纯解析校验（TDD）

**Files:**
- Modify: `src/stores/practice.ts`
- Test: `src/stores/__tests__/practice.spec.ts`

- [ ] **Step 1: 在 `src/stores/__tests__/practice.spec.ts` 补全失败测试**
  - 测试 `clampAutoNextSeconds`（`0`、负数、小数、超上限 `30`、`NaN`、`Infinity`）
  - 测试 `parseAutoNextInput`（空串、非数字、负数返回 `null`；`"0"` 返回 `0`；`"3"`、`"4.6"`、`"99"` 合法裁剪）
  - 测试 `readStoredAutoNextSeconds`（`null`/空/脏串/负数回退默认 `3`，`"0"` 保留关闭态，合法正数返回整数）
  - 测试 `usePracticeStore().autoNextSeconds` 默认 `3` 且 `setAutoNextSeconds` 在无 `localStorage` 的 node 环境下不崩并更新状态
- [ ] **Step 2: 运行测试确认 RED**
  - Run: `npx vitest run src/stores/__tests__/practice.spec.ts`
- [ ] **Step 3: 实现 `src/stores/practice.ts` 最小代码**
  - 导出 `DEFAULT_AUTO_NEXT_SECONDS = 3`、`MAX_AUTO_NEXT_SECONDS = 30`、`AUTO_NEXT_PRESETS = [0, 1, 2, 3, 5, 8] as const`
  - 导出 `clampAutoNextSeconds`、`parseAutoNextInput`、`readStoredAutoNextSeconds`
  - 在 `usePracticeStore` 内暴露 `autoNextSeconds` 与 `setAutoNextSeconds`
- [ ] **Step 4: 运行测试确认 GREEN**
  - Run: `npx vitest run src/stores/__tests__/practice.spec.ts`

---

### Task 2: 选择题视觉宽度与三档自适应布局纯逻辑（TDD）

**Files:**
- Create: `src/components/practice/choiceLayout.ts`
- Create: `src/components/practice/__tests__/choiceLayout.spec.ts`

- [ ] **Step 1: 编写失败测试 `choiceLayout.spec.ts`**
  - `visualTextWidth`：纯英文单词（`spit` → 4）、中文与全角标点（`吐（唾液等）` → 12）、首尾空格忽略
  - `resolveChoiceLayout`：
    - `[]` 或 1 项 → `'stack'`
    - 极短英文单词 `spit/spill/slip/slide` → `'compact-2'`
    - 极短中文选项（≤ 8 字）→ `'compact-2'`
    - 边界 `16` → `'compact-2'`、`17` → `'wide-2'`
    - 边界 `36` → `'wide-2'`、`37` → `'stack'`
    - 任意选项含 `\n` 或 `\r` → `'stack'`
- [ ] **Step 2: 运行测试确认 RED**
  - Run: `npx vitest run src/components/practice/__tests__/choiceLayout.spec.ts`
- [ ] **Step 3: 实现 `src/components/practice/choiceLayout.ts`**
- [ ] **Step 4: 运行测试确认 GREEN**
  - Run: `npx vitest run src/components/practice/__tests__/choiceLayout.spec.ts`

---

### Task 3: 结果弹窗自动跳转决策与倒计时控制器（TDD）

**Files:**
- Create: `src/components/practice/verdictCountdown.ts`
- Create: `src/components/practice/__tests__/verdictCountdown.spec.ts`

- [ ] **Step 1: 编写失败测试 `verdictCountdown.spec.ts`**
  - `shouldAutoAdvanceVerdict` 全矩阵：
    - 仅当 `open && allowAutoNext && !canJudge && isCorrect === true && autoNextSeconds > 0` 返回 `true`
    - 答错（`isCorrect: false`）、待自评（`canJudge: true`）、回看（`allowAutoNext: false`）、手动模式（`autoNextSeconds: 0`）、未打开（`open: false`）均返回 `false`
  - `createVerdictCountdown`（使用 `vi.useFakeTimers()`）：
    - `start(3)` 后逐步递减，到 3000ms 时 `onComplete` 恰好触发 1 次，继续推进不再重复触发
    - `pause()` 冻结剩余时间且不触发 `onComplete`，`resume()` 后补足剩余时间触发
    - 运行中 `resetDuration(5)` 重置为 5s；`resetDuration(0)` 立即取消并不触发
    - 暂停态 `resetDuration(5)` 刷新剩余时长为 5s 且保持暂停，调用 `resume()` 后走满 5s 触发
    - `cancel()` 彻底取消并不触发
- [ ] **Step 2: 运行测试确认 RED**
  - Run: `npx vitest run src/components/practice/__tests__/verdictCountdown.spec.ts`
- [ ] **Step 3: 实现 `src/components/practice/verdictCountdown.ts`**
- [ ] **Step 4: 运行测试确认 GREEN**
  - Run: `npx vitest run src/components/practice/__tests__/verdictCountdown.spec.ts`

---

### Task 4: 构建 `AutoNextControl.vue` 与 `DrillVerdictModal.vue`

**Files:**
- Create: `src/components/practice/AutoNextControl.vue`
- Create: `src/components/practice/DrillVerdictModal.vue`

- [ ] **Step 1: 实现 `AutoNextControl.vue`**
  - 支持 `variant="toolbar" | "inline"`：
    - `toolbar`：顶部工具栏胶囊 + 点击展开的玻璃拟态浮层（`z-index: 40`），含预设档位（`关闭 / 1s / 2s / 3s / 5s / 8s`）+ 自定义 `0~30` 秒输入 + 应用按钮，支持外部点击与 `Esc` 收起；
    - `inline`：嵌入结果弹窗的紧凑调节行，Enter 仅提交自定义秒数并阻止冒泡以免触发弹窗下一题。
- [ ] **Step 2: 实现 `DrillVerdictModal.vue`**
  - `<Teleport to="body">` + `z-index: 160` + 绑定 `useTheme()` 明暗令牌镜像
  - 完整呈现 `pending`（裁定七隐藏答案与解析）、`correct`（倒计时进度条 + 暂停/继续 + 立即下一题 + 留在此题）、`wrong`（停留不倒计时 + 收藏快捷钮 + 留在此题 + 下一题）
  - 内置 `AutoNextControl variant="inline"` 同步修改 `autoNextSeconds` 并即时响应倒计时
  - `Esc` 关闭留在此题、`Enter`（非待自评且非输入框聚焦）立即下一题；防重复触发 `next`；组件卸载与关闭时必清理定时器

---

### Task 5: 改造 `QuestionBody.vue` 选项自适应网格

**Files:**
- Modify: `src/components/practice/QuestionBody.vue`

- [ ] **Step 1: 接入 `resolveChoiceLayout(props.question.options)`**
- [ ] **Step 2: 单选与多选 `.choice-list` 动态绑定 `choice-list--compact-2` / `choice-list--wide-2` / `choice-list--stack`**
- [ ] **Step 3: 完善紧凑 2 列（`repeat(2, minmax(0, 320px))`）、等宽 2 列（`repeat(2, minmax(0, 1fr))`）、垂直居中对齐与响应式断点（`≤ 640px` / `≤ 480px`）**

---

### Task 6: 在 `Drill.vue` 集成结果弹窗与顶部自动切题设置

**Files:**
- Modify: `src/views/Practice/Drill.vue`

- [ ] **Step 1: 顶部 `.studio-bar` 加上 `position: relative; z-index: 20;`，在 `.bar-right` 放入 `AutoNextControl`（仅顺序/智能练习模式显示）**
- [ ] **Step 2: 移除页面底部 `.verdict-card` 及冗余样式**
- [ ] **Step 3: 接管 `onSubmit` / `onJudge` / `reopenVerdict` / `openPendingJudge` / `closeVerdict` / `nextQuestion` 流程**
  - 提交后拉起弹窗（`verdictAllowAutoNext = true`）
  - 自评后原地切换结果态（对则倒计时，错则停留）
  - 关弹窗留在此题时 `.actions` 展示「查看结果与解析」（重开时 `verdictAllowAutoNext = false`）
  - 刷新进入历史待自评题时 `.actions` 展示「去完成自评」按钮，不首屏强弹
  - 切题、切模式、切科目时强制关闭弹窗清理状态

---

### Task 7: 完整测试、类型检查与生产构建验证

**Files:**
- Verify all modified & created files

- [ ] **Step 1: 运行完整单元测试套件**
  - Run: `npm test`
  - Expected: `test:node` 与 `test:vitest` 全部通过（0 failures）
- [ ] **Step 2: 运行完整类型检查与 Vite 构建**
  - Run: `npm run build`
  - Expected: `vue-tsc --build`、`vue-tsc --noEmit -p tsconfig.vitest.json` 与 `vite build` 全部退出码 0
