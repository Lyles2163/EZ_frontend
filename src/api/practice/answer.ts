// src/api/practice/answer.ts
/**
 * 题目语义层：作答值 ↔ 上送的 JSON 文本、answerStatus ↔ 答题卡四态、自评闸门判据。
 *
 * 这里的 encode 是全模块**唯一**能产出 userAnswerJson 的地方。
 * 后端把它直写 MySQL json 列，并用严格 parse 拒多值文档与非有限数
 * （段 2 的独立审查就是抓在这个上面），所以字符串绝不能在别处手工拼。
 */
import { HttpError } from '../request'
import type { AnswerSubmitResult } from './types'

export const TYPE_SINGLE = 1
export const TYPE_MULTI = 2
export const TYPE_JUDGE = 3
export const TYPE_BLANK = 4
export const TYPE_ESSAY = 5

export type QuestionTypeCode =
  | typeof TYPE_SINGLE
  | typeof TYPE_MULTI
  | typeof TYPE_JUDGE
  | typeof TYPE_BLANK
  | typeof TYPE_ESSAY

/** 答题卡与刷题流题型筛选值：null 表示「全部」 */
export type QuestionTypeFilter = QuestionTypeCode | null

export interface QuestionTypeOption {
  type: QuestionTypeCode
  label: string
  shortLabel: string
}

/** 筛选条核心题型顺序：单选、判断、多选、填空（注意枚举值为 1/3/2/4） */
export const CORE_QUESTION_TYPE_OPTIONS: readonly QuestionTypeOption[] = [
  { type: TYPE_SINGLE, label: '单选题', shortLabel: '单选' },
  { type: TYPE_JUDGE, label: '判断题', shortLabel: '判断' },
  { type: TYPE_MULTI, label: '多选题', shortLabel: '多选' },
  { type: TYPE_BLANK, label: '填空题', shortLabel: '填空' },
] as const

export const ALL_QUESTION_TYPE_OPTIONS: readonly QuestionTypeOption[] = [
  ...CORE_QUESTION_TYPE_OPTIONS,
  { type: TYPE_ESSAY, label: '简答题', shortLabel: '简答' },
] as const

export function questionTypeLabel(type: number): string {
  switch (type) {
    case TYPE_SINGLE: return '单选题'
    case TYPE_MULTI: return '多选题'
    case TYPE_JUDGE: return '判断题'
    case TYPE_BLANK: return '填空题'
    case TYPE_ESSAY: return '简答题'
    default: return `题型 ${type}`
  }
}

export function questionTypeShortLabel(type: number): string {
  switch (type) {
    case TYPE_SINGLE: return '单选'
    case TYPE_MULTI: return '多选'
    case TYPE_JUDGE: return '判断'
    case TYPE_BLANK: return '填空'
    case TYPE_ESSAY: return '简答'
    default: return `题型${type}`
  }
}

export function parseQuestionTypeFilter(raw: unknown): QuestionTypeFilter {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  if (
    num === TYPE_SINGLE
    || num === TYPE_MULTI
    || num === TYPE_JUDGE
    || num === TYPE_BLANK
    || num === TYPE_ESSAY
  ) {
    return num
  }
  return null
}

export type AnswerValue = string | string[] | boolean | null

/**
 * 填空的两条渲染分支由 Task 2 的实测决定（见 spec 的更正段）：
 * 库里唯一那道填空是 `植物通过____作用…` / `["光合作用"]`，占位符数 == 槽数 → counted。
 * freeform 分支照旧实现，但样本量只有 1 道题，不足以把它当普适结论。
 */
export const BLANK_MODE: 'counted' | 'freeform' = 'counted'

const BLANK_MARKER = /_{2,}|（\s*）|\(\s*\)/g

