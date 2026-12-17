<!-- src/components/user/StudyPlanPanel.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { useStudyPlanStore } from '../../stores/studyPlan'
import { useMinimalMode } from '../../composables/useMinimalMode'
import {
  computeExecutionProgress,
  computeRemainingMs,
  formatCountdownClock,
  formatEndTimeLabel,
  type StudyPlan,
} from '../../stores/studyPlanEngine'
import PeekRating from '../userplan/PeekRating.vue'
import BorderGlow from '../vuebits/BorderGlow.vue'

const props = defineProps<{
  theme: 'light' | 'dark'
}>()

const store = useStudyPlanStore()
const { isMinimalActive } = useMinimalMode()

const cardGlow = computed(() =>
  props.theme === 'dark'
    ? { bg: '#0c111d', glowColor: '200 84 62', colors: ['#38bdf8', '#34d399', '#818cf8'] }
    : { bg: '#ffffff', glowColor: '200 74 48', colors: ['#0284c7', '#10b981', '#6366f1'] },
)

const activeList = computed(() => store.activeWorkflowPlans)
const recentCompleted = computed(() => store.completedPlans.slice(0, 4))

function statusLabel(plan: StudyPlan): string {
  switch (plan.status) {
    case 'running':
      return formatCountdownClock(computeRemainingMs(plan.endAt, store.nowMs))
    case 'due':
      return '已到点 · 待评价'
    case 'reviewing':
      return plan.step === 4 ? '自我评价中' : '总结复盘中'
    default:
      return `草稿 · 第 ${plan.step}/5 步`
  }
}

function progressOf(plan: StudyPlan): number {
  if (plan.status === 'due') return 100
  if (plan.status === 'running') {
    return computeExecutionProgress(plan.startedAt, plan.endAt, store.nowMs)
  }
  return Math.round((plan.step / 5) * 100)
}

function checklistMeta(plan: StudyPlan): string | null {
  if (plan.checklist.length === 0) return null
  const done = plan.checklist.filter(i => i.done).length
  return `清单 ${done}/${plan.checklist.length}`
}

