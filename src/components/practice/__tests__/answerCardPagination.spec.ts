// src/components/practice/__tests__/answerCardPagination.spec.ts
import { describe, expect, it } from 'vitest'
import {
  parseQuestionTypeFilter,
  questionTypeLabel,
  questionTypeShortLabel,
  TYPE_BLANK,
  TYPE_ESSAY,
  TYPE_JUDGE,
  TYPE_MULTI,
  TYPE_SINGLE,
  type CardState,
} from '../../../api/practice/answer'
import {
  ANSWER_CARD_PAGE_SIZE,
  buildPageTokens,
  buildTypeFilterTabs,
  filterCellsByType,
  findQuestionPage,
  paginateAnswerCard,
  pickNextQuestionInCells,
  pickPrevQuestionInCells,
} from '../answerCardPagination'

function makeCells(count: number, typeFn: (i: number) => number = () => TYPE_SINGLE) {
  return Array.from({ length: count }, (_, i) => ({
    index: i + 1,
    questionId: 1000 + i + 1,
    type: typeFn(i),
    state: 'idle' as CardState,
  }))
}

describe('answer.ts 题型标签与筛选参数解析', () => {
  it('正确返回 5 类题型全称与简称', () => {
    expect(questionTypeLabel(TYPE_SINGLE)).toBe('单选题')
    expect(questionTypeLabel(TYPE_JUDGE)).toBe('判断题')
    expect(questionTypeLabel(TYPE_MULTI)).toBe('多选题')
    expect(questionTypeLabel(TYPE_BLANK)).toBe('填空题')
    expect(questionTypeLabel(TYPE_ESSAY)).toBe('简答题')
    expect(questionTypeShortLabel(TYPE_JUDGE)).toBe('判断')
    expect(questionTypeLabel(99)).toBe('题型 99')
  })

  it('parseQuestionTypeFilter 仅接受合法题型枚举，非法值回退 null', () => {
    expect(parseQuestionTypeFilter('1')).toBe(TYPE_SINGLE)
    expect(parseQuestionTypeFilter('3')).toBe(TYPE_JUDGE)
    expect(parseQuestionTypeFilter(['2'])).toBe(TYPE_MULTI)
    expect(parseQuestionTypeFilter('4')).toBe(TYPE_BLANK)
    expect(parseQuestionTypeFilter('5')).toBe(TYPE_ESSAY)
    expect(parseQuestionTypeFilter('')).toBeNull()
    expect(parseQuestionTypeFilter('99')).toBeNull()
    expect(parseQuestionTypeFilter(undefined)).toBeNull()
  })
})

describe('buildTypeFilterTabs & filterCellsByType', () => {
  it('按「全部、单选、判断、多选、填空」顺序生成筛选标签，不含简答题时不显示简答', () => {
    const cells = [
      ...makeCells(3, () => TYPE_SINGLE),
      ...makeCells(2, () => TYPE_MULTI),
      ...makeCells(4, () => TYPE_JUDGE),
      ...makeCells(1, () => TYPE_BLANK),
    ]
    const tabs = buildTypeFilterTabs(cells)
    expect(tabs.map(t => [t.label, t.value, t.count])).toEqual([
      ['全部', null, 10],
      ['单选', TYPE_SINGLE, 3],
      ['判断', TYPE_JUDGE, 4],
      ['多选', TYPE_MULTI, 2],
      ['填空', TYPE_BLANK, 1],
    ])
  })

  it('包含简答题时条件性追加「简答」标签', () => {
    const cells = [
      ...makeCells(2, () => TYPE_SINGLE),
      ...makeCells(3, () => TYPE_ESSAY),
    ]
    const tabs = buildTypeFilterTabs(cells)
    expect(tabs.map(t => t.label)).toEqual(['全部', '单选', '判断', '多选', '填空', '简答'])
    expect(tabs[tabs.length - 1]).toEqual({ value: TYPE_ESSAY, label: '简答', count: 3 })
  })

  it('filterCellsByType 在 null 时返回全部，指定题型时精确过滤', () => {
    const cells = makeCells(8, i => [TYPE_SINGLE, TYPE_JUDGE, TYPE_MULTI, TYPE_BLANK][i % 4]!)
    expect(filterCellsByType(cells, null)).toHaveLength(8)
    expect(filterCellsByType(cells, TYPE_JUDGE)).toHaveLength(2)
    expect(filterCellsByType(cells, TYPE_JUDGE).every(c => c.type === TYPE_JUDGE)).toBe(true)
    expect(filterCellsByType(cells, TYPE_ESSAY)).toHaveLength(0)
  })
})

