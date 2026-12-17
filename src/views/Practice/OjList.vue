<!-- src/views/Practice/OjList.vue -->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import EmptyState from '../../components/practice/EmptyState.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import ShareSubmitModal from '../../components/practice/ShareSubmitModal.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import { useTheme } from '../../composables/useTheme'
import { errorText } from '../../api/practice/errors'
import {
  OJ_DIFFICULTY_TEXT,
  OJ_LANGUAGES,
  acceptRatePercent,
  fetchOjProblems,
  type OjProblemItem,
} from '../../api/practice/oj'
import {
  shareActionButtonLabel,
  shareStatusTone,
  type ShareStatusResult,
} from '../../api/practice/shareReview'

const router = useRouter()
const theme = useTheme()
const problems = ref<OjProblemItem[]>([])
const loading = ref(false)
const error = ref<string | null>(null)
const selectedDifficulty = ref<number>(0)
const selectedScope = ref<'all' | 'public' | 'mine'>('all')
const keyword = ref('')
const shareModalOpen = ref(false)
const shareTarget = ref<OjProblemItem | null>(null)
const shareNotice = ref<string | null>(null)

const SCOPE_FILTERS = [
  { value: 'all', label: '全部编程题' },
  { value: 'public', label: '公共与共享' },
  { value: 'mine', label: '我导入的' },
] as const

const DIFF_FILTERS = [
  { value: 0, label: '全部难度' },
  { value: 1, label: '简单' },
  { value: 2, label: '中等' },
  { value: 3, label: '困难' },
] as const

const filteredProblems = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return problems.value.filter(p => {
    if (selectedDifficulty.value > 0 && p.difficulty !== selectedDifficulty.value) {
      return false
    }
    if (!kw) return true
    const idTag = `oj-${String(p.id).padStart(3, '0')}`
    return p.title.toLowerCase().includes(kw) || idTag.includes(kw) || String(p.id) === kw
  })
})

const avgAcceptRate = computed(() => {
  if (!problems.value.length) return 0
  const sum = problems.value.reduce((acc, p) => acc + p.acceptRate, 0)
  return sum / problems.value.length
})

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    problems.value = await fetchOjProblems(selectedScope.value)
  } catch (err) {
    error.value = errorText(err) ?? '题目列表加载失败'
  } finally {
    loading.value = false
  }
}

function onScopeSelect(next: 'all' | 'public' | 'mine'): void {
  if (selectedScope.value === next) return
  selectedScope.value = next
  void load()
}

function goManageOj(): void {
  void router.push({ name: 'practice-manage', query: { tab: 'oj' } })
}

function openProblem(id: number): void {
  void router.push({ name: 'practice-oj-problem', params: { id: String(id) } })
}

function openShareModal(p: OjProblemItem): void {
  shareTarget.value = p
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
    ? '已提交管理员审核，通过后该编程题将公开至全站公共 OJ 列表'
    : '该编程题的公共共享状态已更新'
  void load()
}

onMounted(load)
</script>

