// src/components/practice/answerCardPagination.ts
import {
  CORE_QUESTION_TYPE_OPTIONS,
  TYPE_ESSAY,
  type CardState,
  type QuestionTypeFilter,
} from '../../api/practice/answer'

export const ANSWER_CARD_PAGE_SIZE = 20

export interface AnswerCardFilterTab {
  value: QuestionTypeFilter
  label: string
  count: number
}

export interface AnswerCardPageSlice<T> {
  page: number
  pageSize: number
  total: number
  totalPages: number
  startIndex: number
  endIndex: number
  items: T[]
  hasPrev: boolean
  hasNext: boolean
}

export type PageToken = number | 'ellipsis'

export type NextPickStrategy = 'seq-unanswered' | 'smart' | 'deck-loop'

export interface NextPickResult {
  questionId: number | null
  allAnswered: boolean
}

/**
 * 构建题型筛选标签：固定包含「全部、单选、判断、多选、填空」；
 * 若当前题单存在简答题（type=5），再条件性追加「简答」，避免简答题不可筛选。
 */
export function buildTypeFilterTabs(
  cells: ReadonlyArray<{ type: number }>,
): AnswerCardFilterTab[] {
  const counts = new Map<number, number>()
  for (const cell of cells) {
    counts.set(cell.type, (counts.get(cell.type) ?? 0) + 1)
  }

  const tabs: AnswerCardFilterTab[] = [
    { value: null, label: '全部', count: cells.length },
    ...CORE_QUESTION_TYPE_OPTIONS.map(opt => ({
      value: opt.type as QuestionTypeFilter,
      label: opt.shortLabel,
      count: counts.get(opt.type) ?? 0,
    })),
  ]

  const essayCount = counts.get(TYPE_ESSAY) ?? 0
  if (essayCount > 0) {
    tabs.push({
      value: TYPE_ESSAY,
      label: '简答',
      count: essayCount,
    })
  }

  return tabs
}

export function filterCellsByType<T extends { type: number }>(
  cells: ReadonlyArray<T>,
  selectedType: QuestionTypeFilter,
): T[] {
  if (selectedType === null) return [...cells]
  return cells.filter(cell => cell.type === selectedType)
}

export function paginateAnswerCard<T>(
  cells: ReadonlyArray<T>,
  requestedPage: number,
  pageSize = ANSWER_CARD_PAGE_SIZE,
): AnswerCardPageSlice<T> {
  const safePageSize = Number.isFinite(pageSize) && pageSize > 0
    ? Math.floor(pageSize)
    : ANSWER_CARD_PAGE_SIZE
  const total = cells.length
  const totalPages = Math.max(1, Math.ceil(total / safePageSize))
  const normalized = Number.isFinite(requestedPage) ? Math.floor(requestedPage) : 1
  const page = Math.min(Math.max(1, normalized), totalPages)
  const start = (page - 1) * safePageSize
  const items = cells.slice(start, start + safePageSize)
  const startIndex = items.length > 0 ? start + 1 : 0
  const endIndex = start + items.length

  return {
    page,
    pageSize: safePageSize,
    total,
    totalPages,
    startIndex,
    endIndex,
    items,
    hasPrev: page > 1,
    hasNext: page < totalPages,
  }
}

export function findQuestionPage<T extends { questionId: number }>(
  cells: ReadonlyArray<T>,
  questionId: number | null,
  pageSize = ANSWER_CARD_PAGE_SIZE,
): number | null {
  if (questionId === null) return null
  const safePageSize = Number.isFinite(pageSize) && pageSize > 0
    ? Math.floor(pageSize)
    : ANSWER_CARD_PAGE_SIZE
  const idx = cells.findIndex(cell => cell.questionId === questionId)
  if (idx < 0) return null
  return Math.floor(idx / safePageSize) + 1
}

/**
 * 单行紧凑页码列表（最多 5 个槽位，绝不换行）：
 * - <= 5 页：全展示 [1..N]
 * - > 5 页：
 *   - 靠前（page <= 2）：[1, 2, 3, '…', N]
 *   - 靠后（page >= N - 1）：[1, '…', N-2, N-1, N]
 *   - 中间：[1, '…', page, '…', N]
 */
