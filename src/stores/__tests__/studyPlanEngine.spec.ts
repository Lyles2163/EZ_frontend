// src/stores/__tests__/studyPlanEngine.spec.ts
import { describe, expect, it } from 'vitest'
import {
  clampFloatingPosition,
  computeDurationMinutesUntil,
  computeExecutionProgress,
  computeRemainingMs,
  createDraftPlan,
  deserializePlans,
  duplicatePlanAsDraft,
  findDuePlansToRemind,
  formatCountdownClock,
  parseLocalDatetimeInputValue,
  readStoredFloatingPosition,
  resolvePlanStorageKey,
  serializeFloatingPosition,
  serializePlans,
  toLocalDatetimeInputValue,
  validateStepAdvance,
} from '../studyPlanEngine'

describe('resolvePlanStorageKey', () => {
  it('按用户标识生成独立存储 key，缺省回落 guest', () => {
    expect(resolvePlanStorageKey(42)).toBe('ez-study-plans:42')
    expect(resolvePlanStorageKey('alice')).toBe('ez-study-plans:alice')
    expect(resolvePlanStorageKey('  ')).toBe('ez-study-plans:guest')
    expect(resolvePlanStorageKey(null)).toBe('ez-study-plans:guest')
  })
})

describe('时间计算与格式化', () => {
  it('computeRemainingMs 不会返回负数', () => {
    expect(computeRemainingMs(null, 1000)).toBe(0)
    expect(computeRemainingMs(5000, 2000)).toBe(3000)
    expect(computeRemainingMs(1000, 2000)).toBe(0)
  })

  it('formatCountdownClock 小于 1 小时输出 MM:SS，满 1 小时输出 HH:MM:SS', () => {
    expect(formatCountdownClock(0)).toBe('00:00')
    expect(formatCountdownClock(65_000)).toBe('01:05')
    expect(formatCountdownClock(3_661_000)).toBe('01:01:01')
  })

  it('computeExecutionProgress 在 [0, 100] 范围内计算进度', () => {
    expect(computeExecutionProgress(null, 1000, 500)).toBe(0)
    expect(computeExecutionProgress(1000, 5000, 1000)).toBe(0)
    expect(computeExecutionProgress(1000, 5000, 3000)).toBe(50)
    expect(computeExecutionProgress(1000, 5000, 9000)).toBe(100)
  })

  it('datetime-local 互转保持年月日时分一致', () => {
    const sample = new Date(2026, 11, 13, 14, 35, 0, 0).getTime()
    const formatted = toLocalDatetimeInputValue(sample)
    expect(formatted).toBe('2026-12-13T14:35')
    expect(parseLocalDatetimeInputValue(formatted)).toBe(sample)
    expect(parseLocalDatetimeInputValue('')).toBeNull()
    expect(parseLocalDatetimeInputValue('invalid')).toBeNull()
  })
})

describe('validateStepAdvance 分步校验', () => {
  const now = 1_700_000_000_000

  it('Step 1 要求填写目标标题', () => {
    const draft = createDraftPlan(now, 'p1')
    expect(validateStepAdvance(draft, now).ok).toBe(false)
    draft.title = '完成高数第五章刷题'
    expect(validateStepAdvance(draft, now)).toEqual({ ok: true })
  })

  it('Step 2 要求结束时间晚于当前时刻', () => {
    const plan = { ...createDraftPlan(now, 'p1'), title: '背 50 个单词', step: 2 as const }
    expect(validateStepAdvance(plan, now).ok).toBe(false)
    expect(validateStepAdvance({ ...plan, endAt: now - 1000 }, now).ok).toBe(false)
    expect(validateStepAdvance({ ...plan, endAt: now + 60_000 }, now)).toEqual({ ok: true })
  })

  it('Step 5 要求至少填写一项总结复盘内容', () => {
    const plan = { ...createDraftPlan(now, 'p1'), title: '刷题', step: 5 as const }
    expect(validateStepAdvance(plan, now).ok).toBe(false)
    expect(validateStepAdvance({ ...plan, gains: '掌握了递归剪枝' }, now)).toEqual({ ok: true })
  })
})

