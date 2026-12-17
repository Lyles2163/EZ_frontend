<!-- src/components/user/FocusDistributionCard.vue -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  computePieChartLayout,
  createFocusSession,
  deleteFocusSession,
  fetchFocusDistribution,
  focusSliceColor,
  formatFocusDurationZh,
  formatTotalFocusDurationZh,
  shiftAnchorDate,
  sourceTypeLabel,
  todayIsoDate,
  type FocusDistributionVO,
  type FocusRangeType,
} from '../../api/focusStats'
import { HttpError } from '../../api/request'
import { useMinimalMode } from '../../composables/useMinimalMode'
import BorderGlow from '../vuebits/BorderGlow.vue'

const props = defineProps<{
  theme: 'light' | 'dark'
}>()

const emit = defineEmits<{
  updated: []
}>()

const { isMinimalActive } = useMinimalMode()

const rangeType = ref<FocusRangeType>('day')
const anchorDate = ref<string>(todayIsoDate())
const customStart = ref<string>(shiftAnchorDate('day', todayIsoDate(), -1))
const customEnd = ref<string>(todayIsoDate())

const data = ref<FocusDistributionVO | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)
const serviceHint = ref<string | null>(null)
const shareFeedback = ref<string | null>(null)
const hoveredIdx = ref<number | null>(null)

// 专注记录与快速打卡弹窗
const recordsOpen = ref(false)
const logTopic = ref('')
const logMinutes = ref(45)
const logSubmitting = ref(false)
const logError = ref<string | null>(null)

// 实时番茄/专注计时器
const timerRunning = ref(false)
const timerSeconds = ref(0)
let timerHandle: ReturnType<typeof setInterval> | null = null

const PRESET_TOPICS = [
  '背政治',
  '看高数网课',
  '英语练习题',
  '学数据结构',
  '复习单词',
  '整理错题',
  '算法刷题',
]

const SVG_W = 580
const SVG_H = 310
const CX = 290
const CY = 155
const RADIUS = 104

const cardGlow = computed(() =>
  props.theme === 'dark'
    ? { bg: '#0c111d', glowColor: '196 84 62', colors: ['#38bdf8', '#7ec9c3', '#f87b92'] }
    : { bg: '#ffffff', glowColor: '196 76 52', colors: ['#0ea5e9', '#14b8a6', '#f43f5e'] },
)

const pieSlices = computed(() =>
  computePieChartLayout(data.value?.slices ?? [], CX, CY, RADIUS),
)

const activeSlice = computed(() => {
  if (hoveredIdx.value == null) return null
  return pieSlices.value[hoveredIdx.value] ?? null
})

const headerRangeLabel = computed(() => {
  if (data.value?.rangeLabel) return data.value.rangeLabel
  if (rangeType.value === 'custom') return `${customStart.value} ~ ${customEnd.value}`
  return anchorDate.value
})

const timerDisplay = computed(() => {
  const m = Math.floor(timerSeconds.value / 60)
  const s = timerSeconds.value % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
})

