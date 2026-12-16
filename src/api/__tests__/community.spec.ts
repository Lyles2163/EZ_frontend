import { describe, expect, it } from 'vitest'
import {
  MAX_ASSIGNMENT_QUESTIONS,
  classToneStyle,
  formatCompactHours,
  formatDateTimeShort,
  formatDurationZh,
  formatRelativeTimeZh,
  loadAuthedMediaUrl,
  parseAnswerDisplay,
  questionTypeLabel,
  splitCompactHours,
  splitDurationZh,
  toggleSelectAllBankQuestions,
  type QuestionBankPickVO,
} from '../community'

describe('community api formatters & helpers', () => {
  it('formats Chinese study/drill durations cleanly across seconds, minutes, and hours', () => {
    expect(formatDurationZh(0)).toBe('0秒')
    expect(formatDurationZh(45)).toBe('45秒')
    expect(formatDurationZh(600)).toBe('10分钟')
    expect(formatDurationZh(3600)).toBe('1小时')
    expect(formatDurationZh(5400)).toBe('1小时30分')
    expect(formatDurationZh(-12)).toBe('0秒')
  })

  it('formats compact hours badges for KPI tiles and podium cards', () => {
    expect(formatCompactHours(0)).toBe('0m')
    expect(formatCompactHours(30)).toBe('1m')
    expect(formatCompactHours(1500)).toBe('25m')
    expect(formatCompactHours(5400)).toBe('1.5h')
    expect(formatCompactHours(7200)).toBe('2.0h')

    expect(splitCompactHours(0)).toEqual({ value: 0, suffix: 'm', decimals: 0 })
    expect(splitCompactHours(780)).toEqual({ value: 13, suffix: 'm', decimals: 0 })
    expect(splitCompactHours(5400)).toEqual({ value: 1.5, suffix: 'h', decimals: 1 })
    expect(splitCompactHours(7200)).toEqual({ value: 2, suffix: 'h', decimals: 1 })

    expect(splitDurationZh(5400)).toEqual([
      { value: 1, suffix: '小时', decimals: 0 },
      { value: 30, suffix: '分', decimals: 0 },
    ])
  })

  it('formats relative Chinese timestamps for Moments feed and comments', () => {
    const now = new Date('2026-12-09T12:00:00Z').getTime()
    expect(formatRelativeTimeZh(now - 20_000, now)).toBe('刚刚')
    expect(formatRelativeTimeZh(now - 15 * 60_000, now)).toBe('15分钟前')
    expect(formatRelativeTimeZh(now - 3 * 3600_000, now)).toBe('3小时前')
    expect(formatRelativeTimeZh(now - 2 * 86400_000, now)).toBe('2天前')
    expect(formatRelativeTimeZh(now - 12 * 86400_000, now)).toMatch(/^\d{2}-\d{2}$/)
  })

  it('maps question types and parses answer JSON for all 5 question types', () => {
    expect(questionTypeLabel(1)).toBe('单选题')
    expect(questionTypeLabel(2)).toBe('多选题')
    expect(questionTypeLabel(3)).toBe('判断题')
    expect(questionTypeLabel(4)).toBe('填空题')
    expect(questionTypeLabel(5)).toBe('简答题')

    expect(parseAnswerDisplay(1, '"A"')).toBe('A')
    expect(parseAnswerDisplay(2, '["A","C"]')).toBe('A、C')
    expect(parseAnswerDisplay(3, 'true')).toBe('正确')
    expect(parseAnswerDisplay(3, 'false')).toBe('错误')
    expect(parseAnswerDisplay(4, '["CAS","自旋锁"]')).toBe('CAS / 自旋锁')
    expect(parseAnswerDisplay(5, '"使用线程池复用线程"')).toBe('使用线程池复用线程')
    expect(parseAnswerDisplay(1, null)).toBe('未作答')
  })

  it('resolves class cover tone palettes with fallback and formats deadlines', () => {
    expect(classToneStyle('indigo').accent).toBe('#818cf8')
    expect(classToneStyle('unknown-tone').accent).toBe('#f59e0b')
    expect(formatDateTimeShort(null)).toBe('不限截止')
    expect(formatDateTimeShort(new Date(2026, 11, 9, 20, 30).getTime())).toBe('12/09 20:30')
  })

  it('passes through external/data URLs and returns null for empty paths in loadAuthedMediaUrl', async () => {
    expect(await loadAuthedMediaUrl(null)).toBeNull()
    expect(await loadAuthedMediaUrl('   ')).toBeNull()
    expect(await loadAuthedMediaUrl('https://cdn.example.com/a.png')).toBe(
      'https://cdn.example.com/a.png',
    )
    expect(await loadAuthedMediaUrl('data:image/png;base64,AAAA')).toBe(
      'data:image/png;base64,AAAA',
    )
  })

  it('toggles select-all / unselect-all for bank questions while respecting assignment cap and other subjects', () => {
    const mk = (id: number, subjectId = 1): QuestionBankPickVO => ({
      id,
      subjectId,
      subjectName: `科目${subjectId}`,
      type: 1,
      title: `题目 ${id}`,
      difficulty: 1,
      options: [],
    })

    const visible = [mk(1), mk(2), mk(3)]
    const otherSubject = mk(99, 2)

    // 1. 全选当前列表，保留已有其他科目题目且不重复添加
    const step1 = toggleSelectAllBankQuestions({
      visible,
      picked: [otherSubject, mk(1)],
      customCount: 0,
    })
    expect(step1.action).toBe('selected_all')
    expect(step1.addedCount).toBe(2)
    expect(step1.nextPicked.map(q => q.id)).toEqual([99, 1, 2, 3])

    // 2. 当前列表已全选时再点，仅取消当前列表，保留其他科目题目
    const step2 = toggleSelectAllBankQuestions({
      visible,
      picked: step1.nextPicked,
      customCount: 0,
    })
    expect(step2.action).toBe('unselected_visible')
    expect(step2.removedCount).toBe(3)
    expect(step2.nextPicked.map(q => q.id)).toEqual([99])

    // 3. 超过单次练习上限时按剩余名额补满，且不会超出 MAX_ASSIGNMENT_QUESTIONS
    const largeVisible = Array.from({ length: 60 }, (_, i) => mk(i + 1))
    const step3 = toggleSelectAllBankQuestions({
      visible: largeVisible,
      picked: [],
      customCount: 5,
    })
    expect(step3.action).toBe('selected_capped')
    expect(step3.addedCount).toBe(MAX_ASSIGNMENT_QUESTIONS - 5)
    expect(step3.nextPicked).toHaveLength(MAX_ASSIGNMENT_QUESTIONS - 5)

    // 4. 补满后再次点击可取消当前列表已选题，而非卡死
    const step4 = toggleSelectAllBankQuestions({
      visible: largeVisible,
      picked: step3.nextPicked,
      customCount: 5,
    })
    expect(step4.action).toBe('unselected_visible')
    expect(step4.nextPicked).toHaveLength(0)

    // 5. 若全部名额被其他科目占满，返回 at_limit 提示
    const fullOther = Array.from({ length: MAX_ASSIGNMENT_QUESTIONS }, (_, i) => mk(200 + i, 2))
    const step5 = toggleSelectAllBankQuestions({
      visible,
      picked: fullOther,
      customCount: 0,
    })
    expect(step5.action).toBe('at_limit')
    expect(step5.nextPicked).toHaveLength(MAX_ASSIGNMENT_QUESTIONS)
  })
})
