<!-- src/views/Practice/Layout.vue -->
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fetchAdminShareSummary } from '../../api/practice/shareReview'
import AeroShards from '../../components/background/AeroShards.vue'
import LineSidebar from '../../components/bar/LineSidebar.vue'
import SubpageLoadingOverlay from '../../components/common/SubpageLoadingOverlay.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import { useSubjects } from '../../composables/useSubjects'
import { useTheme } from '../../composables/useTheme'
import { useAuthStore } from '../../stores/auth'

const SIDEBAR_COLLAPSE_KEY = 'ez-practice-sidebar-collapsed'

const BASE_NAV = [
  { name: 'practice-subject', label: '科目总览' },
  { name: 'practice-drill', label: '专注练习' },
  { name: 'practice-graph', label: '知识图谱' },
  { name: 'practice-wrong', label: '错题本' },
  { name: 'practice-favorite', label: '收藏本' },
  { name: 'practice-manage', label: '我的题库' },
  { name: 'practice-oj', label: '编程题 OJ' },
] as const

const route = useRoute()
const router = useRouter()
const theme = useTheme()
const auth = useAuthStore()
const { subjects, loading, error, reload, ensure, store } = useSubjects()
const sidebarCollapsed = ref(false)
const pendingShareCount = ref(0)

async function loadPendingShareCount(): Promise<void> {
  if (!auth.isAdmin) {
    pendingShareCount.value = 0
    return
  }
  try {
    const s = await fetchAdminShareSummary()
    pendingShareCount.value = s.pendingTotal
  } catch {
    // 非管理员或服务未就绪时静默忽略
  }
}

onMounted(() => {
  try {
    sidebarCollapsed.value = localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === '1'
  } catch {
    sidebarCollapsed.value = false
  }
  void ensure()
  void loadPendingShareCount()
})

watch(
  () => route.name,
  name => {
    if (auth.isAdmin && (name === 'practice-review' || name === 'practice-manage')) {
      void loadPendingShareCount()
    }
  },
)

function toggleSidebar(): void {
  sidebarCollapsed.value = !sidebarCollapsed.value
  try {
    localStorage.setItem(SIDEBAR_COLLAPSE_KEY, sidebarCollapsed.value ? '1' : '0')
  } catch {
    // ignore storage quota errors
  }
}

const activeName = computed(() => String(route.name ?? ''))

function isActive(name: string): boolean {
  return activeName.value === name || activeName.value.startsWith(`${name}-`)
}

const navItems = computed(() => {
  const base: Array<{ name: string; label: string }> = [...BASE_NAV]
  if (auth.isAdmin) {
    base.push({
      name: 'practice-review',
      label: pendingShareCount.value > 0 ? `共享审核 (${pendingShareCount.value})` : '共享审核',
    })
  }
  return base.filter(item => router.hasRoute(item.name))
})
const navLabels = computed(() => navItems.value.map(item => item.label))
const activeNavIndex = computed(() => {
  const idx = navItems.value.findIndex(item => isActive(item.name))
  return idx >= 0 ? idx : 0
})

/** 刷题专属深邃聚焦背景配色：暗色午夜青岚（高对比度层阶）/ 亮色雾灰翡翠光束 */
const bgPalette = computed(() =>
  theme.value === 'dark'
    ? { background: '#0c1220', shard: '#4f46e5', accent: '#34d399' }
    : { background: '#f3f5fa', shard: '#94a3b8', accent: '#059669' },
)

const sidebarPalette = computed(() =>
  theme.value === 'dark'
    ? { accent: '#34d399', text: '#cbd5e1', marker: '#64748b' }
    : { accent: '#059669', text: '#52525b', marker: '#cbd5e1' },
)

const ICONS: Record<string, string> = { chinese: '语', math: '数' }

function subjectIcon(subjectKey: string, name: string): string {
  return ICONS[subjectKey] ?? name.slice(0, 1)
}

function onSidebarClick(index: number): void {
  const target = navItems.value[index]
  if (target) {
    void router.push({ name: target.name })
  }
}

function pickSubject(id: number): void {
  store.setSubject(id)
  void router.push({ name: 'practice-drill' })
}

function dismissError(): void {
  error.value = null
}
</script>

