# 首页全断点响应式优化与全站极简模式设计文档

> 日期：2026-12-15  
> 分支：`dev`  
> 状态：待审阅

## 1. 背景与目标

当前项目存在两类核心体验问题：

1. **首页与顶部导航栏响应式布局不完善**：在矮屏笔记本（如 1366×768 / 1280×720）、平板/半屏分屏（768px–1039px）以及手机竖屏（<640px）下，存在顶部导航栏按钮挤压、首屏与“向下滑动探索”负边距重叠、`MagicBento` 跨列比例失衡、三张全息卡折成 2+1 不对称、3D 舞台过高、负边距引发横向溢出等问题。
2. **工作台页面视觉噪音与按钮过多**：刷题模块、AI 模块以及用户/圈子页面叠加了大量 WebGL 动态背景（`AeroShards`）、3D 球体、毛玻璃、流光边框（`BorderGlow`）、扫光标题（`ShinyText`）、镜面按钮（`SpecularButton`）以及平铺的高低频按钮，导致用户在专注使用时难以一眼定位核心功能，尤其是刷题页与 AI 页。

本次改造目标：

- **首页与顶栏全断点响应式重构**：覆盖大屏桌面、笔记本（含矮屏）、平板/半屏分屏、手机竖屏，消除横向溢出与内容重叠。
- **顶栏新增全局「极简模式」开关**：
  - 生效范围：**刷题模块（`/practice/*` 全部 10 个子页）**、**AI 模块（`/ai/*` 全部 6 个子页）**、**用户中心（`/user`）**、**班级圈子（`/community`）**。
  - 明确排除：**首页（`/`）**、**登录注册页（`/login`）**、**留言墙（`/message-wall`）**。
  - 核心原则：**去背景去装饰特效 + 分层收拢低频按钮 + 直白中文功能标签 + 100% 保留所有原有功能**，并跟随当前亮/暗主题切换。

---

## 2. 总体架构：双层降噪 + 全断点响应式

采用「**全局语义降噪基座 + 重点工作台分层交互重构**」双层架构：

```
顶部导航栏（Header.vue）
  ├── 全局极简开关 ──▶ useMinimalMode (localStorage['ez-app-minimal'])
  │                         │
  │                         ├── isMinimalExcludedRoute(path) ──▶ / , /login , /message-wall 返回 true
  │                         └── isMinimalActive = minimalPreference && !excluded
  │                                  │
  │                                  ├──▶ <html data-minimal="1">（排除页自动移除）
  │                                  ├──▶ 全局 CSS 令牌切换（纯白纸 / 纯深炭 + 1px 细线，关毛玻璃/光晕）
  │                                  ├──▶ App.vue 隐藏 PetWidget 与 StudyPlanFloatingWidget
  │                                  ├──▶ 共享视觉原语退化（BorderGlow / ShinyText / SpecularButton / MagicBento）
  │                                  ├──▶ 四大模块壳层卸载 AeroShards WebGL 背景
  │                                  └──▶ 重点工作台交互分层收拢（MinimalMoreMenu + 直白中文导航）
  └── 全尺寸响应式顶栏（Desktop / Tablet / Mobile 抽屉菜单）
```

---

## 3. 模块一：全局极简状态与共享视觉原语

### 3.1 `src/composables/useMinimalMode.ts`

新增独立 composable 与纯函数：

- `MINIMAL_STORAGE_KEY = 'ez-app-minimal'`
- `isMinimalExcludedRoute(path: string): boolean`：
  - 标准化路径（去掉 query/hash 及尾部多余斜杠），当路径等于 `/`、等于或前缀匹配 `/login`、等于或前缀匹配 `/message-wall` 时返回 `true`，其余返回 `false`。
- 模块级单例响应式状态 `minimalPreference = ref<boolean>(readInitialPreference())`：
  - 首次读取 `localStorage.getItem(MINIMAL_STORAGE_KEY) === '1'`，默认 `false`；对 `localStorage` 不可用/抛错做 `try/catch` 静默降级为内存态。
  - `setMinimalPreference(next: boolean)` / `toggleMinimalMode()`：更新状态并尝试写回 `localStorage`。
