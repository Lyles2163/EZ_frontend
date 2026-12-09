# 首页五幕滚动功能展示区设计规范（vuebits 组件集成）

- 日期：2026-12-08
- 状态：用户已评审通过
- 目标仓库：`EZ_frontend`（Vue 3.5 + Vite 8 + TypeScript 6 + Tailwind 4 + Pinia 4 + vue-router 5）
- 关联组件：`src/components/vuebits/{TechText,HoloCard,CrystalizedBall,ElectricLogo,Antigravity}.vue`
- 功能资料来源：`ezPracticeExercises/guides/*.md`（全部转化为纯用户视角的产品体验表达，不暴露后端实现名词）

---

## 1. 目标与硬性约束

### 1.1 目标
在现有首页（`src/views/Home.vue`）首屏 Hero 下方，使用 `src/components/vuebits` 下的全部 5 个高表现力交互组件，构建一套**鼠标滚轮自然下滑浏览的「五幕学习闭环」产品介绍区**，向学生与教师清晰传达平台在**刷题实操、考点知识库溯源、随身 AI 教练、四步养成闭环、圈子互动成长**上的核心体验，并提供一键直达对应功能页的入口。

### 1.2 硬性约束（用户确认）
1. **原首页代码零删改**：`src/views/Home.vue` 中原有的 `AeroShards` 背景、`.home-scrim` 压暗层、`<section class="hero">`（含 `ShinyText` 标题、副标题、双按钮逻辑）以及原有 `<script setup>` 与 `<style scoped>` 代码**一行不删**；仅在原 `<section class="slot">` 容器内挂载新增展示模块（并在首屏过渡处提供轻量的下滑滚轮引导）。
2. **5 个 `vuebits` 组件全部落地且各司其职**：`TechText`、`HoloCard`、`CrystalizedBall`、`ElectricLogo`、`Antigravity` 均在独立章节中承担核心视觉与交互职责，不修改 `src/components/vuebits/*.vue` 内部源码。
3. **纯用户视角文案**：严禁在界面文案中出现后端技术黑话（如 `Spring AI`、`OpenFeign`、`MCP`、`BM25/kNN/RRF`、`RabbitMQ`、`AES-GCM`、`MinIO`、`SSE` 等），全部转化为用户可感知的学习收益。
4. **视觉融合规范**：容器统一采用现有黑白灰毛玻璃令牌（`.glass` / `.glass-lite` 与 `--glass-*` / `--text-*` 变量）；5 个 `vuebits` 组件通过 `useTheme()` 实时响应亮/暗主题切换，并用克制的冷紫（`#A855F7`）、极光青（`#38BDF8` / `#2DD4BF`）、星云蓝（`#818CF8`）微光区分功能模块。
5. **原生滚轮体验与 WebGL 性能护栏**：不劫持浏览器原生滚轮速度；全页 WebGL 画布总数控制在 7 个以内（固定背景 `AeroShards` × 1 + `HoloCard` × 3 + `CrystalizedBall` × 1 + `ElectricLogo` × 1 + `Antigravity` × 1），且首屏下方的重型 WebGL 章节通过 `IntersectionObserver`（`rootMargin: '320px 0px'`）按需懒挂载，确保首屏秒开、滚轮下滑无卡顿。

---

## 2. 模块拆分与目录结构

为保持 `Home.vue` 简洁并使每个单元职责单一、可独立测试，新增文件组织如下：

```text
src/
├── views/
│   └── Home.vue                                      # 保留全部原有代码，仅在 .slot 中挂载 <HomeFeatureShowcase />
└── components/
    └── home/
        ├── homeShowcaseData.ts                       # 纯数据与纯函数层：五幕文案、主题色板映射、HoloCard 正反面矢量海报与 ElectricLogo 4 步图标 SVG Data-URI 生成器
        ├── useViewportActivation.ts                  # IntersectionObserver 懒挂载 + 章节当前激活态跟踪组合式函数
        ├── HomeFeatureShowcase.vue                   # 五幕滚动总编排容器 + 顶部滚轮引导 + 右侧悬浮章节进度导航点
        ├── ShowcaseActIntro.vue                      # 第一幕：TechText 核心主张先导
        ├── ShowcaseActCards.vue                      # 第二幕：HoloCard × 3 三大场景全息翻转卡
        ├── ShowcaseActAiCoach.vue                    # 第三幕：CrystalizedBall 随身 AI 学习教练双栏交互舞台
        ├── ShowcaseActWorkflow.vue                   # 第四幕：ElectricLogo 四步高效学习流（点击/悬停电光变形）
        ├── ShowcaseActFinale.vue                     # 第五幕：Antigravity 沉浸粒子场收尾行动区
        └── __tests__/
            └── homeShowcaseData.spec.ts              # Vitest 纯逻辑单测：文案完整性、零后端技术词校验、亮暗色板对比度与 SVG Data-URI 合法性
```

