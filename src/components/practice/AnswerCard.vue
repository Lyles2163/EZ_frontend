<!-- src/components/practice/AnswerCard.vue -->
<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  questionTypeLabel,
  type CardState,
  type QuestionTypeFilter,
} from '../../api/practice/answer'
import type { DrillCardCell } from '../../composables/useDrill'
import EzLoading from '../common/EzLoading.vue'
import {
  ANSWER_CARD_PAGE_SIZE,
  buildPageTokens,
  findQuestionPage,
  paginateAnswerCard,
  type AnswerCardFilterTab,
} from './answerCardPagination'

const props = withDefaults(defineProps<{
  cells: DrillCardCell[]
  currentId: number | null
  total?: number
  loadedTotal?: number
  loadingMore?: boolean
  calm?: boolean
  pageSize?: number
  selectedType?: QuestionTypeFilter
  typeTabs?: AnswerCardFilterTab[]
  showTypeFilter?: boolean
}>(), {
  pageSize: ANSWER_CARD_PAGE_SIZE,
  selectedType: null,
  showTypeFilter: false,
})

const emit = defineEmits<{
  select: [questionId: number]
  'update:selectedType': [type: QuestionTypeFilter]
}>()

const TITLE: Record<CardState, string> = {
  idle: '未作答', correct: '答对', wrong: '答错', pending: '待自评',
}

const gridRef = ref<HTMLElement | null>(null)
const currentPage = ref(1)
/** 记录已完成自动定位的 questionId，避免后台分页加载或用户手动翻页时被强制拉回 */
const autoLocatedId = ref<number | null>(null)

const paged = computed(() =>
  paginateAnswerCard(props.cells, currentPage.value, props.pageSize),
)

const pageTokens = computed(() =>
  buildPageTokens(paged.value.page, paged.value.totalPages),
)

const currentQuestionPage = computed<number | null>(() =>
  findQuestionPage(props.cells, props.currentId, props.pageSize),
)

const selectedTypeName = computed(() =>
  props.selectedType === null ? '全部题型' : questionTypeLabel(props.selectedType),
)

const loadedCountForTip = computed(() =>
  props.loadedTotal ?? props.cells.length,
)

const totalCountForTip = computed(() =>
  Math.max(props.total ?? loadedCountForTip.value, loadedCountForTip.value),
)

const statusSummary = computed(() => {
  let correct = 0
  let wrong = 0
  let pending = 0
  let idle = 0
  for (const c of props.cells) {
    if (c.state === 'correct') correct += 1
    else if (c.state === 'wrong') wrong += 1
    else if (c.state === 'pending') pending += 1
    else idle += 1
  }
  const total = props.cells.length
  return {
    correct,
    wrong,
    pending,
    idle,
    correctPct: total > 0 ? (correct / total) * 100 : 0,
    wrongPct: total > 0 ? (wrong / total) * 100 : 0,
    pendingPct: total > 0 ? (pending / total) * 100 : 0,
  }
})

watch(
  () => props.currentId,
  nextId => {
    if (nextId === null) {
      autoLocatedId.value = null
      return
    }
    const targetPage = findQuestionPage(props.cells, nextId, props.pageSize)
    if (targetPage !== null) {
      currentPage.value = targetPage
      autoLocatedId.value = nextId
    } else {
      autoLocatedId.value = null
    }
  },
  { immediate: true },
)

watch(
  () => props.cells,
  nextCells => {
    const maxPages = Math.max(1, Math.ceil(nextCells.length / props.pageSize))
    if (currentPage.value > maxPages) {
      currentPage.value = maxPages
    }
    if (props.currentId !== null && autoLocatedId.value !== props.currentId) {
      const targetPage = findQuestionPage(nextCells, props.currentId, props.pageSize)
      if (targetPage !== null) {
        currentPage.value = targetPage
        autoLocatedId.value = props.currentId
      }
    }
  },
)

watch(
  () => props.selectedType,
  () => {
    const targetPage = findQuestionPage(props.cells, props.currentId, props.pageSize)
    currentPage.value = targetPage ?? 1
    autoLocatedId.value = targetPage !== null ? props.currentId : null
  },
)

function goPage(nextPage: number): void {
  const clamped = Math.min(Math.max(1, nextPage), paged.value.totalPages)
  currentPage.value = clamped
}

function selectType(nextType: QuestionTypeFilter): void {
  if (nextType === props.selectedType) return
  emit('update:selectedType', nextType)
}

