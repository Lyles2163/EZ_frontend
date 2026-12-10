import { describe, expect, it } from 'vitest'
import {
  computePieChartLayout,
  formatFocusDurationZh,
  formatTotalFocusDurationZh,
  shiftAnchorDate,
  type FocusSliceVO,
} from '../focusStats'

describe('focus duration distribution pie geometry & formatters', () => {
  it('formats Chinese slice and total durations matching TomatoToDo style', () => {
    expect(formatFocusDurationZh(0)).toBe('0分钟')
    expect(formatFocusDurationZh(20 * 60)).toBe('20分钟')
    expect(formatFocusDurationZh(119 * 60)).toBe('1小时59分')
    expect(formatFocusDurationZh(120 * 60)).toBe('2小时')

    expect(formatTotalFocusDurationZh(537 * 60)).toBe('总计 8 小时 57 分钟')
    expect(formatTotalFocusDurationZh(48 * 60)).toBe('总计 48 分钟')
  })

  it('shifts anchor dates cleanly across day, week, and month granularities', () => {
    expect(shiftAnchorDate('day', '2026-11-19', -1)).toBe('2026-11-18')
    expect(shiftAnchorDate('day', '2026-11-19', 1)).toBe('2026-11-20')
    expect(shiftAnchorDate('week', '2026-11-19', -1)).toBe('2026-11-12')
    expect(shiftAnchorDate('month', '2026-11-19', 1)).toBe('2026-12-01')
  })

  it('computes full-circle single slice and non-overlapping bent callouts for multi-slice pies', () => {
    const single: FocusSliceVO[] = [
      { topic: '背政治', sourceType: 'STUDY', durationSeconds: 3600, percentage: 100, sessionCount: 1 },
    ]
    const singleGeo = computePieChartLayout(single, 290, 155, 104)
    expect(singleGeo).toHaveLength(1)
    expect(singleGeo[0]!.isFullCircle).toBe(true)

    const many: FocusSliceVO[] = [
      { topic: '背政治', sourceType: 'STUDY', durationSeconds: 7140, percentage: 22.2, sessionCount: 2 },
      { topic: '看高数网课', sourceType: 'STUDY', durationSeconds: 4920, percentage: 15.3, sessionCount: 1 },
      { topic: '英语练习题', sourceType: 'DRILL', durationSeconds: 4500, percentage: 14.0, sessionCount: 1 },
      { topic: '看英语单词网课', sourceType: 'STUDY', durationSeconds: 3540, percentage: 11.0, sessionCount: 1 },
      { topic: '整理英语错题', sourceType: 'STUDY', durationSeconds: 3240, percentage: 10.1, sessionCount: 1 },
      { topic: '学数据结构', sourceType: 'STUDY', durationSeconds: 2880, percentage: 8.9, sessionCount: 1 },
      { topic: '阅读理解（英）', sourceType: 'STUDY', durationSeconds: 2460, percentage: 7.6, sessionCount: 1 },
      { topic: '复习单词', sourceType: 'STUDY', durationSeconds: 2340, percentage: 7.3, sessionCount: 1 },
      { topic: '复习高数错题', sourceType: 'STUDY', durationSeconds: 1200, percentage: 3.7, sessionCount: 1 },
    ]

    const multiGeo = computePieChartLayout(many, 290, 155, 104)
    expect(multiGeo).toHaveLength(9)
    expect(multiGeo.every(g => !g.isFullCircle && g.pathD.startsWith('M 290 155'))).toBe(true)

    // 同一侧标签纵坐标无严重重叠
    const leftY = multiGeo.filter(g => g.side === 'left').map(g => g.p3y).sort((a, b) => a - b)
    for (let i = 1; i < leftY.length; i++) {
      expect(leftY[i]! - leftY[i - 1]!).toBeGreaterThanOrEqual(18)
    }
  })
})
