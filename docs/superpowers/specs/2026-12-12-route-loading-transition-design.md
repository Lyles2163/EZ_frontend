# EZ-Up 首屏开屏与路由切换加载动画设计方案（方案 A+）

- **日期**：2026-12-12
- **范围**：`EZ_frontend` 全局冷启动开屏、顶层模块路由切换遮罩、模块内子页面轻量过渡与导航意图预加载
- **视觉定位**：**Obsidian / Alabaster Glassmorphism（方案 A+ · 棱镜星环幕布，Header 常驻）**

---

## 1. 背景与目标

1. **首次进站体验**：此前 `index.html` 在主包下载、解析与首屏异步路由挂载完成前处于空白状态，且 `AeroShards` WebGL/WebGPU 初始化会造成首帧跳变。
2. **页面切换体验**：所有路由组件均按需懒加载，且多个顶层模块（首页、用户、刷题、AI、圈子）会在切换时卸载并重建 `AeroShards` GPU 管线，配合旧 `App.vue` 的 `mode="out-in"` 200ms 串行等待，导致切换时出现短暂卡顿或生硬闪屏。
3. **动效节拍要求**：
   - 顶层模块切换时提供 ≥0.4s 的高级感加载过渡，**且必须至少完整播放完一个自然动画周期后再优雅退场**，杜绝半路硬切的不自然感；
   - 若页面分包或首帧绘制尚未完成，平滑续播直到真实就绪；
   - 保持悬浮 `AppHeader` 在站内切换时常驻可见（`z-index: 100`），仅在首次冷启动时全屏覆盖（`z-index: 20000`）；
   - 刷题 / AI 内部子页面保持轻快响应，仅在重型子页加载偏慢（>160ms）时于内容区局部柔和展示加载态。

---

## 2. 视觉层级与主题规范

### 2.1 分层策略（与现有 z-index 严格无冲突）

| 层级 | 元素 | `z-index` | 说明 |
|---|---|---|---|
| 业务页面 | 各视图根容器（最高为留言墙 `90`） | `0 ~ 90` | 位于幕布之下，切换时由幕布无缝遮蔽 WebGL 重建 |
| 顶层切页幕布 | `RouteTransitionVeil`（方案 A+） | `95` | 精准盖住所有页面内容，同时让出顶部悬浮导航栏 |
| 悬浮导航栏 | `AppHeader` | `100` | 顶层切换时保持常驻可见，支持随时连点切换目标模块 |
| 顶部流光细丝 | `RouteTransitionVeil` 顶部 2px 进度条 | `110` | 贴合 `top: 0` 视口顶边（Header 在 `top: 24px / 12px`），不遮挡导航 |
| 冷启动开屏 | `#ez-boot-splash`（内联在 `index.html`） | `20000` | 覆盖整屏（含 `PetWidget: 9999` 与抽屉 `10000`），就绪后销毁 DOM |

### 2.2 模块视觉元数据（暗 / 亮双主题同步）

| 顶层分组 | 路径前缀 | 英文眉标（Eyebrow） | 中文标题 | 暗色强调色 | 亮色强调色 |
|---|---|---|---|---|---|
| `home` | `/` | `EZ-UP // PORTAL` | 首页 | `#a855f7` | `#7c3aed` |
| `user` | `/user` | `SCHOLAR HUB` | 用户中心 | `#38bdf8` | `#0284c7` |
| `practice` | `/practice` | `PRACTICE STUDIO` | 刷题工作台 | `#34d399` | `#059669` |
| `ai` | `/ai` | `NEURAL ATELIER` | EZ-AI 工作室 | `#818cf8` | `#4f46e5` |
| `community` | `/community` | `STUDY CIRCLE` | 学友圈子 | `#f59e0b` | `#d97706` |
| `message-wall` | `/message-wall` | `DRAFTING WALL` | 留言墙 | `#e4e4e7` | `#27272a` |
| `login` | `/login` | `IDENTITY GATE` | 身份验证 | `#fafafa` | `#18181b` |

---

## 3. 核心节拍与「完整一周期」状态机

### 3.1 顶层切换生命周期（`top-level`）

采用单周期同步编排，避免弧线与进度丝在半途被强制截断：

- **基准单周期 `VEIL_CYCLE_MS = 560`**：
  - `0 → 120ms`：雾面幕布平滑淡入，徽标微升落位，后台同步挂载目标页面组件；
  - `120 → 560ms`（净 `440ms`，满足 ≥0.4s）：
    - 星环镜面扫光弧以 `cubic-bezier(0.65, 0, 0.35, 1)` 完整绕行 `360°` 回到 12 点顶点；
    - 中央棱镜晶核完成一次完整的聚能收缩 → 凝光绽放；
    - 底部 148px 镜面进度丝同步从 `0%` 完整推进至 `100%`（若页面在第一周期结束时尚未就绪，进度丝停驻在 `88%` 并切入柔和呼吸巡航态）。