function scrollToQuestion(questionId: number): void {
  const container = gridRef.value
  if (!container) return
  const target = container.querySelector<HTMLElement>(`[data-qid="${questionId}"]`)
  if (target && typeof target.scrollIntoView === 'function') {
    target.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }
}

function locateCurrent(): void {
  if (props.currentId === null || currentQuestionPage.value === null) return
  currentPage.value = currentQuestionPage.value
  autoLocatedId.value = props.currentId
  void nextTick(() => {
    if (props.currentId !== null) scrollToQuestion(props.currentId)
  })
}
</script>

<template>
  <div class="card-area" :class="{ 'card-area--calm': calm }">
    <!-- 题型筛选/切换栏：全部、单选、判断、多选、填空（含简答时自动补充） -->
    <div
      v-if="showTypeFilter && typeTabs && typeTabs.length"
      class="type-bar"
      role="tablist"
      aria-label="按题型筛选答题卡"
    >
      <button
        v-for="tab in typeTabs"
        :key="tab.value === null ? 'all' : tab.value"
        type="button"
        role="tab"
        :aria-selected="selectedType === tab.value"
        class="type-chip"
        :class="{
          'type-chip--on': selectedType === tab.value,
          'type-chip--empty': tab.count === 0 && selectedType !== tab.value,
        }"
        @click="selectType(tab.value)"
      >
        <span>{{ tab.label }}</span>
        <span class="type-chip-count">{{ tab.count }}</span>
      </button>
    </div>

    <!-- 状态比例进度条 + 精简图例（提升信息密度，减少空白感） -->
    <div v-if="cells.length > 0" class="stat-box">
      <div class="stat-bar" aria-hidden="true">
        <div
          v-if="statusSummary.correct > 0"
          class="stat-seg stat-seg--correct"
          :style="{ width: `${statusSummary.correctPct}%` }"
        />
        <div
          v-if="statusSummary.wrong > 0"
          class="stat-seg stat-seg--wrong"
          :style="{ width: `${statusSummary.wrongPct}%` }"
        />
        <div
          v-if="statusSummary.pending > 0"
          class="stat-seg stat-seg--pending"
          :style="{ width: `${statusSummary.pendingPct}%` }"
        />
      </div>
      <p class="legend">
        <span class="legend-item">
          <i class="dot dot--correct" />对 <b>{{ statusSummary.correct }}</b>
        </span>
        <span class="legend-item">
          <i class="dot dot--wrong" />错 <b>{{ statusSummary.wrong }}</b>
        </span>
        <span v-if="statusSummary.pending > 0" class="legend-item">
          <i class="dot dot--pending" />待评 <b>{{ statusSummary.pending }}</b>
        </span>
        <span class="legend-item">
          <i class="dot dot--idle" />未答 <b>{{ statusSummary.idle }}</b>
        </span>
      </p>
    </div>

    <!-- 分页摘要与「定位当前」 -->
    <div v-if="cells.length > 0" class="page-meta">
      <span class="page-range">
        第 {{ paged.page }}/{{ paged.totalPages }} 页 · 第 {{ paged.startIndex }}–{{ paged.endIndex }} 项
      </span>
      <button
        v-if="currentQuestionPage !== null && currentQuestionPage !== paged.page"
        type="button"
        class="locate-btn"
        @click="locateCurrent"
      >
        定位当前 (第 {{ currentQuestionPage }} 页)
      </button>
    </div>

    <!-- 空态：当前筛选题型暂无题目 -->
    <div v-if="cells.length === 0 && !loadingMore" class="card-empty">
      <p class="card-empty-text">
        {{ selectedType !== null ? `当前暂无「${selectedTypeName}」` : '暂无可展示题号' }}
      </p>
      <button
        v-if="selectedType !== null"
        type="button"
        class="card-reset-btn"
        @click="selectType(null)"
      >
        查看全部题型
      </button>
    </div>

    <!-- 每页最多 20 题格阵（5 列 × 4 行） -->
    <div v-else-if="paged.items.length > 0" ref="gridRef" class="grid">
      <button
        v-for="c in paged.items"
        :key="c.questionId"
        :data-qid="c.questionId"
        class="cell"
        :class="[
          `cell--${c.state}`,
          { 'cell--now': c.questionId === currentId, 'cell--wide': c.index >= 1000 },
        ]"
        type="button"
        :title="`第 ${c.index} 题 · ${questionTypeLabel(c.type)} · ${TITLE[c.state]}`"
        @click="emit('select', c.questionId)"
      >
        {{ c.index }}
      </button>
    </div>

    <!-- 每页 20 题分页条 -->
    <nav
      v-if="paged.totalPages > 1"
      class="pager"
      :aria-label="`答题卡分页（每页 ${pageSize} 题）`"
    >
      <button
        type="button"
        class="pager-nav"
        :disabled="!paged.hasPrev"
        aria-label="上一页"
        @click="goPage(paged.page - 1)"
      >
        ‹
      </button>

      <div class="pager-tokens">
        <template v-for="(token, idx) in pageTokens" :key="`${token}-${idx}`">
          <span v-if="token === 'ellipsis'" class="pager-ellipsis" aria-hidden="true">…</span>
          <button
            v-else
            type="button"
            class="pager-num"
            :class="{
              'pager-num--on': token === paged.page,
              'pager-num--has-now': token === currentQuestionPage && token !== paged.page,
            }"
            :aria-current="token === paged.page ? 'page' : undefined"
            :title="`第 ${token} 页（每页 ${pageSize} 题）`"
            @click="goPage(token)"
          >
            {{ token }}
          </button>
        </template>
      </div>

      <button
        type="button"
        class="pager-nav"
        :disabled="!paged.hasNext"
        aria-label="下一页"
        @click="goPage(paged.page + 1)"
      >
        ›
      </button>
    </nav>

    <p v-if="loadingMore" class="load-more-tip">
      <EzLoading size="xs" inline surface="ghost" :label="`正在加载其余题号（${loadedCountForTip} / ${totalCountForTip}）…`" />
    </p>
  </div>
