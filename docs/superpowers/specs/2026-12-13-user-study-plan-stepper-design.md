# 用户页学习计划（弹窗 Stepper + 可拖动小浮窗 + AI 桌宠联动 + `userplan` 控件）设计文档

- **日期**：2026-12-13
- **范围**：`EZ_frontend` 个人中心页（`/user`）、全站弹窗/可拖动浮窗/提醒浮层（`App.vue`）及 AI 桌宠（`PetWidget.vue` + `public/PetWidget/sprite/menu.js`）
- **核心复用组件**：`Stepper.vue`、`src/components/userplan/PeekRating.vue`、`src/components/userplan/WakeSlider.vue`

---

## 1. 整体交互闭环

1. **弹窗制定与复盘（`StudyPlanModal.vue`，`z-index: 170`）**：
   - 挂载于 `App.vue`，支持从用户页 Hero「制定计划」按钮、用户页计划概览卡、悬浮小窗以及任意页面右键 AI 桌宠「学习计划」随时唤起。
   - 内部由 `Stepper.vue` 驱动 5 步完整闭环 + `#completed` 归档态：
     - **Step 1 · 设置目标**：计划名称、说明与验收标准、可选拆分子任务清单。
     - **Step 2 · 结束时间**：接入 `WakeSlider.vue` 波浪滑块（`5~180 分钟`）联动快捷时长与精确 `datetime-local` 结束时间，以及 AI 桌宠伴学提醒开关；点击「启动计划」后自动收起大弹窗进入伴学执行态。
     - **Step 3 · 执行目标**：实时倒计时仪表盘、进度条、延长按钮、子任务勾选与「收起至可拖动小浮窗」。
     - **Step 4 · 自我评价**：接入 `PeekRating.vue`（5 星弹起 + 中文标签气泡）与 `WakeSlider.vue`（`0~100%` 完成度波浪滑块），配合专注状态标签与自评短语。
     - **Step 5 · 总结复盘**：结构化记录主要收获、问题与不足、下一步改进，提交归档。
2. **执行过程双通道伴学**：
   - **全站可拖动迷你浮窗（`StudyPlanFloatingWidget.vue`，`z-index: 150`）**：按住拖拽至视口任意位置（自动安全边界裁剪并持久化坐标），支持胶囊态与展开迷你卡切换（勾选子任务、`+10m`、详情弹窗、直接去评价、隐藏浮窗仅留桌宠）。
   - **AI 桌宠深度接入**：启动计划时同步桌宠 `working` 工作状态与鼓励气泡；到点触发开心提醒动画与气泡；复盘归档后播放庆祝动画并恢复空闲；桌宠右键菜单新增「学习计划」入口直达弹窗。
3. **全站到点提醒（`StudyPlanReminderModal.vue`，`z-index: 180`）**：
   - 到结束时间立即跨页弹出提醒窗（离线到期下次打开自动补提醒），点击「去自我评价与复盘 →」直接在当前页拉起 `StudyPlanModal` 第 4 步，不打断原有页面上下文。
4. **用户页紧凑概览（`StudyPlanPanel.vue`）**：
   - 保持 `User/Index.vue` 视觉平衡，集中展示进行中计划卡片、悬浮小窗唤回按钮与最近归档复盘卡片（复用只读 `PeekRating`）。