<template>
  <div class="practice-shell" :class="theme === 'dark' ? 'dark is-dark' : 'is-light'">
    <!-- 刷题工作台专属 WebGL 旋涡晶簇氛围背景 + 低干扰聚焦压暗罩层 -->
    <div class="practice-bg-stage" aria-hidden="true">
      <AeroShards
        :background-color="bgPalette.background"
        :shard-color="bgPalette.shard"
        :accent-color="bgPalette.accent"
        placement="right"
        flow="vortex"
        material="pearl"
        detail="fine"
        interaction="none"
        :speed="0.18"
        :density="0.34"
        :glow="0.32"
        :bloom="0.18"
      />
    </div>
    <div class="practice-bg-scrim" aria-hidden="true" />

    <!-- 左侧工作室导航栏：支持一键收起以释放更大内容阅读区 -->
    <aside class="sb" :class="{ 'sb--collapsed': sidebarCollapsed }">
      <div class="sb-top">
        <div class="sb-brand-group">
          <div class="sb-eyebrow">PRACTICE STUDIO</div>
          <div class="sb-brand">刷题工作台</div>
        </div>
        <button
          class="sb-collapse-btn"
          type="button"
          title="收起左侧导航，扩大刷题区"
          aria-label="收起左侧导航"
          @click="toggleSidebar"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2.5" />
            <path d="M9 3v18" />
            <path d="m15 9-3 3 3 3" />
          </svg>
        </button>
      </div>

      <div class="sb-line-nav">
        <LineSidebar
          :items="navLabels"
          :default-active="activeNavIndex"
          :accent-color="sidebarPalette.accent"
          :text-color="sidebarPalette.text"
          :marker-color="sidebarPalette.marker"
          :show-index="true"
          :show-marker="true"
          :marker-length="24"
          :marker-gap="8"
          :max-shift="12"
          :proximity-radius="85"
          :item-gap="14"
          :font-size="0.92"
          :smoothing="90"
          @item-click="onSidebarClick"
        />
      </div>

      <!-- 移动端紧凑导航条 -->
      <nav class="sb-mobile-nav" aria-label="刷题模块导航">
        <RouterLink
          v-for="item in navItems"
          :key="item.name"
          class="sb-mobile-item"
          :class="{ 'sb-mobile-item--on': isActive(item.name) }"
          :to="{ name: item.name }"
        >
          {{ item.label }}
        </RouterLink>
      </nav>

      <div class="sb-divider" />

      <div class="sb-subjects">
        <div class="sb-sub-head">
          <p class="sb-label">快速切科</p>
          <button
            v-if="!loading && subjects.length"
            class="sb-refresh"
            type="button"
            title="重新加载科目"
            aria-label="重新加载科目"
            @click="reload"
          >
            ↻
          </button>
        </div>

        <div class="sb-subject-list">
          <button
            v-for="s in subjects"
            :key="s.id"
            class="sb-subject"
            :class="{ 'sb-subject--on': store.currentSubjectId === s.id }"
            type="button"
            @click="pickSubject(s.id)"
          >
            <span class="sb-icon">{{ subjectIcon(s.subjectKey, s.name) }}</span>
            <span class="sb-name">{{ s.name }}</span>
            <span v-if="s.personal" class="sb-tag">个人</span>
            <span class="sb-count">{{ s.questionCount }}</span>
          </button>
        </div>
      </div>
    </aside>

    <main class="main" :class="{ 'main--wide': sidebarCollapsed }">
      <button
        v-if="sidebarCollapsed"
        class="sb-expand-fab"
        type="button"
        title="展开左侧导航"
        aria-label="展开左侧导航"
        @click="toggleSidebar"
      >
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2.5" />
          <path d="M9 3v18" />
          <path d="m13 9 3 3-3 3" />
        </svg>
        <span>导航</span>
      </button>
      <ErrorBar v-if="error" :message="error" @dismiss="dismissError" />
      <div class="page-area">
        <RouterView v-slot="{ Component, route: subRoute }">
          <Transition name="ez-subpage" mode="out-in">
            <div v-if="Component" :key="subRoute.path" class="subpage-stage">
              <component :is="Component" />
            </div>
          </Transition>
        </RouterView>
      </div>
      <SubpageLoadingOverlay :accent="bgPalette.accent" />
    </main>
  </div>
</template>

