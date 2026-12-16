// src/composables/__tests__/routeTransition.spec.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  classifyNavigation,
  resolveModuleMeta,
  resolveTopLevelGroup,
} from '../routeTransitionMeta'
import {
  createRouteTransitionController,
  ROUTE_TRANSITION_TIMING,
} from '../useRouteTransition'

describe('routeTransitionMeta 路由分组与分类', () => {
  it('按路径前缀归类顶层模块分组', () => {
    expect(resolveTopLevelGroup('/')).toBe('home')
    expect(resolveTopLevelGroup('/user')).toBe('user')
    expect(resolveTopLevelGroup('/practice')).toBe('practice')
    expect(resolveTopLevelGroup('/practice/drill')).toBe('practice')
    expect(resolveTopLevelGroup('/practice/oj/42')).toBe('practice')
    expect(resolveTopLevelGroup('/ai')).toBe('ai')
    expect(resolveTopLevelGroup('/ai/images')).toBe('ai')
    expect(resolveTopLevelGroup('/community')).toBe('community')
    expect(resolveTopLevelGroup('/message-wall')).toBe('message-wall')
    expect(resolveTopLevelGroup('/login')).toBe('login')
    expect(resolveTopLevelGroup('/unknown-path')).toBe('home')
  })

  it('为每个顶层模块提供专属眉标、中文名与暗/亮强调色', () => {
    const practice = resolveModuleMeta('/practice/graph')
    expect(practice.group).toBe('practice')
    expect(practice.eyebrow).toBe('PRACTICE STUDIO')
    expect(practice.title).toBe('刷题工作台')
    expect(practice.accentDark).toBe('#34d399')
    expect(practice.accentLight).toBe('#059669')

    const ai = resolveModuleMeta('/ai/rag')
    expect(ai.group).toBe('ai')
    expect(ai.eyebrow).toBe('NEURAL ATELIER')
    expect(ai.title).toBe('EZ-AI 工作室')
  })

  it('正确区分首次进入、顶层模块切换、模块内子页切换与同页跳转', () => {
    // 首次冷启动（无 matched 记录）
    expect(
      classifyNavigation(
        { path: '/', fullPath: '/', matchedCount: 0 },
        { path: '/', fullPath: '/', matchedCount: 1 },
      ),
    ).toBe('initial')

    // 顶层模块切换
    expect(
      classifyNavigation(
        { path: '/', fullPath: '/', matchedCount: 1 },
        { path: '/practice/subject', fullPath: '/practice/subject', matchedCount: 2 },
      ),
    ).toBe('top-level')

    expect(
      classifyNavigation(
        { path: '/practice/drill', fullPath: '/practice/drill', matchedCount: 2 },
        { path: '/ai', fullPath: '/ai', matchedCount: 2 },
      ),
    ).toBe('top-level')

    // 模块内子页切换
    expect(
      classifyNavigation(
        { path: '/practice/subject', fullPath: '/practice/subject', matchedCount: 2 },
        { path: '/practice/drill', fullPath: '/practice/drill', matchedCount: 2 },
      ),
    ).toBe('subpage')

    expect(
      classifyNavigation(
        { path: '/ai', fullPath: '/ai', matchedCount: 2 },
        { path: '/ai/question-import', fullPath: '/ai/question-import', matchedCount: 2 },
      ),
    ).toBe('subpage')

    // 同路径仅改 query/hash 或重复跳转不触发遮罩
    expect(
      classifyNavigation(
        { path: '/practice/drill', fullPath: '/practice/drill?subject=1', matchedCount: 2 },
        { path: '/practice/drill', fullPath: '/practice/drill?subject=2', matchedCount: 2 },
      ),
    ).toBe('same')
  })
})

