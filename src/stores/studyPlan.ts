// src/stores/studyPlan.ts
import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { decodeJwtClaims } from '../api/user'
import {
  emitPlanCompleted,
  emitPlanDue,
  emitPlanStarted,
  emitPlanWorkClear,
} from '../services/petBus'
import { useAuthStore } from './auth'
import {
  PLAN_REMINDER_SNOOZE_MINUTES,
  createDraftPlan,
  deserializePlans,
  duplicatePlanAsDraft,
  findDuePlansToRemind,
  formatEndTimeLabel,
  resolvePlanStorageKey,
  serializePlans,
  validateStepAdvance,
  type PlanStep,
  type StepValidationResult,
  type StudyPlan,
} from './studyPlanEngine'

export type StudyPlanModalTab = 'workspace' | 'archive'

export interface OpenStudyPlanModalOptions {
  planId?: string
  createNew?: boolean
  tab?: StudyPlanModalTab
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* 隐私模式或存储配额不足时保留内存态 */
  }
}

function safeUseAuthStore() {
  try {
    return useAuthStore()
  } catch {
    return null
  }
}

export const useStudyPlanStore = defineStore('studyPlan', () => {
  const auth = safeUseAuthStore()

  const storageKey = computed(() => {
    if (!auth) return resolvePlanStorageKey('guest')
    const claims = decodeJwtClaims(auth.token)
    const scope = claims.userId ?? (auth.userName || claims.username || 'guest')
    return resolvePlanStorageKey(scope)
  })

  const plans = ref<StudyPlan[]>([])
  const activePlanId = ref<string | null>(null)
  const nowMs = ref<number>(Date.now())
  const scrollRequestSeq = ref<number>(0)

  // 全局计划弹窗与可拖动小浮窗显隐态
  const modalOpen = ref<boolean>(false)
  const modalTab = ref<StudyPlanModalTab>('workspace')
  const floatingHidden = ref<boolean>(false)

  let tickerHandle: ReturnType<typeof setInterval> | null = null
  let tickerUsers = 0

  function persist(): void {
    writeStorage(storageKey.value, serializePlans(plans.value))
  }

  function hydrate(): void {
    const loaded = deserializePlans(readStorage(storageKey.value))
    plans.value = loaded
    if (loaded.length === 0) {
      activePlanId.value = null
      return
    }
    const preferred =
      loaded.find(p => p.status === 'due' || p.status === 'running')
      ?? loaded.find(p => p.status !== 'completed')
      ?? loaded[0]
    activePlanId.value = preferred?.id ?? null
    checkReminders(Date.now())
  }

  const activePlan = computed<StudyPlan | null>(() => {
    if (!activePlanId.value) return plans.value[0] ?? null
    return plans.value.find(p => p.id === activePlanId.value) ?? plans.value[0] ?? null
  })

  const runningPlans = computed<StudyPlan[]>(() =>
    plans.value
      .filter(p => p.status === 'running' || p.status === 'due')
      .sort((a, b) => (a.endAt ?? Number.MAX_SAFE_INTEGER) - (b.endAt ?? Number.MAX_SAFE_INTEGER)),
  )

  const activeWorkflowPlans = computed<StudyPlan[]>(() =>
    plans.value.filter(p => p.status !== 'completed'),
  )

  const completedPlans = computed<StudyPlan[]>(() =>
    plans.value
      .filter(p => p.status === 'completed')
      .sort((a, b) => (b.completedAt ?? b.updatedAt) - (a.completedAt ?? a.updatedAt)),
  )

  const activeReminderPlan = computed<StudyPlan | null>(() => {
    const pending = plans.value
      .filter(p => p.status === 'due' && p.reminderDismissedAt === null)
      .sort((a, b) => (a.endAt ?? 0) - (b.endAt ?? 0))
    return pending[0] ?? null
  })

  function findPlan(id: string): StudyPlan | null {
    return plans.value.find(p => p.id === id) ?? null
  }

  function patchPlan(id: string, mutate: (plan: StudyPlan) => void): StudyPlan | null {
    const plan = findPlan(id)
    if (!plan) return null
    mutate(plan)
    plan.updatedAt = Date.now()
    persist()
    return plan
  }

  function syncPetIdleIfNoneRunning(): void {
    const stillRunning = plans.value.some(p => p.status === 'running' && p.remindWithPet)
    if (!stillRunning) {
      emitPlanWorkClear()
    }
  }

  function openModal(options: OpenStudyPlanModalOptions = {}): void {
    if (options.tab) {
      modalTab.value = options.tab
    } else {
      modalTab.value = 'workspace'
    }

    if (options.createNew) {
      createPlan()
      modalTab.value = 'workspace'
    } else if (options.planId && findPlan(options.planId)) {
      activePlanId.value = options.planId
    } else if (plans.value.length === 0 && modalTab.value === 'workspace') {
      createPlan()
    }
    modalOpen.value = true
  }

  function closeModal(): void {
    modalOpen.value = false
  }

  function hideFloating(): void {
    floatingHidden.value = true
  }

  function showFloating(): void {
    floatingHidden.value = false
  }

  function createPlan(): StudyPlan {
    const draft = createDraftPlan(Date.now())
    plans.value = [draft, ...plans.value]
    activePlanId.value = draft.id
    persist()
    return draft
  }

  function duplicatePlan(id: string): StudyPlan | null {
    const source = findPlan(id)
    if (!source) return null
    const copy = duplicatePlanAsDraft(source, Date.now())
    plans.value = [copy, ...plans.value]
    activePlanId.value = copy.id
    modalTab.value = 'workspace'
    persist()
    return copy
  }

  function selectPlan(id: string): void {
    if (findPlan(id)) {
      activePlanId.value = id
    }
  }

  function deletePlan(id: string): void {
    const next = plans.value.filter(p => p.id !== id)
    plans.value = next
    if (activePlanId.value === id) {
      activePlanId.value = next[0]?.id ?? null
    }
    persist()
    syncPetIdleIfNoneRunning()
  }

  function updatePlan(
    id: string,
    patch: Partial<
      Pick<
        StudyPlan,
        | 'title'
        | 'goalDetail'
        | 'endAt'
        | 'remindWithPet'
        | 'rating'
        | 'completionRate'
        | 'focusTags'
        | 'selfEvalNote'
        | 'gains'
        | 'issues'
        | 'nextActions'
      >
    >,
  ): void {
    patchPlan(id, plan => {
      if (patch.title !== undefined) plan.title = patch.title
      if (patch.goalDetail !== undefined) plan.goalDetail = patch.goalDetail
      if (patch.endAt !== undefined) plan.endAt = patch.endAt
      if (patch.remindWithPet !== undefined) plan.remindWithPet = patch.remindWithPet
      if (patch.rating !== undefined) plan.rating = Math.max(1, Math.min(5, Math.round(patch.rating)))
      if (patch.completionRate !== undefined) {
        plan.completionRate = Math.max(0, Math.min(100, Math.round(patch.completionRate)))
      }
      if (patch.focusTags !== undefined) plan.focusTags = [...patch.focusTags]
      if (patch.selfEvalNote !== undefined) plan.selfEvalNote = patch.selfEvalNote
      if (patch.gains !== undefined) plan.gains = patch.gains
      if (patch.issues !== undefined) plan.issues = patch.issues
      if (patch.nextActions !== undefined) plan.nextActions = patch.nextActions
    })
  }

  function addChecklistItem(id: string, rawText: string): void {
    const text = rawText.trim()
    if (!text) return
    patchPlan(id, plan => {
      plan.checklist.push({
        id: `chk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        text,
        done: false,
      })
    })
  }

  function toggleChecklistItem(id: string, itemId: string): void {
    patchPlan(id, plan => {
      const target = plan.checklist.find(c => c.id === itemId)
      if (target) target.done = !target.done
    })
  }

  function removeChecklistItem(id: string, itemId: string): void {
    patchPlan(id, plan => {
      plan.checklist = plan.checklist.filter(c => c.id !== itemId)
    })
  }

  function setQuickEndTime(id: string, minutes: number): void {
    const clampedMins = Math.max(1, Math.round(minutes))
    const now = Date.now()
    const endAt = Math.floor((now + clampedMins * 60_000) / 1000) * 1000
    updatePlan(id, { endAt })
  }

  function goToStep2(id: string): StepValidationResult {
    const plan = findPlan(id)
    if (!plan) return { ok: false, message: '计划不存在' }
    const check = validateStepAdvance({ ...plan, step: 1 }, Date.now())
    if (!check.ok) return check
    patchPlan(id, p => {
      p.step = 2
      if (p.endAt === null || p.endAt <= Date.now()) {
        p.endAt = Math.floor((Date.now() + 25 * 60_000) / 1000) * 1000
      }
      if (p.status === 'completed') p.status = 'draft'
    })
    return { ok: true }
  }

  function startExecution(id: string): StepValidationResult {
    const plan = findPlan(id)
    if (!plan) return { ok: false, message: '计划不存在' }
    const now = Date.now()
    const check = validateStepAdvance({ ...plan, step: 2 }, now)
    if (!check.ok) return check
    patchPlan(id, p => {
      p.startedAt = now
      p.status = 'running'
      p.step = 3
      p.reminderTriggeredAt = null
      p.reminderDismissedAt = null
    })
    // 启动执行后自动关闭大弹窗，无缝交接给可拖动迷你浮窗 + AI 桌宠陪伴
    floatingHidden.value = false
    modalOpen.value = false
    if (plan.remindWithPet) {
      emitPlanStarted(plan.title.trim(), formatEndTimeLabel(plan.endAt, now))
    }
    return { ok: true }
  }

  function snoozePlan(id: string, minutes: number = PLAN_REMINDER_SNOOZE_MINUTES): void {
    const now = Date.now()
    const extraMs = Math.max(1, Math.round(minutes)) * 60_000
    const updated = patchPlan(id, p => {
      const base = p.endAt !== null && p.endAt > now ? p.endAt : now
      p.endAt = base + extraMs
      if (p.startedAt === null) p.startedAt = now
      p.status = 'running'
      p.step = 3
      p.reminderTriggeredAt = null
      p.reminderDismissedAt = null
    })
    floatingHidden.value = false
    if (updated?.remindWithPet) {
      emitPlanStarted(updated.title.trim(), formatEndTimeLabel(updated.endAt, now))
    }
  }

  function enterEvaluation(id: string): void {
    const now = Date.now()
    patchPlan(id, p => {
      p.step = 4
      p.status = 'reviewing'
      if (p.reminderDismissedAt === null && p.reminderTriggeredAt !== null) {
        p.reminderDismissedAt = now
      }
      if (p.checklist.length > 0 && !p.selfEvalNote.trim()) {
        const doneCount = p.checklist.filter(c => c.done).length
        p.completionRate = Math.round((doneCount / p.checklist.length) * 100)
      }
    })
    syncPetIdleIfNoneRunning()
  }

  function enterSummary(id: string): StepValidationResult {
    const plan = findPlan(id)
    if (!plan) return { ok: false, message: '计划不存在' }
    const check = validateStepAdvance({ ...plan, step: 4 }, Date.now())
    if (!check.ok) return check
    patchPlan(id, p => {
      p.step = 5
      p.status = 'reviewing'
    })
    return { ok: true }
  }

  function completePlan(id: string): StepValidationResult {
    const plan = findPlan(id)
    if (!plan) return { ok: false, message: '计划不存在' }
    const now = Date.now()
    const check = validateStepAdvance({ ...plan, step: 5 }, now)
    if (!check.ok) return check
    patchPlan(id, p => {
      p.step = 6
      p.status = 'completed'
      p.completedAt = now
      if (p.reminderDismissedAt === null && p.reminderTriggeredAt !== null) {
        p.reminderDismissedAt = now
      }
    })
    if (plan.remindWithPet) {
      emitPlanCompleted(plan.title.trim())
    }
    return { ok: true }
  }

  function jumpToStep(id: string, targetStep: PlanStep): StepValidationResult {
    const plan = findPlan(id)
    if (!plan) return { ok: false, message: '计划不存在' }
    if (targetStep === plan.step) return { ok: true }

    if (targetStep > plan.step) {
      if (targetStep === 2) return goToStep2(id)
      if (targetStep === 3) return startExecution(id)
      if (targetStep === 4) {
        enterEvaluation(id)
        return { ok: true }
      }
      if (targetStep === 5) return enterSummary(id)
      if (targetStep === 6) return completePlan(id)
    }

    patchPlan(id, p => {
      p.step = targetStep
      if (p.status === 'completed' && targetStep < 6) {
        p.status = targetStep <= 2 ? 'draft' : 'reviewing'
      }
    })
    return { ok: true }
  }

  function dismissReminder(id: string): void {
    const now = Date.now()
    patchPlan(id, p => {
      p.reminderDismissedAt = now
    })
  }

  function openPlanForReviewFromReminder(id: string): void {
    activePlanId.value = id
    enterEvaluation(id)
    modalTab.value = 'workspace'
    modalOpen.value = true
    scrollRequestSeq.value += 1
  }

  function requestScrollToPanel(): void {
    scrollRequestSeq.value += 1
  }

  function checkReminders(now: number = Date.now()): StudyPlan[] {
    nowMs.value = now
    const dueList = findDuePlansToRemind(plans.value, now)
    if (dueList.length === 0) return []
    floatingHidden.value = false
    for (const plan of dueList) {
      plan.status = 'due'
      plan.reminderTriggeredAt = now
      plan.reminderDismissedAt = null
      plan.updatedAt = now
      if (plan.remindWithPet) {
        emitPlanDue(plan.title.trim())
      }
    }
    persist()
    return dueList
  }

  function startTicker(): void {
    tickerUsers += 1
    if (tickerHandle !== null) return
    checkReminders(Date.now())
    tickerHandle = setInterval(() => {
      checkReminders(Date.now())
    }, 1000)
  }

  function stopTicker(): void {
    tickerUsers = Math.max(0, tickerUsers - 1)
    if (tickerUsers === 0 && tickerHandle !== null) {
      clearInterval(tickerHandle)
      tickerHandle = null
    }
  }

  watch(storageKey, () => {
    hydrate()
  }, { immediate: true })

  return {
    plans,
    activePlanId,
    activePlan,
    runningPlans,
    activeWorkflowPlans,
    completedPlans,
    activeReminderPlan,
    nowMs,
    scrollRequestSeq,
    modalOpen,
    modalTab,
    floatingHidden,
    openModal,
    closeModal,
    hideFloating,
    showFloating,
    createPlan,
    duplicatePlan,
    selectPlan,
    deletePlan,
    updatePlan,
    addChecklistItem,
    toggleChecklistItem,
    removeChecklistItem,
    setQuickEndTime,
    goToStep2,
    startExecution,
    snoozePlan,
    enterEvaluation,
    enterSummary,
    completePlan,
    jumpToStep,
    dismissReminder,
    openPlanForReviewFromReminder,
    requestScrollToPanel,
    checkReminders,
    startTicker,
    stopTicker,
  }
})