describe('paginateAnswerCard & findQuestionPage（每页 20 题）', () => {
  it('默认每页 20 题，覆盖 0/20/21/40/124（最后一页不足 20 题按实际数量显示）边界', () => {
    expect(ANSWER_CARD_PAGE_SIZE).toBe(20)

    const empty = paginateAnswerCard([], 1)
    expect(empty).toMatchObject({ page: 1, totalPages: 1, total: 0, startIndex: 0, endIndex: 0, hasPrev: false, hasNext: false })
    expect(empty.items).toHaveLength(0)

    const p20 = paginateAnswerCard(makeCells(20), 1)
    expect(p20).toMatchObject({ page: 1, totalPages: 1, startIndex: 1, endIndex: 20, hasPrev: false, hasNext: false })
    expect(p20.items).toHaveLength(20)

    const p21Page1 = paginateAnswerCard(makeCells(21), 1)
    expect(p21Page1).toMatchObject({ page: 1, totalPages: 2, startIndex: 1, endIndex: 20, hasPrev: false, hasNext: true })
    expect(p21Page1.items).toHaveLength(20)

    const p21Page2 = paginateAnswerCard(makeCells(21), 2)
    expect(p21Page2).toMatchObject({ page: 2, totalPages: 2, startIndex: 21, endIndex: 21, hasPrev: true, hasNext: false })
    expect(p21Page2.items).toHaveLength(1)

    const p124Last = paginateAnswerCard(makeCells(124), 99)
    expect(p124Last).toMatchObject({ page: 7, totalPages: 7, startIndex: 121, endIndex: 124, hasPrev: true, hasNext: false })
    expect(p124Last.items).toHaveLength(4)
  })

  it('findQuestionPage 精确映射第 20 题到第 1 页、第 21 题到第 2 页、第 51 题到第 3 页', () => {
    const cells = makeCells(124)
    expect(findQuestionPage(cells, 1001)).toBe(1)
    expect(findQuestionPage(cells, 1020)).toBe(1)
    expect(findQuestionPage(cells, 1021)).toBe(2)
    expect(findQuestionPage(cells, 1051)).toBe(3)
    expect(findQuestionPage(cells, 1124)).toBe(7)
    expect(findQuestionPage(cells, 9999)).toBeNull()
    expect(findQuestionPage(cells, null)).toBeNull()
  })

  it('buildPageTokens 严格单行省略（最多 5 个槽位，> 5 页用省略号折叠，不换行）', () => {
    expect(buildPageTokens(1, 5)).toEqual([1, 2, 3, 4, 5])
    expect(buildPageTokens(1, 7)).toEqual([1, 2, 3, 'ellipsis', 7])
    expect(buildPageTokens(4, 7)).toEqual([1, 'ellipsis', 4, 'ellipsis', 7])
    expect(buildPageTokens(7, 7)).toEqual([1, 'ellipsis', 5, 6, 7])
    expect(buildPageTokens(1, 12)).toEqual([1, 2, 3, 'ellipsis', 12])
    expect(buildPageTokens(6, 12)).toEqual([1, 'ellipsis', 6, 'ellipsis', 12])
    expect(buildPageTokens(12, 12)).toEqual([1, 'ellipsis', 10, 11, 12])
    for (let p = 1; p <= 20; p++) {
      expect(buildPageTokens(p, 20).length).toBeLessThanOrEqual(5)
    }
  })
})

describe('pickNextQuestionInCells & pickPrevQuestionInCells', () => {
  it('seq-unanswered 优先向后找未答题，再绕回前面；全答完返回 allAnswered=true', () => {
    const cells = [
      { questionId: 1, state: 'idle' as CardState },
      { questionId: 2, state: 'correct' as CardState },
      { questionId: 3, state: 'idle' as CardState },
    ]
    expect(pickNextQuestionInCells(cells, 2, 'seq-unanswered')).toEqual({ questionId: 3, allAnswered: false })
    expect(pickNextQuestionInCells(cells, 3, 'seq-unanswered')).toEqual({ questionId: 1, allAnswered: false })

    const doneCells = [
      { questionId: 1, state: 'correct' as CardState },
      { questionId: 2, state: 'wrong' as CardState },
    ]
    expect(pickNextQuestionInCells(doneCells, 1, 'seq-unanswered')).toEqual({ questionId: null, allAnswered: true })
  })

  it('smart 在筛选范围内按 wrong -> idle -> pending -> correct 优先级推进且避开当前题', () => {
    const cells = [
      { questionId: 1, state: 'correct' as CardState },
      { questionId: 2, state: 'idle' as CardState },
      { questionId: 3, state: 'wrong' as CardState },
    ]
    expect(pickNextQuestionInCells(cells, 1, 'smart')).toEqual({ questionId: 3, allAnswered: false })
    expect(pickNextQuestionInCells(cells, 3, 'smart')).toEqual({ questionId: 2, allAnswered: false })
  })

  it('deck-loop 在错题本/收藏本中顺序循环推进，上一题反向循环', () => {
    const cells = [
      { questionId: 10, state: 'wrong' as CardState },
      { questionId: 20, state: 'wrong' as CardState },
      { questionId: 30, state: 'correct' as CardState },
    ]
    expect(pickNextQuestionInCells(cells, 10, 'deck-loop')).toEqual({ questionId: 20, allAnswered: false })
    expect(pickNextQuestionInCells(cells, 30, 'deck-loop')).toEqual({ questionId: 10, allAnswered: false })
    expect(pickPrevQuestionInCells(cells, 10)).toBe(30)
    expect(pickPrevQuestionInCells(cells, 20)).toBe(10)
  })
})