- `useMinimalMode()`：
  - 结合当前 `useRoute()` 返回：
    - `minimalPreference`: 只读 `Ref<boolean>`（用户开关意图）
    - `isExcludedRoute`: `ComputedRef<boolean>`
    - `isMinimalActive`: `ComputedRef<boolean>`（`minimalPreference.value && !isExcludedRoute.value`）
    - `toggleMinimalMode`, `setMinimalPreference`
- DOM 同步由 `App.vue` 统一维护（单一数据源，避免多处监听冲突）：
  - `watch(isMinimalActive, active => { if (active) document.documentElement.setAttribute('data-minimal', '1'); else document.documentElement.removeAttribute('data-minimal') }, { immediate: true })`
  - 当开启 `isMinimalActive` 时，`PetWidget` 叠加 `.pet-behind-veil` 隐藏，`StudyPlanFloatingWidget` 通过 `html[data-minimal='1'] .plan-float` 隐藏（用户中心页仍完整保留 `StudyPlanPanel` 与计划弹窗）。
  - 与 `data-calm-drill='1'`（沉静全屏刷题）和平共存：进入沉静刷题隐藏顶栏与侧栏；按 `Esc` 或点击退出沉静后，仍保持极简刷题态。

### 3.2 极简色彩与表面令牌（`src/App.vue` + 独立样式表 `src/assets/minimal.css`）

引入专用全局样式 `src/assets/minimal.css`（在 `src/assets/main.css` 中导入），所有规则严格限定在 `html[data-minimal='1']` 作用域内，确保正常模式与排除页面零污染：

- **亮色极简**（`html[data-minimal='1']:not([data-theme='dark'])`）：
  - `--bg-base: #ffffff`
  - `--bg-elevated: #ffffff`
  - `--min-surface: #f7f7f8`
  - `--min-surface-hover: #eff0f2`
  - `--min-border: rgba(15, 23, 42, 0.11)`
  - `--min-border-strong: rgba(15, 23, 42, 0.24)`
  - `--text-primary: #111827`
  - `--text-secondary: #4b5563`
  - `--text-muted: #6b7280`
  - `--primary-500: #18181b`、`--primary-contrast: #ffffff`
- **暗色极简**（`html[data-minimal='1'][data-theme='dark']`）：
  - `--bg-base: #111214`
  - `--bg-elevated: #18191d`
  - `--min-surface: #18191d`
  - `--min-surface-hover: #22242a`
  - `--min-border: rgba(255, 255, 255, 0.10)`
  - `--min-border-strong: rgba(255, 255, 255, 0.24)`
  - `--text-primary: #f3f4f6`
  - `--text-secondary: #a1a1aa`
  - `--text-muted: #71717a`
  - `--primary-500: #f4f4f5`、`--primary-contrast: #111214`
- **全局视觉降噪**：
  - `html[data-minimal='1'] body::before { opacity: 0 !important; display: none; }`
  - `html[data-minimal='1'] .glass`, `html[data-minimal='1'] .glass-lite`：移除 `backdrop-filter` 和厚阴影，改实色背景 + `1px solid var(--min-border)`。
  - `html[data-minimal='1'] .main-content`：极简贴顶顶栏高 `56px`，`padding-top` 收窄至 `56px`。

### 3.3 共享视觉原语自动极简退化

无需在 20+ 页面重复写两份模板，直接在共享原语层支持极简态：