</template>

<style scoped>
.card-area {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: clamp(11px, 1.6vh, 15px);
}

.type-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.type-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-secondary);
  font: inherit;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
  transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease, opacity 140ms ease;
}

.type-chip:hover {
  border-color: var(--p-border-strong);
  color: var(--text-primary);
}

.type-chip--on {
  border-color: color-mix(in srgb, var(--p-accent) 52%, transparent);
  background: var(--p-accent-soft);
  color: var(--p-accent);
}

.type-chip--empty {
  opacity: 0.54;
}

.type-chip-count {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  opacity: 0.85;
}

.stat-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
}

.stat-bar {
  height: 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--p-border-strong) 45%, transparent);
  display: flex;
  overflow: hidden;
  gap: 1px;
}

.stat-seg {
  height: 100%;
  transition: width 240ms ease;
}

.stat-seg--correct { background: var(--p-correct); }
.stat-seg--wrong { background: var(--p-wrong); }
.stat-seg--pending { background: var(--p-pending); }

.legend {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  font-size: 11.5px;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}

.legend b {
  font-weight: 700;
  color: var(--text-primary);
}

.legend-item { display: inline-flex; align-items: center; gap: 4px; }
.dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
.dot--idle { background: var(--p-idle); border: 1.5px solid var(--p-border-strong); }
.dot--correct { background: var(--p-correct); }
.dot--wrong { background: var(--p-wrong); }
.dot--pending { background: var(--p-pending); }

.page-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.page-range {
  line-height: 1.3;
}

.locate-btn {
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--p-accent) 44%, transparent);
  background: var(--p-accent-soft);
  color: var(--p-accent);
  font: inherit;
  font-size: 11px;
  font-weight: 650;
  cursor: pointer;
  transition: opacity 140ms ease, border-color 140ms ease;
}

.locate-btn:hover {
  border-color: var(--p-accent);
}

.card-empty {
  padding: 22px 12px;
  border-radius: 12px;
  border: 1px dashed var(--p-border-strong);
  background: var(--p-surface-2);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  text-align: center;
}

.card-empty-text {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted);
}

.card-reset-btn {
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--p-accent) 45%, transparent);
  background: var(--p-accent-soft);
  color: var(--p-accent);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 9px;
}

.cell {
  height: clamp(36px, 5.2vh, 44px); padding: 0 2px; border-radius: 11px; font: inherit; font-size: 13.5px; font-weight: 700; cursor: pointer;
  border: 1.5px solid var(--p-border); background: var(--p-surface-2); color: var(--text-primary);
  font-variant-numeric: tabular-nums;
  transition: transform 140ms ease, border-color 140ms ease, background-color 140ms ease;
}
.cell--wide { font-size: 11px; }
.cell:hover { transform: translateY(-1px); border-color: var(--p-border-strong); background: var(--p-surface-hover); }
/* 态色之上的前景只取全局的 primary-contrast（主色上的文字色），不新增十六进制值 */
.cell--correct { background: var(--p-correct); border-color: var(--p-correct); color: var(--primary-contrast); }
.cell--wrong { background: var(--p-wrong); border-color: var(--p-wrong); color: var(--primary-contrast); }
.cell--pending { background: var(--p-pending); border-color: var(--p-pending); color: var(--text-primary); }
.cell--now { outline: 2px solid var(--p-accent); outline-offset: 2px; border-color: var(--p-accent); }

