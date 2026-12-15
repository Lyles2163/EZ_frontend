<!-- src/views/Practice/Subject.vue -->
<script setup lang="ts">
import { computed, h, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import JellyRadio, { type JellyRadioItem } from '../../components/JellyRadio.vue'
import SpecularButton from '../../components/button/SpecularButton.vue'
import EmptyState from '../../components/practice/EmptyState.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import ShareSubmitModal from '../../components/practice/ShareSubmitModal.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import BorderGlow from '../../components/vuebits/BorderGlow.vue'
import MagicBento, { type MagicBentoItem } from '../../components/vuebits/MagicBento.vue'
import { useSubjects } from '../../composables/useSubjects'
import { useTheme } from '../../composables/useTheme'
import { formatDateTime } from '../../utils/datetime'
import {
  shareActionButtonLabel,
  shareStatusTone,
  subjectBadgeMeta,
  subjectScopeMatches,
  type ShareStatusResult,
  type SubjectScopeFilter,
} from '../../api/practice/shareReview'
import type { SubjectItem } from '../../api/practice/types'

const router = useRouter()
const theme = useTheme()
const { subjects, loading, error, reload, ensure, store } = useSubjects()

onMounted(ensure)

const scope = ref<SubjectScopeFilter>('all')

const hasPersonalSubjects = computed(() => subjects.value.some(s => s.personal))

const scopeItems: JellyRadioItem[] = [
  { value: 'all', label: '全部科目' },
  { value: 'public', label: '公共题库' },
  { value: 'personal', label: '个人题库' },
]

const filteredSubjects = computed(() =>
  subjects.value.filter(s => subjectScopeMatches(s, scope.value)),
)

const shareModalOpen = ref(false)
const shareTarget = ref<SubjectItem | null>(null)
const shareNotice = ref<string | null>(null)

const shareDisabledReason = computed(() => {
  const t = shareTarget.value
  if (!t) return null
  if (t.questionCount <= 0) return '该个人题库暂无启用题目，请先导入或添加至少 1 道题目后再上传至公共题库'
  return null
})

function openShareModal(s: SubjectItem): void {
  shareTarget.value = s
  shareModalOpen.value = true
}

function onShareUpdated(res: ShareStatusResult): void {
  if (shareTarget.value && shareTarget.value.id === res.resourceId) {
    shareTarget.value = {
      ...shareTarget.value,
      shareStatus: res.shareStatus,
      shared: res.shareStatus === 'APPROVED',
    }
  }
  shareNotice.value = res.shareStatus === 'PENDING'
    ? '已提交管理员审核，审核通过后该个人题库将自动上传至公共题库'
    : '该个人题库的公共共享状态已更新'
  void reload()
}

const totals = computed(() => {
  let questions = 0
  let answered = 0
  let correct = 0
  let personalCount = 0
  for (const s of subjects.value) {
    questions += s.questionCount
    answered += s.myTotal
    correct += s.myCorrect
    if (s.personal) personalCount++
  }
  const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0
  return { questions, answered, correct, personalCount, accuracy }
})

const heroGlow = computed(() =>
  theme.value === 'dark'
    ? { bg: '#0d101c', glowColor: '158 76 58', colors: ['#34d399', '#38bdf8', '#818cf8'] }
    : { bg: '#ffffff', glowColor: '158 68 42', colors: ['#10b981', '#0284c7', '#6366f1'] },
)

const primaryBtn = computed(() =>
  theme.value === 'dark'
    ? { tint: '#ffffff', textColor: '#09090b', lineColor: '#e4e4e7', baseColor: '#fafafa' }
    : { tint: '#18181b', textColor: '#ffffff', lineColor: '#3f3f46', baseColor: '#18181b' },
)

const secondaryBtn = computed(() =>
  theme.value === 'dark'
    ? { tint: '#14192b', textColor: '#e4e4e7', lineColor: '#34d399', baseColor: '#111524' }
    : { tint: '#f4f6fb', textColor: '#18181b', lineColor: '#059669', baseColor: '#ffffff' },
)

const radioPalette = computed(() =>
  theme.value === 'dark'
    ? { chip: 'rgba(255, 255, 255, 0.05)', active: '#34d399', text: '#a1a1aa', activeText: '#052e16' }
    : { chip: 'rgba(24, 24, 27, 0.06)', active: '#059669', text: '#52525b', activeText: '#ffffff' },
)

const CARD_THEMES = [
  { glowDark: '158 78 58', glowLight: '158 68 42', colors: ['#34d399', '#38bdf8', '#22c55e'], accent: '#34d399' },
  { glowDark: '205 84 62', glowLight: '205 74 46', colors: ['#38bdf8', '#818cf8', '#06b6d4'], accent: '#38bdf8' },
  { glowDark: '266 84 70', glowLight: '266 70 54', colors: ['#a78bfa', '#c084fc', '#38bdf8'], accent: '#c084fc' },
  { glowDark: '36 86 60', glowLight: '36 80 46', colors: ['#fbbf24', '#fb923c', '#f59e0b'], accent: '#f59e0b' },
] as const

function cardPalette(index: number) {
  const c = CARD_THEMES[index % CARD_THEMES.length]!
  return {
    bg: theme.value === 'dark' ? '#0d101c' : '#ffffff',
    glowColor: theme.value === 'dark' ? c.glowDark : c.glowLight,
    colors: [...c.colors],
    accent: c.accent,
  }
}

function buildKpiTile(label: string, value: string, chip: string, foot: string, tone: string) {
  return h('div', { class: ['p-kpi-tile', tone] }, [
    h('div', { class: 'p-kpi-top' }, [
      h('span', { class: 'p-kpi-label' }, label),
      h('span', { class: 'p-kpi-chip' }, chip),
    ]),
    h('div', { class: 'p-kpi-val' }, value),
    h('div', { class: 'p-kpi-foot' }, foot),
  ])
}

const bentoItems = computed<MagicBentoItem[]>(() => {
  const t = totals.value
  return [
    {
      id: 'sub-count',
      content: buildKpiTile(
        '可练科目',
        `${subjects.value.length}`,
        `个人 ${t.personalCount} 科`,
        '涵盖公共标准题库与个人上传题库',
        'tone-emerald',
      ),
      onClick: () => void router.push({ name: 'practice-manage' }),
    },
    {
      id: 'sub-questions',
      content: buildKpiTile(
        '题库总量',
        t.questions.toLocaleString(),
        '持续扩充',
        '支持顺序刷题与智能薄弱项推送',
        'tone-sky',
      ),
      onClick: () => {
        const first = subjects.value[0]
        if (first) open(first)
      },
    },
    {
      id: 'sub-answered',
      content: buildKpiTile(
        '累计作答',
        t.answered.toLocaleString(),
        `答对 ${t.correct}`,
        '每次提交实时同步个人学习热力图',
        'tone-violet',
      ),
      onClick: () => void router.push('/user'),
    },
    {
      id: 'sub-accuracy',
      content: buildKpiTile(
        '综合正确率',
        `${t.accuracy}%`,
        t.answered > 0 ? '稳步精进' : '待开启',
        '错题自动归集至错题本强化复盘',
        'tone-amber',
      ),
      onClick: () => void router.push({ name: 'practice-wrong' }),
    },
  ]
})

function percent(accuracy: number): string {
  return `${Math.round(accuracy * 10000) / 100}%`
}

function progressWidth(accuracy: number, answered: number): string {
  if (answered <= 0) return '0%'
  return `${Math.max(4, Math.min(100, Math.round(accuracy * 100)))}%`
}

function open(s: SubjectItem): void {
  store.setSubject(s.id)
  void router.push({ name: 'practice-drill' })
}

function dismissError(): void {
  error.value = null
}

function onScopeChange(val: string): void {
  scope.value = val === 'public' || val === 'personal' ? val : 'all'
}
</script>

<template>
  <section class="subject-page" :class="`is-${theme}`">
    <!-- 顶部工作室 Hero 横幅 -->
    <BorderGlow
      :background-color="heroGlow.bg"
      :glow-color="heroGlow.glowColor"
      :colors="heroGlow.colors"
      :border-radius="22"
      :glow-radius="38"
      :glow-intensity="theme === 'dark' ? 0.92 : 0.62"
      :fill-opacity="theme === 'dark' ? 0.34 : 0.22"
      class-name="hero-shell"
    >
      <header class="hero-card">
        <div class="hero-copy">
          <div class="hero-eyebrow">PRACTICE WORKSPACE · SUBJECT HUB</div>
          <h1 class="hero-title">
            <ShinyText
              text="科目总览"
              :color="theme === 'dark' ? '#e4e4e7' : '#18181b'"
              :shine-color="theme === 'dark' ? '#34d399' : '#059669'"
              :speed="3.2"
              :spread="110"
            />
          </h1>
          <p class="hero-sub">选择任意科目立即开始专注训练，或上传文档构建你的专属个人题库。</p>
        </div>

        <div class="hero-acts">
          <SpecularButton
            size="md"
            :radius="999"
            :tint="primaryBtn.tint"
            :tint-opacity="1"
            :blur="0"
            :text-color="primaryBtn.textColor"
            :line-color="primaryBtn.lineColor"
            :base-color="primaryBtn.baseColor"
            :intensity="0.95"
            :shine-size="14"
            :shine-fade="42"
            :thickness="1"
            :speed="0.35"
            follow-mouse
            :proximity="220"
            :auto-animate="false"
            @click="router.push({ name: 'practice-manage' })"
          >
            上传 / 管理我的题库
          </SpecularButton>

          <SpecularButton
            size="md"
            :radius="999"
            :tint="secondaryBtn.tint"
            :tint-opacity="0.96"
            :blur="0"
            :text-color="secondaryBtn.textColor"
            :line-color="secondaryBtn.lineColor"
            :base-color="secondaryBtn.baseColor"
            :intensity="0.85"
            :shine-size="12"
            :shine-fade="38"
            :thickness="1"
            :speed="0.38"
            follow-mouse
            :proximity="220"
            :auto-animate="false"
            :disabled="loading"
            @click="reload"
          >
            {{ loading ? '刷新中…' : '刷新题库' }}
          </SpecularButton>
        </div>
      </header>
    </BorderGlow>

    <!-- 4 格总览统计 MagicBento -->
    <MagicBento
      v-if="subjects.length > 0"
      :items="bentoItems"
      :columns="4"
      :row-height="136"
      :gap="14"
      :radius="18"
      :theme="theme"
      :glow-color="theme === 'dark' ? '#34d399' : '#059669'"
      :enable-border-glow="true"
      :enable-spotlight="true"
      :enable-stars="true"
      :particle-count="6"
      :enable-tilt="true"
      :enable-magnetism="true"
      :click-effect="true"
      :intro="true"
      class-name="subject-bento"
    />

    <ErrorBar v-if="error" :message="error" @dismiss="dismissError" />
    <div v-if="shareNotice" class="share-notice" role="status">
      <span>{{ shareNotice }}</span>
      <button type="button" class="share-notice-close" aria-label="关闭提示" @click="shareNotice = null">✕</button>
    </div>

    <!-- 科目分组筛选条 -->
    <div v-if="subjects.length > 0" class="section-bar">
      <div class="section-label">
        <span class="sec-dot" aria-hidden="true" />
        <span>全部可练科目</span>
        <span class="sec-count">{{ filteredSubjects.length }}</span>
      </div>
      <JellyRadio
        v-if="hasPersonalSubjects"
        :items="scopeItems"
        :value="scope"
        aria-label="筛选公共或个人题库"
        size="sm"
        :gap="6"
        :radius="999"
        :chip-color="radioPalette.chip"
        :active-color="radioPalette.active"
        :text-color="radioPalette.text"
        :active-text-color="radioPalette.activeText"
        :swell="0.08"
        :barge="3"
        :jelly="0.85"
        @change="onScopeChange"
      />
    </div>

    <EmptyState
      v-if="!error && !loading && filteredSubjects.length === 0"
      title="还没有可练习的科目"
      hint="题库里没有启用中的题目，或切换到其他筛选分类查看。"
    />

    <!-- 科目卡片矩阵（每张卡由 BorderGlow 包裹，带渐进掌握条与悬停微浮） -->
    <div v-if="filteredSubjects.length" class="subject-grid">
      <BorderGlow
        v-for="(s, idx) in filteredSubjects"
        :key="s.id"
        :background-color="cardPalette(idx).bg"
        :glow-color="cardPalette(idx).glowColor"
        :colors="cardPalette(idx).colors"
        :border-radius="20"
        :glow-radius="30"
        :glow-intensity="theme === 'dark' ? 0.85 : 0.58"
        :fill-opacity="theme === 'dark' ? 0.28 : 0.18"
        class-name="card-shell"
      >
        <div
          class="sub-card"
          role="button"
          tabindex="0"
          :style="{ '--card-accent': cardPalette(idx).accent }"
          @click="open(s)"
          @keydown.enter.prevent="open(s)"
          @keydown.space.prevent="open(s)"
        >
          <div class="sub-head">
            <div class="sub-icon">{{ s.name.slice(0, 1) }}</div>
            <div class="sub-title-col">
              <div class="sub-title-row">
                <span class="sub-name">{{ s.name }}</span>
                <span
                  class="sub-badge"
                  :class="`is-${subjectBadgeMeta(s).tone}`"
                >
                  {{ subjectBadgeMeta(s).label }}
                </span>
              </div>
              <p class="sub-desc">{{ s.description || '涵盖高频考点与解析，点击进入专注刷题。' }}</p>
            </div>
          </div>

          <div class="sub-progress">
            <div class="prog-meta">
              <span>当前正确率</span>
              <strong class="prog-pct">{{ percent(s.myAccuracy) }}</strong>
            </div>
            <div class="prog-track">
              <div class="prog-fill" :style="{ width: progressWidth(s.myAccuracy, s.myTotal) }" />
            </div>
          </div>

          <dl class="sub-stats">
            <div class="stat-cell"><dt>题库数</dt><dd>{{ s.questionCount }}</dd></div>
            <div class="stat-cell"><dt>累计作答</dt><dd>{{ s.myTotal }}</dd></div>
            <div class="stat-cell"><dt>答对次数</dt><dd>{{ s.myCorrect }}</dd></div>
          </dl>

          <footer class="sub-foot">
            <div v-if="s.personal" class="sub-share-row">
              <button
                type="button"
                class="sub-share-btn"
                :class="`is-${shareStatusTone(s.shareStatus)}`"
                @click.stop="openShareModal(s)"
                @keydown.enter.stop
                @keydown.space.stop
              >
                <svg viewBox="0 0 24 24" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                <span>{{ shareActionButtonLabel(s.shareStatus) }}</span>
              </button>
            </div>
            <div class="sub-foot-meta">
              <span class="sub-last">上次作答：{{ formatDateTime(s.lastAnswerAt) }}</span>
              <span class="sub-enter">进入练习 →</span>
            </div>
          </footer>
        </div>
      </BorderGlow>
    </div>

    <ShareSubmitModal
      :open="shareModalOpen"
      resource-type="SUBJECT"
      :resource-id="shareTarget?.id ?? null"
      :resource-title="shareTarget?.name ?? ''"
      :share-status="shareTarget?.shareStatus"
      :disabled-submit-reason="shareDisabledReason"
      @close="shareModalOpen = false"
      @updated="onShareUpdated"
    />
  </section>
</template>

<style scoped>
.subject-page {
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding-bottom: 24px;
}

.hero-shell,
.card-shell {
  width: 100%;
  display: block;
}

.hero-card {
  padding: 24px 26px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.hero-eyebrow {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: var(--p-accent);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  margin-bottom: 6px;
}

.hero-title {
  margin: 0;
  font-size: clamp(24px, 2.8vw, 32px);
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.15;
}

.hero-sub {
  margin: 6px 0 0;
  font-size: 13.5px;
  color: var(--text-secondary);
}

.hero-acts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

/* ============ MagicBento KPI Cards ============ */
:deep(.subject-bento .magic-bento__content) {
  padding: 16px 18px;
  height: 100%;
  box-sizing: border-box;
}

:deep(.p-kpi-tile) {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 100%;
  gap: 6px;
}

:deep(.p-kpi-top) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

:deep(.p-kpi-label) {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--mb-muted);
}

:deep(.p-kpi-chip) {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(52, 211, 153, 0.14);
  color: #34d399;
}

:deep(.p-kpi-tile.tone-sky .p-kpi-chip) {
  background: rgba(56, 189, 248, 0.14);
  color: #38bdf8;
}

:deep(.p-kpi-tile.tone-violet .p-kpi-chip) {
  background: rgba(167, 139, 250, 0.15);
  color: #a78bfa;
}

:deep(.p-kpi-tile.tone-amber .p-kpi-chip) {
  background: rgba(245, 158, 11, 0.16);
  color: #f59e0b;
}

:deep(.p-kpi-val) {
  font-size: clamp(24px, 2.4vw, 30px);
  font-weight: 800;
  letter-spacing: -0.03em;
  color: var(--mb-ink);
  font-variant-numeric: tabular-nums;
}

:deep(.p-kpi-foot) {
  font-size: 11.5px;
  color: var(--mb-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ============ Section Bar ============ */
.section-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 2px 2px 0;
}

.section-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary);
}