- **`BorderGlow.vue`**：在 `html[data-minimal='1']` 下隐藏 `::before`、`::after`、`.edge-light` 伪元素发光层，清除厚重 `box-shadow`，改为 `background: var(--bg-elevated); border: 1px solid var(--min-border); border-radius: 12px;`。
- **`ShinyText.vue`**：在 `html[data-minimal='1']` 下关闭线性渐变扫光动画，恢复为静态高对比实色文字（`background: none; -webkit-text-fill-color: currentColor; color: var(--text-primary); animation: none;`）。
- **`SpecularButton.vue`**：在 `html[data-minimal='1']` 下隐藏内置 WebGL 高光画布容器（通过检测 `data-minimal='1'` 跳过/暂停 RAF 高光绘制），渲染为清晰的实心/描边扁平圆角按钮（`border-radius: 8px`）。
- **`MagicBento.vue`**：在 `html[data-minimal='1']` 下关闭光斑、星尘粒子、3D 倾斜和磁吸位移，卡片渲染为干净 1px 线框数据卡片（用于用户页、圈子页 KPI 指标）。

### 3.4 通用轻量收拢菜单：`src/components/common/MinimalMoreMenu.vue`

- Props：
  - `label?: string`（默认 `'更多'`）
  - `align?: 'left' | 'right'`（默认 `'right'`，防小屏右侧截断）
  - `badge?: string | number | null`（可选状态点或提示数）
- 交互：
  - 点击触发按钮切换展开；点击组件外部或按下 `Esc` 自动关闭；暴露 `close()` 给插槽内按钮在执行完动作后收起菜单。
  - 样式采用干净 `1px solid var(--min-border-strong)` 纯色面板，无毛玻璃与夸张阴影，支持键盘可访问性（`aria-expanded`、`aria-haspopup="menu"`）。

---

## 4. 模块二：顶部导航栏改造与全断点响应式（`src/views/Header.vue`）

### 4.1 新增「极简」模式切换按钮

- 位置：右侧 `actions` 工具组首位（位于桌宠按钮之前，最高优先级易发现）。
- 形态：
  - 宽屏（`>= 1024px`）：清晰胶囊按钮（简洁极简线条图标 + 文案「极简」），开启时实心反色高亮（`is-active`），未开启为描边/轻底。
  - 平板（`768px–1023px`）与手机（`< 768px`）：紧凑圆/胶囊形态（仅图标或极短标签），悬停 `title` 与 `aria-label` 清晰标注状态。
  - 在排除页（首页/登录/留言墙）开启极简开关时，按钮高亮并展示轻量提示气泡（2.5 秒自动消失）：「已开启极简模式，将在刷题 / AI / 用户 / 圈子页生效」。

### 4.2 极简态顶栏布局

当 `isMinimalActive` 为 `true` 时：

- `.app-header` 由居中悬浮胶囊（`top: 24px; border-radius: 999px; max-width: 900px`）变为**全宽贴顶 56px 扁平栏**（`top: 0; left: 0; transform: none; width: 100%; max-width: none; height: 56px; border-radius: 0; border-bottom: 1px solid var(--min-border); background: var(--bg-elevated)`）。
- 主导航切换为干净无果冻弹跳的文字链接/扁平标签（选中项底部 2px 指示线或浅底加粗）。
- 极简态隐藏「显示/隐藏桌宠」图标（因极简态已自动隐藏桌宠，减少顶栏无效按钮）。

### 4.3 顶栏全断点响应式（正常模式 & 极简模式通用）

- **`>= 1024px`**：完整显示 Logo + 6 个导航项 + 极简开关 + 桌宠/全屏/主题/用户。
- **`768px – 1023px`（平板/半屏分屏）**：
  - 正常态顶栏宽放宽为 `width: min(96vw, 940px)`，收紧 `.header-container` 内边距与 `gap`；`JellyRadio` 改为 `size="sm"` + `:gap="4"`。
  - 隐藏 `.user-name` 仅保留头像；极简按钮收紧为紧凑图标按钮，确保单行完整排布不截断。
- **`< 768px`（手机端）**：
  - 顶栏保留单行精简区：左 `EZ-Up` 品牌标识，右「极简开关」「主题切换」「菜单按钮 ☰」（共 3 个清晰触控目标）。
  - 点击 ☰ 展开固定在顶栏下方的清晰下拉菜单面板，包含：6 个主导航大触控行 + 分隔线 + 桌宠切换（非极简态）/ 全屏 / 个人中心与登录退出操作；路由切换或点击遮罩层自动收起。