export function buildPageTokens(currentPage: number, totalPages: number): PageToken[] {
  if (totalPages <= 1) return [1]
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }

  const page = Math.min(Math.max(1, Math.floor(currentPage) || 1), totalPages)
  if (page <= 2) {
    return [1, 2, 3, 'ellipsis', totalPages]
  }
  if (page >= totalPages - 1) {
    return [1, 'ellipsis', totalPages - 2, totalPages - 1, totalPages]
  }
  return [1, 'ellipsis', page, 'ellipsis', totalPages]
}

/**
 * 在筛选后题单或专项题单（错题本/收藏本）内计算下一题：
 * - `seq-unanswered`: 顺序练习（题型筛选态），优先当前题之后下一道未答题，再绕回前面未答题；若全已答则标记 allAnswered。
 * - `smart`: 智能练习（题型筛选态），按 wrong -> idle -> pending -> correct 优先级就近选取（尽量避开当前题）。
 * - `deck-loop`: 专项本顺序流转（错题本/收藏本），按顺序推进到下一题，到末尾后平滑回到首题。
 */
export function pickNextQuestionInCells(
  cells: ReadonlyArray<{ questionId: number; state: CardState }>,
  currentId: number | null,
  strategy: NextPickStrategy,
): NextPickResult {
  if (cells.length === 0) {
    return { questionId: null, allAnswered: false }
  }

  const curIdx = currentId !== null
    ? cells.findIndex(c => c.questionId === currentId)
    : -1

  if (strategy === 'deck-loop') {
    if (curIdx < 0) return { questionId: cells[0]!.questionId, allAnswered: false }
    if (cells.length === 1) return { questionId: cells[0]!.questionId, allAnswered: false }
    const nextIdx = (curIdx + 1) % cells.length
    return { questionId: cells[nextIdx]!.questionId, allAnswered: false }
  }

  if (strategy === 'seq-unanswered') {
    const start = curIdx >= 0 ? curIdx + 1 : 0
    for (let i = start; i < cells.length; i++) {
      if (cells[i]!.state === 'idle') {
        return { questionId: cells[i]!.questionId, allAnswered: false }
      }
    }
    for (let i = 0; i < Math.min(start, cells.length); i++) {
      if (cells[i]!.state === 'idle' && cells[i]!.questionId !== currentId) {
        return { questionId: cells[i]!.questionId, allAnswered: false }
      }
    }
    if (curIdx >= 0 && cells[curIdx]!.state === 'idle') {
      return { questionId: cells[curIdx]!.questionId, allAnswered: false }
    }
    return { questionId: null, allAnswered: true }
  }

  // strategy === 'smart'
  const priorities: CardState[] = ['wrong', 'idle', 'pending', 'correct']
  const start = curIdx >= 0 ? curIdx + 1 : 0
  for (const state of priorities) {
    for (let i = start; i < cells.length; i++) {
      const candidate = cells[i]!
      if (candidate.state === state && candidate.questionId !== currentId) {
        return { questionId: candidate.questionId, allAnswered: false }
      }
    }
    for (let i = 0; i < Math.min(start, cells.length); i++) {
      const candidate = cells[i]!
      if (candidate.state === state && candidate.questionId !== currentId) {
        return { questionId: candidate.questionId, allAnswered: false }
      }
    }
  }

  return { questionId: cells[0]!.questionId, allAnswered: false }
}

/**
 * 在筛选后题单或专项题单内取上一题（支持首题绕回末题）。
 */
export function pickPrevQuestionInCells(
  cells: ReadonlyArray<{ questionId: number }>,
  currentId: number | null,
): number | null {
  if (cells.length === 0) return null
  const curIdx = currentId !== null
    ? cells.findIndex(c => c.questionId === currentId)
    : -1
  if (curIdx < 0) return cells[0]!.questionId
  if (cells.length === 1) return cells[0]!.questionId
  const prevIdx = curIdx > 0 ? curIdx - 1 : cells.length - 1
  return cells[prevIdx]!.questionId
}
