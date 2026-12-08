import { describe, expect, it } from 'vitest'
import {
  computeSectionReveal,
  computeStaggeredReveal,
} from '../useAppleScrollReveal'

describe('computeSectionReveal — 苹果官网式随滚动渐进显影曲线', () => {
  const vh = 900

  it('元素尚在视口下方未进入触发线时进度为 0', () => {
    expect(computeSectionReveal(920, vh)).toBe(0)
    expect(computeSectionReveal(1200, vh)).toBe(0)
  })

  it('元素随滚轮上移穿过视口下半屏时进度平滑单调递增', () => {
    const p1 = computeSectionReveal(800, vh)
    const p2 = computeSectionReveal(620, vh)
    const p3 = computeSectionReveal(450, vh)

    expect(p1).toBeGreaterThan(0)
    expect(p2).toBeGreaterThan(p1)
    expect(p3).toBeGreaterThan(p2)
    expect(p3).toBeLessThanOrEqual(1)
  })

  it('元素到达阅读核心区后完全显影并锁定为 1', () => {
    expect(computeSectionReveal(260, vh)).toBe(1)
    expect(computeSectionReveal(0, vh)).toBe(1)
    expect(computeSectionReveal(-120, vh)).toBe(1)
  })
})

describe('computeStaggeredReveal — 子元素分阶段错峰浮现', () => {
  it('按索引依次滞后启动，最终全部收敛到 1', () => {
    const early0 = computeStaggeredReveal(0.35, 0, 3)
    const early1 = computeStaggeredReveal(0.35, 1, 3)
    const early2 = computeStaggeredReveal(0.35, 2, 3)

    expect(early0).toBeGreaterThan(early1)
    expect(early1).toBeGreaterThanOrEqual(early2)

    expect(computeStaggeredReveal(0, 0, 3)).toBe(0)
    expect(computeStaggeredReveal(1, 0, 3)).toBe(1)
    expect(computeStaggeredReveal(1, 2, 3)).toBe(1)
  })
})
