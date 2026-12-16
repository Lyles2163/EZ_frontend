<script setup lang="ts">
import { computed, ref } from 'vue'
import JellyRadio, { type JellyRadioItem } from '../JellyRadio.vue'
import BorderGlow from '../vuebits/BorderGlow.vue'
import type { UserActivity } from '../../api/user'
import { useMinimalMode } from '../../composables/useMinimalMode'
import type { Theme } from '../../composables/useTheme'
import {
  buildHeatmapGrid,
  formatStudyDuration,
  formatWeekdayZh,
  type HeatmapCell,
  type HeatmapMetric,
} from './heatmapUtils'

const props = defineProps<{
  activity: UserActivity
  selectedYear: number | null
  loading: boolean
  theme: Theme
}>()

const emit = defineEmits<{
  (e: 'select-year', year: number | null): void
}>()

const metric = ref<HeatmapMetric>('count')
const { isMinimalActive } = useMinimalMode()
const hoveredCell = ref<HeatmapCell | null>(null)
const tooltipStyle = ref<{ left: string; top: string }>({ left: '0px', top: '0px' })
const boardRef = ref<HTMLElement | null>(null)

const metricItems: JellyRadioItem[] = [
  { value: 'count', label: '刷题数量' },
  { value: 'duration', label: '学习时长' },
]

const grid = computed(() =>
  buildHeatmapGrid(
    props.activity.rangeStart,
    props.activity.rangeEnd,
    props.activity.daily,
    metric.value,
  ),
)

const rangeLabel = computed(() =>
  props.selectedYear === null ? '近一年' : `${props.selectedYear} 年`,
)

const headlineMetric = computed(() => {
  const s = props.activity.summary
  if (metric.value === 'count') {
    return `${s.rangeAnswered.toLocaleString()} 次刷题贡献`
  }
  return `累计学习 ${formatStudyDuration(s.rangeDurationSeconds)}`
})

const secondaryMetric = computed(() => {
  const s = props.activity.summary
  if (metric.value === 'count') {
    return `学习时长 ${formatStudyDuration(s.rangeDurationSeconds)}`
  }
  return `共完成 ${s.rangeAnswered.toLocaleString()} 次刷题`
})

const yearOptions = computed<Array<{ value: number | null; label: string }>>(() => {
  const list: Array<{ value: number | null; label: string }> = [
    { value: null, label: '近一年' },
  ]
  for (const y of props.activity.availableYears) {
    list.push({ value: y, label: String(y) })
  }
  return list
})

const glowConfig = computed(() => {
  if (metric.value === 'duration') {
    return props.theme === 'dark'
      ? {
          bg: '#0c101b',
          glowColor: '262 85 74',
          colors: ['#a78bfa', '#38bdf8', '#c084fc'],
        }
      : {
          bg: '#ffffff',
          glowColor: '262 72 56',
          colors: ['#7c3aed', '#0284c7', '#9333ea'],
        }
  }
  return props.theme === 'dark'
    ? {
        bg: '#0c101b',
        glowColor: '152 78 58',
        colors: ['#34d399', '#38bdf8', '#22c55e'],
      }
    : {
        bg: '#ffffff',
        glowColor: '152 68 42',
        colors: ['#10b981', '#0ea5e9', '#16a34a'],
      }
})

const radioColors = computed(() => {
  if (props.theme === 'dark') {
    return {
      chip: 'rgba(255, 255, 255, 0.05)',
      active: metric.value === 'count' ? '#22c55e' : '#8b5cf6',
      text: '#a1a1aa',
      activeText: '#09090b',
    }
  }
  return {
    chip: 'rgba(24, 24, 27, 0.06)',
    active: metric.value === 'count' ? '#16a34a' : '#7c3aed',
    text: '#52525b',
    activeText: '#ffffff',
  }
})

function onMetricChange(value: string) {
  metric.value = value === 'duration' ? 'duration' : 'count'
}

function onCellEnter(cell: HeatmapCell, event: MouseEvent) {
  if (!cell.inRange) {
    hoveredCell.value = null
    return
  }
  hoveredCell.value = cell
  const board = boardRef.value
  const target = event.currentTarget as HTMLElement | null
  if (!board || !target) return
  const bRect = board.getBoundingClientRect()
  const tRect = target.getBoundingClientRect()
  const rawLeft = tRect.left - bRect.left + tRect.width / 2
  const clampedLeft = Math.max(124, Math.min(bRect.width - 124, rawLeft))
  const top = Math.max(8, tRect.top - bRect.top - 10)
  tooltipStyle.value = {
    left: `${clampedLeft}px`,
    top: `${top}px`,
  }
}

