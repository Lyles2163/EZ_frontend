import { describe, expect, it } from 'vitest'
import { difficultyText, formatStudyAnswer, shuffleCards } from '../study'
import { parseStudyQuestionPage } from '../types'

describe('practice study helpers', () => {
  it('formats all five question types cleanly with option labels', () => {
    const single = formatStudyAnswer({
      type: 1,
      answerJson: '"B"',
      options: [
        { optionKey: 'A', content: '80' },
        { optionKey: 'B', content: '443' },
      ],
    })
    expect(single.headline).toBe('B')
    expect(single.details).toEqual(['B. 443'])
    expect(single.correctKeys).toEqual(['B'])

    const multi = formatStudyAnswer({
      type: 2,
      answerJson: '["A","C"]',
      options: [
        { optionKey: 'A', content: 'TCP' },
        { optionKey: 'B', content: 'ICMP' },
        { optionKey: 'C', content: 'UDP' },
      ],
    })
    expect(multi.headline).toBe('A、C')
    expect(multi.details).toEqual(['A. TCP', 'C. UDP'])
    expect(multi.correctKeys).toEqual(['A', 'C'])

    expect(formatStudyAnswer({ type: 3, answerJson: 'true', options: [] }).headline).toBe('正确 ✓')
    expect(formatStudyAnswer({ type: 3, answerJson: 'false', options: [] }).headline).toBe('错误 ✕')

    const blank = formatStudyAnswer({
      type: 4,
      answerJson: '["三次",["四次","4次"]]',
      options: [],
    })
    expect(blank.headline).toBe('三次  |  四次 / 4次')
    expect(blank.details).toEqual(['第 1 空：三次', '第 2 空：四次 / 4次'])

    const essay = formatStudyAnswer({
      type: 5,
      answerJson: '"面向连接且提供可靠传输"',
      options: [],
    })
    expect(essay.headline).toBe('参考答案')
    expect(essay.details).toEqual(['面向连接且提供可靠传输'])
  })

  it('parses /practice/question/study response payload', () => {
    const page = parseStudyQuestionPage({
      pageNum: 1,
      pageSize: 20,
      total: 1,
      pages: 1,
      list: [
        {
          index: 1,
          questionId: 101,
          subjectId: 10,
          type: 1,
          typeName: '单选题',
          title: 'HTTP 默认端口？',
          options: [{ optionKey: 'A', content: '80' }],
          answerJson: '"A"',
          analysis: '默认 80 端口',
          difficulty: 1,
          tags: ['HTTP'],
          answerStatus: 0,
          favorited: true,
        },
      ],
    })
    expect(page.total).toBe(1)
    expect(page.list[0]?.answerJson).toBe('"A"')
    expect(page.list[0]?.favorited).toBe(true)
    expect(difficultyText(1)).toBe('简单')
    expect(difficultyText(3)).toBe('困难')
  })

  it('shuffles without mutating input array', () => {
    const origin = [1, 2, 3, 4, 5]
    const out = shuffleCards(origin)
    expect(origin).toEqual([1, 2, 3, 4, 5])
    expect([...out].sort((a, b) => a - b)).toEqual(origin)
  })
})
