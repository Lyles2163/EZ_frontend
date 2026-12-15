<!-- src/components/user/StudyPlanReminderModal.vue -->
<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue'
import { useTheme } from '../../composables/useTheme'
import { useStudyPlanStore } from '../../stores/studyPlan'
import {
  PLAN_REMINDER_SNOOZE_MINUTES,
  formatEndTimeLabel,
} from '../../stores/studyPlanEngine'

const theme = useTheme()
const store = useStudyPlanStore()

const plan = computed(() => store.activeReminderPlan)

const checklistSummary = computed(() => {
  const list = plan.value?.checklist ?? []
  if (list.length === 0) return null
  const done = list.filter(i => i.done).length
  return `${done} / ${list.length} 项清单已完成`
})

function handleGoReview(): void {
  const current = plan.value
  if (!current) return
  store.openPlanForReviewFromReminder(current.id)
}

function handleSnooze(): void {
  const current = plan.value
  if (!current) return
  store.snoozePlan(current.id, PLAN_REMINDER_SNOOZE_MINUTES)
}

function handleDismiss(): void {
  const current = plan.value
  if (!current) return
  store.dismissReminder(current.id)
}

function onKeydown(event: KeyboardEvent): void {
  if (plan.value && event.key === 'Escape') {
    event.preventDefault()
    handleDismiss()
  }
}

watch(
  () => Boolean(plan.value),
  open => {
    if (typeof window === 'undefined') return
    if (open) window.addEventListener('keydown', onKeydown)
    else window.removeEventListener('keydown', onKeydown)
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onKeydown)
  }
})
</script>

<template>
  <Teleport to="body">
    <Transition name="plan-alarm">
      <div
        v-if="plan"
        class="alarm-backdrop"
        :class="theme === 'dark' ? 'is-dark' : 'is-light'"
        role="alertdialog"
        aria-modal="true"
        aria-label="学习计划到点提醒"
        @click.self="handleDismiss"
      >
        <div class="alarm-dialog">
          <div class="alarm-strip" aria-hidden="true" />

          <header class="alarm-head">
            <div class="alarm-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="13" r="8" />
                <path d="M12 9v4l2.5 1.5" />
                <path d="M5 3 2 6" />
                <path d="m22 6-3-3" />
              </svg>
            </div>
            <div class="alarm-copy">
              <span class="alarm-kicker">STUDY PLAN REMINDER · 时间到</span>
              <h2 class="alarm-title">「{{ plan.title || '学习计划' }}」已到结束时间</h2>
            </div>
            <button
              type="button"
              class="alarm-close"
              aria-label="关闭提醒"
              @click="handleDismiss"
            >
              ✕
            </button>
          </header>

          <div class="alarm-body">
            <p v-if="plan.goalDetail" class="alarm-detail">{{ plan.goalDetail }}</p>
            <div class="alarm-meta">
              <span class="meta-pill">计划结束：{{ formatEndTimeLabel(plan.endAt, store.nowMs) }}</span>
              <span v-if="checklistSummary" class="meta-pill is-ok">{{ checklistSummary }}</span>
            </div>
            <p class="alarm-hint">
              趁记忆还热，花 1 分钟完成自我评价与总结复盘，沉淀本次学习收获。
            </p>
          </div>

          <footer class="alarm-foot">
            <button type="button" class="btn-ghost" @click="handleDismiss">
              稍后处理
            </button>
            <button type="button" class="btn-secondary" @click="handleSnooze">
              + 延长 {{ PLAN_REMINDER_SNOOZE_MINUTES }} 分钟
            </button>
            <button type="button" class="btn-primary" @click="handleGoReview">
              去自我评价与复盘 →
            </button>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.alarm-backdrop {
  --am-bg: #ffffff;
  --am-soft: #f8fafc;
  --am-ink: #18181b;
  --am-muted: #52525b;
  --am-line: rgba(24, 24, 27, 0.12);
  --am-accent: #0284c7;
  --am-warn: #d97706;
  --am-ok: #059669;

  position: fixed;
  inset: 0;
  z-index: 180;
  display: grid;
  place-items: center;
  padding: 20px 16px;
  background: rgba(15, 23, 42, 0.48);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.alarm-backdrop.is-dark {
  --am-bg: #121a2d;
  --am-soft: #1b2640;
  --am-ink: #f8fafc;
  --am-muted: #a6b7d0;
  --am-line: rgba(148, 163, 184, 0.26);
  --am-accent: #38bdf8;
  --am-warn: #fbbf24;
  --am-ok: #34d399;

  background: rgba(4, 8, 18, 0.72);
}

.alarm-dialog {
  width: min(500px, calc(100vw - 28px));
  border-radius: 22px;
  border: 1px solid var(--am-line);
  background: var(--am-bg);
  color: var(--am-ink);
  overflow: hidden;
  box-shadow: 0 28px 72px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.alarm-strip {
  height: 4px;
  background: linear-gradient(90deg, var(--am-warn), var(--am-accent), var(--am-ok));
}

.alarm-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 20px 20px 14px;
  border-bottom: 1px solid var(--am-line);
}

.alarm-icon {
  flex: none;
  width: 42px;
  height: 42px;
  border-radius: 14px;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--am-warn) 16%, transparent);
  border: 1px solid color-mix(in srgb, var(--am-warn) 38%, transparent);
  color: var(--am-warn);
}

