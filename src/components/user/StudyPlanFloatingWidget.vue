<!-- src/components/user/StudyPlanFloatingWidget.vue -->
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useTheme } from '../../composables/useTheme'
import { useStudyPlanStore } from '../../stores/studyPlan'
import {
  clampFloatingPosition,
  computeExecutionProgress,
  computeRemainingMs,
  formatCountdownClock,
  formatEndTimeLabel,
  readStoredFloatingPosition,
  serializeFloatingPosition,
  type FloatingPosition,
} from '../../stores/studyPlanEngine'

const FLOAT_POS_KEY = 'ez-study-plan-float-pos'

const theme = useTheme()
const store = useStudyPlanStore()

const widgetRef = ref<HTMLElement | null>(null)
const expanded = ref(false)
const selectedIndex = ref(0)
const dragging = ref(false)
const pos = ref<FloatingPosition>({ x: 24, y: 112 })

let pointerId: number | null = null
let startClientX = 0
let startClientY = 0
let originX = 0
let originY = 0
let dragMoved = false

const visible = computed(() =>
  store.runningPlans.length > 0 && !store.floatingHidden && !store.modalOpen,
)

const currentPlan = computed(() => {
  const list = store.runningPlans
  if (list.length === 0) return null
  const idx = Math.max(0, Math.min(selectedIndex.value, list.length - 1))
  return list[idx] ?? list[0] ?? null
})

const remainingMs = computed(() =>
  computeRemainingMs(currentPlan.value?.endAt ?? null, store.nowMs),
)

const countdownText = computed(() => {
  if (!currentPlan.value) return '00:00'
  if (currentPlan.value.status === 'due') return '已到点'
  return formatCountdownClock(remainingMs.value)
})

const progressPct = computed(() => {
  const plan = currentPlan.value
  if (!plan) return 0
  if (plan.status === 'due') return 100
  return computeExecutionProgress(plan.startedAt, plan.endAt, store.nowMs)
})

const checklistDoneCount = computed(() =>
  (currentPlan.value?.checklist ?? []).filter(i => i.done).length,
)

function viewportSize() {
  if (typeof window === 'undefined') return { width: 1280, height: 720 }
  return { width: window.innerWidth, height: window.innerHeight }
}

function widgetBox() {
  const el = widgetRef.value
  if (el) {
    return { width: el.offsetWidth || 260, height: el.offsetHeight || 52 }
  }
  return expanded.value ? { width: 304, height: 260 } : { width: 256, height: 52 }
}

function loadInitialPosition(): void {
  const vp = viewportSize()
  let saved: FloatingPosition | null = null
  try {
    saved = readStoredFloatingPosition(localStorage.getItem(FLOAT_POS_KEY))
  } catch {
    saved = null
  }
  const initial = saved ?? { x: 24, y: Math.max(96, vp.height - 96) }
  pos.value = clampFloatingPosition(initial, vp, widgetBox(), 14)
}

function savePosition(): void {
  try {
    localStorage.setItem(FLOAT_POS_KEY, serializeFloatingPosition(pos.value))
  } catch {
    /* 忽略配额或隐私模式异常 */
  }
}

function reclamp(): void {
  pos.value = clampFloatingPosition(pos.value, viewportSize(), widgetBox(), 14)
}

function onDragStart(event: PointerEvent): void {
  if (event.button !== 0 || pointerId !== null) return
  const target = event.target as HTMLElement | null
  if (target?.closest('button, input, label, a')) return

  pointerId = event.pointerId
  startClientX = event.clientX
  startClientY = event.clientY
  originX = pos.value.x
  originY = pos.value.y
  dragMoved = false
  dragging.value = true

  try {
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  } catch {
    /* 忽略不支持指针捕获的场景 */
  }
}

