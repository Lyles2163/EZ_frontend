import { onBeforeUnmount, onMounted, type Ref } from 'vue'

function clamp01(value: number): number {
  if (value <= 0) return 0
  if (value >= 1) return 1
  return value
}

function easeOutCubic(t: number): number {
  const inv = 1 - t
  return 1 - inv * inv * inv
}

/**
 * 根据章节顶部距视口顶部的距离计算 [0, 1] 连续滚动显影进度：
 * - rectTop >= vh * 0.94：尚未进入显影区 -> 0
 * - vh * 0.34 < rectTop < vh * 0.94：随滚轮连续渐进浮现与放大
 * - rectTop <= vh * 0.34：进入核心阅读带 -> 1
 */
export function computeSectionReveal(rectTop: number, viewportHeight: number): number {
  const vh = Math.max(1, viewportHeight)
  const startY = vh * 0.94
  const endY = vh * 0.34
  const raw = clamp01((startY - rectTop) / Math.max(1, startY - endY))
  return Number(easeOutCubic(raw).toFixed(4))
}

/**
 * 基于章节总进度计算第 index 个子元素的错峰渐进显影进度 [0, 1]，
 * 让标题、主视觉、分项列表随滚轮逐层推进，呈现苹果官网式的叙事节奏。
 */
export function computeStaggeredReveal(
  sectionProgress: number,
  index: number,
  total: number,
): number {
  const p = clamp01(sectionProgress)
  if (p <= 0) return 0
  if (p >= 1) return 1

  const safeTotal = Math.max(1, total)
  const safeIndex = Math.min(Math.max(0, index), safeTotal - 1)
  const maxDelay = 0.44
  const delay = safeTotal === 1 ? 0 : (safeIndex / (safeTotal - 1)) * maxDelay
  const span = 1 - maxDelay
  const local = clamp01((p - delay) / span)
  return Number(easeOutCubic(local).toFixed(4))
}

type Subscriber = () => void
const subscribers = new Set<Subscriber>()
let rafId = 0
let listening = false

function scheduleFlush() {
  if (rafId || typeof window === 'undefined') return
  rafId = window.requestAnimationFrame(() => {
    rafId = 0
    for (const fn of subscribers) fn()
  })
}

function attachGlobalListeners() {
  if (listening || typeof window === 'undefined') return
  listening = true
  window.addEventListener('scroll', scheduleFlush, { passive: true })
  window.addEventListener('resize', scheduleFlush, { passive: true })
}

function detachGlobalListenersIfEmpty() {
  if (!listening || subscribers.size > 0 || typeof window === 'undefined') return
  listening = false
  if (rafId) {
    window.cancelAnimationFrame(rafId)
    rafId = 0
  }
  window.removeEventListener('scroll', scheduleFlush)
  window.removeEventListener('resize', scheduleFlush)
}

/**
 * 将苹果官网式连续滚动进度直接写入章节根节点的 CSS 变量（零 Vue 重渲染，纯 GPU 合成层驱动）：
 * --sr-head / --sr-sub / --sr-stage / --sr-0 .. --sr-{itemCount-1}
 */
export function useAppleScrollReveal(
  sectionRef: Ref<HTMLElement | null>,
  itemCount = 4,
) {
  let update: Subscriber | null = null

  onMounted(() => {
    const el = sectionRef.value
    if (!el || typeof window === 'undefined') return

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    if (reducedMotion) {
      el.style.setProperty('--sr-head', '1')
      el.style.setProperty('--sr-sub', '1')
      el.style.setProperty('--sr-stage', '1')
      for (let i = 0; i < itemCount; i++) {
        el.style.setProperty(`--sr-${i}`, '1')
      }
      return
    }

    update = () => {
      const node = sectionRef.value
      if (!node) return
      const rect = node.getBoundingClientRect()
      const vh = window.innerHeight || 800

      // 标题最先响应滚轮，主视觉紧随其后，分项条目错峰跟进
      const headP = computeSectionReveal(rect.top, vh)
      const subP = computeSectionReveal(rect.top + vh * 0.07, vh)
      const stageP = computeSectionReveal(rect.top + vh * 0.14, vh)
      const itemsBaseP = computeSectionReveal(rect.top + vh * 0.2, vh)

      node.style.setProperty('--sr-head', String(headP))
      node.style.setProperty('--sr-sub', String(subP))
      node.style.setProperty('--sr-stage', String(stageP))

      for (let i = 0; i < itemCount; i++) {
        node.style.setProperty(
          `--sr-${i}`,
          String(computeStaggeredReveal(itemsBaseP, i, itemCount)),
        )
      }
    }

    subscribers.add(update)
    attachGlobalListeners()
    update()
  })

  onBeforeUnmount(() => {
    if (update) {
      subscribers.delete(update)
      update = null
    }
    detachGlobalListenersIfEmpty()
  })
}
