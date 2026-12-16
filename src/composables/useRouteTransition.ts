// src/composables/useRouteTransition.ts
import { computed, readonly, ref, type ComputedRef, type Ref } from 'vue'
import { resolveModuleMeta, type RouteModuleMeta } from './routeTransitionMeta'

export const ROUTE_TRANSITION_TIMING = {
  /** 顶层切换单圈星环动画时长（完整 360° 扫光一圈） */
  VEIL_SINGLE_CYCLE_MS: 560,
  /** 顶层切换最少播放的完整动画周期数 */
  VEIL_MIN_CYCLES: 2,
  /** 顶层切换最少停留时长（至少完整播放 2 个 360° 星环周期 = 1120ms） */
  VEIL_CYCLE_MS: 560 * 2,
  /** 慢加载续播完成后，进度补满 100% + 晶核凝光定格的收尾拍 */
  SETTLE_MS: 120,
  /** 幕布轻雾消散退场时长 */
  EXIT_MS: 240,
  /** prefers-reduced-motion 降级单周期 */
  REDUCED_CYCLE_MS: 180,
  /** prefers-reduced-motion 降级退场时长 */
  REDUCED_EXIT_MS: 120,
  /** 模块内子页超过该阈值未返回才浮现局部加载遮罩，避免快切闪烁 */
  SUBPAGE_DELAY_MS: 160,
  /** 子页加载指示器单圈旋转时长 */
  SUBPAGE_SINGLE_CYCLE_MS: 560,
  /** 子页局部加载遮罩一旦出现，至少完整播放 2 个旋转周期（1120ms） */
  SUBPAGE_MIN_VISIBLE_MS: 560 * 2,
  /** 顶部 2px 流光条完成后的收尾淡出时长 */
  BEAM_EXIT_MS: 220,
  /** 极端异常网络兜底释放上限，永不锁屏 */
  MAX_HOLD_MS: 8000,
  /** 首次进站冷启动开屏单圈动画时长 */
  SPLASH_SINGLE_CYCLE_MS: 850,
  /** 冷启动开屏最少播放的完整动画周期数 */
  SPLASH_MIN_CYCLES: 2,
  /** 首次进站冷启动开屏最少停留时长（至少完整播放 2 个周期 = 1700ms） */
  SPLASH_CYCLE_MS: 850 * 2,
  /** 冷启动开屏淡出时长 */
  SPLASH_EXIT_MS: 340,
} as const

export type VeilPhase = 'idle' | 'active' | 'leaving'

export interface RouteTransitionDeps {
  now?: () => number
  scheduleFrame?: (cb: () => void) => () => void
  isReducedMotion?: () => boolean
  hasBootSplash?: () => boolean
}

export interface BootSplashDismissOptions {
  bootStartedAt: number
  onLeave: () => void
  onRemove: () => void
}

export interface RouteTransitionState {
  veilPhase: Readonly<Ref<VeilPhase>>
  bootSplashPhase: Readonly<Ref<VeilPhase>>
  /** 仅当全屏过渡幕布、冷启动开屏与子页加载遮罩均未遮挡内容区时为 true，用于触发首屏/切页数字滚动等入场动效 */
  pageRevealed: ComputedRef<boolean>
  activeModule: Readonly<Ref<RouteModuleMeta>>
  cycleKey: Readonly<Ref<number>>
  cycleDurationMs: Readonly<Ref<number>>
  slowMode: Readonly<Ref<boolean>>
  routeReady: Readonly<Ref<boolean>>
  settling: Readonly<Ref<boolean>>
  beamVisible: Readonly<Ref<boolean>>
  beamProgress: Readonly<Ref<number>>
  subpageSlowLoading: Readonly<Ref<boolean>>
}

export interface RouteTransitionController {
  state: RouteTransitionState
  beginTopLevel: (targetPath: string) => number
  beginSubpage: (targetPath: string) => number
  completeNavigation: (token: number) => void
  failNavigation: (token: number) => void
  dismissBootSplash: (options: BootSplashDismissOptions) => void
  dispose: () => void
}

function defaultNow(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now()
  }
  return Date.now()
}

function defaultScheduleFrame(cb: () => void): () => void {
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    const id = window.requestAnimationFrame(() => cb())
    return () => window.cancelAnimationFrame(id)
  }
  const id = setTimeout(cb, 16)
  return () => clearTimeout(id)
}

function defaultReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function defaultHasBootSplash(): boolean {
  if (typeof document === 'undefined') return false
  const el = document.getElementById('ez-boot-splash')
  return Boolean(el && !el.classList.contains('is-leaving'))
}

export function createRouteTransitionController(
  deps: RouteTransitionDeps = {},
): RouteTransitionController {
  const now = deps.now ?? defaultNow
  const scheduleFrame = deps.scheduleFrame ?? defaultScheduleFrame
  const isReducedMotion = deps.isReducedMotion ?? defaultReducedMotion
  const hasBootSplash = deps.hasBootSplash ?? defaultHasBootSplash

  const veilPhase = ref<VeilPhase>('idle')
  const bootSplashPhase = ref<VeilPhase>(hasBootSplash() ? 'active' : 'idle')
  const activeModule = ref<RouteModuleMeta>(resolveModuleMeta('/'))
  const cycleKey = ref(0)
  const cycleDurationMs = ref<number>(ROUTE_TRANSITION_TIMING.VEIL_CYCLE_MS)
  const slowMode = ref(false)
  const routeReady = ref(false)
  const settling = ref(false)
  const beamVisible = ref(false)
  const beamProgress = ref(0)
  const subpageSlowLoading = ref(false)
  const pageRevealed = computed(
    () =>
      veilPhase.value === 'idle' &&
      bootSplashPhase.value === 'idle' &&
      !subpageSlowLoading.value,
  )

  let activeToken = 0
  let activeKind: 'none' | 'top-level' | 'subpage' = 'none'
  let startedAt = 0
  let routeCompleted = false
  let subpageShownAt = 0
  let bootDismissed = false

  const activeTimers = new Set<ReturnType<typeof setTimeout>>()
  const activeFrames = new Set<() => void>()
  const bootTimers = new Set<ReturnType<typeof setTimeout>>()
  const bootFrames = new Set<() => void>()

  function setTrackedTimeout(fn: () => void, ms: number): ReturnType<typeof setTimeout> {
    const id = setTimeout(() => {
      activeTimers.delete(id)
      fn()
    }, Math.max(0, ms))
    activeTimers.add(id)
    return id
  }

  function setBootTimeout(fn: () => void, ms: number): ReturnType<typeof setTimeout> {
    const id = setTimeout(() => {
      bootTimers.delete(id)
      fn()
    }, Math.max(0, ms))
    bootTimers.add(id)
    return id
  }

  function clearBootWork(): void {
    for (const id of bootTimers) clearTimeout(id)
    bootTimers.clear()
    for (const cancel of bootFrames) cancel()
    bootFrames.clear()
  }

  function runAfterBootDoubleFrame(fn: () => void): void {
    const cancel1 = scheduleFrame(() => {
      bootFrames.delete(cancel1)
      const cancel2 = scheduleFrame(() => {
        bootFrames.delete(cancel2)
        fn()
      })
      bootFrames.add(cancel2)
    })
    bootFrames.add(cancel1)
  }

  function clearScheduledWork(): void {
    for (const id of activeTimers) clearTimeout(id)
    activeTimers.clear()
    for (const cancel of activeFrames) cancel()
    activeFrames.clear()
  }

  function runAfterDoubleFrame(cb: () => void): void {
    const cancel1 = scheduleFrame(() => {
      activeFrames.delete(cancel1)
      const cancel2 = scheduleFrame(() => {
        activeFrames.delete(cancel2)
        cb()
      })
      activeFrames.add(cancel2)
    })
    activeFrames.add(cancel1)
  }

  function getCycleMs(): number {
    return isReducedMotion()
      ? ROUTE_TRANSITION_TIMING.REDUCED_CYCLE_MS
      : ROUTE_TRANSITION_TIMING.VEIL_CYCLE_MS
  }

  function getExitMs(): number {
    return isReducedMotion()
      ? ROUTE_TRANSITION_TIMING.REDUCED_EXIT_MS
      : ROUTE_TRANSITION_TIMING.EXIT_MS
  }

  function startLeaving(token: number): void {
    if (token !== activeToken) return
    beamProgress.value = 100
    veilPhase.value = 'leaving'
    settling.value = false

    const exitMs = getExitMs()
    setTrackedTimeout(() => {
      if (token !== activeToken) return
      veilPhase.value = 'idle'
      slowMode.value = false
      routeReady.value = false
      settling.value = false
      beamVisible.value = false
      beamProgress.value = 0
      activeKind = 'none'
    }, exitMs)
  }

  function beginTopLevel(targetPath: string): number {
    clearScheduledWork()
    const token = ++activeToken
    const cycleMs = getCycleMs()

    activeKind = 'top-level'
    routeCompleted = false
    startedAt = now()
    subpageSlowLoading.value = false

    activeModule.value = resolveModuleMeta(targetPath)
    cycleDurationMs.value = cycleMs
    cycleKey.value += 1
    slowMode.value = false
    routeReady.value = false
    settling.value = false
    veilPhase.value = 'active'
    beamVisible.value = true
    beamProgress.value = 22

    // 首帧推进顶部 2px 进度丝至第一周期目标，平滑呼应中央棱镜进度
    const cancelFrame = scheduleFrame(() => {
      activeFrames.delete(cancelFrame)
      if (token !== activeToken || routeCompleted) return
      beamProgress.value = 84
    })
    activeFrames.add(cancelFrame)

    // 第一完整周期结束后若路由仍未就绪，无缝转入慢加载巡航态
    setTrackedTimeout(() => {
      if (token !== activeToken || routeCompleted) return
      slowMode.value = true
      beamProgress.value = 88
    }, cycleMs)

    // 极端网络卡死兜底释放
    setTrackedTimeout(() => {
      if (token !== activeToken) return
      startLeaving(token)
    }, ROUTE_TRANSITION_TIMING.MAX_HOLD_MS)

    return token
  }

  function beginSubpage(targetPath: string): number {
    clearScheduledWork()
    const token = ++activeToken

    activeKind = 'subpage'
    routeCompleted = false
    startedAt = now()
    subpageShownAt = 0

    activeModule.value = resolveModuleMeta(targetPath)
    veilPhase.value = 'idle'
    slowMode.value = false
    routeReady.value = false
    settling.value = false
    subpageSlowLoading.value = false
    beamVisible.value = true
    beamProgress.value = 28

    const cancelFrame = scheduleFrame(() => {
      activeFrames.delete(cancelFrame)
      if (token !== activeToken || routeCompleted) return
      beamProgress.value = 78
    })
    activeFrames.add(cancelFrame)

    // 仅当重型子页加载超过 160ms 时在内容区柔和浮现轻量加载态
    setTrackedTimeout(() => {
      if (token !== activeToken || routeCompleted) return
      subpageSlowLoading.value = true
      subpageShownAt = now()
      beamProgress.value = 88
    }, ROUTE_TRANSITION_TIMING.SUBPAGE_DELAY_MS)

    // 兜底释放
    setTrackedTimeout(() => {
      if (token !== activeToken) return
      subpageSlowLoading.value = false
      beamVisible.value = false
      beamProgress.value = 0
      activeKind = 'none'
    }, ROUTE_TRANSITION_TIMING.MAX_HOLD_MS)

    return token
  }

  function completeNavigation(token: number): void {
    if (token !== activeToken || routeCompleted) return
    routeCompleted = true
    routeReady.value = true

    if (activeKind === 'top-level') {
      // 等双 rAF 确保新路由组件 DOM 与首帧真正提交完毕，再按完整周期收尾
      runAfterDoubleFrame(() => {
        if (token !== activeToken) return
        const cycleMs = cycleDurationMs.value
        const elapsed = now() - startedAt

        if (elapsed < cycleMs) {
          // 尚在第一完整周期内：在末尾 SETTLE_MS 节点点亮收尾（88% → 100% + 晶核凝光），
          // 待完整一周期自然播完后平滑退场
          const remaining = cycleMs - elapsed
          const settleMs = isReducedMotion() ? 0 : ROUTE_TRANSITION_TIMING.SETTLE_MS
          const settleDelay = Math.max(0, remaining - settleMs)

          setTrackedTimeout(() => {
            if (token !== activeToken) return
            beamProgress.value = 100
            settling.value = true
          }, settleDelay)

          setTrackedTimeout(() => {
            if (token !== activeToken) return
            startLeaving(token)
          }, remaining)
        } else {
          // 已进入慢加载续播态：补满 100% + 晶核轻闪定格一拍再退场，绝不半路硬切
          beamProgress.value = 100
          settling.value = true
          const settleMs = isReducedMotion() ? 0 : ROUTE_TRANSITION_TIMING.SETTLE_MS
          setTrackedTimeout(() => {
            if (token !== activeToken) return
            startLeaving(token)
          }, settleMs)
        }
      })
      return
    }

    if (activeKind === 'subpage') {
      clearScheduledWork()
      beamProgress.value = 100

      const hideSubpageOverlay = () => {
        if (token !== activeToken) return
        subpageSlowLoading.value = false
        setTrackedTimeout(() => {
          if (token !== activeToken) return
          beamVisible.value = false
          beamProgress.value = 0
          activeKind = 'none'
        }, ROUTE_TRANSITION_TIMING.BEAM_EXIT_MS)
      }

      if (subpageSlowLoading.value) {
        const shownFor = now() - subpageShownAt
        const remainVisible = Math.max(0, ROUTE_TRANSITION_TIMING.SUBPAGE_MIN_VISIBLE_MS - shownFor)
        setTrackedTimeout(hideSubpageOverlay, remainVisible)
      } else {
        hideSubpageOverlay()
      }
    }
  }

  function failNavigation(token: number): void {
    if (token !== activeToken) return
    routeCompleted = true
    clearScheduledWork()

    if (activeKind === 'top-level' && veilPhase.value === 'active') {
      startLeaving(token)
      return
    }

    subpageSlowLoading.value = false
    beamVisible.value = false
    beamProgress.value = 0
    veilPhase.value = 'idle'
    activeKind = 'none'
  }

  function dismissBootSplash(options: BootSplashDismissOptions): void {
    if (bootDismissed) return
    bootDismissed = true
    bootSplashPhase.value = 'active'

    const cycleMs = isReducedMotion()
      ? ROUTE_TRANSITION_TIMING.REDUCED_CYCLE_MS
      : ROUTE_TRANSITION_TIMING.SPLASH_CYCLE_MS
    const exitMs = isReducedMotion()
      ? ROUTE_TRANSITION_TIMING.REDUCED_EXIT_MS
      : ROUTE_TRANSITION_TIMING.SPLASH_EXIT_MS

    runAfterBootDoubleFrame(() => {
      const elapsed = Math.max(0, now() - options.bootStartedAt)
      const remain = Math.max(0, cycleMs - elapsed)

      setBootTimeout(() => {
        bootSplashPhase.value = 'leaving'
        options.onLeave()
        setBootTimeout(() => {
          bootSplashPhase.value = 'idle'
          options.onRemove()
        }, exitMs)
      }, remain)
    })
  }

  function dispose(): void {
    activeToken += 1
    clearScheduledWork()
    clearBootWork()
    veilPhase.value = 'idle'
    bootSplashPhase.value = 'idle'
    beamVisible.value = false
    beamProgress.value = 0
    slowMode.value = false
    routeReady.value = false
    settling.value = false
    subpageSlowLoading.value = false
    activeKind = 'none'
  }

  return {
    state: {
      veilPhase: readonly(veilPhase),
      bootSplashPhase: readonly(bootSplashPhase),
      pageRevealed,
      activeModule: readonly(activeModule),
      cycleKey: readonly(cycleKey),
      cycleDurationMs: readonly(cycleDurationMs),
      slowMode: readonly(slowMode),
      routeReady: readonly(routeReady),
      settling: readonly(settling),
      beamVisible: readonly(beamVisible),
      beamProgress: readonly(beamProgress),
      subpageSlowLoading: readonly(subpageSlowLoading),
    },
    beginTopLevel,
    beginSubpage,
    completeNavigation,
    failNavigation,
    dismissBootSplash,
    dispose,
  }
}

/** 全局单实例：router 钩子、App.vue 幕布与子布局共享同一份过渡状态 */
export const routeTransition = createRouteTransitionController()

export function useRouteTransition(): RouteTransitionState {
  return routeTransition.state
}

/** 在浏览器中通知 index.html 内联冷启动开屏完成完整一周期后优雅退场并销毁 */
export function dismissDomBootSplash(): void {
  if (typeof document === 'undefined') return
  const splashEl = document.getElementById('ez-boot-splash')
  if (!splashEl) return

  const w = window as Window & { __EZ_BOOT_AT__?: number }
  const bootStartedAt = typeof w.__EZ_BOOT_AT__ === 'number' ? w.__EZ_BOOT_AT__ : defaultNow()

  routeTransition.dismissBootSplash({
    bootStartedAt,
    onLeave: () => {
      splashEl.classList.add('is-leaving')
    },
    onRemove: () => {
      splashEl.remove()
      document.getElementById('ez-boot-splash-style')?.remove()
    },
  })
}