async function loadDistribution() {
  loading.value = true
  error.value = null
  serviceHint.value = null
  try {
    data.value = await fetchFocusDistribution({
      rangeType: rangeType.value,
      date: rangeType.value !== 'custom' ? anchorDate.value : undefined,
      startDate: rangeType.value === 'custom' ? customStart.value : undefined,
      endDate: rangeType.value === 'custom' ? customEnd.value : undefined,
    })
  } catch (err) {
    if (err instanceof HttpError && (err.status === 404 || err.status === 502 || err.status === 503)) {
      serviceHint.value = '专注时长分布接口需重启 PracticeModule 后生效。'
    } else {
      error.value = err instanceof Error ? err.message : '加载专注时长分布失败'
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadDistribution()
})

onBeforeUnmount(() => {
  if (timerHandle) clearInterval(timerHandle)
})

function selectRange(next: FocusRangeType) {
  if (rangeType.value === next) return
  rangeType.value = next
  hoveredIdx.value = null
  void loadDistribution()
}

function stepPeriod(delta: -1 | 1) {
  if (rangeType.value === 'custom') {
    customStart.value = shiftAnchorDate('day', customStart.value, delta)
    customEnd.value = shiftAnchorDate('day', customEnd.value, delta)
  } else {
    anchorDate.value = shiftAnchorDate(rangeType.value, anchorDate.value, delta)
  }
  hoveredIdx.value = null
  void loadDistribution()
}

function toggleTimer() {
  if (timerRunning.value) {
    timerRunning.value = false
    if (timerHandle) {
      clearInterval(timerHandle)
      timerHandle = null
    }
  } else {
    timerRunning.value = true
    timerHandle = setInterval(() => {
      timerSeconds.value += 1
    }, 1000)
  }
}

async function commitTimerToSession() {
  if (timerSeconds.value < 60) {
    logError.value = '实时计时满 1 分钟（60秒）即可记入统计'
    return
  }
  if (timerRunning.value) toggleTimer()
  const sec = timerSeconds.value
  timerSeconds.value = 0
  await submitSession(logTopic.value.trim() || '专注自习', sec)
}

async function handleManualLog() {
  logError.value = null
  const topic = logTopic.value.trim()
  if (!topic) {
    logError.value = '请填写或点选一个专注事项名称'
    return
  }
  const mins = Math.max(1, Math.min(480, Math.round(logMinutes.value || 0)))
  await submitSession(topic, mins * 60)
}

async function submitSession(topic: string, durationSeconds: number) {
  logSubmitting.value = true
  logError.value = null
  try {
    await createFocusSession({
      topic,
      durationSeconds,
      occurredDate: rangeType.value === 'day' ? anchorDate.value : todayIsoDate(),
    })
    logTopic.value = ''
    await loadDistribution()
    emit('updated')
  } catch (err) {
    logError.value = err instanceof Error ? err.message : '保存专注记录失败'
  } finally {
    logSubmitting.value = false
  }
}

async function handleDeleteRecord(sessionId: number | null) {
  if (sessionId == null) return
  try {
    await deleteFocusSession(sessionId)
    await loadDistribution()
    emit('updated')
  } catch (err) {
    logError.value = err instanceof Error ? err.message : '删除专注记录失败'
  }
}

function formatRecordTime(ts: number | null): string {
  if (!ts) return ''
  const d = new Date(ts)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mi = String(d.getMinutes()).padStart(2, '0')
  return `${mm}-${dd} ${hh}:${mi}`
}

/** 分享按钮：优先生成精美总结文案复制到剪贴板，便于直接发给学友或贴到圈子 */
async function handleShare() {
  const d = data.value
  if (!d || d.slices.length === 0) {
    showShareTip('当前周期暂无专注时长可分享')
    return
  }
  const lines = [
    `📊 EZ-Up 专注时长分布（${d.rangeLabel}）`,
    `${formatTotalFocusDurationZh(d.totalDurationSeconds)}`,
    ...d.slices
      .slice(0, 8)
      .map(s => `· ${s.topic}：${formatFocusDurationZh(s.durationSeconds)}（${s.percentage.toFixed(1)}%）`),
  ]
  const text = lines.join('\n')
  try {
    await navigator.clipboard.writeText(text)
    showShareTip('已复制专注报告，快去学友圈晒一晒！')
  } catch {
    showShareTip('已生成今日专注报告')
  }
}

function showShareTip(msg: string) {
  shareFeedback.value = msg
  setTimeout(() => {
    if (shareFeedback.value === msg) shareFeedback.value = null
  }, 2800)
}
</script>

<template>
  <BorderGlow
    :background-color="cardGlow.bg"
    :glow-color="cardGlow.glowColor"
    :colors="cardGlow.colors"
    :border-radius="22"
    :glow-radius="34"
    :glow-intensity="theme === 'dark' ? 0.8 : 0.55"
    :fill-opacity="theme === 'dark' ? 0.25 : 0.16"
    class-name="focus-shell"
  >
    <section class="focus-card" :class="[theme === 'dark' ? 'is-dark' : 'is-light', { 'is-minimal': isMinimalActive }]">
      <!-- 1. 顶部标题与日期步进栏（对齐参考图） -->
      <header class="focus-head">
        <div class="focus-head__left">
          <h2 class="focus-title">专注时长分布</h2>
          <span class="focus-date">{{ headerRangeLabel }}</span>
        </div>

        <div class="focus-head__right">
          <span v-if="shareFeedback" class="share-tip">{{ shareFeedback }}</span>
          <button type="button" class="focus-link-btn" @click="handleShare">分享</button>
          <button type="button" class="focus-arrow-btn" aria-label="上一周期" @click="stepPeriod(-1)">
            ‹
          </button>
          <button type="button" class="focus-arrow-btn" aria-label="下一周期" @click="stepPeriod(1)">
            ›
          </button>
        </div>
      </header>

      <!-- 2. 日 / 周 / 月 / 自定义 4 段切换条 -->
      <div class="range-bar-wrap">
        <div class="range-segment" role="tablist" aria-label="统计时间范围">
          <button
            v-for="tab in ([
              { key: 'day', label: '日' },
              { key: 'week', label: '周' },
              { key: 'month', label: '月' },
              { key: 'custom', label: '自定义' },
            ] as const)"
            :key="tab.key"
            type="button"
            class="range-tab"
            :class="{ active: rangeType === tab.key }"
            @click="selectRange(tab.key)"
          >
            {{ tab.label }}
          </button>
        </div>

        <div v-if="rangeType === 'custom'" class="custom-date-row">
          <input v-model="customStart" type="date" class="date-input" @change="loadDistribution" />
          <span class="date-sep">至</span>
          <input v-model="customEnd" type="date" class="date-input" @change="loadDistribution" />
        </div>
      </div>

      <!-- 提示或错误 -->
      <div v-if="serviceHint" class="focus-warn">⚠️ {{ serviceHint }}</div>
      <div v-else-if="error" class="focus-warn focus-warn--err">{{ error }}</div>

      <!-- 3. 饼图与折线引出标注主体 -->
      <div class="pie-stage">
        <div v-if="loading && !data" class="pie-empty">正在统计专注时长分布...</div>

        <div v-else-if="pieSlices.length === 0" class="pie-empty">
          <div class="empty-ring">
            <span>0 分钟</span>
          </div>
          <p class="empty-hint">
            {{ headerRangeLabel }} 还没有专注或刷题记录，点击下方按钮立即记录或去刷几道题吧！
          </p>
        </div>

        <div v-else class="pie-svg-box">
          <!-- 悬停浮标提示 -->
          <div v-if="activeSlice" class="pie-hover-pill">
            <span class="hover-dot" :style="{ background: activeSlice.color }" />
            <strong>{{ activeSlice.slice.topic }}</strong>
            <span>{{ activeSlice.durationText }}</span>
            <span class="hover-pct">{{ activeSlice.slice.percentage.toFixed(1) }}%</span>
            <span class="hover-src">{{ sourceTypeLabel(activeSlice.slice.sourceType) }}</span>
          </div>

          <svg
            class="pie-svg"
            :viewBox="`0 0 ${SVG_W} ${SVG_H}`"
            role="img"
            aria-label="专注时长分布饼图"
          >
            <!-- 扇区主体 -->
            <g class="pie-wedges">
              <template v-for="item in pieSlices" :key="item.index">
                <circle
                  v-if="item.isFullCircle"
                  :cx="CX"
                  :cy="CY"
                  :r="RADIUS"
                  :fill="item.color"
                  class="pie-wedge"
                  :class="{
                    'is-active': hoveredIdx === item.index,
                    'is-dim': hoveredIdx !== null && hoveredIdx !== item.index,
                  }"
                  @mouseenter="hoveredIdx = item.index"
                  @mouseleave="hoveredIdx = null"
                />
                <path
                  v-else
                  :d="item.pathD"
                  :fill="item.color"
                  class="pie-wedge"
                  :class="{
                    'is-active': hoveredIdx === item.index,
                    'is-dim': hoveredIdx !== null && hoveredIdx !== item.index,
                  }"
                  @mouseenter="hoveredIdx = item.index"
                  @mouseleave="hoveredIdx = null"
                />
              </template>
            </g>

            <!-- 扇区内部主题名（足够宽才显示，杜绝重叠） -->
            <g class="pie-inner-labels">
              <text
                v-for="item in pieSlices"
                v-show="item.showInnerLabel"
                :key="'in-' + item.index"
                :x="item.innerX"
                :y="item.innerY"
                text-anchor="middle"
                dominant-baseline="central"
                class="inner-label"
              >
                {{ item.slice.topic.length > 7 ? item.slice.topic.slice(0, 7) + '…' : item.slice.topic }}
              </text>
            </g>

            <!-- 外部防碰撞折线标注 + 时长文案 -->
            <g class="pie-callouts">
              <g
                v-for="item in pieSlices"
                :key="'out-' + item.index"
                class="callout-group"
                :class="{ 'is-dim': hoveredIdx !== null && hoveredIdx !== item.index }"
                @mouseenter="hoveredIdx = item.index"
                @mouseleave="hoveredIdx = null"
              >
                <polyline
                  :points="`${item.p1x.toFixed(1)},${item.p1y.toFixed(1)} ${item.p2x.toFixed(1)},${item.p2y.toFixed(1)} ${item.p3x.toFixed(1)},${item.p3y.toFixed(1)}`"
                  fill="none"
                  class="callout-line"
                />
                <text
                  :x="item.side === 'right' ? item.p3x + 6 : item.p3x - 6"
                  :y="item.p3y"
                  :text-anchor="item.side === 'right' ? 'start' : 'end'"
                  dominant-baseline="central"
                  class="callout-text"
                >
                  {{ item.durationText }}
                </text>
              </g>
            </g>
          </svg>
        </div>
      </div>

      <!-- 4. 总计时长 + 「查看专注记录」胶囊按钮 -->
      <div class="focus-total-block">
        <div class="focus-total-text">
          {{ formatTotalFocusDurationZh(data?.totalDurationSeconds ?? 0) }}
        </div>
        <div class="focus-total-actions">
          <button
            v-if="isMinimalActive"
            type="button"
            class="records-pill-btn records-pill-btn--add"
            @click="recordsOpen = true"
          >
            专注记录与打卡
          </button>
          <template v-else>
            <button type="button" class="records-pill-btn" @click="recordsOpen = true">
              查看专注记录
            </button>
            <button
              type="button"
              class="records-pill-btn records-pill-btn--add"
              @click="recordsOpen = true"
            >
              + 记录一次专注
            </button>
          </template>
        </div>
      </div>

      <!-- 5. 底部双列分类明细表（色点 + 主题 + 时长 + 右对齐百分比） -->
      <div v-if="data && data.slices.length > 0" class="legend-grid">
        <div
          v-for="(s, idx) in data.slices"
          :key="s.sourceType + ':' + s.topic"
          class="legend-row"
          :class="{ 'is-active': hoveredIdx === idx }"
          @mouseenter="hoveredIdx = idx"
          @mouseleave="hoveredIdx = null"
        >
          <span class="legend-dot" :style="{ background: focusSliceColor(idx) }" />
          <div class="legend-meta">
            <strong class="legend-topic">{{ s.topic }}</strong>
            <span class="legend-dur">{{ formatFocusDurationZh(s.durationSeconds) }}</span>
          </div>
          <span class="legend-pct">{{ s.percentage.toFixed(1) }}%</span>
        </div>
      </div>
    </section>

    <!-- 专注记录明细 & 快速打卡/计时弹窗 -->
    <Teleport to="body">
      <div v-if="recordsOpen" class="rec-mask" @click.self="recordsOpen = false">
        <div class="rec-dialog" role="dialog" aria-modal="true">
          <header class="rec-head">
            <div>
              <span class="rec-eyebrow">FOCUS RECORDS · {{ headerRangeLabel }}</span>
              <h3>专注记录与快捷打卡</h3>
            </div>
            <button type="button" class="rec-close" aria-label="关闭" @click="recordsOpen = false">
              ×
            </button>
          </header>

          <div class="rec-body">
            <!-- 新增专注记录 / 实时计时 -->
            <section class="log-panel">
              <div class="preset-row">
                <button
                  v-for="t in PRESET_TOPICS"
                  :key="t"
                  type="button"
                  class="preset-chip"
                  :class="{ active: logTopic === t }"
                  @click="logTopic = t"
                >
                  {{ t }}
                </button>
              </div>

              <div class="log-inputs">
                <input
                  v-model="logTopic"
                  class="rec-input rec-input--topic"
                  maxlength="60"
                  placeholder="专注事项（如：背政治、看高数网课）"
                />
                <div class="mins-box">
                  <input
                    v-model.number="logMinutes"
                    class="rec-input rec-input--mins"
                    type="number"
                    min="1"
                    max="480"
                  />
                  <span>分钟</span>
                </div>
                <button
                  type="button"
                  class="rec-btn rec-btn--primary"
                  :disabled="logSubmitting"
                  @click="handleManualLog"
                >
                  {{ logSubmitting ? '记录中...' : '记入统计' }}
                </button>
              </div>

              <div class="timer-strip">
                <span class="timer-label">实时专注计时：</span>
                <strong class="timer-clock" :class="{ running: timerRunning }">{{ timerDisplay }}</strong>
                <button type="button" class="rec-btn rec-btn--soft" @click="toggleTimer">
                  {{ timerRunning ? '暂停' : timerSeconds > 0 ? '继续' : '开始计时' }}
                </button>
                <button
                  v-if="timerSeconds >= 60"
                  type="button"
                  class="rec-btn rec-btn--primary"
                  :disabled="logSubmitting"
                  @click="commitTimerToSession"
                >
                  结束并记入
                </button>
              </div>

              <p v-if="logError" class="rec-err">{{ logError }}</p>
            </section>

            <!-- 当前周期记录列表 -->
            <section class="rec-list-sec">
              <div class="rec-list-head">
                <span>本周期记录明细（{{ data?.records.length ?? 0 }} 条）</span>
                <span>{{ formatTotalFocusDurationZh(data?.totalDurationSeconds ?? 0) }}</span>
              </div>

              <div v-if="!data || data.records.length === 0" class="rec-empty">
                当前时间范围内还没有专注记录，在上方记入第一笔或去题库刷题吧！
              </div>

              <ul v-else class="rec-list">
                <li v-for="(r, idx) in data.records" :key="(r.id ?? 'agg') + '-' + idx" class="rec-item">
                  <div class="rec-item__main">
                    <div class="rec-item__top">
                      <strong>{{ r.topic }}</strong>
                      <span class="src-badge">{{ sourceTypeLabel(r.sourceType) }}</span>
                    </div>
                    <span class="rec-item__time">{{ formatRecordTime(r.occurredAt) }}</span>
                  </div>
                  <div class="rec-item__right">
                    <strong class="rec-item__dur">{{ formatFocusDurationZh(r.durationSeconds) }}</strong>
                    <button
                      v-if="r.deletable && r.id != null"
                      type="button"
                      class="rec-del"
                      @click="handleDeleteRecord(r.id)"
                    >
                      删除
                    </button>
                  </div>
                </li>
              </ul>
            </section>
          </div>
        </div>
      </div>
    </Teleport>
  </BorderGlow>
