import { onBeforeUnmount, onMounted, readonly, ref, watch, type Ref } from 'vue'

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

/* ==========================================================================
   全局滚动活跃态总线：
   供首屏全屏 AeroShards / SpecularButton 在猛滚期间自动降频/暂停，释放 GPU 合成带宽。
   ========================================================================== */

const SCROLL_IDLE_MS = 150

const isScrollingRef = ref(false)
let scrollConsumers = 0
let scrollListening = false
let scrollIdleTimer: ReturnType<typeof setTimeout> | null = null

function handleGlobalScrollPulse() {
  if (!isScrollingRef.value) {
    isScrollingRef.value = true
  }
  if (scrollIdleTimer) clearTimeout(scrollIdleTimer)
  scrollIdleTimer = setTimeout(() => {
    scrollIdleTimer = null
    isScrollingRef.value = false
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

/**
 * 轻量视口可见性监听：仅用于控制离屏自动轮播节奏（不做任何组件懒加载）。
 */
export function useSectionVisibility(
  targetRef: Ref<HTMLElement | null>,
  threshold = 0.08,
): Readonly<Ref<boolean>> {
  const visible = ref(false)
  let observer: IntersectionObserver | null = null

  onMounted(() => {
    const el = targetRef.value
    if (!el || typeof IntersectionObserver === 'undefined') {
      visible.value = true
      return
    }
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visible.value = entry.isIntersecting
        }
      },
      { threshold },
    )
    observer.observe(el)
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    observer = null
  })

  return readonly(visible)
}

export interface ViewportOnceOptions {
  /** 默认收紧底部 12% 触发线，确保用户真正下滑到元素处再懒加载，而非刚擦到屏幕底边就提前偷跑 */
  rootMargin?: string
  threshold?: number
  /** 仅当 enabled 为 true 时才启用观察（如等待开屏/切页幕布退场），避免被幕布遮挡期间提前加载 */
  enabled?: Readonly<Ref<boolean>>
}

/**
 * 视口一次性懒加载触发器：元素真正进入有效视口区后再一次性置为 true 并自动断开监听。
 */
export function useViewportOnce(
  targetRef: Ref<HTMLElement | null>,
  options: ViewportOnceOptions = {},
): Readonly<Ref<boolean>> {
  const { rootMargin = '0px 0px -12% 0px', threshold = 0.1, enabled } = options
  const triggered = ref(false)
  let observer: IntersectionObserver | null = null
  let mounted = false

  const stopObserver = () => {
    observer?.disconnect()
    observer = null
  }

  const startObserver = () => {
    if (triggered.value || observer || !mounted) return
    if (enabled && !enabled.value) return
    const el = targetRef.value
    if (!el || typeof IntersectionObserver === 'undefined') {
      triggered.value = true
      return
    }
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          triggered.value = true
          stopObserver()
        }
      },
      { rootMargin, threshold },
    )
    observer.observe(el)
  }

  onMounted(() => {
    mounted = true
    startObserver()
  })

  if (enabled) {
    watch(enabled, (active) => {
      if (active) startObserver()
    })
  }

  onBeforeUnmount(() => {
    mounted = false
    stopObserver()
  })

  return readonly(triggered)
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