---

## 5. 模块三：首页全断点响应式布局修复

仅调整响应式布局与视口适配，保持首页完整视觉表现，不启用极简模式。

### 5.1 断点定义

- 大屏桌面：`>= 1200px`
- 笔记本：`960px – 1199px`
- 平板 / 浏览器半屏分屏：`640px – 959px`
- 手机竖屏：`< 640px`
- 矮屏高度适配：`max-height: 760px`

### 5.2 逐区块修复清单

1. **消除全局横向溢出（`Home.vue` & `HomeFeatureShowcase.vue`）**：
   - `Home.vue` 根容器 `.home-page` 添加 `overflow-x: clip; width: 100%;`；`.slot` 去掉 `padding: 40px 20px; display: grid; place-items: center;`，改为 `display: block; width: 100%; padding: 0;`。
   - `HomeFeatureShowcase.vue` 去掉 `.home-showcase` 的 `width: calc(100% + 40px); margin-left: -20px; margin-right: -20px; margin-bottom: -40px;`，改为 `width: 100%; margin: 0; overflow-x: clip;`。
2. **首屏 Hero 与下滑引导防重叠（`Home.vue` & `HomeFeatureShowcase.vue`）**：
   - `.hero` 改为 `min-height: calc(100svh - 96px)`（兜底 `100vh`，平板 `-88px`、手机 `-72px`），增加安全上下内边距 `padding: 20px 20px clamp(68px, 10vh, 104px)`。
   - `.hero-title-stage` 改为 `width: min(680px, 92vw); height: clamp(88px, 19vw, 196px);`。
   - `.scroll-cue-wrap` 取消固定的 `margin-top: -110px`，改为 `margin-top: clamp(-68px, -7vh, -44px); margin-bottom: 12px;`；在 `@media (max-height: 760px)` 下进一步收紧 `.hero` 的 `gap`、`.hero-title-stage` 高度与 `.hero-actions` 上边距，并使 `.scroll-cue-wrap` 在极矮屏（`max-height: 640px`）回到自然流 `margin-top: 0`，彻底杜绝与累计注册徽章重叠。
3. **第 1 幕 `ShowcaseActIntro.vue`**：
   - `.header-particle-title` 高度改为 `clamp(64px, 11vw, 124px)`；当视口 `< 640px`（通过响应式媒体查询状态 `isCompactViewport` 判断）直接展示高清静态标题 `.title-fallback--solid` 替代密集粒子 Canvas，防止小屏糊成一团。
   - `.manifesto-canvas` 高度收敛至 `clamp(88px, 17vw, 206px)`，手机端隐藏或柔和折行 `.stage-whisper`。
   - `bentoItems` 响应视口列数：当视口 `<= 960px` 时自动去掉 `colSpan: 2` / `rowSpan: 2`（统一为 `1×1` 均衡卡片）并传 `:columns="isPhone ? 1 : isTablet ? 2 : 4"` 与紧凑 `:row-height="isPhone ? 156 : isTablet ? 176 : 196"`，消除 2 列/1 列时的巨型空洞卡。
4. **第 2 幕 `ShowcaseActCards.vue`**：
   - `>= 1040px`：维持 3 列等宽居中布局，`:width="cardWidth"` 按列宽流体受控（桌面 322，1040–1160px 收敛到 286），保证不挤出容器。
   - `< 1040px`：统一改为**居中单列流式布局**（`grid-template-columns: 1fr`，卡片宽 `min(336px, calc(100vw - 44px))`），彻底消除 720px–920px 区间「2+1 孤儿卡」失衡；同时在 `useAppleScrollReveal` 里 `sameRow` 自然为 `false`，发牌退化为优雅垂直淡入。
