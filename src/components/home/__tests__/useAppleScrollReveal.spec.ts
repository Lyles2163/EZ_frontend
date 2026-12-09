import { describe, expect, it } from 'vitest'
import {
  computeSectionReveal,
  computeStaggeredReveal,
  computeViewportEnvelopeReveal,
} from '../useAppleScrollReveal'

describe('computeSectionReveal & computeViewportEnvelopeReveal — 双向随滚动懒显影与复原曲线', () => {
  const vh = 900

  it('元素尚在视口下方未进入触发线时进度为 0', () => {
    expect(computeSectionReveal(920, vh)).toBe(0)
    expect(computeViewportEnvelopeReveal(920, 1600, vh)).toBe(0)
  })

  it('元素随滚轮上移进入视口时平滑递增，反向往回滚出视口底部时同步复原归零', () => {
    const enterLow = computeViewportEnvelopeReveal(800, 1500, vh)
    const enterMid = computeViewportEnvelopeReveal(580, 1280, vh)
    const readingCore = computeViewportEnvelopeReveal(220, 920, vh)
    const scrollBackDown = computeViewportEnvelopeReveal(800, 1500, vh)
    const fullyBelowAgain = computeViewportEnvelopeReveal(910, 1610, vh)

    expect(enterLow).toBeGreaterThan(0)
    expect(enterMid).toBeGreaterThan(enterLow)
    expect(readingCore).toBe(1)
    expect(scrollBackDown).toBe(enterLow)
    expect(fullyBelowAgain).toBe(0)
  })

  it('元素继续向上滚离视口顶部边缘时平滑收敛淡出，实现进出双向复原', () => {
    const stillReadable = computeViewportEnvelopeReveal(-100, 420, vh)
    const leavingTop = computeViewportEnvelopeReveal(-520, 160, vh)
    const goneAbove = computeViewportEnvelopeReveal(-800, 20, vh)

    expect(stillReadable).toBe(1)
    expect(leavingTop).toBeLessThan(1)
    expect(leavingTop).toBeGreaterThan(0)
    expect(goneAbove).toBe(0)
  })
})

describe('computeStaggeredReveal — 子元素分阶段错峰浮现与同步回退', () => {
  it('按索引依次滞后启动，进出均可逆收敛', () => {
    const early0 = computeStaggeredReveal(0.35, 0, 3)
    const early1 = computeStaggeredReveal(0.35, 1, 3)
    const early2 = computeStaggeredReveal(0.35, 2, 3)

    expect(early0).toBeGreaterThan(early1)
    expect(early1).toBeGreaterThanOrEqual(early2)

    expect(computeStaggeredReveal(0, 0, 3)).toBe(0)
    expect(computeStaggeredReveal(1, 2, 3)).toBe(1)
  })
})
