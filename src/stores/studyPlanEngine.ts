// src/stores/studyPlanEngine.ts

export type PlanStep = 1 | 2 | 3 | 4 | 5 | 6
export type PlanStatus = 'draft' | 'running' | 'due' | 'reviewing' | 'completed'

export interface PlanChecklistItem {
  id: string
  text: string
  done: boolean
}

export interface StudyPlan {
  id: string
  title: string
  goalDetail: string
  checklist: PlanChecklistItem[]
  step: PlanStep
  status: PlanStatus
  createdAt: number
  updatedAt: number
  startedAt: number | null
  endAt: number | null
  remindWithPet: boolean
  reminderTriggeredAt: number | null
  reminderDismissedAt: number | null
  rating: number
  completionRate: number
  focusTags: string[]
  selfEvalNote: string
  gains: string
  issues: string
  nextActions: string
  completedAt: number | null
}

export type StepValidationResult = { ok: true } | { ok: false; message: string }

export const PLAN_QUICK_DURATIONS = [15, 25, 45, 60, 90] as const
export const PLAN_FOCUS_TAGS = [
  '高度专注',
  '稳步推进',
  '效率超预期',
  '偶有分心',
  '难度偏高',
  '时间偏紧',
] as const
export const PLAN_REMINDER_SNOOZE_MINUTES = 10

const STORAGE_PREFIX = 'ez-study-plans'

export function resolvePlanStorageKey(accountId: string | number | null | undefined): string {
  if (typeof accountId === 'number' && Number.isFinite(accountId)) {
    return `${STORAGE_PREFIX}:${accountId}`
  }
  const trimmed = typeof accountId === 'string' ? accountId.trim() : ''
  return `${STORAGE_PREFIX}:${trimmed || 'guest'}`
}

export function generatePlanId(now: number = Date.now()): string {
  const rand = Math.random().toString(36).slice(2, 8)
  return `plan-${now.toString(36)}-${rand}`
}

export function createDraftPlan(now: number = Date.now(), id: string = generatePlanId(now)): StudyPlan {
  return {
    id,
    title: '',
    goalDetail: '',
    checklist: [],
    step: 1,
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    startedAt: null,
    endAt: null,
    remindWithPet: true,
    reminderTriggeredAt: null,
    reminderDismissedAt: null,
    rating: 4,
    completionRate: 80,
    focusTags: [],
    selfEvalNote: '',
    gains: '',
    issues: '',
    nextActions: '',
    completedAt: null,
  }
}

export function duplicatePlanAsDraft(
  source: StudyPlan,
  now: number = Date.now(),
  id: string = generatePlanId(now),
): StudyPlan {
  return {
    ...createDraftPlan(now, id),
    title: source.title,
    goalDetail: source.goalDetail,
    remindWithPet: source.remindWithPet,
    checklist: source.checklist.map((item, idx) => ({
      id: `item-${now.toString(36)}-${idx}`,
      text: item.text,
      done: false,
    })),
  }
}

export function computeRemainingMs(endAt: number | null, now: number = Date.now()): number {
  if (endAt === null || !Number.isFinite(endAt)) return 0
  return Math.max(0, endAt - now)
}

export function formatCountdownClock(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000))
  const hours = Math.floor(totalSec / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const secs = totalSec % 60
  const mm = String(mins).padStart(2, '0')
  const ss = String(secs).padStart(2, '0')
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`
  }
  return `${mm}:${ss}`
}

export function computeExecutionProgress(
  startedAt: number | null,
  endAt: number | null,
  now: number = Date.now(),
): number {
  if (
    startedAt === null
    || endAt === null
    || !Number.isFinite(startedAt)
    || !Number.isFinite(endAt)
    || endAt <= startedAt
  ) {
    return 0
  }
  const ratio = (now - startedAt) / (endAt - startedAt)
  return Math.max(0, Math.min(100, Math.round(ratio * 100)))
}

export function toLocalDatetimeInputValue(epochMs: number): string {
  const d = new Date(epochMs)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${y}-${m}-${day}T${hh}:${mm}`
}