5. **第 3 / 4 幕 `ShowcaseActAiCoach.vue` & `ShowcaseActWorkflow.vue`**：
   - 双栏切换单栏的断点从 `820px` 提升至 `960px`，平板与浏览器半屏分屏时直接上下排，避免文字被压成窄条。
   - `.orb-canvas-wrap` 与 `.electric-canvas-wrap` 在 `<= 960px` 时收敛为 `height: clamp(220px, 56vw, 330px); max-width: min(360px, 88vw);`。
   - 手机端收紧 `.apple-act` 纵向 padding（`64px 16px 76px`）与 `.apple-header` 底部间距（`32px`）。
   - `useAppleScrollReveal.ts` 新增纯函数 `computeMotionScaleForViewport(viewportWidth: number): number`（`>= 960px` 返回 `1`，`640–959px` 返回 `0.45`，`< 640px` 返回 `0.2`），自动按比例收敛 `split-left`、`split-right`、`step` 的水平入场偏移，避免窄屏侧边裁切。
6. **第 5 幕 `ShowcaseActFinale.vue` & 底部页脚**：
   - `.lanyard-theatre` 高度改为 `clamp(380px, 60vh, 660px)`，手机端 `< 640px` 改为 `clamp(340px, 50vh, 430px)`，减少大片留黑。
   - 页脚 `.footer-phone-row` 增加 `flex-wrap: wrap`，手机端居中换行展示手机号与复制按钮，永不撑宽页面。

---

## 6. 模块四：刷题模块极简重构（`/practice/*`，全部 10 个子页）

### 6.1 壳层与左侧导航（`src/views/Practice/Layout.vue`）

- 极简态下 `v-if="!isCalmDrill && !isMinimalActive"` 卸载 `AeroShards` 与 `practice-bg-scrim`，壳层顶部净空 `--head-clear` 收窄为 `56px`（贴合扁平顶栏）。
- 左侧导航在 `isMinimalActive` 时替换为**直白中文分组清单**（替代磁吸 `LineSidebar` 与 `PRACTICE STUDIO` 英文眉标）：
  - 分组 1「**刷题练习**」：科目总览、专注练习、编程题 OJ
  - 分组 2「**复习巩固**」：错题本、收藏本、知识图谱
  - 分组 3「**题库管理**」：我的题库、删除题库、（管理员）共享审核
- 「快速切科」在极简态默认折叠为紧凑可展开行（`切换科目 · 当前：XX ▾`），点击展开科目清单，大幅减少同屏按钮数量。
- 移动端（`< 768px`）横向子导航条同步沿用极简纯色细边框与 `--head-clear: 56px`。

### 6.2 专注练习页（`src/views/Practice/Drill.vue`）

- 进入极简模式时，右侧答题卡默认收起（点击顶栏「答题卡」按钮随时展开/收起，记住用户手动点击态）。
- **顶部控制条精简为 3 组核心区**：
  1. 左：静态粗体科目名 + 一行精简进度（`共 N 题 · 正确率 X%`）
  2. 中：干净分段模式条（`顺序练习` / `智能练习` / `背题翻卡`）
  3. 右：仅直接展示 **「答题卡 (N)」** 与 **「更多 ▾」**（`MinimalMoreMenu`）
- **「更多 ▾」内完整保留全部次级功能**：
  - 收藏 / 取消收藏当前题（带 `★ / ☆` 状态）
  - 自动切题延迟（完整内嵌 `AutoNextControl` 的全部档位：关闭 / 1.5s / 3s / 5s）
  - 全屏专注（即原「沉静刷题」开关，进入后仍支持 `Esc` 退出并恢复极简态）
  - 分享至公共题库（个人题库时展示当前审核状态与提交弹窗入口）
- **底部答题操作区**：
  - 去掉 `SpecularButton` 炫光，改高对比扁平主按钮「**提交答案**」；判分后显示「**下一题 →**」与「查看解析」；待自评时显示「完成自评」；移除底部重复的「直接切换背题翻卡 ↗」链接。

