import { describe, expect, it } from 'vitest'
import {
  classToneStyle,
  formatCompactHours,
  formatDateTimeShort,
  formatDurationZh,
  formatRelativeTimeZh,
  loadAuthedMediaUrl,
  parseAnswerDisplay,
  questionTypeLabel,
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
})