function stripNonProseForBlanks(title: string): string {
  return title
    .replace(/```[\s\S]*?(?:```|$)/g, ' ')
    .replace(/~~~[\s\S]*?(?:~~~|$)/g, ' ')
    .replace(/`[^`\n]+`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/<img\b[^>]*>/gi, ' ')
}

/** counted 模式给出与槽数等长的空数组；数不出来返回 null，调用方退回自由文本。 */
export function blankSlots(title: string): string[] | null {
  if (BLANK_MODE !== 'counted') return null
  const found = stripNonProseForBlanks(title).match(BLANK_MARKER)
  return found && found.length ? found.map(() => '') : null
}

export function encodeUserAnswer(type: number, value: AnswerValue): string {
  switch (type) {
    case TYPE_SINGLE:
      if (typeof value !== 'string' || !value) throw new HttpError('单选题需要选择一个选项', 0)
      return JSON.stringify(value)
    case TYPE_MULTI: {
      if (!Array.isArray(value) || value.length === 0) throw new HttpError('多选题至少选择一个选项', 0)
      if (!value.every(v => typeof v === 'string' && v)) throw new HttpError('多选题的选项键不合法', 0)
      // 排序：["B","A"] 与 ["A","B"] 是同一个答案，判分口径不该跟着点击顺序走
      return JSON.stringify([...value].sort())
    }
    case TYPE_JUDGE:
      if (typeof value !== 'boolean') throw new HttpError('判断题需要选择"对"或"错"', 0)
      return JSON.stringify(value)
    case TYPE_BLANK: {
      if (!Array.isArray(value) || !value.every(v => typeof v === 'string')) {
        throw new HttpError('填空题答案格式不合法', 0)
      }
      const trimmed = value.map(v => v.trim())
      if (!trimmed.some(v => v)) throw new HttpError('填空题至少填一个空', 0)
      return JSON.stringify(trimmed)
    }
    case TYPE_ESSAY:
      if (typeof value !== 'string' || !value.trim()) throw new HttpError('简答题请先作答', 0)
      return JSON.stringify(value.trim())
    default:
      throw new HttpError(`未知题型 ${String(type)}`, 0)
  }
}

/** 把 lastUserAnswerJson 解回控件态。坏数据一律回 null（当未作答），绝不抛。 */
export function decodeUserAnswer(type: number, json: string | null): AnswerValue {
  if (json === null || json === '') return null
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return null
  }
  const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === 'string')
  switch (type) {
    case TYPE_SINGLE:
      return typeof parsed === 'string' && parsed ? parsed : null
    case TYPE_MULTI:
      // 空数组回 null：[] 会被 encode 拒，回填成 [] 等于给一题注定失败的态
      return strings(parsed) && parsed.length ? parsed : null
    case TYPE_JUDGE:
      return typeof parsed === 'boolean' ? parsed : null
    case TYPE_BLANK:
      return strings(parsed) ? parsed : null
    case TYPE_ESSAY:
      return typeof parsed === 'string' ? parsed : null
    default:
      return null
  }
}

/**
 * 进入一题时的默认作答值。
 * 填空给的是"槽数"，QuestionBody 与 submit 都从这一个来源取，
 * 两处各数一遍迟早数出不同的结果（后端逐位比对，长度错了就是答案错了）。
 */
export function initialModel(type: number, title: string): AnswerValue {
  if (type === TYPE_MULTI) return []
  if (type === TYPE_BLANK) return blankSlots(title) ?? ['']
  return null
}

export type CardState = 'idle' | 'correct' | 'wrong' | 'pending'

export function cardState(status: number | null): CardState {
  switch (status) {
    case 1: return 'correct'
    case 2: return 'wrong'
    case 3: return 'pending'
    default: return 'idle'
  }
}

export function cardStateAfterSubmit(r: AnswerSubmitResult): CardState {
  // 顺序不能反：那一刻 isCorrect 是 null，`r.isCorrect ? … : 'wrong'` 会把待自评答成"错"
  if (r.needSelfJudge) return 'pending'
  return r.isCorrect ? 'correct' : 'wrong'
}

/**
 * 两个条件缺一不可：状态是待自评，且后端给了 recordId。
 * pendingRecordId 为 null 的题（考试来源的作答）没有自评入口，硬点只会吃一个 40000。
 */
export function canSelfJudge(status: number | null, pendingRecordId: number | null): boolean {
  return status === 3 && pendingRecordId !== null
}

/** 后端 validateSubmit 对负数回 40000"单题用时不能为负"；NaN/Infinity 也不能上送。 */
export function clampDuration(ms: number): number {
  if (!Number.isFinite(ms) || ms < 0) return 0
  return Math.round(ms)
}

function parseCachedJudgeBool(raw: string): boolean | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (parsed === true) return true
  if (parsed === false) return false
  if (typeof parsed === 'string') {
    const lower = parsed.trim().toLowerCase()
    if (lower === 'true') return true
    if (lower === 'false') return false
  }
  return null
}

/**
 * 使用本地缓存的标准答案 JSON 做客观题即时判分：
 * - 支持单选 / 多选 / 判断 / 填空；
 * - 简答题、缓存答案缺失或格式异常一律返回 null，由调用方安全回退原有后端判题。
 */
export function gradeAnswerWithCache(
  type: number,
  value: AnswerValue,
  correctAnswerJson: string | null | undefined,
): boolean | null {
  const raw = (correctAnswerJson ?? '').trim()
  if (!raw) return null

  if (type === TYPE_JUDGE) {
    if (typeof value !== 'boolean') return null
    const expected = parseCachedJudgeBool(raw)
    return expected === null ? null : value === expected
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }

  switch (type) {
    case TYPE_SINGLE: {
      if (typeof value !== 'string' || !value.trim()) return null
      if (typeof parsed !== 'string' || !parsed.trim()) return null
      return value.trim().toUpperCase() === parsed.trim().toUpperCase()
    }
    case TYPE_MULTI: {
      if (!Array.isArray(value) || value.length === 0) return null
      if (!value.every(v => typeof v === 'string' && v.trim().length > 0)) return null
      if (
        !Array.isArray(parsed)
        || parsed.length === 0
        || !parsed.every(v => typeof v === 'string' && v.trim().length > 0)
      ) {
        return null
      }
      const userKeys = [...new Set(value.map(v => v.trim().toUpperCase()))].sort()
      const expectedKeys = [...new Set(parsed.map(v => v.trim().toUpperCase()))].sort()
      return (
        userKeys.length === expectedKeys.length
        && userKeys.every((k, i) => k === expectedKeys[i])
      )
    }
    case TYPE_BLANK: {
      if (!Array.isArray(value) || !value.every(v => typeof v === 'string')) return null
      if (!Array.isArray(parsed) || parsed.length === 0) return null
      const expectedSlots: string[][] = []
      for (const slot of parsed) {
        if (typeof slot === 'string') {
          const normalized = slot.trim().toLowerCase()
          if (!normalized) return null
          expectedSlots.push([normalized])
        } else if (Array.isArray(slot) && slot.length > 0) {
          const candidates: string[] = []
          for (const candidate of slot) {
            if (typeof candidate !== 'string') return null
            const normalized = candidate.trim().toLowerCase()
            if (!normalized) return null
            candidates.push(normalized)
          }
          expectedSlots.push(candidates)
        } else {
          return null
        }
      }
      if (value.length !== expectedSlots.length) return false
      return expectedSlots.every((candidates, idx) => {
        const userSlot = (value[idx] ?? '').trim().toLowerCase()
        return candidates.includes(userSlot)
      })
    }
    case TYPE_ESSAY:
    default:
      return null
  }
}