### 6.3 其余 9 个刷题子页

覆盖 `Subject.vue`、`Wrong.vue`、`Favorite.vue`、`KnowledgeGraph.vue`、`Manage.vue`、`SubjectDelete.vue`、`OjList.vue`、`OjProblem.vue`、`ShareReview.vue`：

- 自动通过 `minimal.css` + 共享原语消除所有 `BorderGlow`、`ShinyText`、英文装饰眉标（`.eyebrow` / `.hero-eyebrow` / `.oj-eyebrow` 等在极简态隐藏）和毛玻璃。
- `Subject.vue` 的 Hero 大横幅收缩为单行清晰标题栏；每个科目卡片在极简态只突出 1 个主按钮「开始练习」，「共享至公共库 / 删除个人题库」等低频操作收进卡片右上角 `MinimalMoreMenu`（「⋯」）。
- 其余列表/管理/OJ/知识图谱页同步压平大横幅为单行页头，保持按钮层次清晰、功能 100% 可用。

---

## 7. 模块五：AI 模块极简重构（`/ai/*`，全部 6 个子页）

### 7.1 壳层与左侧导航（`src/views/AI/Layout.vue`）

- 极简态下 `v-if="!isMinimalActive"` 卸载 `AeroShards` 与 `ai-bg-scrim`，顶部净空 `--head-clear` 收窄为 `56px`。
- 左侧边栏在 `isMinimalActive` 下替换 `LineSidebar` 与中英混排导航为**全中文直白入口**：
  - 顶部主按钮：**`+ 新建对话`**
  - 功能列表：**`灵感画室`**、**`智能导题`**、**`个人知识库`**、**`扩展插件`**、**`模型与设置`**
  - 原 `See plans and pricing` / `Help` 两个占位外链在极简态收进侧栏底部折叠「其他」菜单，避免干扰视线。
  - 下方保留干净 1px 分隔的 `ConversationList` 历史会话列表。
  - 移动端（`< 768px`）横向胶囊导航在极简态同步使用直白中文标签与 `--head-clear: 56px`。

### 7.2 AI 对话页（`src/views/AI/Chat.vue`）

- **空态欢迎区**：`v-if="!isMinimalActive"` 直接卸载 `CrystalizedBall` 3D 球与 `MagicBento`；极简态展示清爽居中的「**有什么可以帮你？**」+ 4 个单行/双列扁平快捷示例按钮（直接点选发问，一眼看出 AI 支持解题思路、文档导题、知识库溯源、刷题教练）。
- **底部输入区合流减负**：
  - 去掉外层 `BorderGlow` 发光边框，使用简洁 `1px solid var(--min-border-strong)` 纯色圆角容器。
  - 去掉上方冗余的「可用模型 N 个」状态文案（模型选择器本身已展示模型）；保留简洁明了的 2 个直白工具胶囊：**`知识库增强（RAG）：开/关`** 与 **`上传文档入题库`**，其余全部对话功能（附件、模型选择、思考深度、语音输入、发送/停止）保留在 `PromptBar` 中，并在极简态关闭 `PromptBar` 的粒子火花与弹性挤压动效。

### 7.3 其余 5 个 AI 子页

覆盖 `Images.vue`、`Rag.vue`、`Plugins.vue`、`QuestionImport.vue`、`Settings.vue`：

- 去掉所有 `BorderGlow`、`ShinyText`、英文眉标与渐变背景，大 Hero 卡收紧为单行直白中文页头（`灵感画室`、`个人知识库`、`扩展插件`、`智能导题`、`模型与设置`）。
- 保留全部核心表单、生图、文档入库、插件开关与自定义服务商管理功能，低频辅助按钮视觉弱化或收拢。

---

## 8. 模块六：用户中心与班级圈子极简重构

### 8.1 用户中心（`src/views/User/Index.vue` 及 `components/user/*`）