<style scoped>
.practice-shell {
  /* 统一刷题工作台视觉令牌：四态语义色 + 实心高质感卡片表面 */
  --p-idle: #ffffff;
  --p-surface: #ffffff;
  --p-surface-2: #f8fafc;
  --p-surface-hover: #f1f5f9;
  --p-border: rgba(24, 24, 27, 0.09);
  --p-border-strong: rgba(24, 24, 27, 0.20);
  --p-accent: #059669;
  --p-accent-soft: rgba(5, 150, 105, 0.12);
  --p-correct: #16a34a;
  --p-wrong: #dc2626;
  --p-pending: #d97706;
  --p-error-bg: rgba(220, 38, 38, 0.08);
  --p-error-fg: #b91c1c;

  position: fixed;
  inset: 0;
  --head-clear: 104px;
  display: flex;
  background: #f3f5fa;
  color: var(--text-primary);
  font-size: 14px;
}

.practice-shell.dark {
  /* 高对比度午夜青灰层级：背景 #0c1220 → 卡片 #172033 → 控件/选项 #202c44 → 悬停 #293855 */
  --text-primary: #f8fafc;
  --text-secondary: #dbe4f0;
  --text-muted: #9eb0c9;
  --p-idle: #243047;
  --p-surface: #172033;
  --p-surface-2: #202c44;
  --p-surface-hover: #293855;
  --p-border: rgba(148, 163, 184, 0.24);
  --p-border-strong: rgba(203, 213, 225, 0.40);
  --p-accent: #34d399;
  --p-accent-soft: rgba(52, 211, 153, 0.18);
  --p-correct: #4ade80;
  --p-wrong: #f87171;
  --p-pending: #fbbf24;
  --p-error-bg: rgba(248, 113, 113, 0.15);
  --p-error-fg: #fecaca;
  background: #0c1220;
}

.practice-bg-stage {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}

.practice-bg-scrim {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background:
    radial-gradient(ellipse 80% 55% at 78% 8%, rgba(52, 211, 153, 0.14) 0%, transparent 60%),
    radial-gradient(ellipse 65% 45% at 18% 92%, rgba(99, 102, 241, 0.12) 0%, transparent 58%),
    linear-gradient(180deg, rgba(12, 18, 32, 0.42) 0%, rgba(12, 18, 32, 0.68) 55%, rgba(12, 18, 32, 0.80) 100%);
}

.practice-shell.is-light .practice-bg-scrim {
  background:
    radial-gradient(ellipse 80% 55% at 80% 10%, rgba(5, 150, 105, 0.07) 0%, transparent 60%),
    linear-gradient(180deg, rgba(243, 245, 250, 0.58) 0%, rgba(243, 245, 250, 0.82) 55%, rgba(243, 245, 250, 0.94) 100%);
}

/* ============ 左侧工作室边栏 ============ */
.sb {
  position: relative;
  z-index: 2;
  width: 224px;
  flex: none;
  padding: var(--head-clear) 14px 20px;
  border-right: 1px solid var(--p-border);
  background: rgba(18, 26, 42, 0.92);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: thin;
  box-sizing: border-box;
  transition: width 220ms cubic-bezier(0.22, 1, 0.36, 1), padding 220ms ease, opacity 180ms ease;
}

.sb--collapsed {
  width: 0;
  padding-inline: 0;
  border-right-color: transparent;
  opacity: 0;
  pointer-events: none;
}

.practice-shell.is-light .sb {
  background: rgba(255, 255, 255, 0.88);
}

.sb-top {
  padding: 0 4px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sb-brand-group {
  min-width: 0;
}

.sb-collapse-btn {
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: 9px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-muted);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: color 150ms ease, border-color 150ms ease, background-color 150ms ease;
}

.sb-collapse-btn:hover {
  color: var(--text-primary);
  border-color: var(--p-border-strong);
  background: var(--p-surface-hover);
}

.sb-expand-fab {
  position: fixed;
  top: calc(var(--head-clear) - 4px);
  left: 16px;
  z-index: 20;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--p-border-strong);
  background: color-mix(in srgb, var(--p-surface) 92%, transparent);
  backdrop-filter: blur(12px);
  color: var(--text-secondary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
  transition: color 160ms ease, border-color 160ms ease, transform 160ms ease;
}

.sb-expand-fab:hover {
  color: var(--p-accent);
  border-color: var(--p-accent);
  transform: translateY(-1px);
}

.sb-eyebrow {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
  color: var(--p-accent);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  margin-bottom: 3px;
}

.sb-brand {
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--text-primary);
}

