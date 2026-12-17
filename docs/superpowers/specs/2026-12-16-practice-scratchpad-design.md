# 刷题页可拖拽悬浮草稿纸设计

- **日期**：2026-12-16
- **范围**：`EZ_frontend` 刷题模块专注练习页（`/practice/drill`）与编程题 OJ 详情页（`/practice/oj/:id`）
- **后端影响**：**零后端改动**，全部草稿与用户偏好均持久化在前端 `localStorage`
- **核心文件**：
  - `src/components/practice/scratchpad/types.ts`
  - `src/components/practice/scratchpad/geometry.ts`
  - `src/components/practice/scratchpad/storage.ts`
  - `src/components/practice/scratchpad/history.ts`
  - `src/components/practice/scratchpad/renderer.ts`
  - `src/components/practice/ScratchpadWindow.vue`
  - `src/views/Practice/Drill.vue`、`src/views/Practice/OjProblem.vue`

---

## 1. 背景与目标

用户在刷选择题、计算题、推导题以及 OJ 算法题时，常常需要随时画图（如状态转移表、树/图结构、矩形框图、公式演算）。当前刷题页缺少内置演算工具，不得不切出浏览器或找实体草稿纸，打断专注节奏。

本次改动在专注练习页（`Drill.vue`）与 OJ 编程题页（`OjProblem.vue`）接入同一套**轻量、零外部依赖、前端本地缓存的悬浮草稿纸**：

1. **可拖拽、可调大小、可折叠的悬浮窗口**：自由摆放至不遮挡题干与代码编辑器的位置，支持收起为紧凑胶囊，随时展开继续演算。
2. **标准草稿绘图工具集**：自由画笔、橡皮擦、直线、箭头、矩形、椭圆/圆，支持颜色选择（含自适应墨色与自定义取色）、粗细调节、纸底切换（方格/点阵/空白）、撤销/重做与可撤销清空。
3. **按题目独立前端本地缓存**：不改动后端，基于 `localStorage` 按题号隔离保存草稿（带 LRU 上限与容量溢出降级保护），切换题目自动切换草稿，刷新或回看原题内容不丢失。
4. **全视觉模式一致适配**：兼容标准亮色玻璃、暗色玻璃、极简扁平模式与沉静黑白纸夜全屏模式，兼容桌面端鼠标/触控板与移动端触屏/手写笔。

---

## 2. 技术方案与核心架构

### 2.1 方案选型：矢量指令模型 + HTML5 2D Canvas 渲染

每条笔画与几何图形均保存为轻量 JSON 矢量指令（而非位图 PNG / `ImageData`），渲染层采用 HiDPI 感知的透明 HTML5 `<canvas>`，纸底网格由 CSS 背景承载：

- **缩放永不模糊、不裁切**：窗口调整尺寸或切换亮暗/沉静主题时，按最新 `devicePixelRatio` 重绘所有矢量指令，线条始终清晰。
- **橡皮擦不破坏纸底网格**：橡皮擦指令使用 `globalCompositeOperation = 'destination-out'` 仅擦除透明画布上的墨迹层，底层 CSS 方格/点阵纸纹完整保留。
- **撤销/重做与本地存储极轻量**：历史栈保存指令列表快照而非位图；单题草稿通常仅数 KB，可轻松在 `localStorage` 缓存数十道题。
- **零外部依赖、纯逻辑可单测**：几何约束、存储 LRU、历史状态机、渲染器全部为纯 TypeScript 模块，可在仓库既有 Node Vitest 环境中完整单测。

### 2.2 模块边界划分

| 模块 | 职责 | 外部依赖 |
|---|---|---|
| `scratchpad/types.ts` | 工具、图元、颜色/粗细常量、窗口几何与持久化契约类型 | 无 |
| `scratchpad/geometry.ts` | 视口边界裁剪、8 方向缩放计算、点抽稀、Shift 图形约束、箭头几何、主题墨色解析、快捷键目标过滤 | 无（纯函数） |
| `scratchpad/storage.ts` | `localStorage` 草稿读写（LRU 30 题 + 配额溢出重试降级）、工具偏好读写、快速检测某题是否存在草稿 | 注入式 `StorageLike`（默认 `window.localStorage`） |
| `scratchpad/history.ts` | 撤销/重做状态机（上限 50 步）、可撤销清空、切题重置 | 仅依赖 `types.ts` |
| `scratchpad/renderer.ts` | HiDPI Canvas 2D 矢量重绘（平滑二次贝塞尔画笔、`destination-out` 橡皮擦、直线/箭头/矩形/椭圆及拖拽实时预览） | 依赖 `CanvasRenderingContext2D` 最小接口与 `geometry.ts` |
| `ScratchpadWindow.vue` | `<Teleport to="body">` 悬浮窗 UI：拖拽、8 向缩放、最小化胶囊、工具栏、Canvas 指针绘制、快捷键、主题适配 | 组合上述纯模块与 `useTheme` |

