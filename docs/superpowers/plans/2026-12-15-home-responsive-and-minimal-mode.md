# 首页全断点响应式优化与全站极简模式实施计划

> **For agentic workers:** Execute task-by-task with TDD for pure logic, incremental verification (`vitest` / `vue-tsc` / `vite build`), and multi-viewport visual verification in a real browser. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复首页及顶部导航栏在全尺寸（大屏桌面、矮屏笔记本、平板/半屏分屏、手机竖屏）的响应式布局问题，并在顶部导航栏新增全局「极简模式」开关，覆盖刷题、AI、用户、圈子全部页面（排除首页、登录注册、留言墙），实现去背景、分层收拢次级按钮、直白中文导航且 100% 保留原有功能。

**Architecture:** 采用「全局语义降噪基座（`useMinimalMode` + `<html data-minimal="1">` + `src/assets/minimal.css` + 共享原语自动退化）+ 重点工作台分层重构（`MinimalMoreMenu` + 刷题/AI/用户/圈子减负）+ 首页与顶栏全断点响应式重构」的分层架构。

**Tech Stack:** Vue 3 (`<script setup lang="ts">`), Vue Router 5, Pinia 4, Tailwind CSS v4, TypeScript, Vitest 5, Vite 8.

---

## 文件改动清单

### 新增文件
- `src/composables/useMinimalMode.ts`：极简模式单一数据源、路由排除纯函数 `isMinimalExcludedRoute`、`localStorage` 持久化容错。
- `src/composables/__tests__/useMinimalMode.spec.ts`：路由排除、持久化与容错单测。
- `src/assets/minimal.css`：严格限定于 `html[data-minimal='1']` 的亮/暗极简色彩令牌、去毛玻璃/去光晕、共享原语及四大工作台统一样式规则。
- `src/components/common/MinimalMoreMenu.vue`：轻量弹出「更多/工具」收拢菜单组件。

### 修改文件
- `src/assets/main.css`：引入 `./minimal.css`。
- `src/App.vue`：同步 `<html data-minimal="1">`、极简态隐藏 `PetWidget` 和 `StudyPlanFloatingWidget`、适配扁平顶栏 `padding-top`。
- `src/components/button/SpecularButton.vue`：极简态停止/隐藏 WebGL 高光画布并回退清爽扁平样式。
- `src/views/Header.vue`：新增「极简」模式按钮（含排除页提示气泡）、极简态贴顶 56px 扁平顶栏、全断点响应式（含手机抽屉菜单）。
- `src/views/Home.vue`、`src/components/home/HomeFeatureShowcase.vue`、`src/components/home/ShowcaseActIntro.vue`、`src/components/home/ShowcaseActCards.vue`、`src/components/home/ShowcaseActAiCoach.vue`、`src/components/home/ShowcaseActWorkflow.vue`、`src/components/home/ShowcaseActFinale.vue`、`src/components/home/useAppleScrollReveal.ts`、`src/components/home/__tests__/useAppleScrollReveal.spec.ts`：全断点响应式与位移收敛修复。
- `src/views/Practice/Layout.vue`、`src/views/Practice/Drill.vue`、`src/views/Practice/Subject.vue`（及刷题其余子页样式收敛）：卸载背景、中文分组侧栏、折叠快速切科、顶栏/底栏按钮减负与「更多」菜单收拢。
- `src/views/AI/Layout.vue`、`src/views/AI/Chat.vue`、`src/components/AI/PromptBar.vue`（及 AI 其余子页）：卸载背景与 3D 球、全中文侧栏、极简空态与合流输入区。
- `src/views/User/Index.vue`、`src/views/Community/Index.vue`：卸载背景、收拢重复/低频顶部按钮至「更多」菜单、统一纯色 1px 细线卡片。

---

### Task 1: 极简模式核心状态 `useMinimalMode` + 单元测试

**Files:**
- Create: `src/composables/useMinimalMode.ts`
- Test: `src/composables/__tests__/useMinimalMode.spec.ts`

- [ ] **Step 1: 编写失败单测 `useMinimalMode.spec.ts`**
  覆盖 `isMinimalExcludedRoute`（`/`、`/login`、`/login?redirect=/ai`、`/message-wall`、`/message-wall/` 返回 `true`；`/practice`、`/practice/drill`、`/ai`、`/ai/rag`、`/user`、`/community` 返回 `false`），以及 `normalizeMinimalPreference`、`setMinimalPreference`、`toggleMinimalMode` 和 `storage` 读写容错。
- [ ] **Step 2: 运行 `npx vitest run src/composables/__tests__/useMinimalMode.spec.ts` 确认失败**
- [ ] **Step 3: 实现 `src/composables/useMinimalMode.ts`**
  - `MINIMAL_STORAGE_KEY = 'ez-app-minimal'`
  - 纯函数 `isMinimalExcludedRoute(path: string): boolean`、`normalizeMinimalPreference(raw: unknown): boolean`
  - 单例 `minimalPreference`、`setMinimalPreference`、`toggleMinimalMode`
  - `useMinimalMode()` 结合 `useRoute()` 暴露 `minimalPreference`、`isExcludedRoute`、`isMinimalActive`、`toggleMinimalMode`、`setMinimalPreference`。