.sb-line-nav {
  padding-left: 2px;
}

.sb-mobile-nav {
  display: none;
}

.sb-divider {
  height: 1px;
  background: var(--p-border);
  margin: 2px 4px;
  flex: none;
}

.sb-subjects {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
  min-height: 0;
}

.sb-sub-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 6px;
}

.sb-label {
  margin: 0;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.sb-refresh {
  width: 24px;
  height: 24px;
  border-radius: 7px;
  border: 1px solid var(--p-border);
  background: transparent;
  color: var(--text-muted);
  font-size: 13px;
  cursor: pointer;
  display: grid;
  place-items: center;
  transition: color 150ms ease, border-color 150ms ease, background-color 150ms ease;
}

.sb-refresh:hover {
  color: var(--text-primary);
  border-color: var(--p-border-strong);
  background: var(--p-surface-hover);
}

.sb-subject-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sb-subject {
  position: relative;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: 11px;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease;
}

.sb-subject:hover {
  background: var(--p-surface-hover);
  color: var(--text-primary);
}

.sb-subject--on {
  background: var(--p-accent-soft);
  border-color: color-mix(in srgb, var(--p-accent) 34%, transparent);
  color: var(--text-primary);
  font-weight: 600;
}

.sb-icon {
  flex: none;
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  border-radius: 7px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  font-size: 11px;
  font-weight: 700;
  color: var(--text-primary);
}

.sb-subject--on .sb-icon {
  background: var(--p-accent);
  border-color: var(--p-accent);
  color: #052e16;
}

.practice-shell.is-light .sb-subject--on .sb-icon {
  color: #ffffff;
}

.sb-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sb-tag {
  flex: none;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(192, 132, 252, 0.16);
  color: #c084fc;
  font-size: 10px;
  font-weight: 700;
}

.practice-shell.is-light .sb-tag {
  color: #7c3aed;
}

.sb-count {
  flex: none;
  font-size: 11.5px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

/* ============ 右侧主内容工作区 ============ */
.main {
  position: relative;
  z-index: 1;
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: var(--head-clear) 22px 20px;
  gap: 12px;
  transition: padding 220ms ease;
}

.main--wide {
  padding-left: 26px;
  padding-right: 26px;
}

.page-area {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: 4px;
  scrollbar-width: thin;
}

.subpage-stage {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.ez-subpage-enter-active {
  transition: opacity 200ms cubic-bezier(0.22, 1, 0.36, 1), transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ez-subpage-leave-active {
  transition: opacity 130ms ease;
}

.ez-subpage-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.ez-subpage-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .ez-subpage-enter-active,
  .ez-subpage-leave-active {
    transition-duration: 80ms;
  }
  .ez-subpage-enter-from {
    transform: none;
  }
}

@media (max-width: 900px) {
  .sb {
    width: 210px;
    padding-inline: 12px;
  }
  .main {
    padding: var(--head-clear) 16px 18px;
  }
}

@media (max-width: 767px) {
  .practice-shell {
    --head-clear: 80px;
    flex-direction: column;
  }
  .sb {
    width: 100%;
    padding: var(--head-clear) 12px 10px;
    border-right: 0;
    border-bottom: 1px solid var(--p-border);
    gap: 8px;
    overflow-y: visible;
  }
  .sb-top,
  .sb-line-nav,
  .sb-divider,
  .sb-subjects,
  .sb-expand-fab {
    display: none;
  }
  .sb--collapsed {
    width: 100%;
    padding: var(--head-clear) 12px 10px;
    opacity: 1;
    pointer-events: auto;
  }
  .sb-mobile-nav {
    display: flex;
    flex-wrap: nowrap;
    overflow-x: auto;
    gap: 6px;
    scrollbar-width: none;
  }
  .sb-mobile-nav::-webkit-scrollbar {
    display: none;
  }
  .sb-mobile-item {
    flex: none;
    padding: 7px 12px;
    border-radius: 999px;
    border: 1px solid var(--p-border);
    background: var(--p-surface);
    color: var(--text-secondary);
    text-decoration: none;
    font-size: 12.5px;
    font-weight: 600;
  }
  .sb-mobile-item--on {
    background: var(--p-accent-soft);
    border-color: var(--p-accent);
    color: var(--text-primary);
  }
  .main {
    padding: 14px 12px 18px;
  }
}
</style>
