<!-- src/components/user/StudyPlanModal.vue -->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useTheme } from '../../composables/useTheme'
import { useStudyPlanStore } from '../../stores/studyPlan'
import {
  PLAN_DURATION_MAX_MINUTES,
  PLAN_DURATION_MIN_MINUTES,
  PLAN_FOCUS_TAGS,
  PLAN_QUICK_DURATIONS,
  computeDurationMinutesUntil,
  computeExecutionProgress,
  computeRemainingMs,
  formatCountdownClock,
  formatEndTimeLabel,
  parseLocalDatetimeInputValue,
  toLocalDatetimeInputValue,
  type PlanStep,
  type StudyPlan,
} from '../../stores/studyPlanEngine'
import PeekRating from '../userplan/PeekRating.vue'
import WakeSlider from '../userplan/WakeSlider.vue'
import Stepper, { Step } from '../vuebits/Stepper.vue'

const theme = useTheme()
const store = useStudyPlanStore()

const newCheckText = ref('')
const stepError = ref<string | null>(null)
const durationMinutes = ref(25)

const open = computed(() => store.modalOpen)
const activePlan = computed<StudyPlan | null>(() => store.activePlan)

const RATING_LABELS = ['亟待改进', '略有不足', '基本达标', '表现良好', '超预期达成']

function syncDurationSliderFromPlan(plan: StudyPlan | null): void {
  if (!plan) return
  durationMinutes.value = computeDurationMinutesUntil(plan.endAt, Date.now())
}

watch(
  () => [open.value, activePlan.value?.id, activePlan.value?.step] as const,
  ([isOpen, , step]) => {
    stepError.value = null
    if (isOpen && step === 2) {
      syncDurationSliderFromPlan(activePlan.value)
    }
  },
  { immediate: true },
)

const endAtInputValue = computed({
  get(): string {
    const endAt = activePlan.value?.endAt
    if (endAt === null || endAt === undefined) return ''
    return toLocalDatetimeInputValue(endAt)
  },
  set(raw: string) {
    const plan = activePlan.value
    if (!plan) return
    const parsed = parseLocalDatetimeInputValue(raw)
    if (parsed !== null) {
      store.updatePlan(plan.id, { endAt: parsed })
      durationMinutes.value = computeDurationMinutesUntil(parsed, Date.now())
      stepError.value = null
    }
  },
})

function handleDurationChange(mins: number): void {
  const plan = activePlan.value
  if (!plan) return
  durationMinutes.value = mins
  store.setQuickEndTime(plan.id, mins)
  stepError.value = null
}

const remainingMs = computed(() =>
  computeRemainingMs(activePlan.value?.endAt ?? null, store.nowMs),
)

const countdownText = computed(() => formatCountdownClock(remainingMs.value))

const execProgress = computed(() => {
  const plan = activePlan.value
  if (!plan) return 0
  if (plan.status === 'due' || plan.status === 'completed') return 100
  return computeExecutionProgress(plan.startedAt, plan.endAt, store.nowMs)
})

const checklistStats = computed(() => {
  const list = activePlan.value?.checklist ?? []
  const done = list.filter(i => i.done).length
  const total = list.length
  const pct = total > 0 ? Math.round((done / total) * 100) : 0
  return { done, total, pct }
})

const step1Desc = computed(() => {
  const title = activePlan.value?.title.trim()
  return title ? (title.length > 12 ? `${title.slice(0, 12)}…` : title) : '明确核心学习目标'
})

const step2Desc = computed(() => {
  const endAt = activePlan.value?.endAt
  if (!endAt) return '滑动或设定截止时刻'
  return formatEndTimeLabel(endAt, store.nowMs)
})

const step3Desc = computed(() => {
  const plan = activePlan.value
  if (!plan) return '浮窗与桌宠伴学计时'
  if (plan.status === 'due') return '已到点 · 待评价'
  if (plan.status === 'running') return `剩余 ${countdownText.value}`
  if (plan.status === 'completed') return '已完成执行'
  return '启动后自动切为浮窗'
})

const step4Desc = computed(() => {
  const plan = activePlan.value
  if (!plan) return '星评与完成度自检'
  if (plan.step >= 4) return `${plan.rating}★ · 完成度 ${plan.completionRate}%`
  return '星评与完成度自检'
})

const step5Desc = computed(() => {
  const plan = activePlan.value
  if (!plan) return '沉淀收获与改进项'
  if (plan.status === 'completed') return '已归档复盘'
  return '沉淀收获与改进项'
})

const nextButtonText = computed(() => {
  switch (activePlan.value?.step) {
    case 1:
      return '下一步：设结束时间'
    case 2:
      return '启动计划（收起至浮窗）'
    case 3:
      return activePlan.value.status === 'due' ? '前往自我评价' : '提前完成，去评价'
    case 4:
      return '下一步：总结复盘'
    default:
      return '下一步'
  }
})

function planChipMeta(plan: StudyPlan): string {
  if (plan.status === 'due') return '已到点'
  if (plan.status === 'running') {
    return formatCountdownClock(computeRemainingMs(plan.endAt, store.nowMs))
  }
  if (plan.status === 'completed') return `${plan.rating}★`
  return `${plan.step}/5`
}

function handleAddChecklist(): void {
  const plan = activePlan.value
  if (!plan || !newCheckText.value.trim()) return
  store.addChecklistItem(plan.id, newCheckText.value)
  newCheckText.value = ''
}

function toggleFocusTag(tag: string): void {
  const plan = activePlan.value
  if (!plan) return
  const exists = plan.focusTags.includes(tag)
  const next = exists
    ? plan.focusTags.filter(t => t !== tag)
    : [...plan.focusTags, tag]
  store.updatePlan(plan.id, { focusTags: next })
}