- **慢加载续播与自然收尾**：
  - 当路由解析（`afterEach`）完成并经历双 `requestAnimationFrame`（确保新页 DOM 首次绘制落盘）后，如果当前运行时间 `elapsed < VEIL_CYCLE_MS`，等待第一周期完整播完；
  - 若已进入慢加载巡航态（`elapsed >= VEIL_CYCLE_MS`），把进度条推满 `100%`，并给予 `SETTLE_MS = 120ms` 晶核定格凝光，再执行 `EXIT_MS = 240ms` 的轻雾放大淡出（`scale(1.03) + opacity: 0`）。
- **竞态与重定向处理**：
  - 每次顶层导航递增 `sessionId`；若在加载中再次点击新模块，立即就地更新目标模块配色与文案并重置一周期动画，旧导航回调因 `sessionId` 过期自动忽略；
  - 路由守卫重定向（如未登录进 `/ai` → `/login`）原地替换目标模块元数据，不重复闪屏；
  - 导航取消或报错（`onError`）时立即触发安全收尾退场，杜绝幕布卡死；
  - 兜底最大等待超时 `MAX_HOLD_MS = 8000`，极端弱网下强制放行。

### 3.2 首次冷启动开屏（`#ez-boot-splash`）

- 在 `index.html` 中使用同步内联 `<script>` 读取 `localStorage.getItem('ez-app-theme')`，首字节即写入 `<html data-theme="dark|light">`，彻底避免刷新亮色/暗色闪烁；
- 原生内联纯 HTML/CSS/SVG 开屏节点 `#ez-boot-splash` 立即渲染，至少完整播放 1 个开屏周期 `SPLASH_CYCLE_MS = 850ms`（完整 360° 轨道 + `EZ-UP` 流光掠过 + 进度光丝走满），同时等待 `router.isReady()` 与双 `rAF` 首帧渲染；
- 双条件达成（或触发 8s 超时保护）后添加 `.is-leaving` 执行 `320ms` 淡出微缩退场，结束后将开屏 DOM 与样式节点彻底移出文档，零常驻开销。

### 3.3 模块内子页面切换（`subpage`）

- 同顶层分组内跳转（如 `/practice/subject` → `/practice/drill`、`/ai` → `/ai/images`）不触发 A+ 幕布；
- 仅在顶部亮起 `2px` 模块强调色进度丝，并在 `Practice/Layout.vue` 与 `AI/Layout.vue` 的 `<RouterView>` 中应用 `200ms` 柔和淡入微位移过渡；
- 若异步子页加载超过 `SUBPAGE_DELAY_MS = 160ms` 尚未 `afterEach`，则将 `subpageSlowLoading` 置为 `true`，在 `.page-area` 内柔和呈现 `SubpageLoadingOverlay`（不遮挡侧边栏与 Header），并在加载完成后补足至少 `260ms` 最小可见时长防闪烁后淡出。

---

## 4. 性能与无障碍保障

1. **去掉 `App.vue` 顶层 `mode="out-in"` 200ms 阻塞**：让新路由组件在 A+ 幕布盖上后第一时间进入挂载和 WebGL 编译阶段，不白白多等 200ms。
2. **导航意图静默预加载（Intent Prefetch）**：`Header.vue` 在导航项 `pointerenter` / `focusin` 时静默调用目标顶层路由的 `import()`（单模块仅触发一次，自动去重吞错），显著降低真实点击后的分包耗时。
3. **纯 GPU 合成层动画**：所有加载动效仅使用 `transform` / `opacity`，绝不对 `backdrop-filter` 做 CSS `transition`。
4. **减少动态偏好降级**：`@media (prefers-reduced-motion: reduce)` 下关闭旋转与位移，缩短为极简淡入淡出（单周期降为 `180ms`）。

---

## 5. 模块结构与测试覆盖

| 文件 | 职责 |
|---|---|
| `index.html` | 同步主题防闪脚本 + 原生零延迟冷启动开屏 `#ez-boot-splash` |
| `src/composables/routeTransitionMeta.ts` | 顶层分组识别、模块元数据解析、导航类型判定（`initial` / `top-level` / `subpage` / `same`） |
| `src/composables/useRouteTransition.ts` | 过渡状态机（完整周期节拍、慢加载续播、重定向/竞态/错误安全释放、冷启动退场 `finishBootSplash`） |
| `src/components/common/RouteTransitionVeil.vue` | 方案 A+ 棱镜星环幕布（`z-index: 95`）与顶部 2px 镜面流光条（`z-index: 110`） |
| `src/components/common/SubpageLoadingOverlay.vue` | 刷题 / AI 重型子页慢加载局部轻盈加载遮罩 |
| `src/router/index.ts` | 注册路由守卫钩子与顶层模块预加载表 `prefetchTopModule` |
| `src/main.ts` | 挂载后在 `router.isReady()` + 首帧绘制完成时触发 `finishBootSplash` |
| `src/App.vue`、`src/views/Header.vue` | 挂载 `<RouteTransitionVeil />`、优化 `<RouterView>`、接入 hover/focus 静默预加载 |
| `src/views/Practice/Layout.vue`、`src/views/AI/Layout.vue` | 内部子路由轻柔过渡 + `<SubpageLoadingOverlay />` |
| `src/composables/__tests__/routeTransition.spec.ts` | 覆盖分组判定、完整一周期保底、慢加载续播、快速连点竞态、重定向、报错清理与子页 160ms 延迟触发的 Vitest 单测 |