</template>

<style scoped>
.focus-shell {
  width: 100%;
}

.focus-card {
  padding: 22px 26px 26px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  color: var(--text-primary);
}

.focus-card.is-light {
  --fc-accent: #56c2cf;
  --fc-accent-strong: #0ea5e9;
  --fc-pill-bg: #eaf9fc;
  --fc-pill-border: #cdeff5;
  --fc-seg-active: #d4f4fb;
  --fc-line: #4b5563;
  --fc-inner-ink: #374151;
  --fc-row-hover: rgba(14, 165, 233, 0.06);
}

.focus-card.is-dark {
  --fc-accent: #5eead4;
  --fc-accent-strong: #38bdf8;
  --fc-pill-bg: rgba(56, 189, 248, 0.14);
  --fc-pill-border: rgba(56, 189, 248, 0.28);
  --fc-seg-active: rgba(56, 189, 248, 0.22);
  --fc-line: rgba(226, 232, 240, 0.65);
  --fc-inner-ink: #1e293b;
  --fc-row-hover: rgba(56, 189, 248, 0.09);
}

.focus-card.is-minimal {
  --fc-accent: var(--text-primary);
  --fc-accent-strong: var(--min-accent-contrast);
  --fc-pill-bg: var(--min-surface);
  --fc-pill-border: var(--min-border);
  --fc-seg-active: var(--min-accent);
  --fc-row-hover: var(--min-surface-hover);
  padding: 20px 22px 22px;
}

