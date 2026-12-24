<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import AppHeader from './views/Header.vue'
import RouteTransitionVeil from './components/common/RouteTransitionVeil.vue'
import { isTurnstileEnabled } from './services/turnstile'
import TurnstileModal from './components/common/TurnstileModal.vue'
import PetWidget from './components/PetWidget.vue'
import StudyPlanFloatingWidget from './components/user/StudyPlanFloatingWidget.vue'
import StudyPlanModal from './components/user/StudyPlanModal.vue'
import StudyPlanReminderModal from './components/user/StudyPlanReminderModal.vue'
import MandatoryEmailBindGate from './components/user/MandatoryEmailBindGate.vue'
import { THEME_SET_EVENT, THEME_STORAGE_KEY, THEME_TOGGLE_EVENT, type Theme } from './composables/useTheme'
import { computeHeaderOffsetPx, useHeaderDock } from './composables/useHeaderDock'
import { resolveDrillSection } from './composables/practiceNavigation'
import { useMinimalMode } from './composables/useMinimalMode'
import { useRouteTransition } from './composables/useRouteTransition'
import { usePracticeStore } from './stores/practice'
import { useStudyPlanStore } from './stores/studyPlan'

// ========== 主题切换逻辑（默认暗色夜间主题） ==========
const THEME_KEY = THEME_STORAGE_KEY

/** 初始化时同步读取，未手动切换过则默认采用夜间（dark）主题，避免首屏闪烁 */
function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'dark'
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    /* 隐私模式下忽略存储读取异常 */
  }
  return 'dark'
}

const theme = ref<Theme>(getInitialTheme())

const applyUserTheme = (next: Theme) => {
  if (theme.value === next) return
  theme.value = next
  try {
    localStorage.setItem(THEME_KEY, next)
  } catch {
    /* 隐私模式下忽略存储写入异常 */
  }
}

const toggleTheme = () => {
  applyUserTheme(theme.value === 'light' ? 'dark' : 'light')
}

const handleSetThemeEvent = (event: Event) => {
  const detail = (event as CustomEvent<Theme>).detail
  if (detail === 'light' || detail === 'dark') {
    applyUserTheme(detail)
  }
}

const handleStorageThemeSync = (event: StorageEvent) => {
  if (event.key !== THEME_KEY) return
  if (event.newValue === 'light' || event.newValue === 'dark') {
    theme.value = event.newValue
  }
}

watch(
    theme,
    (val) => {
      document.documentElement.setAttribute('data-theme', val)
    },
    { immediate: true },
)

const route = useRoute()
const routeTransition = useRouteTransition()
const { isMinimalActive } = useMinimalMode()
const { isHeaderExpanded, headerPinned } = useHeaderDock()
const practiceStore = usePracticeStore()
const studyPlanStore = useStudyPlanStore()
const isVeilActive = computed(() => routeTransition.veilPhase.value === 'active')
const isCalmDrill = computed(
  () => route.name === 'practice-drill' && resolveDrillSection(route.query.section) !== 'oj' && practiceStore.calmFocus,
)
const viewportWidth = ref(typeof window === 'undefined' ? 1280 : window.innerWidth)
const petEnabled = import.meta.env.VITE_PET_ENABLED !== 'false'
const turnstileEnabled = isTurnstileEnabled()

function syncViewportWidth(): void {
  if (typeof window === 'undefined') return
  viewportWidth.value = window.innerWidth
}

watch(
    [isHeaderExpanded, headerPinned, isMinimalActive, isCalmDrill, viewportWidth],
    ([expanded, pinned, minimal, calmDrill, width]) => {
      if (typeof document === 'undefined') return
      const offsetPx = computeHeaderOffsetPx({
        expanded,
        minimal,
        calmDrill,
        viewportWidth: width,
      })
      const root = document.documentElement
      root.style.setProperty('--app-header-offset', `${offsetPx}px`)
      root.setAttribute('data-header-state', expanded && !calmDrill ? 'expanded' : 'collapsed')
      if (pinned) root.setAttribute('data-header-pinned', '1')
      else root.removeAttribute('data-header-pinned')
    },
    { immediate: true },
)

watch(
    isMinimalActive,
    (active) => {
      if (typeof document === 'undefined') return
      if (active) document.documentElement.setAttribute('data-minimal', '1')
      else document.documentElement.removeAttribute('data-minimal')
    },
    { immediate: true },
)

watch(
    isCalmDrill,
    (active) => {
      if (typeof document === 'undefined') return
      if (active) document.documentElement.setAttribute('data-calm-drill', '1')
      else document.documentElement.removeAttribute('data-calm-drill')
    },
    { immediate: true },
)