export function parseLocalDatetimeInputValue(raw: string): number | null {
  const trimmed = raw.trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(trimmed)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  const d = new Date(year, month - 1, day, hour, minute, 0, 0)
  if (
    d.getFullYear() !== year
    || d.getMonth() !== month - 1
    || d.getDate() !== day
    || d.getHours() !== hour
    || d.getMinutes() !== minute
  ) {
    return null
  }
  return d.getTime()
}

export function formatEndTimeLabel(epochMs: number | null, now: number = Date.now()): string {
  if (epochMs === null || !Number.isFinite(epochMs)) return '未设定'
  const target = new Date(epochMs)
  const base = new Date(now)
  const hh = String(target.getHours()).padStart(2, '0')
  const mm = String(target.getMinutes()).padStart(2, '0')
  const sameDay =
    target.getFullYear() === base.getFullYear()
    && target.getMonth() === base.getMonth()
    && target.getDate() === base.getDate()
  if (sameDay) return `今天 ${hh}:${mm}`

  const tomorrow = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1)
  const isTomorrow =
    target.getFullYear() === tomorrow.getFullYear()
    && target.getMonth() === tomorrow.getMonth()
    && target.getDate() === tomorrow.getDate()
  if (isTomorrow) return `明天 ${hh}:${mm}`

  return `${target.getMonth() + 1}月${target.getDate()}日 ${hh}:${mm}`
}

export function validateStepAdvance(plan: StudyPlan, now: number = Date.now()): StepValidationResult {
  if (plan.step === 1) {
    if (!plan.title.trim()) {
      return { ok: false, message: '请先填写学习目标名称' }
    }
    return { ok: true }
  }

  if (plan.step === 2) {
    if (!plan.title.trim()) {
      return { ok: false, message: '请先返回第一步填写学习目标名称' }
    }
    if (plan.endAt === null || !Number.isFinite(plan.endAt) || plan.endAt <= now) {
      return { ok: false, message: '请选择晚于当前时间的结束时间' }
    }
    return { ok: true }
  }

  if (plan.step === 3) {
    return { ok: true }
  }

  if (plan.step === 4) {
    if (!Number.isFinite(plan.rating) || plan.rating < 1 || plan.rating > 5) {
      return { ok: false, message: '请给出 1~5 星的自我评分' }
    }
    return { ok: true }
  }

  if (plan.step === 5) {
    const hasContent = Boolean(
      plan.gains.trim() || plan.issues.trim() || plan.nextActions.trim(),
    )
    if (!hasContent) {
      return { ok: false, message: '请至少填写一项总结复盘内容（主要收获、问题反思或下一步改进）' }
    }
    return { ok: true }
  }

  return { ok: true }
}

export function findDuePlansToRemind(
  plans: readonly StudyPlan[],
  now: number = Date.now(),
): StudyPlan[] {
  return plans.filter(
    plan =>
      plan.status === 'running'
      && plan.endAt !== null
      && Number.isFinite(plan.endAt)
      && plan.endAt <= now
      && plan.reminderTriggeredAt === null,
  )
}

export function serializePlans(plans: readonly StudyPlan[]): string {
  return JSON.stringify(plans)
}

const VALID_STEPS = new Set<number>([1, 2, 3, 4, 5, 6])
const VALID_STATUS = new Set<string>(['draft', 'running', 'due', 'reviewing', 'completed'])

