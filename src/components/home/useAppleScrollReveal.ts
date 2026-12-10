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
 * 单向进入进度曲线：根据元素顶部距视口顶部的距离计算 [0, 1]
 */
export function computeSectionReveal(rectTop: number, viewportHeight: number): number {
  const vh = Math.max(1, viewportHeight)
  const startY = vh * 0.94
  const endY = vh * 0.36
  const raw = clamp01((startY - rectTop) / Math.max(1, startY - endY))
  return Number(easeOutCubic(raw).toFixed(4))
}

/**
 * 双向视口包络显影与复原曲线：
 * - 向下滚入时（rectTop 从 vh*0.94 上移到 vh*0.36）：0 -> 1 渐进懒显影；
 * - 反向往回滚出视口底部时：1 -> 0 平滑复原归位；
 * - 继续向上滚离视口顶部边缘时（rectBottom 从 vh*0.34 上移到 vh*0.04）：1 -> 0 平滑收敛淡出。
 */
export function computeViewportEnvelopeReveal(
  rectTop: number,
  rectBottom: number,
  viewportHeight: number,
): number {
  const vh = Math.max(1, viewportHeight)
  const enter = computeSectionReveal(rectTop, vh)
  if (enter <= 0) return 0

  const topFadeStart = vh * 0.34
  const topFadeEnd = vh * 0.04
  const exitRaw = clamp01((rectBottom - topFadeEnd) / Math.max(1, topFadeStart - topFadeEnd))
  const exit = easeOutCubic(exitRaw)

  return Number(Math.min(enter, exit).toFixed(4))
}

/**
 * 基于章节总包络进度计算第 index 个子元素的错峰渐进显影/复原进度 [0, 1]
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
  const maxDelay = 0.42
  const delay = safeTotal === 1 ? 0 : (safeIndex / (safeTotal - 1)) * maxDelay
  const span = 1 - maxDelay
  const local = clamp01((p - delay) / span)
  return Number(easeOutCubic(local).toFixed(4))
}

interface SectionSubscriber {
  read(vh: number): (() => void) | null
}

const subscribers = new Set<SectionSubscriber>()
let rafId = 0
let listening = false

function flushAll() {
  if (typeof window === 'undefined') return
  const vh = window.innerHeight || 800
  // 先集中完成全部几何读取（getBoundingClientRect），再集中写入 CSS 变量，杜绝读写交错引发的强制同步回流
  const writes: Array<() => void> = []
  for (const sub of subscribers) {
    const commit = sub.read(vh)
    if (commit) writes.push(commit)
  }
  for (const commit of writes) commit()
}

function scheduleFlush() {
  if (rafId || typeof window === 'undefined') return
  rafId = window.requestAnimationFrame(() => {
    rafId = 0
    flushAll()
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
 * 将苹果官网式双向滚动渐进显影与复原进度实时写入 CSS 变量（纯 GPU 合成层驱动，零 Vue 重渲染）：
 * --sr-head / --sr-sub / --sr-stage / --sr-0 .. --sr-{itemCount-1}
 *
 * 内置差量缓存：当离屏（全 0）或静止完全显影（全 1）时跳过 setProperty，避免触发整棵子树的样式重算。
 */
export function useAppleScrollReveal(
  sectionRef: Ref<HTMLElement | null>,
  itemCount = 4,
) {
  let subscriber: SectionSubscriber | null = null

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

    let lastHead = ''
    let lastSub = ''
    let lastStage = ''
    const lastItems: string[] = Array.from({ length: itemCount }, () => '')

    subscriber = {
      read(vh: number) {
        const node = sectionRef.value
        if (!node) return null
        const rect = node.getBoundingClientRect()

        const headVal = String(computeViewportEnvelopeReveal(rect.top, rect.bottom, vh))
        const subVal = String(computeViewportEnvelopeReveal(rect.top + vh * 0.06, rect.bottom, vh))
        const stageVal = String(computeViewportEnvelopeReveal(rect.top + vh * 0.13, rect.bottom, vh))
        const itemsBaseP = computeViewportEnvelopeReveal(rect.top + vh * 0.19, rect.bottom, vh)

        let dirty = headVal !== lastHead || subVal !== lastSub || stageVal !== lastStage
        const nextItems: string[] = new Array(itemCount)
        for (let i = 0; i < itemCount; i++) {
          const val = String(computeStaggeredReveal(itemsBaseP, i, itemCount))
          nextItems[i] = val
          if (val !== lastItems[i]) dirty = true
        }
        if (!dirty) return null

        return () => {
          if (headVal !== lastHead) {
            lastHead = headVal
            node.style.setProperty('--sr-head', headVal)
          }
          if (subVal !== lastSub) {
            lastSub = subVal
            node.style.setProperty('--sr-sub', subVal)
          }
          if (stageVal !== lastStage) {
            lastStage = stageVal
            node.style.setProperty('--sr-stage', stageVal)
          }
          for (let i = 0; i < itemCount; i++) {
            const val = nextItems[i]!
            if (val !== lastItems[i]) {
              lastItems[i] = val
              node.style.setProperty(`--sr-${i}`, val)
            }
          }
        }
      },
    }

    subscribers.add(subscriber)
    attachGlobalListeners()
    const initialCommit = subscriber.read(window.innerHeight || 800)
    if (initialCommit) initialCommit()
  })

  onBeforeUnmount(() => {
    if (subscriber) {
      subscribers.delete(subscriber)
      subscriber = null
    }
    detachGlobalListenersIfEmpty()
  })
}