---

## 3. 数据模型与交互细节

### 3.1 矢量图元结构

```ts
export type ScratchpadTool = 'pen' | 'eraser' | 'line' | 'arrow' | 'rect' | 'ellipse'
export type PaperStyle = 'grid' | 'dot' | 'blank'

export interface Point {
  x: number
  y: number
}

export type ScratchpadItem =
  | { kind: 'pen'; color: string; width: number; points: Point[] }
  | { kind: 'eraser'; width: number; points: Point[] }
  | { kind: 'line' | 'arrow' | 'rect' | 'ellipse'; color: string; width: number; start: Point; end: Point }
```

- **颜色规范**：
  - `'auto'`（自适应墨色）：亮色/沉静白纸解析为 `#18181b`，暗色/沉静墨夜解析为 `#f4f4f5`。
  - 5 个高对比预设色：红 `#ef4444`、蓝 `#2563eb`、绿 `#059669`、橙 `#f59e0b`、紫 `#9333ea`。
  - 1 个自定义 `<input type="color">` 取色入口。
  - 当前为橡皮擦时，点击任意颜色自动切回上次使用的非橡皮擦工具（默认 `pen`），减少多一步点击。
- **粗细规范**：
  - 画笔与图形共用 `penWidth`：预设 `[2, 4, 7, 12]`，滑块范围 `1 ~ 20`（默认 `3`）。
  - 橡皮擦独立使用 `eraserWidth`：预设 `[10, 16, 24, 32]`，滑块范围 `8 ~ 40`（默认 `18`）。
- **Shift 形状约束**：
  - 绘制 `rect` / `ellipse` 时按住 `Shift`：锁定 1:1 正方形 / 正圆，保持拖拽象限方向。
  - 绘制 `line` / `arrow` 时按住 `Shift`：吸附至最近 45° 整数倍角度。

### 3.2 悬浮窗拖拽、缩放与折叠

- **层级与传送**：`<Teleport to="body">`，`z-index: 145`（高于全局顶栏 `100/120`，低于判分弹窗 `160`、共享审核弹窗 `1260` 与桌宠 `9999`），确保不因页面路由切换 `transform` 破坏 `position: fixed`，且在沉静全屏（`documentElement.requestFullscreen()`）下正常可见。
- **默认位置与尺寸**：
  - 桌面端默认 `460 × 340px`，右下角安全留白 `24px`；最小尺寸 `320 × 260px`。
  - 移动端（`<= 680px`）默认宽 `min(100vw - 20px, 460px)`、高 `min(52vh, 340px)`，停靠下方安全区，依然支持拖拽与调整高度。
  - 每次拖拽、缩放或浏览器窗口 `resize` 均经过 `clampWindowRect`，保证窗口标题栏始终可抓握。
- **折叠胶囊**：
  - 点击最小化按钮或双击标题栏，折叠为紧凑胶囊（显示笔图标 + `草稿纸` + 当前笔画数）。
  - 胶囊同样支持拖拽移动：位移 `< 4px` 视为点击展开，位移 `>= 4px` 视为拖拽定位，互不误触。

### 3.3 前端本地缓存策略（纯前端，无后端请求）

- **草稿缓存键**：`practice:scratchpad:drafts:v1`
  - 结构：`{ version: 1, drafts: Record<string, { updatedAt: number; items: ScratchpadItem[] }> }`
  - `draftKey` 命名约定：
    - `Drill.vue`：当前题号存在时为 `drill:q:${questionId}`（顺序/智能/背题三模式共享同一题号草稿），无题号时兜底 `drill:s:${subjectId}`。
    - `OjProblem.vue`：`oj:${problemId}`。
  - 写入时机：笔画/图形落笔完成（`pointerup`）、撤销、重做、清空后写入；若清空后 `items` 为空，则移除该 `draftKey` 以节省空间。
  - LRU 与容错：最多保留最近更新的 **30** 道题（`MAX_STORED_DRAFTS = 30`）；单题最多保留 **500** 条图元；若遇到 `QuotaExceededError`，自动淘汰最旧一半草稿后重试一次；隐私模式或存储被禁用时静默降级为纯内存，不报错不崩溃。