function onDragMove(event: PointerEvent): void {
  if (event.pointerId !== pointerId) return
  const dx = event.clientX - startClientX
  const dy = event.clientY - startClientY
  if (Math.hypot(dx, dy) > 5) {
    dragMoved = true
  }
  if (!dragMoved) return
  pos.value = clampFloatingPosition(
    { x: originX + dx, y: originY + dy },
    viewportSize(),
    widgetBox(),
    14,
  )
}

function onDragEnd(event: PointerEvent): void {
  if (event.pointerId !== pointerId) return
  try {
    ;(event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId)
  } catch {
    /* 已释放 */
  }
  const wasDrag = dragMoved
  pointerId = null
  dragging.value = false
  if (wasDrag) {
    savePosition()
  }
}

function handlePillClick(): void {
  if (dragMoved) {
    dragMoved = false
    return
  }
  expanded.value = !expanded.value
  void nextTick(reclamp)
}

function cyclePlan(delta: -1 | 1): void {
  const len = store.runningPlans.length
  if (len <= 1) return
  selectedIndex.value = (selectedIndex.value + delta + len) % len
}

function openCurrentInModal(): void {
  if (!currentPlan.value) return
  store.openModal({ planId: currentPlan.value.id, tab: 'workspace' })
}

function openEvaluationNow(): void {
  if (!currentPlan.value) return
  store.enterEvaluation(currentPlan.value.id)
  store.openModal({ planId: currentPlan.value.id, tab: 'workspace' })
}

watch(
  () => store.runningPlans.length,
  len => {
    if (selectedIndex.value >= len) selectedIndex.value = Math.max(0, len - 1)
    if (len > 0) void nextTick(reclamp)
  },
)

watch(visible, isVis => {
  if (isVis) void nextTick(reclamp)
})

function onResize(): void {
  reclamp()
}