function handleRatingChange(val: number): void {
  const plan = activePlan.value
  if (!plan || val <= 0) return
  store.updatePlan(plan.id, { rating: val })
}

function handleCompletionChange(pct: number): void {
  const plan = activePlan.value
  if (!plan) return
  store.updatePlan(plan.id, { completionRate: pct })
}

function handleStepChange(targetStep: number): void {
  const plan = activePlan.value
  if (!plan) return
  stepError.value = null
  const clamped = Math.max(1, Math.min(5, Math.round(targetStep))) as PlanStep
  if (clamped >= 4 && !plan.title.trim()) {
    stepError.value = '请先在第 1 步填写学习目标名称'
    return
  }
  const res = store.jumpToStep(plan.id, clamped)
  if (!res.ok) {
    stepError.value = res.message
  }
}

function handleFinalComplete(): void {
  const plan = activePlan.value
  if (!plan) return
  stepError.value = null
  const res = store.completePlan(plan.id)
  if (!res.ok) {
    stepError.value = res.message
  }
}

function formatCompletedAt(epochMs: number | null): string {
  if (!epochMs) return '刚刚'
  const d = new Date(epochMs)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd} ${hh}:${min}`
}

function onWindowKeydown(event: KeyboardEvent): void {
  if (open.value && event.key === 'Escape') {
    event.preventDefault()
    store.closeModal()
  }
}

watch(
  open,
  isOpen => {
    if (typeof window === 'undefined') return
    if (isOpen) window.addEventListener('keydown', onWindowKeydown)
    else window.removeEventListener('keydown', onWindowKeydown)
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onWindowKeydown)
  }
})
</script>

<template>
  <Teleport to="body">
    <Transition name="plan-modal-fade">
      <div
        v-if="open"
        class="plan-modal-backdrop"
        :class="theme === 'dark' ? 'is-dark' : 'is-light'"
        role="dialog"
        aria-modal="true"
        aria-label="学习计划工作台"
        @click.self="store.closeModal()"
      >
        <div class="plan-modal-dialog">
          <div class="modal-top-strip" aria-hidden="true" />

          <!-- 弹窗顶栏 -->
          <header class="modal-head">
            <div class="head-left">
              <div class="modal-eyebrow">STUDY PLAN STUDIO · STEPPER</div>
              <div class="head-title-row">
                <h2 class="modal-title">学习计划与复盘</h2>
                <span v-if="store.runningPlans.length > 0" class="live-pill">
                  <span class="live-dot" aria-hidden="true" />
                  {{ store.runningPlans.length }} 个执行中
                </span>
              </div>
            </div>

            <div class="head-right">
              <div class="view-switch" role="tablist" aria-label="切换计划视图">
                <button
                  type="button"
                  role="tab"
                  class="view-tab"
                  :class="{ 'is-on': store.modalTab === 'workspace' }"
                  :aria-selected="store.modalTab === 'workspace'"
                  @click="store.modalTab = 'workspace'"
                >
                  计划步骤
                  <span v-if="store.activeWorkflowPlans.length" class="tab-count">
                    {{ store.activeWorkflowPlans.length }}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  class="view-tab"
                  :class="{ 'is-on': store.modalTab === 'archive' }"
                  :aria-selected="store.modalTab === 'archive'"
                  @click="store.modalTab = 'archive'"
                >
                  复盘归档
                  <span v-if="store.completedPlans.length" class="tab-count">
                    {{ store.completedPlans.length }}
                  </span>
                </button>
              </div>

              <button
                type="button"
                class="new-btn"
                @click="store.modalTab = 'workspace'; store.createPlan()"
              >
                + 新建计划
              </button>

              <button
                type="button"
                class="close-btn"
                title="关闭弹窗 (Esc)"
                aria-label="关闭弹窗"
                @click="store.closeModal()"
              >
                ✕
              </button>
            </div>
          </header>

          <!-- 可滚动内容区 -->
          <div class="modal-body">
            <template v-if="store.modalTab === 'workspace'">
              <!-- 多计划快速切换条 -->
              <div v-if="store.plans.length > 0" class="plan-strip" role="list" aria-label="计划列表">
                <div
                  v-for="p in store.plans"
                  :key="p.id"
                  role="listitem"
                  class="plan-chip"
                  :class="[`status-${p.status}`, { 'is-active': activePlan?.id === p.id }]"
                  @click="store.selectPlan(p.id)"
                >
                  <span class="chip-dot" aria-hidden="true" />
                  <span class="chip-name">{{ p.title.trim() || '未命名计划' }}</span>
                  <span class="chip-meta">{{ planChipMeta(p) }}</span>
                  <button
                    type="button"
                    class="chip-del"
                    title="删除计划"
                    aria-label="删除计划"
                    @click.stop="store.deletePlan(p.id)"
                  >
                    ×
                  </button>
                </div>
              </div>

              <div v-if="!activePlan" class="empty-stage">
                <p class="empty-desc">还没有创建计划，点击下方立即制定你的学习目标。</p>
                <button type="button" class="cta-btn" @click="store.createPlan()">
                  ✦ 制定第一个学习计划
                </button>
              </div>

              <div v-else class="stepper-wrap">
                <div v-if="stepError" class="step-error" role="alert">
                  <span>{{ stepError }}</span>
                  <button type="button" class="err-close" aria-label="关闭提示" @click="stepError = null">×</button>
                </div>

                <Stepper
                  :key="activePlan.id"
                  :step="activePlan.step"
                  orientation="horizontal"
                  indicator="timeline"
                  transition="slide"
                  :linear="false"
                  :theme="theme"
                  :accent-color="theme === 'dark' ? '#38bdf8' : '#0284c7'"
                  :frame="false"
                  :radius="18"
                  width="100%"
                  class-name="study-plan-stepper"
                  back-button-text="上一步"
                  :next-button-text="nextButtonText"
                  complete-button-text="完成并归档复盘"
                  :on-step-change="handleStepChange"
                  :on-final-step-completed="handleFinalComplete"
                >
                  <!-- Step 1: 设置目标 -->
                  <Step title="设置目标" :description="step1Desc">
                    <div class="step-pane">
                      <div class="pane-head">
                        <span class="pane-kicker">STEP 01 · GOAL DEFINITION</span>
                        <h3 class="pane-title">明确这一阶段要攻克的目标</h3>
                      </div>

                      <label class="field">
                        <span class="field-label">目标名称 <em>*</em></span>
                        <input
                          :value="activePlan.title"
                          type="text"
                          class="ctrl"
                          maxlength="80"
                          placeholder="例如：高数第五章定积分刷题 25 道 / 精读两篇真题阅读"
                          @input="store.updatePlan(activePlan.id, { title: ($event.target as HTMLInputElement).value }); stepError = null"
                        />
                      </label>

                      <label class="field">
                        <span class="field-label">目标说明与验收标准（可选）</span>
                        <textarea
                          :value="activePlan.goalDetail"
                          rows="2"
                          class="ctrl area"
                          placeholder="写下具体验收标准，如：正确率达到 85% 以上，错题加入错题本…"
                          @input="store.updatePlan(activePlan.id, { goalDetail: ($event.target as HTMLTextAreaElement).value })"
                        />
                      </label>

                      <div class="field">
                        <span class="field-label">执行清单拆分（可在迷你浮窗内随时勾选）</span>
                        <div class="check-add-row">
                          <input
                            v-model="newCheckText"
                            type="text"
                            class="ctrl"
                            maxlength="80"
                            placeholder="添加一个小步骤，按回车确认…"
                            @keydown.enter.prevent="handleAddChecklist"
                          />
                          <button type="button" class="mini-btn" @click="handleAddChecklist">+ 添加</button>
                        </div>

                        <ul v-if="activePlan.checklist.length" class="check-draft-list">
                          <li v-for="item in activePlan.checklist" :key="item.id" class="check-draft-item">
                            <span class="check-bullet" aria-hidden="true">•</span>
                            <span class="check-text">{{ item.text }}</span>
                            <button
                              type="button"
                              class="check-remove"
                              @click="store.removeChecklistItem(activePlan.id, item.id)"
                            >
                              删除
                            </button>
                          </li>
                        </ul>
                      </div>
                    </div>
                  </Step>

                  <!-- Step 2: 结束时间（接入 WakeSlider） -->
                  <Step title="结束时间" :description="step2Desc">
                    <div class="step-pane">
                      <div class="pane-head">
                        <span class="pane-kicker">STEP 02 · DEADLINE & WAKE SLIDER</span>
                        <h3 class="pane-title">滑动设定专注时长或精确结束时刻</h3>
                      </div>

                      <div class="slider-card">
                        <div class="slider-head">
                          <span class="field-label">专注时长（波浪滑块）</span>
                          <span class="slider-val-pill">{{ durationMinutes }} 分钟</span>
                        </div>
                        <WakeSlider
                          :value="durationMinutes"
                          :min="PLAN_DURATION_MIN_MINUTES"
                          :max="PLAN_DURATION_MAX_MINUTES"
                          :step="5"
                          :bars="28"
                          :height="44"
                          :rest-height="10"
                          :gap="4"
                          :fill-color="theme === 'dark' ? '#38bdf8' : '#0284c7'"
                          :track-color="theme === 'dark' ? 'rgba(148, 163, 184, 0.24)' : 'rgba(24, 24, 27, 0.12)'"
                          :crest-color="theme === 'dark' ? '#34d399' : '#10b981'"
                          :show-value="false"
                          aria-label="滑动设定专注时长"
                          @change="handleDurationChange"
                        />
                        <div class="quick-dur-row">
                          <button
                            v-for="mins in PLAN_QUICK_DURATIONS"
                            :key="mins"
                            type="button"
                            class="dur-chip"
                            :class="{ 'is-on': durationMinutes === mins }"
                            @click="handleDurationChange(mins)"
                          >
                            {{ mins }} 分钟
                          </button>
                        </div>
                      </div>

                      <div class="deadline-row">
                        <label class="field deadline-field">
                          <span class="field-label">精确结束时间 <em>*</em></span>
                          <input
                            v-model="endAtInputValue"
                            type="datetime-local"
                            class="ctrl datetime-ctrl"
                          />
                        </label>

                        <div class="deadline-preview">
                          <span class="remind-label">预计到点提醒</span>
                          <strong class="remind-time">{{ formatEndTimeLabel(activePlan.endAt, store.nowMs) }}</strong>
                        </div>
                      </div>

                      <div class="remind-card">
                        <label class="switch-row">
                          <input
                            type="checkbox"
                            :checked="activePlan.remindWithPet"
                            @change="store.updatePlan(activePlan.id, { remindWithPet: ($event.target as HTMLInputElement).checked })"
                          />
                          <span>同步接入 AI 桌宠陪伴（显示执行工作状态，到点播放提醒动画与气泡）</span>
                        </label>
                        <p class="remind-hint">
                          启动后弹窗会自动收起，屏幕左下角将浮现可自由拖动的小浮窗伴学计时，到点全站弹窗提醒。
                        </p>
                      </div>
                    </div>
                  </Step>

                  <!-- Step 3: 执行目标 -->
                  <Step title="执行目标" :description="step3Desc">
                    <div class="step-pane">
                      <div class="pane-head">
                        <span class="pane-kicker">STEP 03 · EXECUTION TRACKING</span>
                        <h3 class="pane-title">{{ activePlan.title || '正在执行学习目标' }}</h3>
                      </div>

                      <div class="timer-card" :class="{ 'is-due': activePlan.status === 'due' }">
                        <div class="timer-top">
                          <span class="timer-status-badge">
                            {{ activePlan.status === 'due' ? '⏰ 已到结束时间' : '● 专注计时中' }}
                          </span>
                          <span class="timer-deadline">
                            结束时间：{{ formatEndTimeLabel(activePlan.endAt, store.nowMs) }}
                          </span>
                        </div>

                        <div class="timer-clock">
                          {{ activePlan.status === 'due' ? '00:00' : countdownText }}
                        </div>

                        <div class="timer-progress-track" aria-hidden="true">
                          <div class="timer-progress-fill" :style="{ width: `${execProgress}%` }" />
                        </div>

                        <div class="timer-actions">
                          <button type="button" class="mini-btn" @click="store.snoozePlan(activePlan.id, 10)">
                            + 延长 10 分钟
                          </button>
                          <button type="button" class="mini-btn" @click="store.snoozePlan(activePlan.id, 25)">
                            + 延长 25 分钟
                          </button>
                          <button
                            type="button"
                            class="mini-btn is-accent"
                            @click="store.showFloating(); store.closeModal()"
                          >
                            收起至可拖动小浮窗
                          </button>
                        </div>
                      </div>

                      <p v-if="activePlan.goalDetail" class="goal-quote">{{ activePlan.goalDetail }}</p>

                      <div v-if="activePlan.checklist.length" class="exec-checklist">
                        <div class="exec-check-head">
                          <span>执行清单进度</span>
                          <span class="mono">{{ checklistStats.done }} / {{ checklistStats.total }}（{{ checklistStats.pct }}%）</span>
                        </div>
                        <label
                          v-for="item in activePlan.checklist"
                          :key="item.id"
                          class="exec-check-row"
                          :class="{ 'is-done': item.done }"
                        >
                          <input
                            type="checkbox"
                            :checked="item.done"
                            @change="store.toggleChecklistItem(activePlan.id, item.id)"
                          />
                          <span>{{ item.text }}</span>
                        </label>
                      </div>
                    </div>
                  </Step>

                  <!-- Step 4: 自我评价（接入 PeekRating + WakeSlider） -->
                  <Step title="自我评价" :description="step4Desc">
                    <div class="step-pane">
                      <div class="pane-head">
                        <span class="pane-kicker">STEP 04 · SELF EVALUATION</span>
                        <h3 class="pane-title">给这次目标执行打个分</h3>
                      </div>

                      <div class="eval-grid">
                        <div class="eval-box eval-box--rating">
                          <div class="rate-head">
                            <span class="field-label">执行表现星评</span>
                            <span class="rating-word">{{ RATING_LABELS[activePlan.rating - 1] ?? '' }}</span>
                          </div>
                          <div class="peek-wrap">
                            <PeekRating
                              :value="activePlan.rating"
                              :count="5"
                              shape="star"
                              :labels="RATING_LABELS"
                              :active-color="theme === 'dark' ? '#fbbf24' : '#f59e0b'"
                              :idle-color="theme === 'dark' ? '#475569' : '#cbd5e1'"
                              :tip-color="theme === 'dark' ? '#1e293b' : '#18181b'"
                              tip-text-color="#f8fafc"
                              :size="30"
                              :allow-clear="false"
                              :show-tip="true"
                              aria-label="执行表现自评星级"
                              @change="handleRatingChange"
                            />
                          </div>
                        </div>

                        <div class="eval-box">
                          <div class="rate-head">
                            <span class="field-label">目标完成度</span>
                            <strong class="rate-num">{{ activePlan.completionRate }}%</strong>
                          </div>
                          <WakeSlider
                            :value="activePlan.completionRate"
                            :min="0"
                            :max="100"
                            :step="5"
                            :bars="22"
                            :height="42"
                            :rest-height="10"
                            :gap="4"
                            :fill-color="theme === 'dark' ? '#34d399' : '#059669'"
                            :track-color="theme === 'dark' ? 'rgba(148, 163, 184, 0.24)' : 'rgba(24, 24, 27, 0.12)'"
                            :crest-color="theme === 'dark' ? '#38bdf8' : '#0284c7'"
                            :show-value="false"
                            aria-label="目标完成度百分比"
                            @change="handleCompletionChange"
                          />
                          <div class="rate-presets">
                            <button
                              v-for="pct in [50, 75, 90, 100]"
                              :key="pct"
                              type="button"
                              class="pct-chip"
                              :class="{ 'is-on': activePlan.completionRate === pct }"
                              @click="handleCompletionChange(pct)"
                            >
                              {{ pct }}%
                            </button>
                          </div>
                        </div>
                      </div>

                      <div class="field">
                        <span class="field-label">本次状态标签（可多选）</span>
                        <div class="tag-row">
                          <button
                            v-for="tag in PLAN_FOCUS_TAGS"
                            :key="tag"
                            type="button"
                            class="focus-tag"
                            :class="{ 'is-on': activePlan.focusTags.includes(tag) }"
                            @click="toggleFocusTag(tag)"
                          >
                            {{ tag }}
                          </button>
                        </div>
                      </div>

                      <label class="field">
                        <span class="field-label">自评短语（可选）</span>
                        <textarea
                          :value="activePlan.selfEvalNote"
                          rows="2"
                          class="ctrl area"
                          placeholder="记录一下本次执行的专注度与时间掌控感受…"
                          @input="store.updatePlan(activePlan.id, { selfEvalNote: ($event.target as HTMLTextAreaElement).value })"
                        />
                      </label>
                    </div>
                  </Step>

                  <!-- Step 5: 总结复盘 -->
                  <Step title="总结复盘" :description="step5Desc">
                    <div class="step-pane">
                      <div class="pane-head">
                        <span class="pane-kicker">STEP 05 · RETROSPECTIVE SUMMARY</span>
                        <h3 class="pane-title">把这次执行沉淀为下一次的进步</h3>
                      </div>

                      <label class="field">
                        <span class="field-label">主要收获</span>
                        <textarea
                          :value="activePlan.gains"
                          rows="2"
                          class="ctrl area"
                          placeholder="掌握了哪些核心题型、概念或解题套路？"
                          @input="store.updatePlan(activePlan.id, { gains: ($event.target as HTMLTextAreaElement).value }); stepError = null"
                        />
                      </label>

                      <label class="field">
                        <span class="field-label">问题与不足</span>
                        <textarea
                          :value="activePlan.issues"
                          rows="2"
                          class="ctrl area"
                          placeholder="哪些环节耗时偏长、卡壳或容易分心？"
                          @input="store.updatePlan(activePlan.id, { issues: ($event.target as HTMLTextAreaElement).value }); stepError = null"
                        />
                      </label>

                      <label class="field">
                        <span class="field-label">下一步改进</span>
                        <textarea
                          :value="activePlan.nextActions"
                          rows="2"
                          class="ctrl area"
                          placeholder="下一次计划准备怎么优化节奏或巩固薄弱点？"
                          @input="store.updatePlan(activePlan.id, { nextActions: ($event.target as HTMLTextAreaElement).value }); stepError = null"
                        />
                      </label>
                    </div>
                  </Step>

                  <!-- #completed: 复盘归档 -->
                  <template #completed>
                    <div class="completed-stage">
                      <div class="completed-head">
                        <span class="completed-badge">✓ 计划复盘已归档</span>
                        <span class="completed-time">归档于 {{ formatCompletedAt(activePlan.completedAt) }}</span>
                      </div>

                      <h3 class="completed-title">{{ activePlan.title }}</h3>

                      <div class="completed-metrics">
                        <PeekRating
                          :value="activePlan.rating"
                          :count="5"
                          :size="18"
                          :read-only="true"
                          :show-tip="false"
                          :active-color="theme === 'dark' ? '#fbbf24' : '#f59e0b'"
                          :idle-color="theme === 'dark' ? '#475569' : '#cbd5e1'"
                        />
                        <span class="metric-pill is-rate">完成度 {{ activePlan.completionRate }}%</span>
                        <span v-for="tag in activePlan.focusTags" :key="tag" class="metric-pill">{{ tag }}</span>
                      </div>

                      <div class="review-blocks">
                        <div v-if="activePlan.gains.trim()" class="review-block">
                          <span class="review-kicker">主要收获</span>
                          <p>{{ activePlan.gains }}</p>
                        </div>
                        <div v-if="activePlan.issues.trim()" class="review-block">
                          <span class="review-kicker">问题与不足</span>
                          <p>{{ activePlan.issues }}</p>
                        </div>
                        <div v-if="activePlan.nextActions.trim()" class="review-block">
                          <span class="review-kicker">下一步改进</span>
                          <p>{{ activePlan.nextActions }}</p>
                        </div>
                        <div v-if="activePlan.selfEvalNote.trim()" class="review-block">
                          <span class="review-kicker">自评备注</span>
                          <p>{{ activePlan.selfEvalNote }}</p>
                        </div>
                      </div>

                      <div class="completed-actions">
                        <button type="button" class="mini-btn" @click="store.jumpToStep(activePlan.id, 5)">
                          修改复盘
                        </button>
                        <button type="button" class="mini-btn" @click="store.duplicatePlan(activePlan.id)">
                          复用为新计划
                        </button>
                        <button type="button" class="cta-btn is-sm" @click="store.createPlan()">
                          + 新建下一份计划
                        </button>
                      </div>
                    </div>
                  </template>
                </Stepper>
              </div>
            </template>

            <!-- 历史复盘归档视图 -->
            <template v-else>
              <div v-if="store.completedPlans.length === 0" class="empty-stage">
                <p class="empty-desc">还没有已归档的计划复盘。完成一份计划的第 5 步后会自动沉淀在这里。</p>
                <button type="button" class="mini-btn" @click="store.modalTab = 'workspace'">返回计划步骤</button>
              </div>

              <ul v-else class="archive-list">
                <li v-for="item in store.completedPlans" :key="item.id" class="archive-item">
                  <div
                    class="archive-main"
                    @click="store.selectPlan(item.id); store.modalTab = 'workspace'"
                  >
                    <div class="archive-top">
                      <strong class="archive-name">{{ item.title }}</strong>
                      <span class="archive-time">{{ formatCompletedAt(item.completedAt) }}</span>
                    </div>
                    <div class="archive-meta">
                      <span class="metric-pill is-star">{{ '★'.repeat(item.rating) }}</span>
                      <span class="metric-pill is-rate">完成度 {{ item.completionRate }}%</span>
                      <span v-for="tag in item.focusTags.slice(0, 3)" :key="tag" class="metric-pill">{{ tag }}</span>
                    </div>
                    <p v-if="item.gains || item.nextActions" class="archive-snippet">
                      {{ item.gains || item.nextActions }}
                    </p>
                  </div>
                  <div class="archive-acts">
                    <button
                      type="button"
                      class="mini-btn"
                      @click="store.selectPlan(item.id); store.modalTab = 'workspace'"
                    >
                      查看
                    </button>
                    <button type="button" class="mini-btn" @click="store.duplicatePlan(item.id)">复用</button>
                    <button type="button" class="mini-del" @click="store.deletePlan(item.id)">删除</button>
                  </div>
                </li>
              </ul>
            </template>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.plan-modal-backdrop {
  --pm-bg: #ffffff;
  --pm-soft: #f8fafc;
  --pm-ink: #18181b;
  --pm-muted: #52525b;
  --pm-faint: #71717a;
  --pm-line: rgba(24, 24, 27, 0.1);
  --pm-line-strong: rgba(24, 24, 27, 0.2);
  --pm-accent: #0284c7;
  --pm-accent-soft: rgba(2, 132, 199, 0.12);
  --pm-ok: #059669;
  --pm-warn: #d97706;
  --pm-danger: #dc2626;

  position: fixed;
  inset: 0;
  z-index: 170;
  display: grid;
  place-items: center;
  padding: 20px 16px;
  background: rgba(15, 23, 42, 0.48);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.plan-modal-backdrop.is-dark {
  --pm-bg: #101727;
  --pm-soft: rgba(255, 255, 255, 0.045);
  --pm-ink: #f8fafc;
  --pm-muted: #a6b7d0;
  --pm-faint: #7387a6;
  --pm-line: rgba(148, 163, 184, 0.2);
  --pm-line-strong: rgba(203, 213, 225, 0.34);
  --pm-accent: #38bdf8;
  --pm-accent-soft: rgba(56, 189, 248, 0.16);
  --pm-ok: #34d399;
  --pm-warn: #fbbf24;
  --pm-danger: #f87171;

  background: rgba(4, 8, 18, 0.72);
}

.plan-modal-dialog {
  width: min(860px, calc(100vw - 24px));
  max-height: min(88vh, 780px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 24px;
  border: 1px solid var(--pm-line-strong);
  background: color-mix(in srgb, var(--pm-bg) 97%, transparent);
  color: var(--pm-ink);
  box-shadow: 0 32px 80px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.09);
}

.modal-top-strip {
  height: 4px;
  flex: none;
  background: linear-gradient(90deg, var(--pm-accent), var(--pm-ok), #818cf8);
}

.modal-head {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 18px 22px 14px;
  border-bottom: 1px solid var(--pm-line);
}

.modal-eyebrow {
  font-size: 10px;
  font-weight: 750;
  letter-spacing: 0.14em;
  color: var(--pm-accent);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  margin-bottom: 3px;
}

.head-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.modal-title {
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
  background: var(--pm-accent-soft);
  border: 1px solid color-mix(in srgb, var(--pm-accent) 34%, transparent);
  color: var(--pm-accent);
  font-size: 11.5px;
  font-weight: 700;
}

.live-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  animation: pm-pulse 1.5s ease-in-out infinite;
}

@keyframes pm-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.8); }
}

.head-right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.view-switch {
  display: inline-flex;
  padding: 3px;
  border-radius: 999px;
  border: 1px solid var(--pm-line);
  background: var(--pm-soft);
  gap: 3px;
}

.view-tab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 11px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--pm-muted);
  font: inherit;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}

.view-tab.is-on {
  background: var(--pm-accent);
  color: #ffffff;
}

.plan-modal-backdrop.is-dark .view-tab.is-on {
  color: #061826;
}

.tab-count {
  padding: 0 5px;
  border-radius: 999px;
  font-size: 10.5px;
  background: rgba(0, 0, 0, 0.16);
}

.new-btn {
  height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--pm-accent) 44%, transparent);
  background: var(--pm-accent-soft);
  color: var(--pm-accent);
  font: inherit;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.new-btn:hover {
  background: var(--pm-accent);
  color: #ffffff;
}

.plan-modal-backdrop.is-dark .new-btn:hover {
  color: #061826;
}

.close-btn {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  border: 1px solid var(--pm-line);
  background: var(--pm-soft);
  color: var(--pm-muted);
  font-size: 14px;
  cursor: pointer;
  display: grid;
  place-items: center;
}

.close-btn:hover {
  border-color: var(--pm-line-strong);
  color: var(--pm-ink);
}

.modal-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 22px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  scrollbar-width: thin;
}

/* ============ 计划切换条 ============ */
.plan-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--pm-line);
}

.plan-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 8px 0 11px;
  border-radius: 999px;
  border: 1px solid var(--pm-line);
  background: var(--pm-soft);
  color: var(--pm-muted);
  font-size: 12px;
  cursor: pointer;
}

.plan-chip.is-active {
  border-color: color-mix(in srgb, var(--pm-accent) 55%, transparent);
  background: var(--pm-accent-soft);
  color: var(--pm-ink);
}

.chip-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--pm-faint);
}

.plan-chip.status-running .chip-dot { background: var(--pm-accent); }
.plan-chip.status-due .chip-dot { background: var(--pm-warn); animation: pm-pulse 1.2s ease-in-out infinite; }
.plan-chip.status-completed .chip-dot { background: var(--pm-ok); }
.plan-chip.status-reviewing .chip-dot { background: #a855f7; }

.chip-name {
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 650;
}

.chip-meta {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--pm-faint);
}

.plan-chip.status-due .chip-meta {
  color: var(--pm-warn);
  font-weight: 700;
}

.chip-del {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--pm-faint);
  font-size: 13px;
  cursor: pointer;
  display: grid;
  place-items: center;
}

.chip-del:hover {
  background: color-mix(in srgb, var(--pm-danger) 18%, transparent);
  color: var(--pm-danger);
}

/* ============ Stepper 内部 ============ */
.stepper-wrap {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.stepper-wrap :deep(.study-plan-stepper .stepper__timeline) {
  --stepper-tl-bg: var(--pm-soft);
  --stepper-tl-border: var(--pm-line);
  --stepper-tl-node-bg: var(--pm-bg);
  --stepper-tl-node-border: var(--pm-line-strong);
  --stepper-tl-line: var(--pm-line);
}

.stepper-wrap :deep(.study-plan-stepper .stepper__body) {
  padding-top: 16px;
}

.step-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 13px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--pm-danger) 14%, transparent);
  border: 1px solid color-mix(in srgb, var(--pm-danger) 36%, transparent);
  color: var(--pm-danger);
  font-size: 13px;
  font-weight: 600;
}

.err-close {
  border: none;
  background: transparent;
  color: inherit;
  font-size: 16px;
  cursor: pointer;
}

.step-pane {
  display: flex;
  flex-direction: column;
  gap: 13px;
}

.pane-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pane-kicker {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: var(--pm-accent);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.pane-title {
  margin: 0;
  font-size: 16.5px;
  font-weight: 750;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 12.5px;
  font-weight: 650;
  color: var(--pm-muted);
}

.field-label em {
  color: var(--pm-danger);
  font-style: normal;
}

.ctrl {
  width: 100%;
  box-sizing: border-box;
  padding: 10px 13px;
  border-radius: 12px;
  border: 1px solid var(--pm-line-strong);
  background: var(--pm-soft);
  color: var(--pm-ink);
  font: inherit;
  font-size: 14px;
  outline: none;
}

.ctrl:focus {
  border-color: var(--pm-accent);
  box-shadow: 0 0 0 3px var(--pm-accent-soft);
}

.area {
  resize: vertical;
  min-height: 62px;
  line-height: 1.58;
}

.check-add-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.check-add-row .ctrl {
  flex: 1 1 160px;
  min-width: 0;
}

.mini-btn {
  flex: none;
  height: 34px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid var(--pm-line-strong);
  background: var(--pm-soft);
  color: var(--pm-ink);
  font: inherit;
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
}

.mini-btn:hover {
  border-color: var(--pm-accent);
  color: var(--pm-accent);
}

.mini-btn.is-accent {
  border-color: color-mix(in srgb, var(--pm-accent) 45%, transparent);
  background: var(--pm-accent-soft);
  color: var(--pm-accent);
}

.mini-del {
  flex: none;
  height: 34px;
  padding: 0 11px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--pm-danger) 30%, transparent);
  background: transparent;
  color: var(--pm-danger);
  font: inherit;
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
}

.check-draft-list {
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.check-draft-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 11px;
  border-radius: 10px;
  border: 1px solid var(--pm-line);
  background: var(--pm-soft);
  font-size: 13px;
}

.check-bullet {
  color: var(--pm-accent);
  font-weight: 800;
}

.check-text {
  flex: 1;
  min-width: 0;
  word-break: break-word;
}

.check-remove {
  border: none;
  background: transparent;
  color: var(--pm-faint);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.check-remove:hover {
  color: var(--pm-danger);
}

/* ============ Step 2: WakeSlider + 截止时间 ============ */
.slider-card {
  padding: 14px 16px;
  border-radius: 15px;
  border: 1px solid var(--pm-line);
  background: var(--pm-soft);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.slider-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.slider-val-pill {
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--pm-accent-soft);
  color: var(--pm-accent);
  font-size: 13px;
  font-weight: 750;
  font-variant-numeric: tabular-nums;
}

.quick-dur-row {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.dur-chip {
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid var(--pm-line-strong);
  background: transparent;
  color: var(--pm-muted);
  font: inherit;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}

.dur-chip.is-on,
.dur-chip:hover {
  border-color: var(--pm-accent);
  background: var(--pm-accent-soft);
  color: var(--pm-accent);
}

.deadline-row {
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 12px;
}

.deadline-field {
  flex: 1 1 200px;
  min-width: 0;
}

.datetime-ctrl {
  font-variant-numeric: tabular-nums;
}

.deadline-preview {
  padding: 9px 14px;
  border-radius: 12px;
  border: 1px solid var(--pm-line);
  background: var(--pm-soft);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.remind-label {
  font-size: 11px;
  color: var(--pm-muted);
}

.remind-time {
  font-size: 15px;
  font-weight: 800;
  color: var(--pm-accent);
  font-variant-numeric: tabular-nums;
}

.remind-card {
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid var(--pm-line);
  background: var(--pm-soft);
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.switch-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.remind-hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--pm-muted);
}

/* ============ Step 3: 执行卡片 ============ */
.timer-card {
  padding: 16px 18px;
  border-radius: 16px;
  border: 1px solid color-mix(in srgb, var(--pm-accent) 32%, transparent);
  background: color-mix(in srgb, var(--pm-accent) 8%, var(--pm-soft));
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.timer-card.is-due {
  border-color: color-mix(in srgb, var(--pm-warn) 48%, transparent);
  background: color-mix(in srgb, var(--pm-warn) 10%, var(--pm-soft));
}

.timer-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12.5px;
}

.timer-status-badge {
  font-weight: 750;
  color: var(--pm-accent);
}

.timer-card.is-due .timer-status-badge {
  color: var(--pm-warn);
}

.timer-deadline {
  color: var(--pm-muted);
  font-variant-numeric: tabular-nums;
}

.timer-clock {
  font-size: clamp(30px, 4.8vw, 42px);
  font-weight: 850;
  line-height: 1.1;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
}

.timer-progress-track {
  height: 6px;
  border-radius: 999px;
  background: var(--pm-line);
  overflow: hidden;
}

.timer-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--pm-accent), var(--pm-ok));
  transition: width 400ms ease;
}

.timer-card.is-due .timer-progress-fill {
  background: var(--pm-warn);
}

.timer-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.goal-quote {
  margin: 0;
  padding: 9px 13px;
  border-left: 3px solid var(--pm-accent);
  border-radius: 0 10px 10px 0;
  background: var(--pm-soft);
  font-size: 13px;
  line-height: 1.6;
  color: var(--pm-muted);
  white-space: pre-wrap;
}

.exec-checklist {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.exec-check-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 650;
  color: var(--pm-muted);
}

.exec-check-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 11px;
  border-radius: 10px;
  border: 1px solid var(--pm-line);
  background: var(--pm-soft);
  font-size: 13px;
  cursor: pointer;
}

.exec-check-row.is-done {
  opacity: 0.7;
  text-decoration: line-through;
  color: var(--pm-muted);
}

/* ============ Step 4: PeekRating + WakeSlider ============ */
.eval-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.eval-box {
  padding: 14px 16px;
  border-radius: 15px;
  border: 1px solid var(--pm-line);
  background: var(--pm-soft);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.eval-box--rating {
  justify-content: space-between;
}

.peek-wrap {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  min-height: 62px;
}

.rate-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.rating-word {
  font-size: 12.5px;
  font-weight: 750;
  color: var(--pm-warn);
}

.rate-num {
  font-size: 17px;
  font-weight: 800;
  color: var(--pm-ok);
  font-variant-numeric: tabular-nums;
}

.rate-presets {
  display: flex;
  gap: 6px;
}

.pct-chip {
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid var(--pm-line);
  background: transparent;
  color: var(--pm-muted);
  font: inherit;
  font-size: 11.5px;
  font-weight: 650;
  cursor: pointer;
}

.pct-chip.is-on {
  border-color: var(--pm-ok);
  background: color-mix(in srgb, var(--pm-ok) 14%, transparent);
  color: var(--pm-ok);
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.focus-tag {
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid var(--pm-line-strong);
  background: var(--pm-soft);
  color: var(--pm-muted);
  font: inherit;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}

.focus-tag.is-on {
  border-color: var(--pm-accent);
  background: var(--pm-accent-soft);
  color: var(--pm-accent);
}

/* ============ Completed & Archive ============ */
.completed-stage {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.completed-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.completed-badge {
  padding: 4px 11px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--pm-ok) 16%, transparent);
  border: 1px solid color-mix(in srgb, var(--pm-ok) 36%, transparent);
  color: var(--pm-ok);
  font-size: 12px;
  font-weight: 750;
}

.completed-time {
  font-size: 12px;
  color: var(--pm-muted);
}

.completed-title {
  margin: 0;
  font-size: 17.5px;
  font-weight: 800;
}

.completed-metrics,
.archive-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.metric-pill {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 650;
  background: var(--pm-soft);
  border: 1px solid var(--pm-line);
  color: var(--pm-muted);
}

.metric-pill.is-star {
  color: #f59e0b;
  border-color: rgba(245, 158, 11, 0.35);
  background: rgba(245, 158, 11, 0.12);
}

.metric-pill.is-rate {
  color: var(--pm-ok);
  border-color: color-mix(in srgb, var(--pm-ok) 35%, transparent);
  background: color-mix(in srgb, var(--pm-ok) 12%, transparent);
}

.review-blocks {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr));
  gap: 10px;
}

.review-block {
  padding: 11px 13px;
  border-radius: 12px;
  border: 1px solid var(--pm-line);
  background: var(--pm-soft);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.review-kicker {
  font-size: 11px;
  font-weight: 700;
  color: var(--pm-accent);
}

.review-block p {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}

.completed-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 4px;
}

.empty-stage {
  padding: 32px 20px;
  border-radius: 16px;
  border: 1px dashed var(--pm-line-strong);
  background: var(--pm-soft);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
}

.empty-desc {
  margin: 0;
  font-size: 13.5px;
  color: var(--pm-muted);
}

.cta-btn {
  height: 36px;
  padding: 0 18px;
  border-radius: 999px;
  border: none;
  background: var(--pm-accent);
  color: #ffffff;
  font: inherit;
  font-size: 13px;
  font-weight: 750;
  cursor: pointer;
}

.plan-modal-backdrop.is-dark .cta-btn {
  color: #061826;
}

.cta-btn.is-sm {
  height: 34px;
  padding: 0 14px;
  font-size: 12.5px;
}

.archive-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.archive-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 15px;
  border-radius: 14px;
  border: 1px solid var(--pm-line);
  background: var(--pm-soft);
}

.archive-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  cursor: pointer;
}

.archive-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.archive-name {
  font-size: 14.5px;
  font-weight: 750;
}

.archive-time {
  font-size: 11.5px;
  color: var(--pm-faint);
}

.archive-snippet {
  margin: 0;
  font-size: 12.5px;
  color: var(--pm-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.archive-acts {
  display: flex;
  gap: 6px;
  flex: none;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
}

.plan-modal-fade-enter-active,
.plan-modal-fade-leave-active {
  transition: opacity 180ms ease;
}

.plan-modal-fade-enter-active .plan-modal-dialog,
.plan-modal-fade-leave-active .plan-modal-dialog {
  transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease;
}

.plan-modal-fade-enter-from,
.plan-modal-fade-leave-to {
  opacity: 0;
}

.plan-modal-fade-enter-from .plan-modal-dialog {
  opacity: 0;
  transform: translateY(14px) scale(0.96);
}

@media (max-width: 680px) {
  .modal-head {
    padding: 14px 16px 12px;
  }
  .modal-body {
    padding: 12px 16px 18px;
  }
  .eval-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .rate-presets {
    flex-wrap: wrap;
  }
  .archive-item {
    flex-direction: column;
    align-items: stretch;
  }
  .archive-acts {
    justify-content: flex-end;
  }
}
</style>
