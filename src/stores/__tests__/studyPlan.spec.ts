// src/stores/__tests__/studyPlan.spec.ts
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { petBus } from '../../services/petBus'
import { useStudyPlanStore } from '../studyPlan'

describe('useStudyPlanStore 多计划流转与到点提醒', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 13, 10, 0, 0, 0))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('完整走完 5 步闭环并归档，同时支持多计划并行独立提醒与桌宠事件', () => {
    const petStarted = vi.fn()
    const petDue = vi.fn()
    const petCompleted = vi.fn()
    const off1 = petBus.on('plan:started', petStarted)
    const off2 = petBus.on('plan:due', petDue)
    const off3 = petBus.on('plan:completed', petCompleted)

    const store = useStudyPlanStore()
    store.openModal({ createNew: true })
    expect(store.modalOpen).toBe(true)
    const planA = store.activePlan!
    store.updatePlan(planA.id, { title: '高数刷题 20 道', goalDetail: '第五章定积分' })
    store.addChecklistItem(planA.id, '完成前 10 题')
    store.addChecklistItem(planA.id, '整理错题')
    store.setQuickEndTime(planA.id, 15)

    const startRes = store.startExecution(planA.id)
    expect(startRes).toEqual({ ok: true })
    expect(store.activePlan?.step).toBe(3)
    expect(store.activePlan?.status).toBe('running')
    expect(store.modalOpen).toBe(false)
    expect(store.floatingHidden).toBe(false)
    expect(petStarted).toHaveBeenCalledTimes(1)

    // 同时建第二个更短时间的计划 B
    const planB = store.createPlan()
    store.updatePlan(planB.id, { title: '背 30 个核心词' })
    store.setQuickEndTime(planB.id, 5)
    expect(store.startExecution(planB.id)).toEqual({ ok: true })
    expect(store.runningPlans).toHaveLength(2)

    // 隐藏浮窗后，到点时应重新显示并触发桌宠提醒
    store.hideFloating()
    expect(store.floatingHidden).toBe(true)

    // 推进 5 分钟：仅计划 B 到点弹出提醒
    vi.advanceTimersByTime(5 * 60_000)
    store.checkReminders(Date.now())
    expect(store.activeReminderPlan?.id).toBe(planB.id)
    expect(store.activeReminderPlan?.status).toBe('due')
    expect(store.floatingHidden).toBe(false)
    expect(petDue).toHaveBeenCalledTimes(1)

    // 延长计划 B 10 分钟后提醒弹窗消失，重新恢复 running
    store.snoozePlan(planB.id, 10)
    expect(store.activeReminderPlan).toBeNull()
    expect(store.plans.find(p => p.id === planB.id)?.status).toBe('running')

    // 从提醒入口切入评价会自动打开全局弹窗
    store.openPlanForReviewFromReminder(planA.id)
    expect(store.modalOpen).toBe(true)
    expect(store.activePlan?.step).toBe(4)

    // 勾选子项并更新评价 -> 复盘 -> 归档
    const firstItemId = store.plans.find(p => p.id === planA.id)!.checklist[0]!.id
    store.toggleChecklistItem(planA.id, firstItemId)
    store.enterEvaluation(planA.id)
    expect(store.plans.find(p => p.id === planA.id)?.completionRate).toBe(50)

    store.updatePlan(planA.id, { rating: 5, focusTags: ['高度专注'], selfEvalNote: '节奏很稳' })
    store.enterSummary(planA.id)
    expect(store.plans.find(p => p.id === planA.id)?.step).toBe(5)

    // 空复盘应被拦截
    expect(store.completePlan(planA.id).ok).toBe(false)

    store.updatePlan(planA.id, { gains: '定积分换元更熟练', nextActions: '明天复刷错题' })
    expect(store.completePlan(planA.id)).toEqual({ ok: true })
    expect(store.completedPlans.map(p => p.id)).toEqual([planA.id])
    expect(store.plans.find(p => p.id === planA.id)?.step).toBe(6)
    expect(petCompleted).toHaveBeenCalledTimes(1)

    off1()
    off2()
    off3()
  })

  it('dismissReminder 关闭提醒后不再重复弹窗，且保留 due 状态标记', () => {
    const store = useStudyPlanStore()
    const p = store.createPlan()
    store.updatePlan(p.id, { title: '阅读理解 2 篇', remindWithPet: false })
    store.setQuickEndTime(p.id, 1)
    store.startExecution(p.id)

    vi.advanceTimersByTime(60_000)
    store.checkReminders(Date.now())
    expect(store.activeReminderPlan?.id).toBe(p.id)

    store.dismissReminder(p.id)
    expect(store.activeReminderPlan).toBeNull()
    expect(store.plans.find(item => item.id === p.id)?.status).toBe('due')

    // 再次 tick 不会重复弹
    vi.advanceTimersByTime(60_000)
    store.checkReminders(Date.now())
    expect(store.activeReminderPlan).toBeNull()
  })
})