let themeMediaQuery: MediaQueryList | null = null
const handleSystemThemeChange = (e: MediaQueryListEvent) => {
  try {
    if (!localStorage.getItem(THEME_KEY)) {
      theme.value = e.matches ? 'dark' : 'light'
    }
  } catch {
    theme.value = e.matches ? 'dark' : 'light'
  }
}

onMounted(() => {
  studyPlanStore.startTicker()
  syncViewportWidth()
  window.addEventListener('resize', syncViewportWidth, { passive: true })
  window.addEventListener(THEME_TOGGLE_EVENT, toggleTheme)
  window.addEventListener(THEME_SET_EVENT, handleSetThemeEvent)
  window.addEventListener('storage', handleStorageThemeSync)
  // 用户未手动锁定主题时，仅在系统显式切换主题事件触发时同步
  themeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
  themeMediaQuery.addEventListener('change', handleSystemThemeChange)
})

onBeforeUnmount(() => {
  studyPlanStore.stopTicker()
  window.removeEventListener('resize', syncViewportWidth)
  window.removeEventListener(THEME_TOGGLE_EVENT, toggleTheme)
  window.removeEventListener(THEME_SET_EVENT, handleSetThemeEvent)
  window.removeEventListener('storage', handleStorageThemeSync)
  themeMediaQuery?.removeEventListener('change', handleSystemThemeChange)
  themeMediaQuery = null
  if (typeof document !== 'undefined') {
    document.documentElement.removeAttribute('data-calm-drill')
    document.documentElement.removeAttribute('data-minimal')
    document.documentElement.removeAttribute('data-header-state')
    document.documentElement.removeAttribute('data-header-pinned')
    document.documentElement.style.removeProperty('--app-header-offset')
  }
})
</script>

<template>
  <div class="app-shell">
    <AppHeader :theme="theme" @toggle-theme="toggleTheme" />

    <!-- 方案 A+ 棱镜星环切页幕布（Header 常驻上方）+ 顶部 2px 流光进度丝 -->
    <RouteTransitionVeil />

    <main class="main-content">
      <RouterView />
    </main>

    <!-- 学习计划可拖动迷你浮窗、制定/复盘全局弹窗与到点提醒窗 -->
    <StudyPlanFloatingWidget />
    <StudyPlanModal />
    <StudyPlanReminderModal />
    <MandatoryEmailBindGate :theme="theme" />
    <TurnstileModal v-if="turnstileEnabled" />

    <!-- 桌宠挂件：切页幕布展开、沉静刷题或极简模式期间优雅淡隐，避免分散注意力 -->
    <PetWidget
      v-if="petEnabled"
      :class="{ 'pet-behind-veil': isVeilActive || isCalmDrill || isMinimalActive }"
    />
  </div>
</template>

<!-- ================= 全局样式 ================= -->
<style>
/* ==========================================================
   1. 设计令牌 —— 黑白灰
   ========================================================== */
:root {
  color-scheme: light;

  /* 背景 */
  --bg-base: #f4f4f5;
  --bg-elevated: #ffffff;

  /* 背景光晕 */
  --glow-1: rgba(255, 255, 255, 0.95);
  --glow-2: rgba(228, 228, 231, 0.75);
  --glow-3: rgba(250, 250, 250, 0.90);

  /* 毛玻璃 */
  --glass-bg: rgba(255, 255, 255, 0.60);
  --glass-bg-hover: rgba(255, 255, 255, 0.82);
  --glass-border: rgba(0, 0, 0, 0.07);
  --glass-border-strong: rgba(0, 0, 0, 0.16);
  --glass-highlight: rgba(255, 255, 255, 0.95); /* 顶部内高光 */
  --glass-shadow: rgba(0, 0, 0, 0.06);
  --glass-blur: 24px;
  --glass-saturate: 160%;

  /* 主色：黑 */
  --primary-500: #18181b;
  --primary-600: #000000;
  --primary-contrast: #ffffff;

  /* 文字 */
  --text-primary: #18181b;
  --text-secondary: #52525b;
  --text-muted: #a1a1aa;

  --divider: rgba(0, 0, 0, 0.08);

  /* 顶部导航动态高度与统一联动过渡 */
  --app-header-offset: 28px;
  --app-header-transition: 280ms cubic-bezier(0.22, 1, 0.36, 1);
}