.sec-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--p-accent);
}

.sec-count {
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

/* ============ Subject Cards Grid ============ */
.subject-grid {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
}

.sub-card {
  width: 100%;
  height: 100%;
  padding: 20px 22px 18px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.sub-head {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.sub-icon {
  width: 44px;
  height: 44px;
  border-radius: 14px;
  flex: none;
  display: grid;
  place-items: center;
  font-size: 18px;
  font-weight: 800;
  color: var(--card-accent);
  background: color-mix(in srgb, var(--card-accent) 14%, transparent);
  border: 1px solid color-mix(in srgb, var(--card-accent) 34%, transparent);
}

.sub-title-col {
  flex: 1;
  min-width: 0;
}

.sub-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sub-name {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.015em;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sub-badge {
  flex: none;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  color: var(--text-muted);
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
}

.sub-badge.is-personal {
  color: #c084fc;
  background: rgba(192, 132, 252, 0.14);
  border-color: rgba(192, 132, 252, 0.32);
}

.sub-badge.is-shared {
  color: var(--p-correct);
  background: rgba(52, 211, 153, 0.14);
  border-color: rgba(52, 211, 153, 0.34);
}

.sub-badge.is-pending {
  color: var(--p-pending);
  background: rgba(251, 191, 36, 0.14);
  border-color: rgba(251, 191, 36, 0.36);
}

.sub-badge.is-rejected {
  color: var(--p-wrong);
  background: rgba(248, 113, 113, 0.14);
  border-color: rgba(248, 113, 113, 0.36);
}

.subject-page.is-light .sub-badge.is-personal {
  color: #7c3aed;
}

.share-notice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid rgba(52, 211, 153, 0.42);
  background: rgba(52, 211, 153, 0.12);
  color: var(--p-correct);
  font-size: 13px;
  font-weight: 500;
}

.share-notice-close {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 14px;
}

.sub-desc {
  margin: 5px 0 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--text-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 36px;
}

.sub-progress {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.prog-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-muted);
}

.prog-pct {
  color: var(--card-accent);
  font-variant-numeric: tabular-nums;
}

.prog-track {
  height: 5px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.18);
  overflow: hidden;
}

.prog-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--card-accent), #38bdf8);
  transition: width 360ms ease;
}