.pager {
  margin-top: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: nowrap;
  gap: 5px;
  padding-top: 12px;
  border-top: 1px solid var(--p-border);
}

.pager-tokens {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: nowrap;
  overflow: hidden;
  gap: 5px;
  flex: 1 1 auto;
  min-width: 0;
}

.pager-nav,
.pager-num {
  flex: 0 0 auto;
  min-width: 28px;
  height: 28px;
  padding: 0 6px;
  border-radius: 8px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-secondary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  position: relative;
  white-space: nowrap;
  transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease;
}

.pager-nav:hover:not(:disabled),
.pager-num:hover {
  border-color: var(--p-border-strong);
  color: var(--text-primary);
}

.pager-nav:disabled {
  opacity: 0.4;
  cursor: default;
}

.pager-num--on {
  border-color: var(--p-accent);
  background: var(--p-accent-soft);
  color: var(--p-accent);
}

.pager-num--has-now::after {
  content: '';
  position: absolute;
  top: 3px;
  right: 3px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--p-accent);
}

.pager-ellipsis {
  flex: 0 0 auto;
  padding: 0 1px;
  font-size: 11.5px;
  color: var(--text-muted);
  user-select: none;
}

.load-more-tip {
  margin: 0;
  text-align: center;
  font-size: 11.5px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

/* ============ 沉静黑白极简答题卡：纯黑白几何纹理区分四态 ============ */
.card-area--calm .stat-box {
  background: transparent;
  border-radius: 10px;
}

.card-area--calm .stat-seg--correct {
  background: var(--p-accent);
}

.card-area--calm .stat-seg--wrong {
  background: var(--text-muted);
}

.card-area--calm .stat-seg--pending {
  background: var(--p-border-strong);
}

.card-area--calm .dot--idle {
  background: transparent;
  border: 1px solid var(--p-border-strong);
}

.card-area--calm .dot--correct {
  background: var(--p-accent);
}

.card-area--calm .dot--wrong {
  background: transparent;
  border: 2px solid var(--text-primary);
}

.card-area--calm .dot--pending {
  background: var(--p-surface-2);
  border: 1.5px dashed var(--p-border-strong);
}

.card-area--calm .type-chip,
.card-area--calm .pager-nav,
.card-area--calm .pager-num,
.card-area--calm .locate-btn,
.card-area--calm .card-reset-btn {
  border-radius: 7px;
  background: transparent;
}

.card-area--calm .type-chip--on,
.card-area--calm .pager-num--on,
.card-area--calm .locate-btn,
.card-area--calm .card-reset-btn {
  border-color: var(--text-primary);
  background: var(--p-accent-soft);
  color: var(--text-primary);
}

.card-area--calm .pager-num--has-now::after {
  background: var(--text-primary);
}

.card-area--calm .cell {
  border-radius: 8px;
  background: transparent;
  border: 1px solid var(--p-border);
  color: var(--text-secondary);
}

.card-area--calm .cell:hover {
  transform: none;
  border-color: var(--text-primary);
  background: var(--p-surface-hover);
  color: var(--text-primary);
}

.card-area--calm .cell--correct {
  background: var(--p-accent);
  border-color: var(--p-accent);
  color: var(--p-accent-contrast);
}

.card-area--calm .cell--wrong {
  background: repeating-linear-gradient(
    -45deg,
    transparent,
    transparent 4px,
    var(--p-border) 4px,
    var(--p-border) 6px
  );
  border: 1.5px dashed var(--text-primary);
  color: var(--text-primary);
}

.card-area--calm .cell--pending {
  background: var(--p-surface-2);
  border: 1.5px dotted var(--p-border-strong);
  color: var(--text-secondary);
}

.card-area--calm .cell--now {
  outline: 2px solid var(--text-primary);
  outline-offset: 2px;
  border-color: var(--text-primary);
  color: var(--text-primary);
}

.card-area--calm .cell--correct.cell--now {
  color: var(--p-accent-contrast);
}
</style>