[data-theme='dark'] {
  color-scheme: dark;

  --bg-base: #09090b;
  --bg-elevated: #18181b;

  --glow-1: rgba(63, 63, 70, 0.45);
  --glow-2: rgba(39, 39, 42, 0.60);
  --glow-3: rgba(24, 24, 27, 0.80);

  --glass-bg: rgba(255, 255, 255, 0.06);
  --glass-bg-hover: rgba(255, 255, 255, 0.11);
  --glass-border: rgba(255, 255, 255, 0.10);
  --glass-border-strong: rgba(255, 255, 255, 0.26);
  --glass-highlight: rgba(255, 255, 255, 0.10);
  --glass-shadow: rgba(0, 0, 0, 0.55);
  --glass-blur: 24px;
  --glass-saturate: 160%;

  /* 主色：白 */
  --primary-500: #fafafa;
  --primary-600: #ffffff;
  --primary-contrast: #09090b;

  --text-primary: #fafafa;
  --text-secondary: #a1a1aa;
  --text-muted: #71717a;

  --divider: rgba(255, 255, 255, 0.08);
}

/* ==========================================================
   2. 全局基础
   ========================================================== */
html {
  width: 100%;
  min-height: 100vh;
  margin: 0;
  padding: 0;
  box-sizing: border-box;
  background-color: var(--bg-base);
  color: var(--text-primary);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  /* 只过渡颜色，绝不过渡 backdrop-filter */
  transition: background-color 0.35s ease, color 0.35s ease;
}

body {
  width: 100%;
  min-height: 100vh;
  margin: 0;
  padding: 0;
  box-sizing: border-box;
  background-color: transparent;
  color: var(--text-primary);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  transition: color 0.35s ease;
}

/* 使用独立 GPU 合成层承接固定光晕，避免 html/body background-attachment: fixed 触发滚屏整页重绘 */
body::before {
  content: '';
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background-image:
      radial-gradient(circle at 12% 8%, var(--glow-1) 0%, transparent 45%),
      radial-gradient(circle at 88% 12%, var(--glow-2) 0%, transparent 45%),
      radial-gradient(circle at 50% 88%, var(--glow-3) 0%, transparent 55%);
  transform: translate3d(0, 0, 0);
}

/* ==========================================================
   3. 毛玻璃
   ========================================================== */
.glass {
  background: var(--glass-bg);
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  border: 1px solid var(--glass-border);
  box-shadow:
      0 16px 40px var(--glass-shadow),
      inset 0 1px 0 var(--glass-highlight);
  transition: background 0.3s ease, border-color 0.3s ease, box-shadow 0.3s ease;
}

.glass:hover {
  background: var(--glass-bg-hover);
  border-color: var(--glass-border-strong);
}

/* 轻量档：列表项、小按钮等大量重复元素 */
.glass-lite {
  background: var(--glass-bg);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid var(--glass-border);
  transition: background 0.3s ease, border-color 0.3s ease;
}

@supports not (backdrop-filter: blur(1px)) {
  .glass,
  .glass-lite {
    background: var(--bg-elevated);
    opacity: 0.95;
  }
}

@media (prefers-reduced-motion: reduce) {
  :root {
    --app-header-transition: 0ms linear;
  }
  .glass,
  .glass-lite {
    transition: none;
  }
}

/* ==========================================================
   4. 布局骨架
   ========================================================== */
.app-shell {
  width: 100%;
  min-height: 100vh;
}

.pet-widget {
  transition: opacity 200ms ease;
}

.pet-widget.pet-behind-veil {
  opacity: 0;
  pointer-events: none !important;
}

/* 沉静式黑白极简刷题期间：隐藏顶部悬浮导航、触发胶囊、悬浮计划小窗与页面光晕，还屏幕于题目本身 */
.app-header {
  transition:
    background 0.28s ease,
    border-color 0.28s ease,
    box-shadow 0.28s ease,
    transform var(--app-header-transition),
    opacity 220ms ease !important;
}

.plan-float {
  transition: opacity 200ms ease;
}

html[data-calm-drill='1'] .header-dock-shell,
html[data-calm-drill='1'] .app-header {
  opacity: 0 !important;
  transform: translateY(-140%) !important;
  pointer-events: none !important;
}

html[data-calm-drill='1'] .plan-float {
  opacity: 0 !important;
  pointer-events: none !important;
}

html[data-calm-drill='1'] body::before {
  opacity: 0 !important;
}

.main-content {
  width: 100%;
  min-height: 100vh;
  box-sizing: border-box;
  padding-top: var(--app-header-offset);
  transition: padding-top var(--app-header-transition);
  display: flex;
  flex-direction: column;
  align-items: center;
}

.main-content > * {
  width: 100%;
  flex: 1;
  min-width: 0;
  box-sizing: border-box;
}

/* ==========================================================
   5. 响应式：玻璃强度 + 布局
   ========================================================== */

/* 平板：降低模糊半径，省 GPU */
@media (max-width: 1023px) {
  :root,
  [data-theme='dark'] {
    --glass-blur: 18px;
  }
}

/* 手机 */
@media (max-width: 767px) {
  :root,
  [data-theme='dark'] {
    --glass-blur: 12px;
  }
}
</style>