.sub-stats {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.stat-cell {
  padding: 9px 10px;
  border-radius: 12px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.stat-cell dt {
  font-size: 11px;
  color: var(--text-muted);
}

.stat-cell dd {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.sub-foot {
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid var(--p-border);
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 12px;
}

.sub-foot-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sub-share-row {
  display: flex;
  align-items: center;
}

.sub-share-btn {
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 10px;
  border: 1px solid rgba(56, 189, 248, 0.44);
  background: rgba(56, 189, 248, 0.14);
  color: #38bdf8;
  font: inherit;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease, transform 140ms ease;
}

.sub-share-btn:hover {
  background: rgba(56, 189, 248, 0.22);
  border-color: rgba(56, 189, 248, 0.68);
  transform: translateY(-1px);
}

.subject-page.is-light .sub-share-btn {
  color: #0284c7;
  background: rgba(2, 132, 199, 0.1);
  border-color: rgba(2, 132, 199, 0.34);
}

.subject-page.is-light .sub-share-btn:hover {
  background: rgba(2, 132, 199, 0.17);
}

.sub-share-btn.is-pending {
  color: var(--p-pending);
  background: rgba(251, 191, 36, 0.13);
  border-color: rgba(251, 191, 36, 0.38);
}

.sub-share-btn.is-correct {
  color: var(--p-correct);
  background: rgba(52, 211, 153, 0.13);
  border-color: rgba(52, 211, 153, 0.38);
}

.sub-share-btn.is-wrong {
  color: var(--p-wrong);
  background: rgba(248, 113, 113, 0.13);
  border-color: rgba(248, 113, 113, 0.4);
}

.sub-last {
  color: var(--text-muted);
}

.sub-enter {
  font-weight: 700;
  color: var(--card-accent);
  transition: transform 180ms ease;
}

.sub-card:hover .sub-enter {
  transform: translateX(3px);
}

@media (max-width: 767px) {
  .hero-card {
    padding: 18px 16px;
  }
  .subject-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