<template>
  <div class="oj-list">
    <!-- 顶部横幅卡 -->
    <header class="oj-hero">
      <div class="oj-hero__copy">
        <p class="oj-eyebrow">ONLINE JUDGE · PYTHON 3 &amp; C11 SANDBOX</p>
        <h1 class="oj-title">
          <ShinyText
            text="在线编程题"
            :color="theme === 'dark' ? '#f8fafc' : '#0f172a'"
            :shine-color="theme === 'dark' ? '#34d399' : '#059669'"
            :speed="3.4"
            :spread="110"
          />
        </h1>
        <p class="oj-sub">
          专注 <b>Python 3</b> 与 <b>C 语言（GCC C11）</b> 独立 Docker 沙箱实时判题，提交结果自动计入个人学习统计。
        </p>
      </div>

      <div class="oj-hero__stats">
        <div class="lang-badges">
          <span v-for="l in OJ_LANGUAGES" :key="l.code" class="lang-chip">
            <i class="lang-dot" :class="`lang-dot--${l.code}`" />
            <span>{{ l.label }}</span>
            <small>{{ l.compilerHint }}</small>
          </span>
        </div>

        <div class="kpi-row">
          <button type="button" class="import-cta" @click="goManageOj">
            + 导入 / 管理编程题
          </button>
          <div class="kpi-box">
            <strong>{{ problems.length }}</strong>
            <span>道启用编程题</span>
          </div>
          <div class="kpi-box">
            <strong>{{ acceptRatePercent(avgAcceptRate) }}</strong>
            <span>平均通过率</span>
          </div>
        </div>
      </div>
    </header>

    <!-- 筛选与搜索条 -->
    <div class="oj-toolbar">
      <div class="toolbar-left">
        <div class="diff-tabs" role="tablist" aria-label="按来源筛选">
          <button
            v-for="item in SCOPE_FILTERS"
            :key="item.value"
            type="button"
            role="tab"
            :aria-selected="selectedScope === item.value"
            class="diff-tab"
            :class="{ 'diff-tab--on': selectedScope === item.value }"
            @click="onScopeSelect(item.value)"
          >
            {{ item.label }}
          </button>
        </div>

        <div class="diff-tabs" role="tablist" aria-label="按难度筛选">
          <button
            v-for="item in DIFF_FILTERS"
            :key="item.value"
            type="button"
            role="tab"
            :aria-selected="selectedDifficulty === item.value"
            class="diff-tab"
            :class="{ 'diff-tab--on': selectedDifficulty === item.value }"
            @click="selectedDifficulty = item.value"
          >
            {{ item.label }}
          </button>
        </div>
      </div>

      <div class="search-box">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          v-model="keyword"
          type="search"
          class="search-input"
          placeholder="搜索题号（如 OJ-001）或标题…"
        />
      </div>
    </div>

    <ErrorBar v-if="error" :message="error" @dismiss="error = null" />
    <div v-if="shareNotice" class="share-notice" role="status">
      <span>{{ shareNotice }}</span>
      <button type="button" class="share-notice-close" aria-label="关闭提示" @click="shareNotice = null">✕</button>
    </div>
    <p v-if="loading && !problems.length" class="oj-tip">正在加载编程题列表…</p>

    <div v-else-if="!problems.length" class="oj-card">
      <EmptyState
        title="还没有编程题"
        hint="题目上架后会显示在这里。"
      />
    </div>

    <div v-else-if="!filteredProblems.length" class="oj-card">
      <EmptyState
        title="没有匹配的编程题"
        hint="试试清空搜索词或切换难度筛选。"
      >
        <button
          type="button"
          class="reset-btn"
          @click="selectedDifficulty = 0; keyword = ''"
        >
          重置筛选
        </button>
      </EmptyState>
    </div>

    <!-- 编程题表格卡 -->
    <section v-else class="oj-card oj-table-card" aria-label="编程题列表">
      <div class="oj-table oj-table--head" aria-hidden="true">
        <span>题号</span>
        <span>题目标题</span>
        <span>难度</span>
        <span class="oj-table__center">时空限制</span>
        <span class="oj-table__center">提交 / 通过</span>
        <span>通过率</span>
        <span class="oj-table__right">操作</span>
      </div>

      <div
        v-for="p in filteredProblems"
        :key="p.id"
        class="oj-table oj-row"
        role="button"
        tabindex="0"
        @click="openProblem(p.id)"
        @keydown.enter.prevent="openProblem(p.id)"
        @keydown.space.prevent="openProblem(p.id)"
      >
        <span class="oj-id">{{ `OJ-${String(p.id).padStart(3, '0')}` }}</span>
        <span class="oj-name-wrap">
          <span class="oj-name">{{ p.title }}</span>
          <span v-if="p.personal && p.shared" class="source-pill source-pill--shared">我的 · 已共享</span>
          <span v-else-if="p.personal && p.shareStatus === 'PENDING'" class="source-pill source-pill--pending">审核中</span>
          <span v-else-if="p.personal && p.shareStatus === 'REJECTED'" class="source-pill source-pill--rejected">未通过</span>
          <span v-else-if="p.personal" class="source-pill source-pill--mine">私有</span>
          <span v-else-if="p.shared" class="source-pill source-pill--shared">
            {{ p.authorName ? `共享 · ${p.authorName}` : '共享题' }}
          </span>
        </span>
        <span class="oj-difficulty" :class="`oj-difficulty--${p.difficulty}`">
          {{ OJ_DIFFICULTY_TEXT[p.difficulty] ?? '未知' }}
        </span>
        <span class="oj-spec oj-table__center">
          {{ p.timeLimitMs }}ms · {{ p.memoryLimitMb }}MB
        </span>
        <span class="oj-count oj-table__center">{{ p.submitCount }} / {{ p.acceptedCount }}</span>
        <span class="oj-rate">
          <span class="oj-rate__track">
            <span class="oj-rate__fill" :style="{ width: acceptRatePercent(p.acceptRate) }" />
          </span>
          <span class="oj-rate__label">{{ acceptRatePercent(p.acceptRate) }}</span>
        </span>
        <span class="oj-acts oj-table__right">
          <button
            v-if="p.personal"
            type="button"
            class="oj-share-btn"
            :class="`is-${shareStatusTone(p.shareStatus)}`"
            @click.stop="openShareModal(p)"
            @keydown.enter.stop
            @keydown.space.stop
          >
            {{ shareActionButtonLabel(p.shareStatus, '公共 OJ') }}
          </button>
          <span class="oj-go">解题 →</span>
        </span>
      </div>
    </section>

    <ShareSubmitModal
      :open="shareModalOpen"
      resource-type="OJ_PROBLEM"
      :resource-id="shareTarget?.id ?? null"
      :resource-title="shareTarget?.title ?? ''"
      :share-status="shareTarget?.shareStatus"
      @close="shareModalOpen = false"
      @updated="onShareUpdated"
    />
  </div>