.focus-card.is-minimal .focus-date {
  color: var(--text-secondary);
  font-weight: 500;
  font-size: 13.5px;
}

.focus-card.is-minimal .focus-arrow-btn {
  border-radius: 8px;
}

.focus-card.is-minimal .range-segment {
  border-radius: 8px;
}

.focus-card.is-minimal .records-pill-btn,
.focus-card.is-minimal .records-pill-btn--add {
  border-radius: 8px;
  border: 1px solid var(--min-accent);
  background: var(--min-accent);
  color: var(--min-accent-contrast);
  box-shadow: none;
}

.focus-card.is-minimal .focus-warn {
  background: var(--min-surface);
  border: 1px solid var(--min-border);
  color: var(--text-secondary);
  border-radius: 8px;
}

.focus-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.focus-head__left {
  display: flex;
  align-items: baseline;
  gap: 12px;
  flex-wrap: wrap;
}

.focus-title {
  margin: 0;
  font-size: 18px;
  font-weight: 800;
  color: var(--fc-accent);
}

.focus-date {
  font-size: 15px;
  font-weight: 700;
  color: var(--fc-accent);
  font-variant-numeric: tabular-nums;
}

.focus-head__right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.share-tip {
  font-size: 12px;
  color: #10b981;
  font-weight: 600;
}