describe('createRouteTransitionController 完整周期状态机', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function createHarness(reducedMotion = false) {
    vi.setSystemTime(1000)
    const ctrl = createRouteTransitionController({
      now: () => Date.now(),
      scheduleFrame: (cb) => {
        const id = setTimeout(() => cb(), 16)
        return () => clearTimeout(id)
      },
      isReducedMotion: () => reducedMotion,
    })
    const advance = (ms: number) => {
      vi.advanceTimersByTime(ms)
    }
    return { ctrl, advance, getNow: () => Date.now() }
  }

  it('快速切页时必须播满至少两个完整动画周期（1120ms）后才开始退场', () => {
    const { ctrl, advance } = createHarness()

    const token = ctrl.beginTopLevel('/practice/subject')
    expect(ctrl.state.veilPhase.value).toBe('active')
    expect(ctrl.state.activeModule.value.group).toBe('practice')
    expect(ctrl.state.slowMode.value).toBe(false)
    expect(ctrl.state.beamVisible.value).toBe(true)
    expect(ROUTE_TRANSITION_TIMING.VEIL_CYCLE_MS).toBe(
      ROUTE_TRANSITION_TIMING.VEIL_SINGLE_CYCLE_MS * ROUTE_TRANSITION_TIMING.VEIL_MIN_CYCLES,
    )

    // 40ms 时路由组件就已加载完毕
    advance(40)
    ctrl.completeNavigation(token)

    // 走完第 1 个完整周期（560ms）时仍在播放第 2 个周期，绝不能提前退场
    advance(ROUTE_TRANSITION_TIMING.VEIL_SINGLE_CYCLE_MS)
    expect(ctrl.state.veilPhase.value).toBe('active')
    expect(ctrl.state.slowMode.value).toBe(false)

    // 在 1100ms（第 2 个周期尾声）仍处于 active
    advance(ROUTE_TRANSITION_TIMING.VEIL_CYCLE_MS - ROUTE_TRANSITION_TIMING.VEIL_SINGLE_CYCLE_MS - 60)
    expect(ctrl.state.veilPhase.value).toBe('active')

    // 播满完整两个周期（1120ms）后，进入 leaving 退场阶段
    advance(40)
    expect(ctrl.state.veilPhase.value).toBe('leaving')
    expect(ctrl.state.beamProgress.value).toBe(100)

    // 退场动画 240ms 结束后彻底归零 idle，此时 pageRevealed 才切为 true
    expect(ctrl.state.pageRevealed.value).toBe(false)
    advance(ROUTE_TRANSITION_TIMING.EXIT_MS + 10)
    expect(ctrl.state.veilPhase.value).toBe('idle')
    expect(ctrl.state.beamVisible.value).toBe(false)
    expect(ctrl.state.pageRevealed.value).toBe(true)
  })

  it('慢加载超过最少两个周期时自动切入续播巡航态，就绪后先定格收尾再退场', () => {
    const { ctrl, advance } = createHarness()

    const token = ctrl.beginTopLevel('/ai')
    // 超过两个完整周期（1120ms）路由仍未返回
    advance(ROUTE_TRANSITION_TIMING.VEIL_CYCLE_MS + 40)
    expect(ctrl.state.veilPhase.value).toBe('active')
    expect(ctrl.state.slowMode.value).toBe(true)
    expect(ctrl.state.beamProgress.value).toBeLessThan(100)

    // 到 1660ms 时路由才加载完成
    advance(500)
    ctrl.completeNavigation(token)

    // 经历双帧（32ms）后进入 100% 定格收尾（SETTLE_MS = 120ms），此时仍在 active
    advance(40)
    expect(ctrl.state.veilPhase.value).toBe('active')
    expect(ctrl.state.beamProgress.value).toBe(100)

    // 定格 120ms 结束后才进入 leaving
    advance(ROUTE_TRANSITION_TIMING.SETTLE_MS)
    expect(ctrl.state.veilPhase.value).toBe('leaving')

    // 退场 240ms 后归零
    advance(ROUTE_TRANSITION_TIMING.EXIT_MS + 10)
    expect(ctrl.state.veilPhase.value).toBe('idle')
  })

  it('连续快速点击不同模块时以最新导航为准，旧导航完成或报错不干扰新周期', () => {
    const { ctrl, advance } = createHarness()

    const firstToken = ctrl.beginTopLevel('/practice/subject')
    const firstKey = ctrl.state.cycleKey.value
    advance(150)

    // 中途改点 AI 模块
    const secondToken = ctrl.beginTopLevel('/ai')
    expect(ctrl.state.activeModule.value.group).toBe('ai')
    expect(ctrl.state.cycleKey.value).toBe(firstKey + 1)

    // 旧导航的 complete / fail 迟到，应被直接忽略
    ctrl.completeNavigation(firstToken)
    ctrl.failNavigation(firstToken)
    advance(450)
    expect(ctrl.state.veilPhase.value).toBe('active')

    // 新导航完成并走满周期后正常退场
    ctrl.completeNavigation(secondToken)
    advance(ROUTE_TRANSITION_TIMING.VEIL_CYCLE_MS + ROUTE_TRANSITION_TIMING.SETTLE_MS + ROUTE_TRANSITION_TIMING.EXIT_MS)
    expect(ctrl.state.veilPhase.value).toBe('idle')
  })

  it('同目标重复触发（如路由守卫原地重定向）保持平滑，报错可安全释放', () => {
    const { ctrl, advance } = createHarness()

    const t1 = ctrl.beginTopLevel('/login')
    expect(ctrl.state.veilPhase.value).toBe('active')

    // 模拟异步 chunk 加载异常
    advance(120)
    ctrl.failNavigation(t1)
    expect(ctrl.state.veilPhase.value).toBe('leaving')

    advance(ROUTE_TRANSITION_TIMING.EXIT_MS + 10)
    expect(ctrl.state.veilPhase.value).toBe('idle')
  })

  it('极端网络卡死时触发 8s 兜底释放，绝不永久锁屏', () => {
    const { ctrl, advance } = createHarness()

    ctrl.beginTopLevel('/community')
    expect(ctrl.state.veilPhase.value).toBe('active')

    advance(ROUTE_TRANSITION_TIMING.MAX_HOLD_MS + 20)
    expect(ctrl.state.veilPhase.value).toBe('leaving')

    advance(ROUTE_TRANSITION_TIMING.EXIT_MS + 10)
    expect(ctrl.state.veilPhase.value).toBe('idle')
  })

  it('子页面快速切换不触发大幕布也不闪烁局部加载态；超 160ms 时柔和补出', () => {
    const { ctrl, advance } = createHarness()

    // 场景 1：快切（80ms 完成）
    const fast = ctrl.beginSubpage('/practice/drill')
    expect(ctrl.state.veilPhase.value).toBe('idle')
    expect(ctrl.state.beamVisible.value).toBe(true)
    expect(ctrl.state.subpageSlowLoading.value).toBe(false)

    advance(80)
    ctrl.completeNavigation(fast)
    advance(300)
    expect(ctrl.state.subpageSlowLoading.value).toBe(false)
    expect(ctrl.state.beamVisible.value).toBe(false)

    // 场景 2：慢切（知识图谱 chunk 320ms 才回来）
    const slow = ctrl.beginSubpage('/practice/graph')
    advance(ROUTE_TRANSITION_TIMING.SUBPAGE_DELAY_MS + 10)
    expect(ctrl.state.subpageSlowLoading.value).toBe(true)
    expect(ctrl.state.veilPhase.value).toBe('idle')

    advance(150)
    ctrl.completeNavigation(slow)
    // 至少保留 SUBPAGE_MIN_VISIBLE_MS (260ms) 避免一闪而过
    advance(40)
    expect(ctrl.state.subpageSlowLoading.value).toBe(true)

    advance(ROUTE_TRANSITION_TIMING.SUBPAGE_MIN_VISIBLE_MS)
    expect(ctrl.state.subpageSlowLoading.value).toBe(false)
  })

  it('系统开启 prefers-reduced-motion 时自动缩短周期', () => {
    const { ctrl, advance } = createHarness(true)

    const token = ctrl.beginTopLevel('/user')
    advance(30)
    ctrl.completeNavigation(token)

    advance(ROUTE_TRANSITION_TIMING.REDUCED_CYCLE_MS + 50)
    expect(ctrl.state.veilPhase.value).toBe('leaving')

    advance(ROUTE_TRANSITION_TIMING.REDUCED_EXIT_MS + 20)
    expect(ctrl.state.veilPhase.value).toBe('idle')
  })

  it('冷启动开屏同样遵守最少播放完整两个周期（1700ms）后再移除', () => {
    const { ctrl, advance } = createHarness()
    const onLeave = vi.fn()
    const onRemove = vi.fn()

    expect(ROUTE_TRANSITION_TIMING.SPLASH_CYCLE_MS).toBe(
      ROUTE_TRANSITION_TIMING.SPLASH_SINGLE_CYCLE_MS * ROUTE_TRANSITION_TIMING.SPLASH_MIN_CYCLES,
    )

    // 假设页面在 t=1000 打开，1050ms 时 Vue 已就绪
    advance(50)
    ctrl.dismissBootSplash({
      bootStartedAt: 1000,
      onLeave,
      onRemove,
    })

    // 播完第 1 个开屏周期（850ms）时仍在播放第 2 圈，不应退场
    advance(ROUTE_TRANSITION_TIMING.SPLASH_SINGLE_CYCLE_MS)
    expect(onLeave).not.toHaveBeenCalled()

    // 满 1700ms（完整两周期）+ 双帧后触发退场
    advance(ROUTE_TRANSITION_TIMING.SPLASH_SINGLE_CYCLE_MS + 40)
    expect(onLeave).toHaveBeenCalledTimes(1)
    expect(onRemove).not.toHaveBeenCalled()

    // 退场淡出 340ms 后彻底移除开屏节点
    expect(ctrl.state.bootSplashPhase.value).toBe('leaving')
    expect(ctrl.state.pageRevealed.value).toBe(false)
    advance(ROUTE_TRANSITION_TIMING.SPLASH_EXIT_MS + 20)
    expect(onRemove).toHaveBeenCalledTimes(1)
    expect(ctrl.state.bootSplashPhase.value).toBe('idle')
    expect(ctrl.state.pageRevealed.value).toBe(true)
  })

  it('存在冷启动开屏时 pageRevealed 初始为 false，且中途路由切换不会中断开屏释放', () => {
    vi.setSystemTime(1000)
    const ctrl = createRouteTransitionController({
      now: () => Date.now(),
      scheduleFrame: (cb) => {
        const id = setTimeout(() => cb(), 16)
        return () => clearTimeout(id)
      },
      isReducedMotion: () => false,
      hasBootSplash: () => true,
    })

    expect(ctrl.state.bootSplashPhase.value).toBe('active')
    expect(ctrl.state.pageRevealed.value).toBe(false)

    const onLeave = vi.fn()
    const onRemove = vi.fn()
    ctrl.dismissBootSplash({ bootStartedAt: 1000, onLeave, onRemove })

    // 冷启动尚未结束时发生顶层切页，不应取消开屏计时器导致永久遮挡
    const token = ctrl.beginTopLevel('/user')
    vi.advanceTimersByTime(50)
    ctrl.completeNavigation(token)

    vi.advanceTimersByTime(
      ROUTE_TRANSITION_TIMING.SPLASH_CYCLE_MS + ROUTE_TRANSITION_TIMING.SPLASH_EXIT_MS + 100,
    )
    expect(onLeave).toHaveBeenCalledTimes(1)
    expect(onRemove).toHaveBeenCalledTimes(1)
    expect(ctrl.state.bootSplashPhase.value).toBe('idle')
    expect(ctrl.state.veilPhase.value).toBe('idle')
    expect(ctrl.state.pageRevealed.value).toBe(true)
  })
})