- 极简态 `v-if="!isMinimalActive"` 卸载 `AeroShards` 与 `user-bg-scrim`。
- 顶部个人身份卡扁平化：右侧并排的 3 个 `SpecularButton` 收拢为 **1 个主按钮（「学习计划」）+ 1 个「更多 ▾」（`MinimalMoreMenu`）**，菜单内含「修改个人资料 / 头像」「查看 3D 电子工牌」「刷新数据」。
- 4 格统计（`MagicBento`）、贡献热力图（`ActivityHeatmap`）、专注时长饼图（`FocusDistributionCard`）、学习计划面板（`StudyPlanPanel`）、科目掌握进度与个人档案双栏全部退化为 1px 细线白纸/暗灰卡片；极简态去掉英文眉标与底部和顶部重复的大块按钮（改紧凑文字链）。

### 8.2 班级圈子（`src/views/Community/Index.vue` 及 `components/community/*`）

- 极简态 `v-if="!isMinimalActive"` 卸载 `AeroShards` 与 `cm-bg-veil`。
- 左侧栏去英文眉标与扫光，保持紧凑清晰的「+ 创建班级 / 邀请码入班」、我的班级清单、朋友圈/留言墙入口与发现公开班级。
- 右侧班级头部压平为简洁信息栏 + 扁平页签（`班级练习` / `排行榜` / `朋友圈` / `成员`），「复制邀请码」「退出班级」收进右上角 `MinimalMoreMenu`（「更多 ▾」）；4 格指标与 4 个子面板（`ClassAssignmentsPanel`、`ClassLeaderboardPanel`、`MomentsFeedPanel`、`ClassMembersPanel`）统一去发光与毛玻璃，完整保留所有发帖、打卡、随堂练习、成员管理功能。

---

## 9. 边界处理与测试验收

### 9.1 边界与容错

1. **排除路由隔离**：在 `/`、`/login`、`/message-wall` 与生效页间切换时，`<html data-minimal>` 实时同步，绝不残留；排除页保持 100% 原始视觉与布局。
2. **WebGL 资源清理**：通过 `v-if="!isMinimalActive"` 控制 `AeroShards` 与 `CrystalizedBall` 挂载，切换极简态时干净释放 WebGL 上下文，退出极简态自动重建。
3. **存储容错**：`localStorage` 不可用或配额异常时静默降级为内存状态，不抛未捕获错误。
4. **沉静刷题联动**：极简态通过「更多 → 全屏专注」进入 `calmFocus`，按 `Esc` 退出后恢复极简刷题界面，互不覆盖。
5. **移动端菜单边界**：顶栏手机抽屉在路由变化后自动关闭；`MinimalMoreMenu` 右对齐弹出并限制最大宽度，防止窄屏横向溢出。

### 9.2 自动化测试与真实浏览器验收

1. **新增单元测试（Vitest）**：
   - `src/composables/__tests__/useMinimalMode.spec.ts`：覆盖 `isMinimalExcludedRoute`（`/`、`/login`、`/login?redirect=...`、`/message-wall`、`/practice/drill`、`/ai/rag`、`/user`、`/community`）、持久化读写、存储异常降级与开关切换。
   - `src/components/home/__tests__/useAppleScrollReveal.spec.ts`：补充窄屏位移收敛因子 `computeMotionScaleForViewport` 单测。
2. **全量构建与测试验证**：执行 `npm run test`、`npm run type-check`、`npm run build`。
3. **多视口真实浏览器验证**：
   - 视口：`1440×900`（桌面）、`1366×768`（矮屏笔记本）、`820×1180`（平板/半屏分屏）、`390×844`（手机竖屏）。
   - 验证项：首页各视口 `document.documentElement.scrollWidth <= window.innerWidth`（零横向溢出）、首屏与下滑引导无重叠、卡片无孤儿/挤压、顶栏在所有宽度不裁切；极简模式开启后刷题/AI/用户/圈子在亮暗色下清晰无背景且功能完整、首页/登录/留言墙不受影响。