onMounted(() => {
  loadInitialPosition()
  window.addEventListener('resize', onResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="float-pop">
      <aside
        v-if="visible && currentPlan"
        ref="widgetRef"
        class="plan-float"
        :class="[
          theme === 'dark' ? 'is-dark' : 'is-light',
          { 'is-expanded': expanded, 'is-due': currentPlan.status === 'due', 'is-dragging': dragging },
        ]"
        :style="{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` }"
        aria-label="学习计划可拖动悬浮小窗"
      >
        <!-- 收起胶囊态 -->
        <div
          v-if="!expanded"
          class="float-pill"
          title="按住拖动位置，点击展开计划详情"
          @pointerdown="onDragStart"
          @pointermove="onDragMove"
          @pointerup="onDragEnd"
          @pointercancel="onDragEnd"
          @click="handlePillClick"
        >
          <span class="grip-dots" aria-hidden="true">⋮⋮</span>
          <span class="pill-dot" aria-hidden="true" />
          <span class="pill-title">{{ currentPlan.title || '进行中计划' }}</span>
          <span class="pill-clock">{{ countdownText }}</span>
          <span v-if="store.runningPlans.length > 1" class="pill-more">
            +{{ store.runningPlans.length - 1 }}
          </span>
          <span class="pill-chevron" aria-hidden="true">▴</span>
        </div>

        <!-- 展开迷你伴学卡 -->
        <div v-else class="float-card">
          <div
            class="float-card-head"
            title="按住此处拖动小浮窗"
            @pointerdown="onDragStart"
            @pointermove="onDragMove"
            @pointerup="onDragEnd"
            @pointercancel="onDragEnd"
          >
            <div class="card-head-left">
              <span class="grip-dots" aria-hidden="true">⋮⋮</span>
              <span class="pill-dot" aria-hidden="true" />
              <strong class="card-title">{{ currentPlan.title || '进行中计划' }}</strong>
            </div>

            <div class="card-head-right">
              <div v-if="store.runningPlans.length > 1" class="plan-pager">
                <button type="button" class="icon-btn" aria-label="上一个计划" @click="cyclePlan(-1)">‹</button>
                <span class="pager-num">{{ selectedIndex + 1 }}/{{ store.runningPlans.length }}</span>
                <button type="button" class="icon-btn" aria-label="下一个计划" @click="cyclePlan(1)">›</button>
              </div>
              <button
                type="button"
                class="icon-btn"
                title="收起为胶囊"
                aria-label="收起为胶囊"
                @click="expanded = false; nextTick(reclamp)"
              >
                —
              </button>
              <button
                type="button"
                class="icon-btn"
                title="隐藏浮窗（仍保留桌宠与到点弹窗提醒）"
                aria-label="隐藏浮窗"
                @click="store.hideFloating()"
              >
                ×
              </button>
            </div>
          </div>

          <div class="float-card-body">
            <div class="clock-line">
              <span class="big-clock">{{ countdownText }}</span>
              <span class="end-tag">截止 {{ formatEndTimeLabel(currentPlan.endAt, store.nowMs) }}</span>
            </div>

            <div class="mini-track" aria-hidden="true">
              <div class="mini-fill" :style="{ width: `${progressPct}%` }" />
            </div>

            <div v-if="currentPlan.checklist.length" class="mini-checklist">
              <div class="mini-check-title">
                清单 {{ checklistDoneCount }}/{{ currentPlan.checklist.length }}
              </div>
              <label
                v-for="item in currentPlan.checklist"
                :key="item.id"
                class="mini-check-row"
                :class="{ 'is-done': item.done }"
              >
                <input
                  type="checkbox"
                  :checked="item.done"
                  @change="store.toggleChecklistItem(currentPlan.id, item.id)"
                />
                <span>{{ item.text }}</span>
              </label>
            </div>

            <div class="mini-actions">
              <button type="button" class="act-btn" @click="store.snoozePlan(currentPlan.id, 10)">
                +10m
              </button>
              <button type="button" class="act-btn" @click="openCurrentInModal">
                详情弹窗
              </button>
              <button type="button" class="act-btn is-primary" @click="openEvaluationNow">
                {{ currentPlan.status === 'due' ? '去评价复盘' : '完成去评价' }}
              </button>
            </div>
          </div>
        </div>
      </aside>
    </Transition>
  </Teleport>
</template>

<style scoped>
.plan-float {
  --fl-bg: rgba(255, 255, 255, 0.9);
  --fl-soft: rgba(24, 24, 27, 0.045);
  --fl-ink: #18181b;
  --fl-muted: #52525b;
  --fl-line: rgba(24, 24, 27, 0.14);
  --fl-accent: #0284c7;
  --fl-accent-soft: rgba(2, 132, 199, 0.14);
  --fl-ok: #059669;
  --fl-warn: #d97706;

  position: fixed;
  top: 0;
  left: 0;
  z-index: 150;
  color: var(--fl-ink);
  user-select: none;
  touch-action: none;
  will-change: transform;
}

.plan-float.is-dark {
  --fl-bg: rgba(16, 24, 41, 0.88);
  --fl-soft: rgba(255, 255, 255, 0.06);
  --fl-ink: #f8fafc;
  --fl-muted: #9eb0c9;
  --fl-line: rgba(148, 163, 184, 0.28);
  --fl-accent: #38bdf8;
  --fl-accent-soft: rgba(56, 189, 248, 0.18);
  --fl-ok: #34d399;
  --fl-warn: #fbbf24;
}

.float-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 44px;
  max-width: 310px;
  padding: 0 14px 0 11px;
  border-radius: 999px;
  border: 1px solid var(--fl-line);
  background: var(--fl-bg);
  backdrop-filter: blur(18px) saturate(160%);
  -webkit-backdrop-filter: blur(18px) saturate(160%);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.14);
  cursor: grab;
  transition: border-color 150ms ease, box-shadow 150ms ease;
}

.plan-float.is-dragging .float-pill,
.plan-float.is-dragging .float-card-head {
  cursor: grabbing;
}

.plan-float.is-due .float-pill,
.plan-float.is-due .float-card {
  border-color: color-mix(in srgb, var(--fl-warn) 65%, transparent);
  box-shadow: 0 14px 36px color-mix(in srgb, var(--fl-warn) 22%, rgba(0, 0, 0, 0.28));
}

