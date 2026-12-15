import { describe, expect, it } from 'vitest'
import { pickActiveSectionId, shouldDrainMountQueue } from '../useViewportActivation'

describe('shouldDrainMountQueue — 滚动空闲分帧挂载判定', () => {
  it('活跃滚动手势中拒绝触发重型 WebGL 编译挂载，空闲且队列非空时放行', () => {
    expect(shouldDrainMountQueue(true, 3)).toBe(false)
    expect(shouldDrainMountQueue(true, 0)).toBe(false)
    expect(shouldDrainMountQueue(false, 0)).toBe(false)
    expect(shouldDrainMountQueue(false, 2)).toBe(true)
  })
})

describe('pickActiveSectionId — 滚动章节高亮判定', () => {
  const orderedIds = ['act-intro', 'act-cards', 'act-coach', 'act-workflow', 'act-finale']

  it('选择当前可见比例最高的章节 ID', () => {
    const ratios = new Map<string, number>([
      ['act-intro', 0.15],
      ['act-cards', 0.72],
      ['act-coach', 0.1],
    ])
    expect(pickActiveSectionId(orderedIds, ratios, 'act-intro')).toBe('act-cards')
  })

  it('可见比例并列时按章节先后顺序稳定命中', () => {
    const ratios = new Map<string, number>([
      ['act-cards', 0.5],
      ['act-coach', 0.5],
    ])
    expect(pickActiveSectionId(orderedIds, ratios, 'act-intro')).toBe('act-cards')
  })

  it('全部章节比例为 0 时保持上一个激活章节不跳变', () => {
    const ratios = new Map<string, number>([
      ['act-intro', 0],
      ['act-cards', 0],
    ])
    expect(pickActiveSectionId(orderedIds, ratios, 'act-workflow')).toBe('act-workflow')
  })
})
