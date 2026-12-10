<!-- src/views/Practice/Layout.vue -->
<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AeroShards from '../../components/background/AeroShards.vue'
import LineSidebar from '../../components/bar/LineSidebar.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import { useSubjects } from '../../composables/useSubjects'
import { useTheme } from '../../composables/useTheme'

const NAV = [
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
const { subjects, loading, error, reload, ensure, store } = useSubjects()

onMounted(ensure)

const activeName = computed(() => String(route.name ?? ''))

function isActive(name: string): boolean {
  return activeName.value === name || activeName.value.startsWith(`${name}-`)
}

const navItems = computed(() => NAV.filter(item => router.hasRoute(item.name)))
const navLabels = computed(() => navItems.value.map(item => item.label))
const activeNavIndex = computed(() => {
  const idx = navItems.value.findIndex(item => isActive(item.name))
  return idx >= 0 ? idx : 0
})

/** 刷题专属深邃聚焦背景配色：暗色曜石靛绿漩涡 / 亮色雾灰翡翠光束，与首页及用户页明确区隔 */
const bgPalette = computed(() =>
  theme.value === 'dark'
    ? { background: '#070810', shard: '#3730a3', accent: '#34d399' }
    : { background: '#f3f5fa', shard: '#94a3b8', accent: '#059669' },
)

const sidebarPalette = computed(() =>
  theme.value === 'dark'
    ? { accent: '#34d399', text: '#a1a1aa', marker: '#3f3f46' }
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
        :speed="0.22"
        :density="0.46"
        :glow="0.4"
        :bloom="0.24"
      />
    </div>
    <div class="practice-bg-scrim" aria-hidden="true" />

    <!-- 左侧工作室导航栏：桌面端使用 LineSidebar 磁吸标尺导航，移动端自动折叠为横向胶囊栏 -->
    <aside class="sb">
      <div class="sb-top">
        <div class="sb-eyebrow">PRACTICE STUDIO</div>
        <div class="sb-brand">刷题工作台</div>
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

    <main class="main">
      <ErrorBar v-if="error" :message="error" @dismiss="dismissError" />
      <div class="page-area"><RouterView /></div>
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
  --head-clear: 98px;
  display: flex;
  background: #f3f5fa;
  color: var(--text-primary);
  font-size: 14px;
}

.practice-shell.dark {
  --p-idle: #111422;
  --p-surface: #0d101c;
  --p-surface-2: #121626;
  --p-surface-hover: #171c30;
  --p-border: rgba(255, 255, 255, 0.085);
  --p-border-strong: rgba(255, 255, 255, 0.20);
  --p-accent: #34d399;
  --p-accent-soft: rgba(52, 211, 153, 0.14);
  --p-correct: #4ade80;
  --p-wrong: #f87171;
  --p-pending: #fbbf24;
  --p-error-bg: rgba(248, 113, 113, 0.12);
  --p-error-fg: #fca5a5;
  background: #070810;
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
    radial-gradient(ellipse 80% 55% at 80% 10%, rgba(52, 211, 153, 0.09) 0%, transparent 60%),
    linear-gradient(180deg, rgba(7, 8, 16, 0.56) 0%, rgba(7, 8, 16, 0.80) 55%, rgba(7, 8, 16, 0.92) 100%);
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
  width: 248px;
  flex: none;
  padding: var(--head-clear) 16px 20px;
  border-right: 1px solid var(--p-border);
  background: rgba(11, 14, 24, 0.88);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: thin;
  box-sizing: border-box;
}

.practice-shell.is-light .sb {
  background: rgba(255, 255, 255, 0.88);
}

.sb-top {
  padding: 0 6px;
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
  padding: var(--head-clear) 28px 24px;
  gap: 14px;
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
  .sb-subjects {
    display: none;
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