function onBoardLeave() {
  hoveredCell.value = null
}

function cellAccuracy(cell: HeatmapCell): string {
  if (cell.count <= 0) return '—'
  return `${Math.round((cell.correctCount / cell.count) * 100)}%`
}
</script>

<template>
  <BorderGlow
    :background-color="glowConfig.bg"
    :glow-color="glowConfig.glowColor"
    :colors="glowConfig.colors"
    :border-radius="22"
    :glow-radius="36"
    :glow-intensity="theme === 'dark' ? 0.92 : 0.65"
    :fill-opacity="theme === 'dark' ? 0.34 : 0.22"
    class-name="heatmap-shell"
  >
    <section
      class="heatmap-card"
      :class="[`is-${theme}`, `metric-${metric}`, { 'is-loading': loading, 'is-minimal': isMinimalActive }]"
      aria-label="学习贡献日历热力图"
    >
      <!-- 顶部摘要与维度切换（对齐 GitHub 贡献图标题结构） -->
      <header class="heatmap-header">
        <div class="headline-group">
          <div v-if="!isMinimalActive" class="eyebrow">ACTIVITY HEATMAP · {{ rangeLabel }}</div>
          <div class="headline-row">
            <h2 class="headline-main">{{ headlineMetric }}</h2>
            <span class="headline-sep" aria-hidden="true">·</span>
            <span class="headline-sub">{{ secondaryMetric }}</span>
          </div>
        </div>

        <div class="header-controls">
          <div v-if="isMinimalActive" class="hm-min-seg" role="tablist" aria-label="切换热力图统计维度">
            <button
              type="button"
              role="tab"
              class="hm-min-tab"
              :class="{ 'is-active': metric === 'count' }"
              :aria-selected="metric === 'count'"
              @click="metric = 'count'"
            >
              刷题数量
            </button>
            <button
              type="button"
              role="tab"
              class="hm-min-tab"
              :class="{ 'is-active': metric === 'duration' }"
              :aria-selected="metric === 'duration'"
              @click="metric = 'duration'"
            >
              学习时长
            </button>
          </div>
          <JellyRadio
            v-else
            :items="metricItems"
            :value="metric"
            aria-label="切换热力图统计维度"
            size="sm"
            :gap="6"
            :radius="999"
            :chip-color="radioColors.chip"
            :active-color="radioColors.active"
            :text-color="radioColors.text"
            :active-text-color="radioColors.activeText"
            :swell="0.08"
            :barge="3"
            :jelly="0.85"
            @change="onMetricChange"
          />
        </div>
      </header>

      <!-- 主体：左侧 52/53 周矩阵 + 右侧 GitHub 风格年份切换栏 -->
      <div class="heatmap-layout">
        <div ref="boardRef" class="heatmap-board" @mouseleave="onBoardLeave">
          <div class="heatmap-scroll">
            <div class="matrix-frame" :style="{ '--week-count': grid.weeks.length }">
              <!-- 月份刻度行 -->
              <div class="months-row" aria-hidden="true">
                <span class="axis-corner" />
                <div class="months-track">
                  <span
                    v-for="m in grid.months"
                    :key="`${m.label}-${m.colIndex}`"
                    class="month-label"
                    :style="{ '--col': m.colIndex }"
                  >
                    {{ m.label }}
                  </span>
                </div>
              </div>

              <!-- 星期轴 + 7×N 贡献方格 -->
              <div class="matrix-body">
                <div class="weekday-axis" aria-hidden="true">
                  <span class="weekday-slot" />
                  <span class="weekday-slot">Mon</span>
                  <span class="weekday-slot" />
                  <span class="weekday-slot">Wed</span>
                  <span class="weekday-slot" />
                  <span class="weekday-slot">Fri</span>
                  <span class="weekday-slot" />
                </div>

                <div class="weeks-grid" role="grid" aria-label="每日刷题与学习时长热力矩阵">
                  <div
                    v-for="(week, wIdx) in grid.weeks"
                    :key="wIdx"
                    class="week-col"
                    role="row"
                  >
                    <button
                      v-for="cell in week"
                      :key="cell.date"
                      type="button"
                      role="gridcell"
                      class="day-cell"
                      :class="[
                        `level-${cell.level}`,
                        {
                          'is-outside': !cell.inRange,
                          'is-future': cell.inRange && cell.isFuture,
                          'is-active': hoveredCell?.date === cell.date,
                        },
                      ]"
                      :disabled="!cell.inRange"
                      :aria-label="
                        cell.inRange
                          ? `${cell.date}：刷题 ${cell.count} 次，学习 ${formatStudyDuration(cell.durationSeconds)}`
                          : undefined
                      "
                      @mouseenter="onCellEnter(cell, $event)"
                      @focus="hoveredCell = cell.inRange ? cell : null"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 悬浮精准数据卡 -->
          <Transition name="tip-fade">
            <div
              v-if="hoveredCell"
              class="heatmap-tooltip"
              :style="tooltipStyle"
              role="status"
            >
              <div class="tip-date">
                {{ hoveredCell.date }}
                <span class="tip-week">{{ formatWeekdayZh(hoveredCell.date) }}</span>
              </div>
              <div v-if="hoveredCell.count > 0" class="tip-metrics">
                <span>刷题 <strong>{{ hoveredCell.count }}</strong> 次</span>
                <span class="tip-dot">·</span>
                <span>时长 <strong>{{ formatStudyDuration(hoveredCell.durationSeconds) }}</strong></span>
              </div>
              <div v-if="hoveredCell.count > 0" class="tip-detail">
                题库 {{ hoveredCell.questionCount }} · OJ {{ hoveredCell.ojCount }} · 正确率 {{ cellAccuracy(hoveredCell) }}
              </div>
              <div v-else class="tip-empty">
                当日暂无刷题记录
              </div>
            </div>
          </Transition>

          <!-- 底部统计注脚与 Less...More 色阶图例 -->
          <footer class="heatmap-footer">
            <div class="footer-stats">
              <span>活跃 <strong>{{ activity.summary.activeDays }}</strong> 天</span>
              <span class="sep">/</span>
              <span>当前连续 <strong>{{ activity.summary.currentStreak }}</strong> 天</span>
              <span class="sep">/</span>
              <span>最长连续 <strong>{{ activity.summary.longestStreak }}</strong> 天</span>
            </div>

            <div class="legend" aria-label="热力色阶图例">
              <span class="legend-text">Less</span>
              <span class="legend-cell level-0" />
              <span class="legend-cell level-1" />
              <span class="legend-cell level-2" />
              <span class="legend-cell level-3" />
              <span class="legend-cell level-4" />
              <span class="legend-text">More</span>
            </div>
          </footer>
        </div>

        <!-- 右侧年份选择器（还原 GitHub 右侧纵向年份胶囊） -->
        <aside class="year-rail" aria-label="切换年份">
          <button
            v-for="opt in yearOptions"
            :key="opt.label"
            type="button"
            class="year-pill"
            :class="{ 'is-active': selectedYear === opt.value }"
            @click="emit('select-year', opt.value)"
          >
            {{ opt.label }}
          </button>
        </aside>
      </div>
    </section>
  </BorderGlow>
