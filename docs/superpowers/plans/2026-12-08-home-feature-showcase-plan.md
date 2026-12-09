# 首页五幕滚动功能展示区 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不删除 `src/views/Home.vue` 任何既有代码的前提下，把 `src/components/vuebits` 全部 5 个组件按「五幕学习闭环」滚动叙事集成进首页，用纯用户视角生动介绍刷题、考点知识库、随身 AI 教练、四步学习流与班级圈子功能。

**Architecture:** 将纯用户视角文案、亮暗双主题微光色板、以及 `HoloCard` 正反面海报与 `ElectricLogo` 四步变形图标的矢量 SVG Data-URI 生成逻辑抽离到纯 TypeScript 模块 `homeShowcaseData.ts`（通过 Vitest TDD 先行验证）；通过 `useViewportActivation.ts` 实现 `IntersectionObserver` 懒挂载与当前章节进度追踪；五个章节拆分为独立聚焦的 `.vue` 组件，由 `HomeFeatureShowcase.vue` 统一编排并增量挂载进 `Home.vue` 的 `.slot` 容器内。

**Tech Stack:** Vue 3.5 (`<script setup lang="ts">`)、TypeScript 6、vue-router 5、WebGL2 / Canvas (`src/components/vuebits/*.vue`)、CSS Variables 毛玻璃设计系统（`App.vue` + `useTheme.ts`）、Vitest 5。

---

### Task 1: 纯数据、主题色板与动态矢量 SVG 生成层（TDD）

**Files:**
- Test: `src/components/home/__tests__/homeShowcaseData.spec.ts`
- Create: `src/components/home/homeShowcaseData.ts`