.focus-link-btn {
  border: 0;
  background: transparent;
  color: var(--fc-accent);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 8px;
}

.focus-link-btn:hover {
  background: var(--fc-pill-bg);
}

.focus-arrow-btn {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 1px solid var(--fc-pill-border);
  background: transparent;
  color: var(--fc-accent);
  font-size: 20px;
  line-height: 1;
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background 0.16s ease;
}

.focus-arrow-btn:hover {
  background: var(--fc-pill-bg);
}

/* 4 段 日 / 周 / 月 / 自定义 */
.range-bar-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.range-segment {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  width: min(432px, 100%);
  max-width: 100%;
  border-radius: 999px;
  border: 1px solid var(--fc-pill-border);
  overflow: hidden;
  background: transparent;
}

.range-tab {
  padding: 7px 6px;
  border: 0;
  border-right: 1px solid var(--fc-pill-border);
  background: transparent;
  color: var(--text-muted);
  font-size: 13.5px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.16s ease;
}

.range-tab:last-child {
  border-right: 0;
}

.range-tab.active {
  background: var(--fc-seg-active);
  color: var(--fc-accent-strong);
  font-weight: 700;
}

.custom-date-row {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  max-width: 100%;
}

.date-input {
  padding: 5px 10px;
  border-radius: 9px;
  border: 1px solid var(--fc-pill-border);
  background: transparent;
  color: var(--text-primary);
  font-size: 13px;
  min-width: 0;
  max-width: 100%;
}