- [ ] **Step 4: 重跑单测确认全部通过**

---

### Task 2: 全局极简样式基座 `minimal.css`、`App.vue`、`SpecularButton` 与 `MinimalMoreMenu`

**Files:**
- Create: `src/assets/minimal.css`
- Create: `src/components/common/MinimalMoreMenu.vue`
- Modify: `src/assets/main.css`
- Modify: `src/App.vue`
- Modify: `src/components/button/SpecularButton.vue`

- [ ] **Step 1: 创建 `src/assets/minimal.css` 并在 `src/assets/main.css` 导入**
  定义 `html[data-minimal='1']` 亮/暗令牌、禁用 `body::before` 光晕、退化 `.glass`/`.glass-lite`/`BorderGlow`/`ShinyText`/`SpecularButton`/`MagicBento`、隐藏 `.plan-float`、统一收敛各工作台子页的英文装饰眉标和巨型 Hero。
- [ ] **Step 2: 更新 `src/App.vue`**
  调用 `useMinimalMode()`，同步 `<html data-minimal="1">`，在 `isMinimalActive` 时为 `PetWidget` 添加 `.pet-behind-veil`。
- [ ] **Step 3: 更新 `src/components/button/SpecularButton.vue`**
  监听/判断极简态，在 `html[data-minimal='1']` 下暂停 WebGL 高光画布绘制，保持纯 CSS 轻量交互。
- [ ] **Step 4: 创建 `src/components/common/MinimalMoreMenu.vue`**
  实现点击外部关闭、`Esc` 关闭、左/右对齐防出屏、状态圆点/计数徽章和暴露 `close()` 方法。

---

### Task 3: 顶部导航栏改造与全断点响应式（`Header.vue`）

**Files:**
- Modify: `src/views/Header.vue`

- [ ] **Step 1: 新增「极简」模式按钮及排除页轻提示**
  接入 `useMinimalMode()`，提供宽屏胶囊（图标+「极简」）和窄屏紧凑形态；在排除页点击开启时展示 2.5 秒提示气泡。
- [ ] **Step 2: 实现极简态贴顶 56px 扁平顶栏**
  `isMinimalActive` 时采用贴顶全宽扁平顶栏与直白文字导航条（隐藏桌宠开关）。
- [ ] **Step 3: 实现全断点响应式（桌面 / 平板 768-1023px / 手机 <768px 抽屉菜单）**
  手机端顶栏保留 `EZ-Up` + 极简开关 + 主题切换 + `☰` 抽屉菜单按钮，抽屉承载全部 6 项导航及桌宠/全屏/账号操作并在路由跳转后自动关闭。

---

### Task 4: 首页全断点响应式布局修复

**Files:**
- Modify: `src/components/home/useAppleScrollReveal.ts`
- Test: `src/components/home/__tests__/useAppleScrollReveal.spec.ts`
- Modify: `src/views/Home.vue`
- Modify: `src/components/home/HomeFeatureShowcase.vue`
- Modify: `src/components/home/ShowcaseActIntro.vue`
- Modify: `src/components/home/ShowcaseActCards.vue`
- Modify: `src/components/home/ShowcaseActAiCoach.vue`
- Modify: `src/components/home/ShowcaseActWorkflow.vue`
- Modify: `src/components/home/ShowcaseActFinale.vue`

- [ ] **Step 1: 为 `computeMotionScaleForViewport` 编写单测并实现到 `useAppleScrollReveal.ts`**
  验证 `>=960 -> 1`、`640..959 -> 0.45`、`<640 -> 0.2`，并应用于 `split-left` / `split-right` / `step` 水平偏移。
- [ ] **Step 2: 修复 `Home.vue` 与 `HomeFeatureShowcase.vue`**
  消除 `.slot` / `.home-showcase` 负边距溢出、改 `100svh` 兜底与矮屏适配防止 Hero 与下滑提示重叠、修复页脚手机号展开行换行。
- [ ] **Step 3: 修复五幕展示组件断点**
  - `ShowcaseActIntro`：响应式粒子标题高度 + 手机静态高清标题 + Bento 在 `<=960px` 重置 `colSpan/rowSpan` 与动态列数。
  - `ShowcaseActCards`：`<1040px` 统一切居中单列流式排版，`>=1040px` 流体列宽受控。
  - `ShowcaseActAiCoach` & `ShowcaseActWorkflow`：双栏转单栏断点提前至 `960px`，收紧画布高度与移动端留白。
  - `ShowcaseActFinale`：收缩 3D 工牌舞台高度并适配移动端 `LogoLoop`。
