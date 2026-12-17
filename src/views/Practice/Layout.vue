<!-- src/views/Practice/Layout.vue -->
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fetchAdminShareSummary } from '../../api/practice/shareReview'
import AeroShards from '../../components/background/AeroShards.vue'
import LineSidebar from '../../components/bar/LineSidebar.vue'
import SubpageLoadingOverlay from '../../components/common/SubpageLoadingOverlay.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import { useMinimalMode } from '../../composables/useMinimalMode'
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
  { name: 'practice-delete', label: '删除题库' },
  { name: 'practice-oj', label: '编程题 OJ' },
] as const

const route = useRoute()
const router = useRouter()
const theme = useTheme()
const { isMinimalActive } = useMinimalMode()
const auth = useAuthStore()
const { subjects, loading, error, reload, ensure, store } = useSubjects()
const sidebarCollapsed = ref(false)
const minimalSubjectsOpen = ref(false)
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
const isCalmDrill = computed(() => route.name === 'practice-drill' && store.calmFocus)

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

const minimalNavGroups = computed(() => {
  const byName = new Map(navItems.value.map(item => [item.name, item]))
  const pick = (names: string[]) =>
    names.map(name => byName.get(name)).filter((item): item is { name: string; label: string } => Boolean(item))

  return [
    { key: 'train', title: '刷题练习', items: pick(['practice-subject', 'practice-drill', 'practice-oj']) },
    { key: 'review', title: '复习巩固', items: pick(['practice-wrong', 'practice-favorite', 'practice-graph']) },
    { key: 'manage', title: '题库管理', items: pick(['practice-manage', 'practice-delete', 'practice-review']) },
  ].filter(group => group.items.length > 0)
})

const currentSubjectName = computed(() => {
  const found = subjects.value.find(s => s.id === store.currentSubjectId)
  return found?.name ?? '未选科目'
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
  if (
    route.name !== 'practice-drill'
    && route.name !== 'practice-wrong'
    && route.name !== 'practice-favorite'
  ) {
    void router.push({ name: 'practice-drill' })
  }
}

function onMobileSubjectChange(event: Event): void {
  const raw = (event.target as HTMLSelectElement | null)?.value ?? ''
  const id = Number(raw)
  if (Number.isInteger(id) && id > 0) {
    pickSubject(id)
  }
}

function dismissError(): void {
  error.value = null
}
</script>

<template>
  <div
    class="practice-shell"
    :class="[
      theme === 'dark' ? 'dark is-dark' : 'is-light',
      { 'is-calm': isCalmDrill, 'is-minimal': isMinimalActive },
    ]"
  >
    <!-- 刷题工作台专属 WebGL 旋涡晶簇氛围背景 + 低干扰聚焦压暗罩层（沉静/极简模式彻底卸载） -->
    <div v-if="!isCalmDrill && !isMinimalActive" class="practice-bg-stage" aria-hidden="true">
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
    <div v-if="!isCalmDrill && !isMinimalActive" class="practice-bg-scrim" aria-hidden="true" />

    <!-- 左侧工作室导航栏：支持一键收起，沉静模式自动隐退 -->
    <aside class="sb" :class="{ 'sb--collapsed': sidebarCollapsed || isCalmDrill }">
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

      <!-- 极简模式：直白中文分组导航清单 -->
      <nav v-if="isMinimalActive" class="sb-minimal-nav" aria-label="刷题模块分组导航">
        <div v-for="group in minimalNavGroups" :key="group.key" class="sb-min-group">
          <p class="sb-min-group-title">{{ group.title }}</p>
          <RouterLink
            v-for="item in group.items"
            :key="item.name"
            class="sb-min-link"
            :class="{ 'is-active': isActive(item.name) }"
            :to="{ name: item.name }"
          >
            {{ item.label }}
          </RouterLink>
        </div>
      </nav>

      <div v-else class="sb-line-nav">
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

      <!-- 移动端紧凑导航条与快速切科 -->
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

      <div v-if="subjects.length > 0 && route.name !== 'practice-drill'" class="sb-mobile-subject">
        <label class="sb-mobile-subject-label" for="practice-mobile-subject">当前科目</label>
        <select
          id="practice-mobile-subject"
          class="sb-mobile-subject-select"
          :value="store.currentSubjectId ?? ''"
          aria-label="切换当前练习科目"
          @change="onMobileSubjectChange"
        >
          <option v-if="store.currentSubjectId === null" value="" disabled>请选择科目</option>
          <option v-for="s in subjects" :key="s.id" :value="s.id">
            {{ s.name }}（{{ s.questionCount }}题）
          </option>
        </select>
      </div>

      <div class="sb-divider" />

      <div class="sb-subjects">
        <div v-if="isMinimalActive" class="sb-min-sub-toggle-row">
          <button
            type="button"
            class="sb-min-sub-toggle"
            :aria-expanded="minimalSubjectsOpen"
            @click="minimalSubjectsOpen = !minimalSubjectsOpen"
          >
            <span class="sb-min-sub-label">切换科目</span>
            <span class="sb-min-sub-cur">{{ currentSubjectName }}</span>
            <span class="sb-min-sub-caret" :class="{ 'is-open': minimalSubjectsOpen }" aria-hidden="true">▾</span>
          </button>
        </div>

        <div v-else class="sb-sub-head">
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

        <div v-if="!isMinimalActive || minimalSubjectsOpen" class="sb-subject-list">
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

    <main class="main" :class="{ 'main--wide': sidebarCollapsed || isCalmDrill, 'main--calm': isCalmDrill }">
      <button
        v-if="sidebarCollapsed && !isCalmDrill"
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
  --p-accent-contrast: #ffffff;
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
  --p-accent-contrast: #052e16;
  --p-correct: #4ade80;
  --p-wrong: #f87171;
  --p-pending: #fbbf24;
  --p-error-bg: rgba(248, 113, 113, 0.15);
  --p-error-fg: #fecaca;
  background: #0c1220;
}