</template>

<style scoped>
.oj-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1420px;
  width: 100%;
  margin: 0 auto;
  padding-bottom: 28px;
}

.oj-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 20px;
  padding: 24px 28px;
  border-radius: 22px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 16px 40px rgba(0, 0, 0, 0.16);
}

.oj-hero__copy {
  flex: 1 1 260px;
  min-width: 0;
}

.oj-eyebrow {
  margin: 0 0 6px;
  color: var(--p-accent);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.14em;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.oj-title {
  margin: 0;
  font-size: clamp(22px, 2.6vw, 28px);
  line-height: 1.18;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.oj-sub {
  margin: 8px 0 0;
  color: var(--text-secondary);
  font-size: 13.5px;
  line-height: 1.6;
}

.oj-sub b {
  color: var(--text-primary);
}

.oj-hero__stats {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 12px;
}

.lang-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.lang-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-primary);
}

.lang-chip small {
  font-size: 11px;
  font-weight: 500;
  color: var(--text-muted);
}

.lang-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.lang-dot--python3 {
  background: #38bdf8;
}

.lang-dot--c {
  background: #34d399;
}

.kpi-row {
  display: flex;
  align-items: stretch;
  flex-wrap: wrap;
  gap: 10px;
}

.import-cta {
  padding: 0 18px;
  border-radius: 13px;
  border: 1px solid var(--p-accent);
  background: var(--p-accent);
  color: #052e16;
  font: inherit;
  font-size: 13.5px;
  font-weight: 750;
  cursor: pointer;
  transition: transform 140ms ease, filter 140ms ease;
}

.import-cta:hover {
  transform: translateY(-1px);
  filter: brightness(1.06);
}

.toolbar-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.oj-name-wrap {
  min-width: 0;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.source-pill {
  flex: none;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-muted);
}

.source-pill--shared {
  color: var(--p-correct);
  background: rgba(52, 211, 153, 0.14);
  border-color: rgba(52, 211, 153, 0.34);
}

.source-pill--pending {
  color: var(--p-pending);
  background: rgba(251, 191, 36, 0.14);
  border-color: rgba(251, 191, 36, 0.34);
}

.source-pill--mine {
  color: #c084fc;
  background: rgba(192, 132, 252, 0.14);
  border-color: rgba(192, 132, 252, 0.34);
}

.source-pill--rejected {
  color: var(--p-wrong);
  background: rgba(248, 113, 113, 0.14);
  border-color: rgba(248, 113, 113, 0.36);
}

.share-notice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid rgba(52, 211, 153, 0.42);
  background: rgba(52, 211, 153, 0.12);
  color: var(--p-correct);
  font-size: 13px;
}

.share-notice-close {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.kpi-box {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  padding: 8px 14px;
  border-radius: 13px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  color: var(--text-muted);
  font-size: 11.5px;
}

.kpi-box strong {
  color: var(--text-primary);
  font-size: 20px;
  line-height: 1.15;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

/* ============ 筛选条 ============ */
.oj-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.diff-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  padding: 4px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
  gap: 4px;
}

.diff-tab {
  height: 32px;
  padding: 0 14px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
  transition: all 150ms ease;
}

.diff-tab:hover {
  color: var(--text-primary);
}

.diff-tab--on {
  background: var(--p-accent);
  color: #052e16;
}

.search-box {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
  color: var(--text-muted);
  min-width: 260px;
}

.search-box:focus-within {
  border-color: var(--p-accent);
}

.search-input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--text-primary);
  font: inherit;
  font-size: 13.5px;
  outline: none;
}

.search-input::placeholder {
  color: var(--text-muted);
}

/* ============ 表格卡 ============ */
.oj-card {
  border-radius: 22px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 16px 38px rgba(0, 0, 0, 0.16);
}

.oj-table-card {
  overflow-x: auto;
  padding: 10px 12px;
}

.oj-table {
  display: grid;
  grid-template-columns: 94px minmax(180px, 1.5fr) 80px 136px 96px minmax(120px, 156px) minmax(172px, auto);
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 14px 16px;
  box-sizing: border-box;
}

.oj-table--head {
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  border-bottom: 1px solid var(--p-border);
}