.date-sep {
  font-size: 12.5px;
  color: var(--text-muted);
}

.focus-warn {
  padding: 9px 14px;
  border-radius: 12px;
  font-size: 13px;
  background: rgba(245, 158, 11, 0.12);
  color: #f59e0b;
  text-align: center;
}

.focus-warn--err {
  background: rgba(244, 63, 94, 0.12);
  color: #f43f5e;
}

/* 饼图区 */
.pie-stage {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.pie-svg-box {
  position: relative;
  width: min(580px, 100%);
}

.pie-hover-pill {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  z-index: 4;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: calc(100% - 16px);
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--bg-elevated, #151824);
  border: 1px solid var(--fc-pill-border);
  font-size: 12.5px;
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.14);
  pointer-events: none;
  white-space: nowrap;
}

.hover-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
}

.hover-pct {
  font-weight: 700;
  color: var(--fc-accent-strong);
}

.hover-src {
  font-size: 11px;
  color: var(--text-muted);
}

.pie-svg {
  width: 100%;
  height: auto;
  display: block;
  overflow: visible;
}

.pie-wedge {
  transform-origin: 290px 155px;
  transition: transform 0.2s cubic-bezier(0.2, 0.9, 0.3, 1), opacity 0.2s ease;
  cursor: pointer;
}