</template>

<style scoped>
.heatmap-shell {
  width: 100%;
  display: block;
}

.heatmap-card {
  --hm-ink: #f4f4f5;
  --hm-muted: #9ca3af;
  --hm-faint: #6b7280;
  --hm-panel: rgba(7, 10, 18, 0.82);
  --hm-border: rgba(255, 255, 255, 0.08);
  --hm-accent: #22c55e;
  --hm-accent-fg: #052e16;
  --hm-l0: rgba(255, 255, 255, 0.07);
  --hm-l1: #0e4429;
  --hm-l2: #006d32;
  --hm-l3: #26a641;
  --hm-l4: #39d353;
  --cell-size: 12px;
  --cell-gap: 3.5px;

  padding: 24px 26px 22px;
  color: var(--hm-ink);
  transition: opacity 200ms ease, color 280ms ease;
}

.heatmap-card.is-loading {
  opacity: 0.65;
}

.heatmap-card.metric-duration {
  --hm-accent: #8b5cf6;
  --hm-accent-fg: #ffffff;
  --hm-l1: #2a1d54;
  --hm-l2: #4c2d9e;
  --hm-l3: #7c3aed;
  --hm-l4: #c084fc;
}

.heatmap-card.is-light {
  --hm-ink: #18181b;
  --hm-muted: #52525b;
  --hm-faint: #71717a;
  --hm-panel: #fafafb;
  --hm-border: rgba(24, 24, 27, 0.09);
  --hm-accent: #16a34a;
  --hm-accent-fg: #ffffff;
  --hm-l0: #ebedf0;
  --hm-l1: #9be9a8;
  --hm-l2: #40c463;
  --hm-l3: #30a14e;
  --hm-l4: #216e39;
}

