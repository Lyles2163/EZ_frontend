import { onBeforeUnmount, onMounted, readonly, ref, type Ref } from 'vue'

export function pickActiveSectionId(
  orderedIds: readonly string[],
  ratios: ReadonlyMap<string, number>,
  currentActiveId: string,
): string {
  let bestId = currentActiveId
  let bestRatio = 0

  for (const id of orderedIds) {
    const ratio = ratios.get(id) ?? 0
    if (ratio > bestRatio) {
      bestRatio = ratio
      bestId = id
    }
  }

  return bestRatio > 0 ? bestId : currentActiveId
}

/**
 * 纯函数判定：仅在队列非空且当前不处于活跃滚动手势中时，才允许触发重型 WebGL/Canvas 编译挂载。
 */
export function shouldDrainMountQueue(isScrolling: boolean, queueSize: number): boolean {
  return !isScrolling && queueSize > 0
}

/* ==========================================================================
   全局滚动活跃态总线：
   1) 滚动期间推迟重型 WebGL 着色器编译，彻底消灭“边滚边顿”；
   2) 供首屏全屏 AeroShards / SpecularButton 在猛滚期间自动降频/暂停，释放 GPU 合成带宽。
   ========================================================================== */

const SCROLL_IDLE_MS = 150
const STAGGER_GAP_MS = 72

const isScrollingRef = ref(false)
let scrollConsumers = 0
let scrollListening = false
let scrollIdleTimer: ReturnType<typeof setTimeout> | null = null

const mountQueue: Array<() => void> = []
let queueTimer: ReturnType<typeof setTimeout> | null = null

function handleGlobalScrollPulse() {
  if (!isScrollingRef.value) {
    isScrollingRef.value = true
  }
  if (scrollIdleTimer) clearTimeout(scrollIdleTimer)
  scrollIdleTimer = setTimeout(() => {
    scrollIdleTimer = null
    isScrollingRef.value = false
    if (shouldDrainMountQueue(false, mountQueue.length)) {
      scheduleMountDrain(16)
    }
  }, SCROLL_IDLE_MS)
}

function retainScrollActivity() {
  scrollConsumers += 1
  if (scrollListening || typeof window === 'undefined') return
  scrollListening = true
  window.addEventListener('scroll', handleGlobalScrollPulse, { passive: true })
}

function releaseScrollActivity() {
  scrollConsumers = Math.max(0, scrollConsumers - 1)
  if (scrollConsumers > 0 || !scrollListening || typeof window === 'undefined') return
  scrollListening = false
  window.removeEventListener('scroll', handleGlobalScrollPulse)
  if (scrollIdleTimer) {
    clearTimeout(scrollIdleTimer)
    scrollIdleTimer = null
  }
  isScrollingRef.value = false
}

export function useScrollActivity(): Readonly<Ref<boolean>> {
  onMounted(() => {
    retainScrollActivity()
  })
  onBeforeUnmount(() => {
    releaseScrollActivity()
  })
  return readonly(isScrollingRef)
}

function drainOneMountTask() {
  queueTimer = null
  if (!shouldDrainMountQueue(isScrollingRef.value, mountQueue.length)) {
    return
  }
  const next = mountQueue.shift()
  if (next) next()
  if (mountQueue.length > 0) {
    scheduleMountDrain(STAGGER_GAP_MS)
  }
}

function scheduleMountDrain(delayMs = 24) {
  if (queueTimer !== null || typeof window === 'undefined') return
  if (!shouldDrainMountQueue(isScrollingRef.value, mountQueue.length)) return

  queueTimer = setTimeout(() => {
    queueTimer = null
    if (!shouldDrainMountQueue(isScrollingRef.value, mountQueue.length)) return
    const idle = (window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
    }).requestIdleCallback
    if (typeof idle === 'function') {
      idle(() => {
        if (shouldDrainMountQueue(isScrollingRef.value, mountQueue.length)) {
          drainOneMountTask()
        }
      }, { timeout: 220 })
    } else {
      window.requestAnimationFrame(drainOneMountTask)
    }
  }, delayMs)
}

export function enqueueStaggeredMount(task: () => void): () => void {
  let cancelled = false
  const wrapped = () => {
    if (!cancelled) task()
  }
  mountQueue.push(wrapped)
  scheduleMountDrain(16)
  return () => {
    cancelled = true
    const idx = mountQueue.indexOf(wrapped)
    if (idx >= 0) mountQueue.splice(idx, 1)
  }
}