.pie-wedge.is-active {
  transform: scale(1.045);
}

.pie-wedge.is-dim {
  opacity: 0.48;
}

.inner-label {
  font-size: 12px;
  font-weight: 600;
  fill: var(--fc-inner-ink);
  pointer-events: none;
}

.callout-group {
  cursor: pointer;
  transition: opacity 0.2s ease;
}

.callout-group.is-dim {
  opacity: 0.38;
}

.callout-line {
  stroke: var(--fc-line);
  stroke-width: 1.25;
}

.callout-text {
  font-size: 12.5px;
  font-weight: 600;
  fill: var(--text-primary);
}

.pie-empty {
  padding: 28px 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  text-align: center;
}

.empty-ring {
  width: 148px;
  height: 148px;
  border-radius: 50%;
  border: 14px solid var(--fc-pill-bg);
  display: grid;
  place-items: center;
  font-size: 15px;
  font-weight: 700;
  color: var(--text-muted);
}

.empty-hint {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
}

/* 总计时长 + 胶囊操作按钮 */
.focus-total-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.focus-total-text {
  font-size: 16.5px;
  font-weight: 800;
  color: var(--text-primary);
  letter-spacing: 0.02em;
}

.focus-total-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  justify-content: center;
}

.records-pill-btn {
  padding: 9px 26px;
  border-radius: 999px;
  border: 1px solid var(--fc-pill-border);
  background: var(--fc-pill-bg);
  color: var(--fc-accent-strong);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.16s ease, filter 0.16s ease;
}

.records-pill-btn:hover {
  transform: translateY(-1px);
  filter: brightness(1.04);
}

.records-pill-btn--add {
  background: transparent;
}

/* 底部双列分类占比网格（1:1 复刻截图） */
.legend-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 32px;
  row-gap: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--fc-pill-border);
}

.legend-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 10px;
  border-radius: 12px;
  cursor: pointer;
  transition: background 0.16s ease;
}

.legend-row:hover,
.legend-row.is-active {
  background: var(--fc-row-hover);
}

.legend-dot {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  flex: none;
}