---

## 3. 五幕章节交互与内容规格

### 3.1 滚轮引导与右侧章节锚点（`HomeFeatureShowcase.vue`）
- **下滑提示条**：位于第一幕顶部（紧接首屏 Hero 下缘），带微型鼠标滚轮脉冲动画与「向下滚动 · 探索完整学习闭环」提示，点击可平滑滚至第一幕。
- **右侧章节锚点**（桌面端 `≥ 1180px` 显示，移动端隐藏避免遮挡）：5 个轻量毛玻璃圆点对应五幕，随滚动自动高亮当前幕，点击可 `scrollIntoView({ behavior: 'smooth' })`。

### 3.2 第一幕 · 核心主张先导（`ShowcaseActIntro.vue` → `TechText`）
- **组件配置**：
  - `text="LEARN · SOLVE · EVOLVE"`
  - `reveal="area"`、`sweep=true`、`draggable=true`、`clickKick=true`、`guides=true`、`labels=true`
  - 亮/暗主题联动：`dark` 下 `color="#f4f4f5"`、`accentColor="#a855f7"`；`light` 下 `color="#18181b"`、`accentColor="#6d28d9"`。
- **用户文案**：
  - 章节眉标：`01 / 学习理念`
  - 主标题：`刷题有记忆 · 答疑有出处 · 成长有同伴`
  - 副标题：`从做对一道题，到真正吃透一门课——把题库训练、教材溯源、AI 陪练与班级共学装进同一个清爽工作台。`
  - 底部三枚轻量指标卡：`多题型 + 在线写代码`、`教材章节精准溯源`、`错题联动 AI 针对练`（附小字交互提示：「移动鼠标透视字形结构 · 点击或拖拽字母试试」）。

### 3.3 第二幕 · 三大核心场景全息卡（`ShowcaseActCards.vue` → `HoloCard` × 3）
- **组件配置**：
  - 每张卡传入由 `buildHoloCardSvg(card, side, theme)` 动态生成的 `data:image/svg+xml;utf8,...` 高清矢量卡面（`image` 为正面视觉海报，`backImage` 为背面功能清单与使用场景），支持 3D 指针倾斜全息光效与**点击 180° 翻面**。
  - 桌面端 3 列并排（`:width="320"`），平板双列居中，手机端单列自适应。
- **三张全息卡内容**：
  1. **智能刷题与代码实操**（`preset="shards"`，微光色 `#a855f7`）
     - 正面：题库训练 · 在线编程 / 单选 · 多选 · 填空 · 简答 · 代码题
     - 背面：自动记住上次刷到的题号；根据历史错题智能调整练习重点；支持错题本、收藏本与个人题库自主上传维护。
     - 底部直达按钮：`前往刷题训练` → `/practice`
  2. **教材与考点知识库**（`preset="cosmos"`，微光色 `#38bdf8`）
     - 正面：考点溯源 · 资料问答 / 教材 · 讲义 · 考试大纲 · 历年真题
     - 背面：遇到概念盲区直接提问，不仅给出清晰解答，还同步附上对应的教材原章节与知识点出处，告别死记硬背。
     - 底部直达按钮：`检索考点知识库` → `/ai/rag`
  3. **班级圈子与成长进阶**（`preset="stars"`，微光色 `#818cf8`）
     - 正面：同侪共学 · 荣誉进阶 / 班级共享题库 · 话题讨论 · 专注记录
     - 背面：老师一键向全班分发精选练习，同学发帖讨论解题巧思；自动累计刷题时长与周刷题量，逐步解锁专属学习称号。
     - 底部直达按钮：`进入学习圈子` → `/community`

### 3.4 第三幕 · 随身 AI 学习教练（`ShowcaseActAiCoach.vue` → `CrystalizedBall`）
- **布局与交互**：
  - 左侧为毛玻璃球形观测舱，内嵌 `CrystalizedBall`（`:theme="theme"`、`interactive`、`:size="0.74"`）；右侧为 4 张可点击切换的能力卡片。
  - 用户点击/悬停右侧不同能力卡时，`CrystalizedBall` 的 `preset` 与 `color` 平滑切换，形成视觉联动。
- **四项 AI 学习体验**：
  1. **解题思路一步步摊开看**（`preset="nebula"`，冷紫 `#a855f7`）：不只甩出最终答案，把审题切入点与每一步推导过程清晰展开，卡在哪一步一眼看懂。
  2. **一句话揪出你的薄弱错题**（`preset="aurora"`，极光青 `#2dd4bf`）：对话时直接说“帮我看看最近哪块老错”，AI 自动调出你未掌握的错题逐题复盘、举一反三。
  3. **图文灵感与趁手模型随心换**（`preset="plasma"`，星云蓝 `#60a5fa`）：支持按问题难易自由调节思考深度、生成学习配图，也可按个人习惯接入自己常用的模型服务。
  4. **桌面萌宠全程陪伴打气**（`preset="frost"`，冰晶青 `#38bdf8`）：屏幕一角的灵动桌宠与你的刷题节奏实时呼应，连续答对或攻克难题时第一时间为你喝彩。