/* ============ 沉静式刷题：黑白极简墨纸视觉令牌 ============ */
.practice-shell.is-calm {
  --head-clear: 22px;
  --text-primary: #09090b;
  --text-secondary: #3f3f46;
  --text-muted: #71717a;
  --primary-contrast: #ffffff;
  --p-idle: #ffffff;
  --p-surface: #ffffff;
  --p-surface-2: #f7f7f6;
  --p-surface-hover: #efefed;
  --p-border: rgba(9, 9, 11, 0.11);
  --p-border-strong: rgba(9, 9, 11, 0.28);
  --p-accent: #09090b;
  --p-accent-soft: rgba(9, 9, 11, 0.06);
  --p-accent-contrast: #ffffff;
  --p-correct: #18181b;
  --p-wrong: #52525b;
  --p-pending: #71717a;
  --p-error-bg: #f4f4f5;
  --p-error-fg: #09090b;
  background: #f5f5f3;
  transition: background-color 240ms ease, color 240ms ease;
}

.practice-shell.dark.is-calm {
  --text-primary: #fafafa;
  --text-secondary: #d4d4d8;
  --text-muted: #8a8a93;
  --primary-contrast: #080808;
  --p-idle: #111111;
  --p-surface: #111111;
  --p-surface-2: #18181b;
  --p-surface-hover: #222226;
  --p-border: rgba(255, 255, 255, 0.11);
  --p-border-strong: rgba(255, 255, 255, 0.30);
  --p-accent: #fafafa;
  --p-accent-soft: rgba(255, 255, 255, 0.09);
  --p-accent-contrast: #080808;
  --p-correct: #fafafa;
  --p-wrong: #a1a1aa;
  --p-pending: #71717a;
  --p-error-bg: rgba(255, 255, 255, 0.07);
  --p-error-fg: #fafafa;
  background: #080808;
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

.sb-minimal-nav {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sb-min-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sb-min-group-title {
  margin: 0 0 4px;
  padding: 0 8px;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
}

.sb-min-link {
  display: flex;
  align-items: center;
  padding: 7px 10px;
  border-radius: 7px;
  border-bottom: none;
  color: var(--text-secondary);
  font-size: 13.5px;
  font-weight: 500;
  text-decoration: none;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.sb-min-link:hover {
  opacity: 1;
  background: var(--p-surface-hover);
  color: var(--text-primary);
}

.sb-min-link.is-active {
  background: var(--p-accent-soft);
  color: var(--text-primary);
  font-weight: 600;
}

.sb-min-sub-toggle-row {
  display: flex;
}

.sb-min-sub-toggle {
  appearance: none;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
  color: var(--text-primary);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
}

.sb-min-sub-toggle:hover {
  border-color: var(--p-border-strong);
  background: var(--p-surface-hover);
}

.sb-min-sub-label {
  color: var(--text-muted);
  flex-shrink: 0;
}

.sb-min-sub-cur {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
  text-align: left;
}

.sb-min-sub-caret {
  color: var(--text-muted);
  transition: transform 0.15s ease;
}

.sb-min-sub-caret.is-open {
  transform: rotate(180deg);
}

.practice-shell.is-minimal .sb {
  padding-top: calc(var(--head-clear) + 14px);
}

.practice-shell.is-minimal .main:not(.main--calm) {
  padding-top: calc(var(--head-clear) + 14px);
}

.practice-shell.is-minimal .sb-expand-fab {
  top: calc(var(--head-clear) + 12px);
}

.sb-mobile-nav,
.sb-mobile-subject {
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

.main--calm {
  padding: 20px 32px 28px;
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
  flex: 1 0 auto;
  width: 100%;
  min-width: 0;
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
    --head-clear: 68px;
    flex-direction: column;
  }
  .sb {
    width: 100%;
    padding: var(--head-clear) 10px 8px;
    border-right: 0;
    border-bottom: 1px solid var(--p-border);
    gap: 6px;
    overflow-y: visible;
  }
  .sb-top,
  .sb-line-nav,
  .sb-minimal-nav,
  .sb-divider,
  .sb-subjects,
  .sb-expand-fab {
    display: none;
  }
  .sb--collapsed {
    width: 100%;
    padding: var(--head-clear) 10px 8px;
    opacity: 1;
    pointer-events: auto;
  }
  .sb-mobile-nav {
    display: flex;
    flex-wrap: nowrap;
    overflow-x: auto;
    gap: 6px;
    padding: 1px 0;
    scrollbar-width: none;
  }
  .sb-mobile-nav::-webkit-scrollbar {
    display: none;
  }
  .sb-mobile-item {
    flex: none;
    display: inline-flex;
    align-items: center;
    height: 30px;
    padding: 0 12px;
    border-radius: 999px;
    border: 1px solid var(--p-border);
    background: color-mix(in srgb, var(--p-surface) 88%, transparent);
    color: var(--text-secondary);
    text-decoration: none;
    font-size: 12.5px;
    font-weight: 600;
    white-space: nowrap;
  }
  .sb-mobile-item--on {
    background: var(--p-accent-soft);
    border-color: color-mix(in srgb, var(--p-accent) 55%, transparent);
    color: var(--p-accent);
  }
  .sb-mobile-subject {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .sb-mobile-subject-label {
    flex: none;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-muted);
    white-space: nowrap;
  }
  .sb-mobile-subject-select {
    flex: 1;
    min-width: 0;
    height: 32px;
    padding: 0 10px;
    border-radius: 9px;
    border: 1px solid var(--p-border);
    background: var(--p-surface);
    color: var(--text-primary);
    font: inherit;
    font-size: 12.5px;
    font-weight: 600;
    outline: none;
  }
  .main,
  .main--wide,
  .practice-shell.is-minimal .main:not(.main--calm) {
    padding: 10px 10px 24px;
  }
  .page-area {
    padding-right: 0;
  }
  .practice-shell.is-minimal .sb {
    padding: calc(var(--head-clear) + 6px) 10px 8px;
  }
  .practice-shell.is-calm {
    --head-clear: 10px;
  }
  .practice-shell.is-calm .sb {
    display: none;
  }
  .practice-shell.is-calm .main--calm {
    padding: 10px 10px 24px;
  }
}
</style>