- [ ] **Step 4: 运行首页相关 Vitest 单测确认通过**

---

### Task 5: 刷题模块极简交互重构（10 个子页）

**Files:**
- Modify: `src/views/Practice/Layout.vue`
- Modify: `src/views/Practice/Drill.vue`
- Modify: `src/views/Practice/Subject.vue`
- Modify: `src/assets/minimal.css`（刷题其余 7 个子页统一样式规则）

- [ ] **Step 1: 重构 `Practice/Layout.vue`**
  极简态卸载 `AeroShards` 与罩层；左侧切直白中文分组导航（刷题练习 / 复习巩固 / 题库管理）；快速切科默认折叠为可展开行；适配 `--head-clear: 56px` 与移动端扁平子导航。
- [ ] **Step 2: 重构 `Practice/Drill.vue`**
  极简态默认收起右侧答题卡；顶栏精简为「科目+简短进度 / 三模式切换 / 答题卡 + 更多 ▾」；「更多 ▾」内收纳收藏、自动切题延迟（完整 `AutoNextControl`）、全屏专注（原沉静刷题）、分享至公共题库；底部仅突出主按钮「提交答案 / 下一题 →」与查看解析，去掉冗余翻卡链接。
- [ ] **Step 3: 优化 `Practice/Subject.vue` 及刷题全子页极简样式**
  科目卡片极简态突出「开始练习」，将共享/删除等低频按钮收拢进 `MinimalMoreMenu`；其余 7 个刷题子页通过 `minimal.css` 实现无背景、单行页头、去英文眉标与 1px 细线卡片。

---

### Task 6: AI 模块极简交互重构（6 个子页）

**Files:**
- Modify: `src/views/AI/Layout.vue`
- Modify: `src/views/AI/Chat.vue`
- Modify: `src/components/AI/PromptBar.vue`
- Modify: `src/assets/minimal.css`（AI 其余 5 个子页统一样式规则）

- [ ] **Step 1: 重构 `AI/Layout.vue`**
  极简态卸载 `AeroShards` 与罩层；侧边栏改全中文直白导航（`+ 新建对话` 主按钮 + `灵感画室` / `智能导题` / `个人知识库` / `扩展插件` / `模型与设置`），占位外链收拢至底部「其他」；移动端胶囊同步中文与 `--head-clear: 56px`。
- [ ] **Step 2: 重构 `AI/Chat.vue` 与 `PromptBar.vue`**
  极简态卸载 `CrystalizedBall` 3D 球与 `MagicBento`，改直白居中欢迎标题 + 4 个紧凑快捷提问按钮；去掉多余「可用模型 N 个」提示条与 `BorderGlow`，保留清晰 2 项高频工具（知识库 RAG 开关、上传文档入题库）+ 去火花扁平 `PromptBar`。
- [ ] **Step 3: 适配 AI 其余 5 个子页极简表现**
  `Images` / `Rag` / `Plugins` / `QuestionImport` / `Settings` 统一直白中文标题、去英文眉标/发光框、紧凑单行页头。

---

### Task 7: 用户中心与班级圈子极简重构

**Files:**
- Modify: `src/views/User/Index.vue`
- Modify: `src/views/Community/Index.vue`
- Modify: `src/assets/minimal.css`

- [ ] **Step 1: 重构 `User/Index.vue`**
  极简态卸载 `AeroShards` 与罩层；顶部 3 个 `SpecularButton` 收拢为 1 个主按钮（「学习计划」）+ `MinimalMoreMenu`（「更多 ▾」含修改资料、查看 3D 工牌、刷新数据）；全页卡片与子组件（热力图、饼图、学习计划、科目进度、个人档案）扁平 1px 细线化，底部重复按钮改紧凑文字链。
- [ ] **Step 2: 重构 `Community/Index.vue`**
  极简态卸载 `AeroShards` 与罩层；左侧栏去英文眉标与扫光；班级顶部栏收紧为单行信息 + 扁平页签，「复制邀请码 / 退出班级」收进右上角 `MinimalMoreMenu`；子面板统一扁平去噪。

---

### Task 8: 全量验证（单测 + 类型检查 + 生产构建 + 多断点浏览器实测）

- [ ] **Step 1: 运行 `npm run test`、`npm run type-check`、`npm run build`**，全部退出码为 0。
- [ ] **Step 2: 启动开发服务器并在真实浏览器验证**：
  - 首页在 `1440×900`、`1366×768`、`820×1180`、`390×844` 零横向溢出（`scrollWidth <= innerWidth`）、首屏零重叠、全息卡与 Bento 排版匀称、手机顶栏抽屉工作正常。
  - 顶栏极简开关在亮/暗色下的全站切换效果：在排除页（`/`、`/login`、`/message-wall`）保持原视觉且给出提示；在刷题、AI、用户、圈子页生效无背景、按钮收拢清晰且全部功能可操作。
