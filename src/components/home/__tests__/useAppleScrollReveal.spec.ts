import { describe, expect, it } from 'vitest'
import {
  computeAppleMotionStyle,
  computeElementMetrics,
  computeHeroExitProgress,
  computeMotionScaleForViewport,
  computeScrollTravel,
  computeSectionReveal,
  computeSectionScrubProgress,
  computeStaggeredReveal,
  computeViewportEnvelopeReveal,
  resolveScrollStepIndex,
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

describe('Apple 级连续视差与双向编排曲线', () => {
  const vh = 900

  it('computeScrollTravel 在元素穿越视口时从 -1 单调递增到 +1，且中线处严格为 0', () => {
    const below = computeScrollTravel(950, 400, vh)
    const entering = computeScrollTravel(650, 400, vh)
    const centered = computeScrollTravel(250, 400, vh)
    const leaving = computeScrollTravel(-150, 400, vh)
    const above = computeScrollTravel(-450, 400, vh)

    expect(below).toBe(-1)
    expect(entering).toBeLessThan(0)
    expect(centered).toBe(0)
    expect(leaving).toBeGreaterThan(0)
    expect(above).toBe(1)
  })

  it('computeHeroExitProgress 随下滑平滑递增，回到顶部严格归零', () => {
    expect(computeHeroExitProgress(0, vh)).toBe(0)
    const mid = computeHeroExitProgress(320, vh)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1)
    expect(computeHeroExitProgress(900, vh)).toBe(1)
  })

  it('computeElementMetrics 支持 center 中心触发模式与 footer 底部可达阈值', () => {
    // 刚露头在屏幕底部下方（elTop=780, h=460 -> anchorY=1010 > 0.96*900=864）时尚未开始发牌
    const farBelow = computeElementMetrics(780, 460, vh, 'center')
    expect(farBelow.enter).toBe(0)

    // 滚动推进到屏幕下半区时从容展开（不再前段瞬间弹开）
    const halfwayToCenter = computeElementMetrics(360, 460, vh, 'center')
    expect(halfwayToCenter.enter).toBeGreaterThan(0.2)
    expect(halfwayToCenter.enter).toBeLessThan(0.8)

    // 元素中心抵达中上黄金视区（elTop=90, h=460 -> anchorY=320 <= 0.36*vh=324）时完全落定为 1
    const centered = computeElementMetrics(90, 460, vh, 'center')
    expect(centered.enter).toBe(1)
    expect(centered.presence).toBe(1)

    const footerAtBottom = computeElementMetrics(680, 140, vh, true)
    expect(footerAtBottom.enter).toBe(1)
    expect(footerAtBottom.presence).toBe(1)
  })

  it('computeAppleMotionStyle 为三卡卡堆发牌、双栏视差、垂落挂牌与分割线生成纯 GPU transform/opacity 样式', () => {
    const start = { enter: 0, presence: 0, travel: -0.6 }
    const mid = { enter: 0.5, presence: 0.5, travel: -0.25 }
    const fullCenter = { enter: 1, presence: 1, travel: 0 }

    // 卡堆初始态：左卡向正中右移叠放（+380 - 14 = +366px），右卡向正中左移叠放（-380 + 14 = -366px），底座隐藏
    const leftStacked = computeAppleMotionStyle('card', start, 0, 3, 380)
    const centerStacked = computeAppleMotionStyle('card', start, 1, 3, 0)
    const rightStacked = computeAppleMotionStyle('card', start, 2, 3, -380)
    expect(leftStacked.transform).toContain('translate3d(366.00px,')
    expect(centerStacked.transform).toContain('translate3d(0.00px,')
    expect(rightStacked.transform).toContain('translate3d(-366.00px,')
    expect(leftStacked.dockOpacity).toBe(0)
    expect(centerStacked.opacity).toBeGreaterThan(leftStacked.opacity)

    const leftCard = computeAppleMotionStyle('card', mid, 0, 3, 380)
    const centerCard = computeAppleMotionStyle('card', mid, 1, 3, 0)
    const rightCard = computeAppleMotionStyle('card', mid, 2, 3, -380)

    // 抽牌中段：中央主卡领先定锚，左右卡带对称 3D 旋转并从中央向两侧展开
    expect(centerCard.opacity).toBeGreaterThan(leftCard.opacity)
    expect(leftCard.transform).toContain('rotateY(')
    expect(rightCard.transform).toContain('rotateY(-')

    // 居中发牌落定态：三张卡全部归零至自身列槽位，底座完全显影
    const leftDone = computeAppleMotionStyle('card', fullCenter, 0, 3, 380)
    const centerDone = computeAppleMotionStyle('card', fullCenter, 1, 3, 0)
    expect(leftDone.transform).toContain('translate3d(0.00px,')
    expect(leftDone.dockOpacity).toBe(1)
    expect(centerDone.opacity).toBe(1)
    expect(centerDone.dockOpacity).toBe(1)

    // 双栏分镜在进入过程中左右呈对称收敛位移
    const splitL = computeAppleMotionStyle('split-left', mid)
    const splitR = computeAppleMotionStyle('split-right', mid)
    expect(splitL.transform).toContain('translate3d(-')
    expect(splitR.transform).toContain('translate3d(')

    // 垂落挂牌从上方负 Y 位移入画
    const dropStart = computeAppleMotionStyle('stage-drop', { enter: 0, presence: 0, travel: -0.5 })
    expect(dropStart.transform).toContain('translate3d(0, -')

    // 分割线仅用 scale3d 零重排展开
    const divider = computeAppleMotionStyle('divider', fullCenter)
    expect(divider.transform).toBe('scale3d(1.0000, 1, 1)')
    expect(divider.opacity).toBe(1)

    // 重型 stage 容器避免父级 3D perspective 拖垮内部 WebGL 重光栅化
    const stageStyle = computeAppleMotionStyle('stage', mid)
    expect(stageStyle.transform).not.toContain('perspective(')
  })

  it('computeSectionScrubProgress 与 resolveScrollStepIndex 支持双向连续步进与回卷', () => {
    const start = computeSectionScrubProgress(560, 1000, vh)
    const middle = computeSectionScrubProgress(-80, 1000, vh)
    const end = computeSectionScrubProgress(-720, 1000, vh)

    expect(start).toBe(0)
    expect(middle).toBeGreaterThan(0.3)
    expect(middle).toBeLessThan(0.8)
    expect(end).toBe(1)

    expect(resolveScrollStepIndex(0, 4)).toBe(0)
    expect(resolveScrollStepIndex(0.3, 4)).toBe(1)
    expect(resolveScrollStepIndex(0.62, 4)).toBe(2)
    expect(resolveScrollStepIndex(1, 4)).toBe(3)
  })

  it('computeMotionScaleForViewport 在平板与手机视口按比例收敛水平入场位移', () => {
    expect(computeMotionScaleForViewport(1440)).toBe(1)
    expect(computeMotionScaleForViewport(960)).toBe(1)
    expect(computeMotionScaleForViewport(820)).toBe(0.45)
    expect(computeMotionScaleForViewport(640)).toBe(0.45)
    expect(computeMotionScaleForViewport(390)).toBe(0.2)

    const mid = { enter: 0.5, presence: 0.5, travel: 0 }
    const desktopSplit = computeAppleMotionStyle('split-left', mid, 0, 1, undefined, 1)
    const phoneSplit = computeAppleMotionStyle('split-left', mid, 0, 1, undefined, 0.2)
    expect(desktopSplit.transform).toContain('translate3d(-56.00px,')
    expect(phoneSplit.transform).toContain('translate3d(-11.20px,')
  })
})