.heatmap-card.is-light.metric-duration {
  --hm-accent: #7c3aed;
  --hm-accent-fg: #ffffff;
  --hm-l0: #eceef5;
  --hm-l1: #ddd6fe;
  --hm-l2: #a78bfa;
  --hm-l3: #7c3aed;
  --hm-l4: #5b21b6;
}

.heatmap-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 18px;
}

.eyebrow {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--hm-accent);
  margin-bottom: 6px;
}

.headline-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 10px;
}

.headline-main {
  margin: 0;
  font-size: clamp(18px, 2.2vw, 22px);
  font-weight: 700;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}

.headline-sep {
  color: var(--hm-faint);
}

.headline-sub {
  font-size: 13.5px;
  color: var(--hm-muted);
  font-variant-numeric: tabular-nums;
}

.heatmap-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 92px;
  gap: 18px;
  align-items: start;
}

.heatmap-board {
  position: relative;
  border-radius: 16px;
  border: 1px solid var(--hm-border);
  background: var(--hm-panel);
  padding: 16px 18px 14px;
  transition: background-color 280ms ease, border-color 280ms ease;
}

.heatmap-scroll {
  overflow-x: auto;
  overflow-y: hidden;
  padding-bottom: 4px;
  scrollbar-width: thin;
}

.matrix-frame {
  display: inline-flex;
  flex-direction: column;
  min-width: max-content;
}

.months-row {
  display: flex;
  align-items: center;
  margin-bottom: 6px;
}

.axis-corner {
  width: 34px;
  flex-shrink: 0;
}

.months-track {
  position: relative;
  width: calc(var(--week-count) * var(--cell-size) + (var(--week-count) - 1) * var(--cell-gap));
  height: 16px;
}

.month-label {
  position: absolute;
  top: 0;
  left: calc(var(--col) * (var(--cell-size) + var(--cell-gap)));
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
  color: var(--hm-muted);
  white-space: nowrap;
  user-select: none;
}

.matrix-body {
  display: flex;
  align-items: stretch;
}

.weekday-axis {
  width: 34px;
  flex-shrink: 0;
  display: grid;
  grid-template-rows: repeat(7, var(--cell-size));
  row-gap: var(--cell-gap);
  padding-right: 6px;
  box-sizing: border-box;
}

.weekday-slot {
  font-size: 10.5px;
  line-height: var(--cell-size);
  color: var(--hm-faint);
  user-select: none;
}

.weeks-grid {
  display: grid;
  grid-template-columns: repeat(var(--week-count), var(--cell-size));
  column-gap: var(--cell-gap);
}

.week-col {
  display: grid;
  grid-template-rows: repeat(7, var(--cell-size));
  row-gap: var(--cell-gap);
}

.day-cell {
  width: var(--cell-size);
  height: var(--cell-size);
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.04);
  border-radius: 3px;
  background: var(--hm-l0);
  cursor: pointer;
  outline: none;
  transition:
    background-color 220ms ease,
    transform 140ms cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 140ms ease;
}

.heatmap-card.is-light .day-cell {
  border-color: rgba(24, 24, 27, 0.05);
}

.day-cell.level-1 { background: var(--hm-l1); }
.day-cell.level-2 { background: var(--hm-l2); }
.day-cell.level-3 { background: var(--hm-l3); }
.day-cell.level-4 { background: var(--hm-l4); }

.day-cell.is-outside {
  visibility: hidden;
  pointer-events: none;
}

.day-cell.is-future {
  opacity: 0.38;
}

.day-cell:not(.is-outside):hover,
.day-cell.is-active {
  transform: scale(1.26);
  box-shadow: 0 0 0 1.5px var(--hm-ink);
  z-index: 2;
}

.heatmap-tooltip {
  position: absolute;
  transform: translate(-50%, -100%);
  pointer-events: none;
  z-index: 20;
  min-width: 210px;
  padding: 10px 12px;
  border-radius: 12px;
  background: #141522;
  color: #f4f4f5;
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.48);
  font-size: 12px;
  line-height: 1.5;
}

