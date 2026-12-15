// src/components/practice/__tests__/choiceLayout.spec.ts
import { describe, expect, it } from 'vitest'
import {
  COMPACT_2_MAX_WIDTH,
  WIDE_2_MAX_WIDTH,
  resolveChoiceLayout,
  visualTextWidth,
} from '../choiceLayout'

const opts = (...texts: string[]) => texts.map(content => ({ content }))

describe('visualTextWidth', () => {
  it('半角英文按 1 计宽，忽略首尾空白', () => {
    expect(visualTextWidth('spit')).toBe(4)
    expect(visualTextWidth('  slide  ')).toBe(5)
  })

  it('中文与全角标点按 2 计宽', () => {
    expect(visualTextWidth('吐（唾液等）')).toBe(12)
    expect(visualTextWidth('Java 集合')).toBe(9)
  })
})

describe('resolveChoiceLayout', () => {
  it('空列表或单选项走单列 stack', () => {
    expect(resolveChoiceLayout([])).toBe('stack')
    expect(resolveChoiceLayout(opts('spit'))).toBe('stack')
  })

  it('极短英文单词排成 compact-2', () => {
    expect(resolveChoiceLayout(opts('spit', 'spill', 'slip', 'slide'))).toBe('compact-2')
  })

  it('极短中文词条排成 compact-2', () => {
    expect(resolveChoiceLayout(opts('冒泡排序', '快速排序', '归并排序', '堆排序'))).toBe('compact-2')
  })

  it('恰好落在 compact-2 与 wide-2 临界宽度时准确分档', () => {
    const atCompactMax = 'a'.repeat(COMPACT_2_MAX_WIDTH)
    const justOverCompact = 'a'.repeat(COMPACT_2_MAX_WIDTH + 1)
    const atWideMax = 'a'.repeat(WIDE_2_MAX_WIDTH)
    const justOverWide = 'a'.repeat(WIDE_2_MAX_WIDTH + 1)

    expect(resolveChoiceLayout(opts('ok', atCompactMax))).toBe('compact-2')
    expect(resolveChoiceLayout(opts('ok', justOverCompact))).toBe('wide-2')
    expect(resolveChoiceLayout(opts('ok', atWideMax))).toBe('wide-2')
    expect(resolveChoiceLayout(opts('ok', justOverWide))).toBe('stack')
  })

  it('只要存在任一含换行的选项就退回 stack', () => {
    expect(resolveChoiceLayout(opts('A', 'B\nC', 'D', 'E'))).toBe('stack')
    expect(resolveChoiceLayout(opts('A', 'B\r\nC'))).toBe('stack')
  })
})