- **工具偏好缓存键**：`practice:scratchpad:prefs:v1`
  - 保存 `tool`、`color`、`penWidth`、`eraserWidth`、`paperStyle`、`rect`、`minimized`，刷新页面后恢复上次习惯。

### 3.4 快捷键与冲突隔离

仅当草稿纸处于**打开且未折叠**状态，且事件目标不在文本编辑区（`INPUT`、`TEXTAREA`、`SELECT`、`[contenteditable]`、CodeMirror `.cm-editor`）内时响应：

- `Ctrl/Cmd + Z`：撤销（若触发了历史回退则 `preventDefault()`）
- `Ctrl/Cmd + Shift + Z` 或 `Ctrl/Cmd + Y`：重做
- `Escape`：关闭草稿纸并调用 `event.preventDefault()`，从而在 `Drill.vue` 沉静模式下自动拦截该次 `Esc`，避免误退出沉静全屏

---

## 4. 页面接入规范

### 4.1 专注练习页（`src/views/Practice/Drill.vue`）

1. **桌面/平板工具栏（`.studio-bar .bar-right`）**：
   - 标准模式、沉静模式与极简模式下，均在「答题卡」按钮旁提供「草稿纸」开关 `.tool-btn`（带铅笔草图图标；当前题存在已保存草稿时显示提示圆点）。
2. **移动端顶栏（`.mobile-drill-bar .m-bar-icons`）**：
   - 在收藏与答题卡按钮旁新增紧凑「草稿纸」图标按钮，同步显示开启高亮与草稿提示点。
3. **状态联动**：
   - `scratchpadDraftKey` 根据 `activeMode` 绑定 `drill.currentId`（顺序/智能模式）或 `activeStudyId`（背题翻卡模式）。
   - `onDrillKeydown` 的 `hasModalOpen` 纳入 `scratchpadOpen.value`，与草稿纸 `Esc` 关闭形成双重保护。

### 4.2 编程题 OJ 详情页（`src/views/Practice/OjProblem.vue`）

1. **顶部指标栏（`.oj-head__meta`）**：
   - 尾部新增「草稿纸」按钮（延续 `.back-btn` / `.oj-chip` 轻盈视觉，支持高亮激活态与已有草稿圆点提示）。
2. **状态联动**：
   - `scratchpadDraftKey` 绑定 `oj:${problem.id}`，`contextLabel` 显示 `OJ-001` 等题号徽章。
   - 焦点位于右侧 CodeMirror 编辑器（`.cm-editor`）内时，草稿纸快捷键完全让位，保障代码编写 `Ctrl+Z` 零干扰。

---

## 5. 测试与验收计划

1. **Vitest 单元测试（Node 环境，TDD 先行）**：
   - `src/components/practice/scratchpad/__tests__/geometry.spec.ts`：视口裁剪、8 向缩放边界与最小尺寸、点抽稀、Shift 正方形/正圆/45°吸附、箭头几何、亮暗墨色解析、文本编辑目标判定。
   - `src/components/practice/scratchpad/__tests__/storage.spec.ts`：草稿读写、切题隔离、清空删除、LRU 30 题淘汰、配额溢出降级重试、损坏 JSON 恢复、偏好持久化。
   - `src/components/practice/scratchpad/__tests__/history.spec.ts`：提交/撤销/重做、50 步上限裁剪、可撤销清空、切题 `reset` 清空历史栈。
   - `src/components/practice/scratchpad/__tests__/renderer.spec.ts`：验证 Canvas 2D 调用序列（HiDPI 缩放、自由画笔、橡皮擦 `destination-out` 隔离、矩形/椭圆/直线/箭头绘制与实时预览）。
2. **全量工程检查**：
   - `npm run type-check`（含 `tsconfig.vitest.json`）通过，零类型错误；
   - `npm test`（`test:node` + `test:vitest`）全量通过；
   - `npm run build-only` 生产构建成功，零打包错误。
