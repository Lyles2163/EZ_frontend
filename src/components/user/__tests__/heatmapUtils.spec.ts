import { describe, expect, it } from 'vitest'
import {
  BADGE_TIER_LIST,
  buildHeatmapGrid,
  computeLevel,
  formatCompactDuration,
  formatStudyDuration,
  formatWeekdayZh,
  getBadgeTierStyle,
  maskEmail,
  maskPhone,
  resolveLearnerRank,
  splitCompactDuration,
  splitStudyDuration,
} from '../heatmapUtils'

describe('heatmapUtils', () => {
  it('builds a Sunday-aligned 53-week GitHub grid for a rolling 365-day range', () => {
    const grid = buildHeatmapGrid(
      '2025-12-10',
      '2026-12-09',
      [
        { date: '2026-06-01', count: 5, questionCount: 5, correctCount: 4, ojCount: 0, durationSeconds: 600 },
        { date: '2026-12-09', count: 12, questionCount: 10, correctCount: 9, ojCount: 2, durationSeconds: 2400 },
      ],
      'count',
      '2026-12-09',
    )

    expect(grid.weeks.length).toBeGreaterThanOrEqual(52)
    expect(grid.weeks.length).toBeLessThanOrEqual(54)
    expect(grid.weeks.every(w => w.length === 7)).toBe(true)
    expect(grid.weeks[0]![0]!.weekday).toBe(0)

    const inRangeCells = grid.weeks.flat().filter(c => c.inRange)
    expect(inRangeCells.length).toBe(365)
    expect(inRangeCells.find(c => c.date === '2026-12-09')!.level).toBe(4)
    expect(inRangeCells.find(c => c.date === '2026-06-01')!.level).toBe(2)
    expect(grid.activeDays).toBe(2)
    expect(grid.totalMetricValue).toBe(17)
  })

  it('switches intensity levels cleanly when metric is study duration', () => {
    const grid = buildHeatmapGrid(
      '2026-01-01',
      '2026-12-31',
      [
        { date: '2026-02-01', count: 10, questionCount: 10, correctCount: 8, ojCount: 0, durationSeconds: 300 },
        { date: '2026-02-02', count: 2, questionCount: 2, correctCount: 2, ojCount: 0, durationSeconds: 3600 },
      ],
      'duration',
      '2026-12-09',
    )

    const cells = grid.weeks.flat().filter(c => c.inRange)
    expect(cells.find(c => c.date === '2026-02-01')!.level).toBe(1)
    expect(cells.find(c => c.date === '2026-02-02')!.level).toBe(4)
    expect(cells.find(c => c.date === '2026-12-31')!.isFuture).toBe(true)
    expect(grid.totalMetricValue).toBe(3900)
  })

  it('computes 0..4 levels with sensible floor thresholds', () => {
    expect(computeLevel(0, 10, 'count')).toBe(0)
    expect(computeLevel(1, 1, 'count')).toBe(1)
    expect(computeLevel(4, 4, 'count')).toBe(4)
    expect(computeLevel(300, 300, 'duration')).toBe(1)
    expect(computeLevel(3600, 3600, 'duration')).toBe(4)
  })

  it('formats Chinese and compact study durations accurately', () => {
    expect(formatStudyDuration(0)).toBe('0 分钟')
    expect(formatStudyDuration(42)).toBe('42 秒')
    expect(formatStudyDuration(125)).toBe('2 分钟')
    expect(formatStudyDuration(3600)).toBe('1 小时')
    expect(formatStudyDuration(5400)).toBe('1 小时 30 分钟')

    expect(formatCompactDuration(0)).toBe('0m')
    expect(formatCompactDuration(45)).toBe('45s')
    expect(formatCompactDuration(1500)).toBe('25m')
    expect(formatCompactDuration(5400)).toBe('1.5h')

    expect(splitCompactDuration(0)).toEqual({ value: 0, suffix: 'm', decimals: 0 })
    expect(splitCompactDuration(45)).toEqual({ value: 45, suffix: 's', decimals: 0 })
    expect(splitCompactDuration(2280)).toEqual({ value: 38, suffix: 'm', decimals: 0 })
    expect(splitCompactDuration(5400)).toEqual({ value: 1.5, suffix: 'h', decimals: 1 })
    expect(splitCompactDuration(7200)).toEqual({ value: 2, suffix: 'h', decimals: 0 })

    expect(splitStudyDuration(5400)).toEqual([
      { value: 1, suffix: ' 小时 ', decimals: 0 },
      { value: 30, suffix: ' 分钟', decimals: 0 },
    ])
  })

  it('supports 1~10 learner levels and all 16 D-..SSR badge tiers with required color groups', () => {
    expect(BADGE_TIER_LIST).toEqual([
      'D-', 'D', 'D+',
      'C-', 'C', 'C+',
      'B-', 'B', 'B+',
      'A-', 'A', 'A+',
      'S-', 'S', 'S+',
      'SSR',
    ])

    const novice = resolveLearnerRank(0, 0, 0, 0, 0)
    expect(novice.level).toBe(1)
    expect(novice.code).toBe('LV.1')
    expect(novice.badgeTier).toBe('D-')
    expect(novice.badgeGroup).toBe('D')

    // score = 200*2 + 160 + 300/120(2) + 10*15 + 10*5 = 400+160+2+150+50 = 762 -> LV.7, A-
    const mid = resolveLearnerRank(200, 160, 300, 10, 10)
    expect(mid.level).toBe(7)
    expect(mid.code).toBe('LV.7')
    expect(mid.badgeTier).toBe('A-')
    expect(mid.badgeGroup).toBe('A')

    const legend = resolveLearnerRank(800, 750, 36000, 30, 30)
    expect(legend.level).toBe(10)
    expect(legend.code).toBe('LV.10')
    expect(legend.progress).toBe(100)
    expect(legend.badgeTier).toBe('SSR')
    expect(legend.badgeGroup).toBe('SSR')
    expect(legend.nextBadgeTier).toBeNull()

    // 校验 6 大工牌色系（浅白 D、浅绿 C、中蓝 B、紫 A、红 S、金 SSR）
    expect(getBadgeTierStyle('D', 'dark').label).toBe('浅白')
    expect(getBadgeTierStyle('C', 'dark').label).toBe('浅绿')
    expect(getBadgeTierStyle('B', 'dark').label).toBe('中蓝')
    expect(getBadgeTierStyle('A', 'dark').label).toBe('紫')
    expect(getBadgeTierStyle('S', 'dark').label).toBe('红')
    expect(getBadgeTierStyle('SSR', 'dark').label).toBe('金')
  })

  it('masks phones, emails, and formats Chinese weekdays', () => {
    expect(maskPhone('13631155285')).toBe('136****5285')
    expect(maskPhone(null)).toBe('未绑定')
    expect(maskEmail('alice@163.com')).toBe('al***@163.com')
    expect(maskEmail('a@qq.com')).toBe('a***@qq.com')
    expect(maskEmail('ab@qq.com')).toBe('a***@qq.com')
    expect(maskEmail(null)).toBe('未绑定')
    expect(formatWeekdayZh('2026-12-09')).toBe('周三')
  })
})