- **底部动作栏**：`开启 AI 答疑 (/ai)`、`体验 AI 画室 (/ai/images)`。

### 3.5 第四幕 · 四步高效学习流（`ShowcaseActWorkflow.vue` → `ElectricLogo`）
- **组件联动机制**：
  - `ElectricLogo` 在 `src` 变化时具备原生的 SDF 距离场平滑电光重塑（Morph）动画。
  - `homeShowcaseData.ts` 为 4 个步骤分别生成高对比度纯白矢量图标 Data-URI（书卷题单、靶心闪电、智慧星芒、桂冠勋章）；用户点击任一步骤（或未悬停时每 4.5 秒温和轮播），右侧 `ElectricLogo` 实时电弧变形为对应图标，`:theme="theme"` 同步亮/暗底色与微光颜色。
- **四步流程内容**：
  - `STEP 01 · 选定科目或导入题单`：挑选公共科目，或把自己的复习资料整理成专属个人题库。
  - `STEP 02 · 断点续刷与代码实练`：随时接着上次进度往下刷，客观题即时判分，编程题在线运行验证。
  - `STEP 03 · 错题复盘与 AI 讲透`：答错题目自动沉淀进错题本，随时唤起 AI 教练结合教材出处把考点彻底揉碎。
  - `STEP 04 · 圈子互助与称号进阶`：在班级圈子交流解题心得，见证每周刷题量增长，点亮属于你的阶段称号。

### 3.6 第五幕 · 沉浸收尾召唤区（`ShowcaseActFinale.vue` → `Antigravity`）
- **组件配置**：
  - 大画幅圆角毛玻璃舞台底层铺设 `Antigravity`（`:light-mode="theme === 'light'"`、`particle-shape="capsule"`、`interactive`、`click-burst`、`color-mode="conic"`，配冷紫至极光青双主题色板）。
  - 中央悬浮高对比度毛玻璃行动面板（`pointer-events: none` 让鼠标移动穿透触发底层磁吸波浪，仅按钮保留 `pointer-events: auto`）。
- **收尾行动入口**：
  - 标题：`准备好开始今天的第一题了吗？`
  - 副文：`无需繁琐配置，现在就挑一门科目热身，或者让 AI 教练帮你规划今天的复习重点。`
  - 快捷按钮组：`立即开始刷题 (/practice)`（主按钮）、`召唤 AI 教练 (/ai)`、`考点知识库 (/ai/rag)`、`个人中心 (/user 或 /login)`。

---

## 4. 异常处理、无障碍与响应式策略

1. **WebGL2 降级安全**：5 个 `vuebits` 组件内部已处理 WebGL2 不可用时的安全退出；外层容器均配有与主题一致的柔和径向微光底色与语义说明，即使在无 GPU 加速环境下版式与所有文字/跳转按钮依然完整可用。
2. **减弱动态效果（`prefers-reduced-motion`）**：当系统开启减少动态效果时，关闭第四幕自动轮播与滚轮图标脉冲跳动，尊重用户无障碍偏好。
3. **三端响应式断点**：
   - 桌面端（`≥ 1024px`）：最大容器宽 `1160px`，全息卡 3 列，AI 教练与四步流程左右双栏，右侧显示悬浮章节锚点。
   - 平板端（`768px – 1023px`）：全息卡自适应折行居中，双栏改为上下堆叠，画布高度适度收敛。
   - 手机端（`< 768px`）：单列全宽布局，减小内边距与 `TechText` 字号，确保 `375px` 宽度下零横向溢出。
4. **受保护路由自然衔接**：点击 `/practice`、`/ai`、`/ai/rag` 等入口时，复用 `src/router/index.ts` 已有的全局路由守卫——未登录用户自动跳转 `/login?redirect=...`，登录后无缝回到目标功能页。

---

## 5. 测试与验收标准

1. **Vitest 纯逻辑单测（`src/components/home/__tests__/homeShowcaseData.spec.ts`）**：
   - 校验五幕数据结构完整、所有路由目标合法；
   - 校验全部用户可见文案**不包含**任何后端实现黑话（正则扫描违禁技术词表）；
   - 校验亮/暗双主题色板切换正确；
   - 校验 `HoloCard` 正反面 SVG Data-URI 与 `ElectricLogo` 四步图标 Data-URI 编码合法、包含对应标题文本且无未转义破坏字符。
2. **静态检查与构建**：`npm test`（`node:test` + `vitest`）全绿，`npm run build`（`vue-tsc` 类型检查 + `vite build`）零错误。
3. **保留代码核验**：`git diff src/views/Home.vue` 确认原有脚本、模板与样式零删改，仅在 `.slot` 区域增量接入。