.heatmap-card.is-light .heatmap-tooltip {
  background: #18181b;
  color: #fafafa;
}

.tip-date {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  margin-bottom: 2px;
}

.tip-week {
  font-weight: 500;
  color: #a1a1aa;
  margin-left: 6px;
}

.tip-metrics {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #e4e4e7;
}

.tip-metrics strong {
  color: var(--hm-l4);
  font-weight: 700;
}

.tip-detail {
  margin-top: 2px;
  font-size: 11px;
  color: #a1a1aa;
}

.tip-empty {
  color: #a1a1aa;
}

.tip-fade-enter-active,
.tip-fade-leave-active {
  transition: opacity 120ms ease;
}
.tip-fade-enter-from,
.tip-fade-leave-to {
  opacity: 0;
}

.heatmap-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--hm-border);
  font-size: 12px;
  color: var(--hm-muted);
}

.footer-stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.footer-stats strong {
  color: var(--hm-ink);
  font-variant-numeric: tabular-nums;
}

.footer-stats .sep {
  color: var(--hm-faint);
}

.legend {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.legend-text {
  font-size: 11px;
  color: var(--hm-faint);
  margin: 0 3px;
}

.legend-cell {
  width: 11px;
  height: 11px;
  border-radius: 2.5px;
  display: inline-block;
  background: var(--hm-l0);
}
.legend-cell.level-1 { background: var(--hm-l1); }
.legend-cell.level-2 { background: var(--hm-l2); }
.legend-cell.level-3 { background: var(--hm-l3); }
.legend-cell.level-4 { background: var(--hm-l4); }

.year-rail {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.year-pill {
  height: 36px;
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--hm-muted);
  font-size: 13px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition:
    background-color 180ms ease,
    color 180ms ease,
    border-color 180ms ease,
    transform 160ms ease;
}

.year-pill:hover {
  color: var(--hm-ink);
  background: rgba(255, 255, 255, 0.05);
}

.heatmap-card.is-light .year-pill:hover {
  background: rgba(24, 24, 27, 0.05);
}

.year-pill.is-active {
  background: var(--hm-accent);
  color: var(--hm-accent-fg);
  box-shadow: 0 6px 18px -6px var(--hm-accent);
}

@media (max-width: 900px) {
  .heatmap-card {
    padding: 18px 16px;
  }
  .heatmap-layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  .year-rail {
    flex-direction: row;
    flex-wrap: wrap;
  }
  .year-pill {
    height: 32px;
    padding: 0 12px;
    text-align: center;
  }
}

/* 极简模式：纯净黑白灰热力图，无深蓝底与霓虹发光 */
.heatmap-card.is-minimal {
  --hm-ink: var(--text-primary);
  --hm-muted: var(--text-secondary);
  --hm-faint: var(--text-muted);
  --hm-panel: var(--min-surface);
  --hm-border: var(--min-border);
  --hm-accent: var(--min-accent);
  --hm-accent-fg: var(--min-accent-contrast);
  --hm-l0: rgba(255, 255, 255, 0.06);
  --hm-l1: #32353d;
  --hm-l2: #525763;
  --hm-l3: #9ca3af;
  --hm-l4: #f3f4f6;
  padding: 20px 22px;
}

.heatmap-card.is-minimal.is-light {
  --hm-l0: #eceef1;
  --hm-l1: #cfd4dc;
  --hm-l2: #9ca3af;
  --hm-l3: #4b5563;
  --hm-l4: #18181b;
}

.heatmap-card.is-minimal .heatmap-board {
  border-radius: 10px;
}

.heatmap-card.is-minimal .year-pill {
  height: 32px;
  border-radius: 8px;
  font-weight: 500;
}

.heatmap-card.is-minimal .year-pill.is-active {
  background: var(--min-accent);
  color: var(--min-accent-contrast);
  font-weight: 600;
  box-shadow: none;
}

.hm-min-seg {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 8px;
  border: 1px solid var(--min-border);
  background: var(--min-surface);
}

.hm-min-tab {
  appearance: none;
  height: 28px;
  padding: 0 11px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}

.hm-min-tab.is-active {
  background: var(--min-accent);
  color: var(--min-accent-contrast);
  font-weight: 600;
}
</style>
