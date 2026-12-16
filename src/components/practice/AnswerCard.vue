<!-- src/components/practice/AnswerCard.vue -->
<script setup lang="ts">
import { computed, ref } from 'vue'
import type { DrillCardCell } from '../../composables/useDrill'
import type { CardState } from '../../api/practice/answer'

const props = defineProps<{
  cells: DrillCardCell[]
  currentId: number | null
  total?: number
  loadingMore?: boolean
  calm?: boolean
}>()
const emit = defineEmits<{ select: [questionId: number] }>()

const TITLE: Record<CardState, string> = {
  idle: '未作答', correct: '答对', wrong: '答错', pending: '待自评',
}

const RANGE_STEP = 100
const gridRef = ref<HTMLElement | null>(null)

interface RangeAnchor {
  key: string
  label: string
  firstQuestionId: number
  containsCurrent: boolean
}

const rangeAnchors = computed<RangeAnchor[]>(() => {
  const list = props.cells
  if (list.length <= RANGE_STEP) return []
  const out: RangeAnchor[] = []
  for (let start = 0; start < list.length; start += RANGE_STEP) {
    const slice = list.slice(start, start + RANGE_STEP)
    const first = slice[0]
    const last = slice[slice.length - 1]
    if (!first || !last) continue
    out.push({
      key: `${first.questionId}-${last.questionId}`,
      label: `${first.index}-${last.index}`,
      firstQuestionId: first.questionId,
      containsCurrent: props.currentId !== null && slice.some(c => c.questionId === props.currentId),
    })
  }
  return out
})

const hasCurrentInCard = computed(() =>
  props.currentId !== null && props.cells.some(c => c.questionId === props.currentId),
)

function scrollToQuestion(questionId: number): void {
  const container = gridRef.value
  if (!container) return
  const target = container.querySelector<HTMLElement>(`[data-qid="${questionId}"]`)
  if (target && typeof target.scrollIntoView === 'function') {
    target.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }
}
</script>

<template>
  <div v-if="cells.length" class="card-area" :class="{ 'card-area--calm': calm }">
    <p class="legend">
      <span v-for="(text, state) in TITLE" :key="state" class="legend-item">
        <i class="dot" :class="`dot--${state}`" />{{ text }}
      </span>
    </p>

    <div v-if="rangeAnchors.length" class="range-bar" aria-label="题号分段快速定位">
      <button
        v-for="r in rangeAnchors"
        :key="r.key"
        type="button"
        class="range-chip"
        :class="{ 'range-chip--now': r.containsCurrent }"
        @click="scrollToQuestion(r.firstQuestionId)"
      >
        {{ r.label }}
      </button>
      <button
        v-if="hasCurrentInCard && currentId !== null"
        type="button"
        class="range-chip range-chip--locate"
        @click="scrollToQuestion(currentId)"
      >
        定位当前
      </button>
    </div>

    <div ref="gridRef" class="grid">
      <button
        v-for="c in cells"
        :key="c.questionId"
        :data-qid="c.questionId"
        class="cell"
        :class="[
          `cell--${c.state}`,
          { 'cell--now': c.questionId === currentId, 'cell--wide': c.index >= 1000 },
        ]"
        type="button"
        :title="`第 ${c.index} 题 · ${TITLE[c.state]}`"
        @click="emit('select', c.questionId)"
      >{{ c.index }}</button>
    </div>

    <p v-if="loadingMore" class="load-more-tip">
      正在加载其余题号（{{ cells.length }} / {{ Math.max(total ?? cells.length, cells.length) }}）…
    </p>
  </div>
</template>

<style scoped>
.card-area { display: flex; flex-direction: column; gap: 12px; }
.legend { display: flex; flex-wrap: wrap; gap: 10px 14px; margin: 0; font-size: 12px; color: var(--text-muted); }
.legend-item { display: inline-flex; align-items: center; gap: 5px; }
.dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.dot--idle { background: var(--p-idle); border: 1px solid var(--p-border-strong); }
.dot--correct { background: var(--p-correct); }
.dot--wrong { background: var(--p-wrong); }
.dot--pending { background: var(--p-pending); }
.range-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.range-chip {
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-muted);
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease;
}
.range-chip:hover {
  border-color: var(--p-border-strong);
  color: var(--text-primary);
}
.range-chip--now {
  border-color: color-mix(in srgb, var(--p-accent) 48%, transparent);
  background: var(--p-accent-soft);
  color: var(--p-accent);
}
.range-chip--locate {
  color: var(--text-secondary);
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(38px, 1fr));
  gap: 7px;
}
.cell {
  height: 36px; padding: 0 2px; border-radius: 10px; font: inherit; font-size: 12.5px; font-weight: 650; cursor: pointer;
  border: 1px solid var(--p-border); background: var(--p-surface-2); color: var(--text-primary);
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
.load-more-tip {
  margin: 0;
  text-align: center;
  font-size: 11.5px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

/* ============ 沉静黑白极简答题卡：纯黑白几何纹理区分四态 ============ */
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

.card-area--calm .range-chip {
  border-radius: 7px;
  background: transparent;
}

.card-area--calm .range-chip--now {
  border-color: var(--text-primary);
  background: var(--p-accent-soft);
  color: var(--text-primary);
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