.legend-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.legend-topic {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.legend-dur {
  font-size: 12.5px;
  color: var(--text-muted);
}

.legend-pct {
  font-size: 15px;
  font-weight: 600;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}

/* 记录与快速打卡弹窗 */
.rec-mask {
  position: fixed;
  inset: 0;
  z-index: 1320;
  background: rgba(6, 7, 14, 0.68);
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  padding: 20px;
}

.rec-dialog {
  width: min(600px, 100%);
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  border-radius: 22px;
  background: var(--bg-elevated, #141724);
  border: 1px solid var(--glass-border-strong, rgba(255, 255, 255, 0.14));
  color: var(--text-primary);
  overflow: hidden;
}

.rec-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 18px 22px 14px;
  border-bottom: 1px solid var(--glass-border, rgba(255, 255, 255, 0.08));
}

.rec-eyebrow {
  display: block;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: #38bdf8;
  margin-bottom: 3px;
}

.rec-head h3 {
  margin: 0;
  font-size: 18px;
}

.rec-close {
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font-size: 22px;
  cursor: pointer;
}

.rec-body {
  overflow-y: auto;
  padding: 16px 22px 22px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.log-panel {
  padding: 14px 16px;
  border-radius: 16px;
  background: rgba(56, 189, 248, 0.07);
  border: 1px solid rgba(56, 189, 248, 0.22);
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.preset-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.preset-chip {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--glass-border-strong, rgba(255, 255, 255, 0.15));
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
}

.preset-chip.active {
  border-color: #38bdf8;
  background: rgba(56, 189, 248, 0.18);
  color: #38bdf8;
  font-weight: 700;
}

.log-inputs {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.rec-input {
  padding: 8px 11px;
  border-radius: 10px;
  border: 1px solid var(--glass-border-strong, rgba(255, 255, 255, 0.16));
  background: transparent;
  color: var(--text-primary);
  font-size: 13.5px;
  outline: none;
}

.rec-input--topic {
  flex: 1 1 160px;
  min-width: 0;
}

.mins-box {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  color: var(--text-secondary);
}

.rec-input--mins {
  width: 72px;
  text-align: center;
}

.timer-strip {
  display: flex;
  align-items: center;
  gap: 9px;
  flex-wrap: wrap;
  padding-top: 6px;
  border-top: 1px dashed rgba(56, 189, 248, 0.25);
}

.timer-label {
  font-size: 12.5px;
  color: var(--text-secondary);
}

.timer-clock {
  font-family: ui-monospace, Menlo, monospace;
  font-size: 16px;
  padding: 2px 10px;
  border-radius: 8px;
  background: rgba(148, 163, 184, 0.14);
}

.timer-clock.running {
  color: #10b981;
}

.rec-btn {
  padding: 7px 14px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 700;
  border: 0;
  cursor: pointer;
}

.rec-btn--primary {
  background: linear-gradient(135deg, #38bdf8, #14b8a6);
  color: #041b24;
}

.rec-btn--soft {
  background: rgba(56, 189, 248, 0.16);
  color: #38bdf8;
}

.rec-err {
  margin: 0;
  font-size: 12.5px;
  color: #f43f5e;
}

.rec-list-head {
  display: flex;
  justify-content: space-between;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-muted);
  margin-bottom: 10px;
}

.rec-empty {
  padding: 26px 12px;
  text-align: center;
  font-size: 13px;
  color: var(--text-muted);
}

.rec-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rec-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 13px;
  border-radius: 12px;
  border: 1px solid var(--glass-border, rgba(255, 255, 255, 0.08));
}

.rec-item__top {
  display: flex;
  align-items: center;
  gap: 7px;
}

.src-badge {
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  background: rgba(56, 189, 248, 0.14);
  color: #38bdf8;
}

.rec-item__time {
  font-size: 11.5px;
  color: var(--text-muted);
}

.rec-item__right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.rec-item__dur {
  font-size: 13.5px;
  color: var(--text-primary);
}

.rec-del {
  border: 0;
  background: transparent;
  color: #f43f5e;
  font-size: 12px;
  cursor: pointer;
}

@media (max-width: 720px) {
  .focus-card,
  .focus-card.is-minimal {
    padding: 16px;
  }
  .legend-grid {
    grid-template-columns: 1fr;
  }
  .rec-mask {
    padding: 10px;
  }
  .rec-head,
  .rec-body {
    padding-left: 14px;
    padding-right: 14px;
  }
  .rec-item {
    flex-wrap: wrap;
  }
}
</style>