.oj-table__center {
  text-align: center;
}

.oj-table__right {
  text-align: right;
}

.oj-row {
  border: 0;
  border-bottom: 1px solid var(--p-border);
  border-radius: 12px;
  text-align: left;
  cursor: pointer;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 13.5px;
  transition: background-color 150ms ease, transform 140ms ease;
}

.oj-row:last-child {
  border-bottom: 0;
}

.oj-row:hover {
  background: var(--p-surface-hover);
}

.oj-row:hover .oj-go {
  color: var(--p-accent);
  transform: translateX(2px);
}

.oj-id {
  color: var(--text-muted);
  font-size: 12.5px;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.oj-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-primary);
  font-weight: 700;
  font-size: 14.5px;
}

.oj-difficulty {
  justify-self: start;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
}

.oj-difficulty--1 {
  color: var(--p-correct);
  background: rgba(52, 211, 153, 0.16);
}

.oj-difficulty--2 {
  color: var(--p-pending);
  background: rgba(251, 191, 36, 0.16);
}

.oj-difficulty--3 {
  color: var(--p-wrong);
  background: rgba(248, 113, 113, 0.16);
}

.oj-spec {
  font-size: 12px;
  color: var(--text-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.oj-count {
  font-variant-numeric: tabular-nums;
  color: var(--text-secondary);
  font-weight: 600;
}

.oj-rate {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.oj-rate__track {
  flex: 1;
  height: 6px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--p-surface-2);
}

.oj-rate__fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, var(--p-accent), #38bdf8);
  transition: width 240ms ease;
}

.oj-rate__label {
  width: 46px;
  text-align: right;
  color: var(--text-primary);
  font-size: 12.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.oj-acts {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.oj-share-btn {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(2, 132, 199, 0.4);
  background: rgba(2, 132, 199, 0.12);
  color: #0284c7;
  font: inherit;
  font-size: 11.5px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 140ms ease, transform 140ms ease;
}

:global(.practice-shell.dark) .oj-share-btn {
  border-color: rgba(56, 189, 248, 0.45);
  background: rgba(56, 189, 248, 0.14);
  color: #38bdf8;
}

.oj-share-btn:hover {
  background: rgba(56, 189, 248, 0.22);
  transform: translateY(-1px);
}

.oj-share-btn.is-pending {
  color: var(--p-pending);
  background: rgba(251, 191, 36, 0.14);
  border-color: rgba(251, 191, 36, 0.38);
}

.oj-share-btn.is-correct {
  color: var(--p-correct);
  background: rgba(52, 211, 153, 0.14);
  border-color: rgba(52, 211, 153, 0.38);
}

.oj-share-btn.is-wrong {
  color: var(--p-wrong);
  background: rgba(248, 113, 113, 0.14);
  border-color: rgba(248, 113, 113, 0.4);
}

.oj-go {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-muted);
  white-space: nowrap;
  transition: color 150ms ease, transform 150ms ease;
}

.oj-tip {
  margin: 0;
  padding: 40px 0;
  text-align: center;
  color: var(--text-muted);
  font-size: 13.5px;
}

.reset-btn {
  height: 36px;
  padding: 0 18px;
  border-radius: 999px;
  border: 1px solid var(--p-border-strong);
  background: var(--p-surface-2);
  color: var(--text-primary);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

@media (max-width: 1024px) {
  .oj-table {
    grid-template-columns: 78px minmax(130px, 1fr) 64px 90px 110px;
  }
  .oj-spec,
  .oj-acts,
  .oj-table--head span:nth-child(4),
  .oj-table--head span:nth-child(7) {
    display: none;
  }
}

@media (max-width: 767px) {
  .oj-hero {
    padding: 16px;
    gap: 14px;
  }
  .oj-hero__stats {
    align-items: flex-start;
    width: 100%;
  }
  .diff-tabs {
    width: 100%;
    box-sizing: border-box;
    border-radius: 14px;
  }
  .diff-tab {
    flex: 1 1 auto;
    padding: 0 10px;
    font-size: 12.5px;
  }
  .search-box {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }
  .oj-table-card {
    padding: 6px 8px;
  }
  .oj-table {
    grid-template-columns: 66px minmax(0, 1fr) auto;
    gap: 8px;
    padding: 11px 10px;
  }
  .oj-count,
  .oj-rate,
  .oj-table--head span:nth-child(5),
  .oj-table--head span:nth-child(6) {
    display: none;
  }
  .oj-name-wrap {
    flex-wrap: wrap;
    gap: 4px 6px;
  }
  .oj-name {
    white-space: normal;
    overflow: visible;
    text-overflow: unset;
    word-break: break-word;
  }
}
</style>