.alarm-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.alarm-kicker {
  font-size: 10.5px;
  font-weight: 750;
  letter-spacing: 0.12em;
  color: var(--am-warn);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.alarm-title {
  margin: 0;
  font-size: 17.5px;
  font-weight: 800;
  line-height: 1.35;
  word-break: break-word;
}

.alarm-close {
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: 9px;
  border: 1px solid var(--am-line);
  background: var(--am-soft);
  color: var(--am-muted);
  cursor: pointer;
}

.alarm-body {
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.alarm-detail {
  margin: 0;
  padding: 10px 13px;
  border-radius: 12px;
  background: var(--am-soft);
  border: 1px solid var(--am-line);
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--am-muted);
  white-space: pre-wrap;
}

.alarm-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.meta-pill {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 650;
  background: var(--am-soft);
  border: 1px solid var(--am-line);
  color: var(--am-muted);
}

.meta-pill.is-ok {
  color: var(--am-ok);
  border-color: color-mix(in srgb, var(--am-ok) 35%, transparent);
  background: color-mix(in srgb, var(--am-ok) 12%, transparent);
}

.alarm-hint {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--am-muted);
}

.alarm-foot {
  padding: 14px 20px 18px;
  border-top: 1px solid var(--am-line);
  background: color-mix(in srgb, var(--am-soft) 65%, var(--am-bg));
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
}

.btn-ghost,
.btn-secondary,
.btn-primary {
  height: 36px;
  padding: 0 15px;
  border-radius: 999px;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 140ms ease, filter 140ms ease, border-color 140ms ease;
}

.btn-ghost {
  margin-right: auto;
  border: 1px solid var(--am-line);
  background: transparent;
  color: var(--am-muted);
}

.btn-secondary {
  border: 1px solid var(--am-line);
  background: var(--am-soft);
  color: var(--am-ink);
}

.btn-primary {
  border: none;
  background: var(--am-accent);
  color: #ffffff;
  box-shadow: 0 6px 18px color-mix(in srgb, var(--am-accent) 30%, transparent);
}

.alarm-backdrop.is-dark .btn-primary {
  color: #061826;
}

.btn-primary:hover,
.btn-secondary:hover {
  transform: translateY(-1px);
}

.plan-alarm-enter-active,
.plan-alarm-leave-active {
  transition: opacity 180ms ease;
}

.plan-alarm-enter-active .alarm-dialog,
.plan-alarm-leave-active .alarm-dialog {
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease;
}

.plan-alarm-enter-from,
.plan-alarm-leave-to {
  opacity: 0;
}

.plan-alarm-enter-from .alarm-dialog {
  opacity: 0;
  transform: translateY(10px) scale(0.96);
}

@media (max-width: 520px) {
  .btn-ghost {
    margin-right: 0;
  }
}
</style>