.grip-dots {
  font-size: 12px;
  letter-spacing: -1px;
  color: var(--fl-muted);
  opacity: 0.7;
}

.pill-dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--fl-accent);
  animation: fl-pulse 1.5s ease-in-out infinite;
}

.plan-float.is-due .pill-dot {
  background: var(--fl-warn);
}

@keyframes fl-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.8); }
}

.pill-title {
  max-width: 126px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 700;
}

.pill-clock {
  font-size: 13px;
  font-weight: 800;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
  color: var(--fl-accent);
}

.plan-float.is-due .pill-clock {
  color: var(--fl-warn);
}

.pill-more {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--fl-accent-soft);
  color: var(--fl-accent);
  font-size: 11px;
  font-weight: 750;
}

.pill-chevron {
  font-size: 11px;
  color: var(--fl-muted);
}

/* ============ 展开迷你卡 ============ */
.float-card {
  width: 304px;
  border-radius: 18px;
  border: 1px solid var(--fl-line);
  background: var(--fl-bg);
  backdrop-filter: blur(20px) saturate(165%);
  -webkit-backdrop-filter: blur(20px) saturate(165%);
  box-shadow: 0 22px 52px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  overflow: hidden;
}

.float-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 12px;
  border-bottom: 1px solid var(--fl-line);
  cursor: grab;
}

.card-head-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.card-title {
  font-size: 13.5px;
  font-weight: 750;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-head-right {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: none;
}

.plan-pager {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-right: 2px;
}

.pager-num {
  font-size: 11px;
  color: var(--fl-muted);
  font-variant-numeric: tabular-nums;
}

.icon-btn {
  width: 24px;
  height: 24px;
  border-radius: 7px;
  border: 1px solid var(--fl-line);
  background: var(--fl-soft);
  color: var(--fl-muted);
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  display: grid;
  place-items: center;
}

.icon-btn:hover {
  color: var(--fl-ink);
  border-color: var(--fl-accent);
}

.float-card-body {
  padding: 12px 13px 13px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.clock-line {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.big-clock {
  font-size: 26px;
  font-weight: 850;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.plan-float.is-due .big-clock {
  color: var(--fl-warn);
  font-size: 20px;
}

.end-tag {
  font-size: 11.5px;
  color: var(--fl-muted);
  font-variant-numeric: tabular-nums;
}

.mini-track {
  height: 5px;
  border-radius: 999px;
  background: var(--fl-line);
  overflow: hidden;
}

.mini-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--fl-accent), var(--fl-ok));
  transition: width 400ms ease;
}

.plan-float.is-due .mini-fill {
  background: var(--fl-warn);
}

.mini-checklist {
  max-height: 126px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 5px;
  scrollbar-width: thin;
}

.mini-check-title {
  font-size: 11px;
  font-weight: 700;
  color: var(--fl-muted);
}

.mini-check-row {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 8px;
  border-radius: 8px;
  background: var(--fl-soft);
  font-size: 12px;
  cursor: pointer;
}

.mini-check-row.is-done {
  opacity: 0.65;
  text-decoration: line-through;
  color: var(--fl-muted);
}

.mini-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.act-btn {
  flex: 1;
  height: 30px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--fl-line);
  background: var(--fl-soft);
  color: var(--fl-ink);
  font: inherit;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
  white-space: nowrap;
}

.act-btn:hover {
  border-color: var(--fl-accent);
  color: var(--fl-accent);
}

.act-btn.is-primary {
  flex: 1.35;
  border: none;
  background: var(--fl-accent);
  color: #ffffff;
}

.plan-float.is-dark .act-btn.is-primary {
  color: #061826;
}

.float-pop-enter-active,
.float-pop-leave-active {
  transition: opacity 180ms ease;
}

.float-pop-enter-from,
.float-pop-leave-to {
  opacity: 0;
}
</style>