describe('findDuePlansToRemind 到期筛选', () => {
  const now = 1_700_000_100_000

  it('仅筛选到达结束时间且尚未触发过提醒的 running 计划', () => {
    const runningNotDue = {
      ...createDraftPlan(now, 'p1'),
      title: '未到期',
      status: 'running' as const,
      endAt: now + 30_000,
    }
    const runningDue = {
      ...createDraftPlan(now, 'p2'),
      title: '已到期',
      status: 'running' as const,
      endAt: now - 1000,
    }
    const alreadyTriggered = {
      ...createDraftPlan(now, 'p3'),
      title: '已提醒过',
      status: 'running' as const,
      endAt: now - 5000,
      reminderTriggeredAt: now - 4000,
    }
    const completed = {
      ...createDraftPlan(now, 'p4'),
      title: '已完成',
      status: 'completed' as const,
      endAt: now - 10_000,
    }

    const due = findDuePlansToRemind([runningNotDue, runningDue, alreadyTriggered, completed], now)
    expect(due.map(p => p.id)).toEqual(['p2'])
  })
})

describe('序列化与复用草稿', () => {
  it('deserializePlans 安全忽略脏数据并还原合法计划', () => {
    const base = createDraftPlan(1_700_000_000_000, 'plan-1')
    base.title = '算法专项训练'
    base.checklist = [{ id: 'c1', text: '二叉树 3 题', done: true }]

    const raw = serializePlans([base])
    const restored = deserializePlans(raw)
    expect(restored).toHaveLength(1)
    expect(restored[0]!.title).toBe('算法专项训练')
    expect(restored[0]!.checklist[0]!.done).toBe(true)

    expect(deserializePlans(null)).toEqual([])
    expect(deserializePlans('not-json')).toEqual([])
    expect(deserializePlans(JSON.stringify([{ bad: true }, base]))).toHaveLength(1)
  })

  it('duplicatePlanAsDraft 重置执行态与清单勾选状态为新草稿', () => {
    const done = {
      ...createDraftPlan(1_700_000_000_000, 'old'),
      title: '英语阅读精练',
      goalDetail: '每天两篇真题',
      checklist: [{ id: 'c1', text: '精读第一篇', done: true }],
      step: 6 as const,
      status: 'completed' as const,
      gains: '长难句提速',
    }
    const next = duplicatePlanAsDraft(done, 1_700_000_500_000, 'new-id')
    expect(next.id).toBe('new-id')
    expect(next.step).toBe(1)
    expect(next.status).toBe('draft')
    expect(next.title).toBe('英语阅读精练')
    expect(next.checklist[0]!.done).toBe(false)
    expect(next.gains).toBe('')
  })
})

describe('拖拽浮窗边界与时长换算', () => {
  it('clampFloatingPosition 将坐标限制在视口安全边距内', () => {
    const vp = { width: 1280, height: 720 }
    const box = { width: 260, height: 64 }
    expect(clampFloatingPosition({ x: -50, y: -10 }, vp, box, 12)).toEqual({ x: 12, y: 12 })
    expect(clampFloatingPosition({ x: 1200, y: 700 }, vp, box, 12)).toEqual({ x: 1008, y: 644 })
    expect(clampFloatingPosition({ x: 400, y: 300 }, vp, box, 12)).toEqual({ x: 400, y: 300 })
  })

  it('readStoredFloatingPosition 还原合法坐标并拒绝脏数据', () => {
    const raw = serializeFloatingPosition({ x: 120, y: 240 })
    expect(readStoredFloatingPosition(raw)).toEqual({ x: 120, y: 240 })
    expect(readStoredFloatingPosition(null)).toBeNull()
    expect(readStoredFloatingPosition('bad')).toBeNull()
    expect(readStoredFloatingPosition(JSON.stringify({ x: 'a', y: 10 }))).toBeNull()
  })

  it('computeDurationMinutesUntil 将剩余时间映射到 [5, 180] 分钟滑块范围', () => {
    const now = 1_700_000_000_000
    expect(computeDurationMinutesUntil(null, now)).toBe(25)
    expect(computeDurationMinutesUntil(now + 2 * 60_000, now)).toBe(5)
    expect(computeDurationMinutesUntil(now + 45 * 60_000, now)).toBe(45)
    expect(computeDurationMinutesUntil(now + 300 * 60_000, now)).toBe(180)
  })
})