/**
 * 视口滚动空闲分帧懒预热（一次挂载永久保活，绝不在活跃滚动手势中同步编译 WebGL）：
 * - 当章节进入预热区时排入队列，待滚动短暂停顿或空闲帧后逐个错峰初始化（间隔 ≥72ms）；
 * - 滚离视口后由组件内置 IntersectionObserver 自动休眠 RAF，兼顾往返零重建卡顿与滚动 60fps 丝滑。
 */
export function useLazyMount(
  targetRef: Ref<HTMLElement | null>,
  options?: {
    preMountMargin?: string
    resetMargin?: string
    revealThreshold?: number
    resetOnExit?: boolean
    staggerCount?: number
  },
) {
  const mounted = ref(false)
  const revealed = ref(false)
  const mountStage = ref(0)
  const resetOnExit = options?.resetOnExit ?? false
  const staggerCount = Math.max(1, options?.staggerCount ?? 1)

  let enterObserver: IntersectionObserver | null = null
  let exitObserver: IntersectionObserver | null = null
  let revealObserver: IntersectionObserver | null = null
  const cancelTasks: Array<() => void> = []
  let mountQueued = false

  const clearQueuedTasks = () => {
    while (cancelTasks.length > 0) {
      cancelTasks.pop()?.()
    }
    mountQueued = false
  }

  const triggerStaggeredMount = () => {
    if (mounted.value && mountStage.value >= staggerCount) return
    if (mountQueued) return
    mountQueued = true

    for (let step = 1; step <= staggerCount; step++) {
      const targetStep = step
      const cancel = enqueueStaggeredMount(() => {
        if (!mounted.value) mounted.value = true
        if (mountStage.value < targetStep) mountStage.value = targetStep
      })
      cancelTasks.push(cancel)
    }
  }

  onMounted(() => {
    retainScrollActivity()
    const el = targetRef.value
    if (!el || typeof IntersectionObserver === 'undefined') {
      mounted.value = true
      revealed.value = true
      mountStage.value = staggerCount
      return
    }

    enterObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          triggerStaggeredMount()
          if (!resetOnExit) {
            enterObserver?.disconnect()
            enterObserver = null
          }
        }
      },
      { rootMargin: options?.preMountMargin ?? '460px 0px' },
    )
    enterObserver.observe(el)

    if (resetOnExit) {
      exitObserver = new IntersectionObserver(
        (entries) => {
          if (entries.every((entry) => !entry.isIntersecting)) {
            clearQueuedTasks()
            mounted.value = false
            revealed.value = false
            mountStage.value = 0
          }
        },
        { rootMargin: options?.resetMargin ?? '1100px 0px' },
      )
      exitObserver.observe(el)
    }

    revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          revealed.value = entry.isIntersecting
        }
      },
      { threshold: options?.revealThreshold ?? 0.08 },
    )
    revealObserver.observe(el)
  })

  onBeforeUnmount(() => {
    releaseScrollActivity()
    clearQueuedTasks()
    enterObserver?.disconnect()
    exitObserver?.disconnect()
    revealObserver?.disconnect()
    enterObserver = null
    exitObserver = null
    revealObserver = null
  })

  return { mounted, revealed, mountStage }
}

/**
 * 追踪五幕章节在视口中的可见比例，驱动右侧迷你章节导航高亮。
 */
export function useActiveSection(orderedIds: readonly string[]) {
  const activeId = ref<string>(orderedIds[0] ?? '')
  const ratios = new Map<string, number>()
  let observer: IntersectionObserver | null = null

  onMounted(() => {
    if (typeof IntersectionObserver === 'undefined' || typeof document === 'undefined') return

    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).id
          if (id) {
            ratios.set(id, entry.isIntersecting ? entry.intersectionRatio : 0)
          }
        }
        activeId.value = pickActiveSectionId(orderedIds, ratios, activeId.value)
      },
      {
        threshold: [0, 0.15, 0.3, 0.5, 0.7, 0.9],
        rootMargin: '-12% 0px -18% 0px',
      },
    )

    for (const id of orderedIds) {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    }
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    observer = null
  })

  return { activeId }
}