- [ ] **Step 1: Write the failing test (`src/components/home/__tests__/homeShowcaseData.spec.ts`)**
  - 测试五幕章节导航元数据（5 幕 ID、序号、短标题）；
  - 测试三张 `HoloCard`、四项 `CrystalizedBall` AI 能力、四步 `ElectricLogo` 学习流与收尾入口的全部文案非空、路由以 `/` 开头；
  - 测试全部用户可见字符串零后端技术黑话（不含 `Spring`、`OpenFeign`、`MCP`、`BM25`、`kNN`、`RRF`、`RabbitMQ`、`AES-GCM`、`MinIO`、`SSE`、`MyBatis`、`Elasticsearch`、`JWT` 等）；
  - 测试 `getShowcaseThemePalette('dark')` 与 `getShowcaseThemePalette('light')` 返回正确的 `TechText`、`Antigravity` 及各模块亮/暗色值；
  - 测试 `buildHoloCardSvg(card, 'front' | 'back', 'dark' | 'light')` 与 `buildWorkflowStepSvg(stepId)` 生成合法的 `data:image/svg+xml;charset=utf-8,` URI，解码后包含合法 `<svg` 根节点及对应标题文案。

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npm run test:vitest -- src/components/home/__tests__/homeShowcaseData.spec.ts` (cwd: `F:/AAAJAVA/code/EZ_frontend`)
  - Expected: FAIL（找不到 `../homeShowcaseData` 模块）

- [ ] **Step 3: Implement `src/components/home/homeShowcaseData.ts`**
  - 实现类型安全的五幕配置常量、`getShowcaseThemePalette`、XML 转义辅助函数 `escapeXml`、精致排版级 `buildHoloCardSvg`（正面几何徽章海报 + 背面场景要点清单，随亮/暗主题切换底色与微光边线）以及 4 款高辨识度纯白轮廓 `buildWorkflowStepSvg`（供 `ElectricLogo` SDF 距离场追踪电光变形）。

- [ ] **Step 4: Run test to verify it passes**
  - Run: `npm run test:vitest -- src/components/home/__tests__/homeShowcaseData.spec.ts`
  - Expected: PASS

---

### Task 2: 视口懒激活与章节滚动追踪组合式函数

**Files:**
- Create: `src/components/home/useViewportActivation.ts`

- [ ] **Step 1: Implement `useLazyMount` and `useActiveSection`**
  - `useLazyMount(targetRef, rootMargin = '320px 0px')`：元素接近视口时将 `mounted` 置为 `true` 并自动断开观察（SSR / 无 `IntersectionObserver` 环境安全兜底为 `true`），保证重型 WebGL 画布按需初始化且不反复销毁闪烁；同时提供 `inView` 布尔状态供进场渐显动画使用。
  - `useActiveSection(sectionIds)`：监听各幕容器在视口中的可见比例，实时更新右侧迷你章节锚点的 `activeId`。

- [ ] **Step 2: Run `npm run type-check` to verify TypeScript types**
  - Run: `npm run type-check`
  - Expected: PASS (exit 0)

---

### Task 3: 实现第一幕（TechText）与第二幕（HoloCard × 3）组件

**Files:**
- Create: `src/components/home/ShowcaseActIntro.vue`
- Create: `src/components/home/ShowcaseActCards.vue`

- [ ] **Step 1: Create `ShowcaseActIntro.vue`**
  - 集成 `src/components/vuebits/TechText.vue`，绑定 `LEARN · SOLVE · EVOLVE`、双主题墨色/冷紫微光强调色、字形结构标尺与交互提示；下方呈现「刷题有记忆 · 答疑有出处 · 成长有同伴」及三枚毛玻璃亮点标签。

- [ ] **Step 2: Create `ShowcaseActCards.vue`**
  - 使用 `useLazyMount` 控制 WebGL 挂载时机，渲染 3 张 `HoloCard.vue`（智能刷题与代码实操 / 教材与考点知识库 / 班级圈子与成长进阶），绑定 `buildHoloCardSvg` 生成的双主题正反面卡面，支持悬停 3D 全息倾斜与点击翻面，并在每张卡下方提供状态提示与一键路由跳转按钮。

- [ ] **Step 3: Run `npm run type-check`**
  - Run: `npm run type-check`
  - Expected: PASS

---

### Task 4: 实现第三幕（CrystalizedBall）、第四幕（ElectricLogo）与第五幕（Antigravity）组件

**Files:**
- Create: `src/components/home/ShowcaseActAiCoach.vue`
- Create: `src/components/home/ShowcaseActWorkflow.vue`
- Create: `src/components/home/ShowcaseActFinale.vue`

- [ ] **Step 1: Create `ShowcaseActAiCoach.vue`**
  - 左侧毛玻璃观测舱挂载 `CrystalizedBall.vue`（联动当前选中的 AI 能力项动态切换 `preset`、`color` 与 `theme`）；右侧渲染 4 张用户视角 AI 能力切换卡（解题思路逐步展开 / 一句话揪出薄弱错题 / 图文灵感与趁手模型 / 桌宠全程陪伴）及 `/ai`、`/ai/images` 快捷按钮。

- [ ] **Step 2: Create `ShowcaseActWorkflow.vue`**
  - 左侧 4 步学习闭环卡片支持点击与悬停切换（未悬停且未开启 `prefers-reduced-motion` 时每 4.5 秒温和轮播，带细线进度指示）；右侧毛玻璃电光舞台挂载 `ElectricLogo.vue`，传入 `buildWorkflowStepSvg` 的矢量 Data-URI 触发实时粒子电弧变形（Morph），并配对应步骤的一键体验链接。

- [ ] **Step 3: Create `ShowcaseActFinale.vue`**
  - 宽幅圆角玻璃视窗底层挂载 `Antigravity.vue`（胶囊粒子环、磁吸波动、点击爆发、亮暗双主题适配），上方悬浮事件穿透的居中毛玻璃召唤卡与四大核心路由胶囊按钮（`/practice`、`/ai`、`/ai/rag`、`/user` 或 `/login`）。

- [ ] **Step 4: Run `npm run type-check`**
  - Run: `npm run type-check`
  - Expected: PASS

---

### Task 5: 总编排容器接入 `Home.vue`（零删改既有代码）与全链路验证

**Files:**
- Create: `src/components/home/HomeFeatureShowcase.vue`
- Modify: `src/views/Home.vue`

- [ ] **Step 1: Create `HomeFeatureShowcase.vue`**
  - 串联顶部下滑滚轮提示条、右侧悬浮五幕进度锚点（桌面端显示、点击平滑滚至对应幕）以及五幕章节组件，统一控制章节间距、阅读节奏与响应式断点。

- [ ] **Step 2: Incrementally wire `HomeFeatureShowcase` into `src/views/Home.vue`**
  - 严格保留 `Home.vue` 原有的全部 import、响应式变量、`<div class="home-bg">`、`<div class="home-scrim">`、`<section class="hero">`、`<p class="slot-note">`（用 `v-if="false"` 或在保留原有代码块基础上增量挂载，或确认仅替换 `.slot` 占位文字同时保留 `.slot` 容器——回看用户确认：「填充原 `.slot` 占位区，原背景与 Hero 代码零删改」，连原有 `<style scoped>` 里的 `.slot` / `.slot-note` 样式也完整保留不删，仅新增样式修饰或让 `HomeFeatureShowcase` 自带独立样式）。

- [ ] **Step 3: Run full test suite & production build**
  - Run: `npm test` and `npm run build` (cwd: `F:/AAAJAVA/code/EZ_frontend`)
  - Expected: `node:test` 全绿、`vitest` 全绿、`vue-tsc` 零报错、`vite build` 产出成功。

- [ ] **Step 4: Live browser verification**
  - 启动本地开发服务器并在浏览器实测：检查首屏保留完好、滚轮顺滑浏览五幕、5 个 `vuebits` 画布全部正常渲染交互、亮/暗主题切换无违和、无控制台报错。