function formatDoneTime(epochMs: number | null): string {
  if (!epochMs) return '刚刚'
  const d = new Date(epochMs)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${mm}-${dd} ${hh}:${min}`
}

function openPlanEvaluation(plan: StudyPlan): void {
  store.enterEvaluation(plan.id)
  store.openModal({ planId: plan.id, tab: 'workspace' })
}
</script>

<template>
  <BorderGlow
    :background-color="cardGlow.bg"
    :glow-color="cardGlow.glowColor"
    :colors="cardGlow.colors"
    :border-radius="22"
    :glow-radius="34"
    :glow-intensity="theme === 'dark' ? 0.85 : 0.6"
    :fill-opacity="theme === 'dark' ? 0.3 : 0.2"
    class-name="plan-shell"
  >
    <section class="plan-overview" :class="[`is-${theme}`, { 'is-minimal': isMinimalActive }]">
      <header class="ov-head">
        <div>
          <div v-if="!isMinimalActive" class="ov-eyebrow">STUDY PLAN · POPUP WORKFLOW & FLOATING COMPANION</div>
          <div class="ov-title-row">
            <h2 class="ov-title">学习计划与复盘</h2>
            <span v-if="store.runningPlans.length > 0" class="live-pill">
              <span class="live-dot" aria-hidden="true" />
              {{ store.runningPlans.length }} 个执行中
            </span>
            <button
              v-if="!isMinimalActive && store.runningPlans.length > 0 && store.floatingHidden"
              type="button"
              class="restore-float-btn"
              @click="store.showFloating()"
            >
              唤回悬浮小窗
            </button>
          </div>
        </div>

        <div class="ov-actions">
          <button
            v-if="store.completedPlans.length > 0"
            type="button"
            class="ghost-btn"
            @click="store.openModal({ tab: 'archive' })"
          >
            全部复盘（{{ store.completedPlans.length }}）
          </button>
          <button
            type="button"
            class="primary-btn"
            @click="store.openModal({ createNew: true })"
          >
            + 制定新计划
          </button>
        </div>
      </header>

      <!-- 空态：紧凑精致引导条（极简态避免与顶栏按钮重复） -->
      <div v-if="store.plans.length === 0" class="ov-empty">
        <div class="ov-empty-copy">
          <strong>{{ isMinimalActive ? '尚未制定学习计划' : '弹窗制定目标，浮窗 + 桌宠全程伴学' }}</strong>
          <p>{{ isMinimalActive ? '点击右上角「+ 制定新计划」设定目标、截止时间与清单，完成后自动归档复盘。' : '设定目标与结束时间后，支持跨页可拖动小浮窗倒计时、AI 桌宠状态同步与到点弹窗提醒，完成后进行星级自评与总结复盘。' }}</p>
        </div>
        <button
          v-if="!isMinimalActive"
          type="button"
          class="primary-btn"
          @click="store.openModal({ createNew: true })"
        >
          ✦ 弹窗制定计划
        </button>
      </div>

      <!-- 双区概览：进行中计划 + 最近复盘 -->
      <div v-else class="ov-body">
        <div v-if="activeList.length > 0" class="ov-group">
          <div class="group-label">进行中与待完成（{{ activeList.length }}）</div>
          <div class="active-grid">
            <article
              v-for="p in activeList"
              :key="p.id"
              class="active-card"
              :class="`status-${p.status}`"
              @click="store.openModal({ planId: p.id, tab: 'workspace' })"
            >
              <div class="ac-top">
                <span class="ac-badge">
                  <span class="ac-dot" aria-hidden="true" />
                  {{ statusLabel(p) }}
                </span>
                <span v-if="p.endAt" class="ac-end">
                  截止 {{ formatEndTimeLabel(p.endAt, store.nowMs) }}
                </span>
              </div>

              <h3 class="ac-title">{{ p.title.trim() || '未命名计划' }}</h3>

              <div class="ac-track" aria-hidden="true">
                <div class="ac-fill" :style="{ width: `${progressOf(p)}%` }" />
              </div>

              <div class="ac-foot">
                <span class="ac-meta">
                  {{ checklistMeta(p) || (p.remindWithPet ? '桌宠已联动' : '独立浮窗计时') }}
                </span>
                <div class="ac-btns" @click.stop>
                  <button
                    v-if="p.status === 'running' || p.status === 'due'"
                    type="button"
                    class="mini-act"
                    @click="store.snoozePlan(p.id, 10)"
                  >
                    +10m
                  </button>
                  <button
                    v-if="p.status === 'running' || p.status === 'due'"
                    type="button"
                    class="mini-act is-accent"
                    @click="openPlanEvaluation(p)"
                  >
                    去评价
                  </button>
                  <button
                    v-else
                    type="button"
                    class="mini-act is-accent"
                    @click="store.openModal({ planId: p.id, tab: 'workspace' })"
                  >
                    继续设置
                  </button>
                </div>
              </div>
            </article>
          </div>
        </div>

        <div v-if="recentCompleted.length > 0" class="ov-group">
          <div class="group-label">最近归档复盘（{{ store.completedPlans.length }}）</div>
          <div class="done-grid">
            <article
              v-for="item in recentCompleted"
              :key="item.id"
              class="done-card"
              @click="store.openModal({ planId: item.id, tab: 'workspace' })"
            >
              <div class="dc-top">
                <strong class="dc-title">{{ item.title }}</strong>
                <span class="dc-time">{{ formatDoneTime(item.completedAt) }}</span>
              </div>
              <div class="dc-metrics">
                <PeekRating
                  :value="item.rating"
                  :count="5"
                  :size="15"
                  :read-only="true"
                  :show-tip="false"
                  :active-color="theme === 'dark' ? '#fbbf24' : '#f59e0b'"
                  :idle-color="theme === 'dark' ? '#475569' : '#cbd5e1'"
                />
                <span class="dc-rate">完成度 {{ item.completionRate }}%</span>
              </div>
              <p v-if="item.gains || item.nextActions" class="dc-note">
                {{ item.gains || item.nextActions }}
              </p>
              <div class="dc-foot" @click.stop>
                <button
                  type="button"
                  class="mini-act"
                  @click="store.openModal({ planId: item.id, tab: 'workspace' })"
                >
                  查看复盘
                </button>
                <button
                  type="button"
                  class="mini-act is-accent"
                  @click="store.duplicatePlan(item.id); store.openModal()"
                >
                  复用计划
                </button>
              </div>
            </article>
          </div>
        </div>
      </div>
    </section>
  </BorderGlow>
</template>

<style scoped>
.plan-shell {
  width: 100%;
  display: block;
}

.plan-overview {
  --ov-ink: #f4f4f5;
  --ov-muted: #9ca3af;
  --ov-faint: #6b7280;
  --ov-line: rgba(255, 255, 255, 0.09);
  --ov-line-strong: rgba(255, 255, 255, 0.18);
  --ov-soft: rgba(255, 255, 255, 0.04);
  --ov-accent: #38bdf8;
  --ov-accent-soft: rgba(56, 189, 248, 0.14);
  --ov-ok: #34d399;
  --ov-warn: #fbbf24;

  padding: 22px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--ov-ink);
}

.plan-overview.is-light {
  --ov-ink: #18181b;
  --ov-muted: #52525b;
  --ov-faint: #71717a;
  --ov-line: rgba(24, 24, 27, 0.09);
  --ov-line-strong: rgba(24, 24, 27, 0.18);
  --ov-soft: rgba(24, 24, 27, 0.035);
  --ov-accent: #0284c7;
  --ov-accent-soft: rgba(2, 132, 199, 0.11);
  --ov-ok: #059669;
  --ov-warn: #d97706;
}

.plan-overview.is-minimal {
  --ov-ink: var(--text-primary);
  --ov-muted: var(--text-secondary);
  --ov-faint: var(--text-muted);
  --ov-line: var(--min-border);
  --ov-line-strong: var(--min-border-strong);
  --ov-soft: var(--min-surface);
  --ov-accent: var(--min-accent);
  --ov-accent-soft: var(--min-accent-soft);
  padding: 20px 22px;
}

.plan-overview.is-minimal .ghost-btn,
.plan-overview.is-minimal .primary-btn {
  border-radius: 8px;
  font-weight: 600;
}

.plan-overview.is-minimal .primary-btn {
  background: var(--min-accent);
  color: var(--min-accent-contrast);
}

.plan-overview.is-minimal .primary-btn:hover {
  transform: none;
  filter: none;
  opacity: 0.88;
}

.plan-overview.is-minimal .ov-empty {
  border-radius: 10px;
  border-style: solid;
  border-color: var(--min-border);
}

.ov-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.ov-eyebrow {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: var(--ov-accent);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  margin-bottom: 4px;
}

.ov-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.ov-title {
  margin: 0;
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.live-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--ov-accent-soft);
  border: 1px solid color-mix(in srgb, var(--ov-accent) 34%, transparent);
  color: var(--ov-accent);
  font-size: 12px;
  font-weight: 700;
}

.live-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  animation: ov-pulse 1.5s ease-in-out infinite;
}

@keyframes ov-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.8); }
}

.restore-float-btn {
  height: 26px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px dashed var(--ov-accent);
  background: transparent;
  color: var(--ov-accent);
  font: inherit;
  font-size: 11.5px;
  font-weight: 650;
  cursor: pointer;
}

.ov-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.ghost-btn,
.primary-btn {
  height: 36px;
  padding: 0 15px;
  border-radius: 999px;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 140ms ease, filter 140ms ease, border-color 140ms ease;
}

.ghost-btn {
  border: 1px solid var(--ov-line-strong);
  background: var(--ov-soft);
  color: var(--ov-ink);
}

.ghost-btn:hover {
  border-color: var(--ov-accent);
  color: var(--ov-accent);
}

.primary-btn {
  border: none;
  background: var(--ov-accent);
  color: #ffffff;
}

.plan-overview.is-dark .primary-btn {
  color: #061826;
}

.primary-btn:hover {
  transform: translateY(-1px);
  filter: brightness(1.06);
}

.ov-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
  padding: 16px 18px;
  border-radius: 16px;
  border: 1px dashed var(--ov-line-strong);
  background: var(--ov-soft);
}

.ov-empty-copy {
  flex: 1 1 200px;
  min-width: 0;
}

.ov-empty-copy strong {
  display: block;
  font-size: 14.5px;
  margin-bottom: 4px;
}

.ov-empty-copy p {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--ov-muted);
}

.ov-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ov-group {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.group-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--ov-muted);
}

.active-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
  gap: 12px;
}

.active-card {
  padding: 14px 16px;
  border-radius: 15px;
  border: 1px solid var(--ov-line);
  background: var(--ov-soft);
  display: flex;
  flex-direction: column;
  gap: 9px;
  cursor: pointer;
  transition: border-color 150ms ease, transform 150ms ease;
}

.active-card:hover {
  border-color: var(--ov-accent);
  transform: translateY(-1px);
}

.active-card.status-due {
  border-color: color-mix(in srgb, var(--ov-warn) 52%, transparent);
}

.ac-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}

.ac-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 750;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
  color: var(--ov-accent);
}

.active-card.status-due .ac-badge {
  color: var(--ov-warn);
}

.ac-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.ac-end {
  font-size: 11.5px;
  color: var(--ov-faint);
}

.ac-title {
  margin: 0;
  font-size: 15px;
  font-weight: 750;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ac-track {
  height: 4px;
  border-radius: 999px;
  background: var(--ov-line);
  overflow: hidden;
}

.ac-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--ov-accent), var(--ov-ok));
}

.active-card.status-due .ac-fill {
  background: var(--ov-warn);
}

.ac-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ac-meta {
  font-size: 11.5px;
  color: var(--ov-muted);
}

.ac-btns,
.dc-foot {
  display: flex;
  align-items: center;
  gap: 6px;
}

.mini-act {
  height: 26px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--ov-line-strong);
  background: transparent;
  color: var(--ov-ink);
  font: inherit;
  font-size: 11.5px;
  font-weight: 650;
  cursor: pointer;
}

.mini-act.is-accent {
  border-color: color-mix(in srgb, var(--ov-accent) 44%, transparent);
  background: var(--ov-accent-soft);
  color: var(--ov-accent);
}

.done-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
  gap: 10px;
}

.done-card {
  padding: 13px 15px;
  border-radius: 14px;
  border: 1px solid var(--ov-line);
  background: var(--ov-soft);
  display: flex;
  flex-direction: column;
  gap: 7px;
  cursor: pointer;
  transition: border-color 140ms ease;
}

.done-card:hover {
  border-color: var(--ov-line-strong);
}

.dc-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.dc-title {
  font-size: 14px;
  font-weight: 750;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dc-time {
  flex: none;
  font-size: 11px;
  color: var(--ov-faint);
  font-variant-numeric: tabular-nums;
}

.dc-metrics {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dc-rate {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--ov-ok);
}

.dc-note {
  margin: 0;
  font-size: 12.5px;
  color: var(--ov-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 640px) {
  .plan-overview {
    padding: 18px 16px;
  }
}
</style>