function asOptNum(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function parseChecklist(raw: unknown): PlanChecklistItem[] {
  if (!Array.isArray(raw)) return []
  const items: PlanChecklistItem[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const o = item as Record<string, unknown>
    if (typeof o.id !== 'string' || typeof o.text !== 'string') continue
    items.push({ id: o.id, text: o.text, done: Boolean(o.done) })
  }
  return items
}

export function deserializePlans(raw: string | null): StudyPlan[] {
  if (!raw) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []

  const result: StudyPlan[] = []
  for (const entry of parsed) {
    if (!entry || typeof entry !== 'object') continue
    const o = entry as Record<string, unknown>
    if (typeof o.id !== 'string' || !o.id) continue
    if (typeof o.title !== 'string') continue
    if (typeof o.step !== 'number' || !VALID_STEPS.has(o.step)) continue
    if (typeof o.status !== 'string' || !VALID_STATUS.has(o.status)) continue

    const createdAt = asOptNum(o.createdAt) ?? Date.now()
    const updatedAt = asOptNum(o.updatedAt) ?? createdAt
    const rawRating = asOptNum(o.rating) ?? 4
    const rawCompletion = asOptNum(o.completionRate) ?? 80

    result.push({
      id: o.id,
      title: o.title,
      goalDetail: typeof o.goalDetail === 'string' ? o.goalDetail : '',
      checklist: parseChecklist(o.checklist),
      step: o.step as PlanStep,
      status: o.status as PlanStatus,
      createdAt,
      updatedAt,
      startedAt: asOptNum(o.startedAt),
      endAt: asOptNum(o.endAt),
      remindWithPet: typeof o.remindWithPet === 'boolean' ? o.remindWithPet : true,
      reminderTriggeredAt: asOptNum(o.reminderTriggeredAt),
      reminderDismissedAt: asOptNum(o.reminderDismissedAt),
      rating: Math.max(1, Math.min(5, Math.round(rawRating))),
      completionRate: Math.max(0, Math.min(100, Math.round(rawCompletion))),
      focusTags: Array.isArray(o.focusTags)
        ? o.focusTags.filter((t): t is string => typeof t === 'string')
        : [],
      selfEvalNote: typeof o.selfEvalNote === 'string' ? o.selfEvalNote : '',
      gains: typeof o.gains === 'string' ? o.gains : '',
      issues: typeof o.issues === 'string' ? o.issues : '',
      nextActions: typeof o.nextActions === 'string' ? o.nextActions : '',
      completedAt: asOptNum(o.completedAt),
    })
  }
  return result
}

/* ─── 可拖动悬浮窗坐标边界与时长滑块换算 ─── */

export interface FloatingPosition {
  x: number
  y: number
}

export interface RectSize {
  width: number
  height: number
}

export const PLAN_DURATION_MIN_MINUTES = 5
export const PLAN_DURATION_MAX_MINUTES = 180
export const PLAN_DURATION_DEFAULT_MINUTES = 25

export function clampFloatingPosition(
  pos: FloatingPosition,
  viewport: RectSize,
  box: RectSize,
  margin: number = 12,
): FloatingPosition {
  const safeMargin = Math.max(0, margin)
  const maxX = Math.max(safeMargin, viewport.width - box.width - safeMargin)
  const maxY = Math.max(safeMargin, viewport.height - box.height - safeMargin)
  const x = Number.isFinite(pos.x) ? Math.min(maxX, Math.max(safeMargin, Math.round(pos.x))) : safeMargin
  const y = Number.isFinite(pos.y) ? Math.min(maxY, Math.max(safeMargin, Math.round(pos.y))) : safeMargin
  return { x, y }
}

export function serializeFloatingPosition(pos: FloatingPosition): string {
  return JSON.stringify({ x: Math.round(pos.x), y: Math.round(pos.y) })
}

export function readStoredFloatingPosition(raw: string | null): FloatingPosition | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    if (
      typeof parsed.x === 'number'
      && Number.isFinite(parsed.x)
      && typeof parsed.y === 'number'
      && Number.isFinite(parsed.y)
    ) {
      return { x: parsed.x, y: parsed.y }
    }
    return null
  } catch {
    return null
  }
}

export function computeDurationMinutesUntil(
  endAt: number | null,
  now: number = Date.now(),
): number {
  if (endAt === null || !Number.isFinite(endAt)) return PLAN_DURATION_DEFAULT_MINUTES
  const rawMinutes = Math.round((endAt - now) / 60_000)
  return Math.max(PLAN_DURATION_MIN_MINUTES, Math.min(PLAN_DURATION_MAX_MINUTES, rawMinutes))
}
