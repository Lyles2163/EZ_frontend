import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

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
 * 视口懒激活与离屏复原：
 * - 当章节进入预热缓冲区（默认 220px）时懒挂载内部 vuebits 画布并触发入场动效；
 * - 当开启 resetOnExit 时，章节完全滚离远端缓冲带（520px）后自动卸载归位，
 *   下次用户再次滚回时重新触发灵动的懒加载聚拢/充气入场，同时释放离屏 WebGL 上下文。
 */
export function useLazyMount(
  targetRef: Ref<HTMLElement | null>,
  options?: {
    preMountMargin?: string
    resetMargin?: string
    revealThreshold?: number
    resetOnExit?: boolean
  },
) {
  const mounted = ref(false)
  const revealed = ref(false)
  const resetOnExit = options?.resetOnExit ?? false

  let enterObserver: IntersectionObserver | null = null
  let exitObserver: IntersectionObserver | null = null
  let revealObserver: IntersectionObserver | null = null

  onMounted(() => {
    const el = targetRef.value
    if (!el || typeof IntersectionObserver === 'undefined') {
      mounted.value = true
      revealed.value = true
      return
    }

    enterObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          mounted.value = true
          if (!resetOnExit) {
            enterObserver?.disconnect()
            enterObserver = null
          }
        }
      },
      { rootMargin: options?.preMountMargin ?? '220px 0px' },
    )
    enterObserver.observe(el)

    if (resetOnExit) {
      // 用更宽的离屏滞回带（560px）控制卸载复原，防止在临界线附近微滚时反复抖动
      exitObserver = new IntersectionObserver(
        (entries) => {
          if (entries.every((entry) => !entry.isIntersecting)) {
            mounted.value = false
            revealed.value = false
          }
        },
        { rootMargin: options?.resetMargin ?? '560px 0px' },
      )
      exitObserver.observe(el)
    }

    revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            revealed.value = true
            if (!resetOnExit) {
              revealObserver?.disconnect()
              revealObserver = null
            }
          } else if (!resetOnExit) {
            // keep true
          }
        }
      },
      { threshold: options?.revealThreshold ?? 0.1 },
    )
    revealObserver.observe(el)
  })

  onBeforeUnmount(() => {
    enterObserver?.disconnect()
    exitObserver?.disconnect()
    revealObserver?.disconnect()
    enterObserver = null
    exitObserver = null
    revealObserver = null
  })

  return { mounted, revealed }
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
