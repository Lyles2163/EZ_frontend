// src/composables/__tests__/homeReadiness.spec.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createHomeReadinessCoordinator,
  HOME_READY_TIMEOUT_MS,
  isPetVisualReady,
  markPetVisualReady,
  onPetVisualReady,
  resetPetVisualReady,
} from '../useHomeReadiness'

describe('createHomeReadinessCoordinator — 首页全组件就绪屏障', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function createHarness(timeoutMs = HOME_READY_TIMEOUT_MS) {
    const coordinator = createHomeReadinessCoordinator({
      timeoutMs,
      scheduleFrame: (cb) => {
        const id = setTimeout(() => cb(), 16)
        return () => clearTimeout(id)
      },
    })
    return { coordinator }
  }

  it('在封口前不会提前放行；全部已注册组件完成并经过双帧落盘后才返回 ready', async () => {
    const { coordinator } = createHarness()

    coordinator.expectNextMount()
    const waitPromise = coordinator.waitForReady()

    let resolved: string | null = null
    void waitPromise.then((res) => {
      resolved = res
    })

    const session = coordinator.attachMount()
    session.register('hero-aero-shards')
    session.register('hero-tech-text')
    session.register('act-cards-holo-0')
    session.register('act-finale-lanyard')

    // 即使部分组件在 seal 前就绪，未封口也不应提前完成
    session.markReady('hero-aero-shards')
    session.markReady('hero-tech-text')
    await vi.advanceTimersByTimeAsync(100)
    expect(resolved).toBeNull()
    expect(session.getPendingTasks()).toEqual(['act-cards-holo-0', 'act-finale-lanyard'])

    // Home.vue onMounted 封口，仍有未完成任务继续等待
    session.seal()
    await vi.advanceTimersByTimeAsync(100)
    expect(resolved).toBeNull()

    session.markReady('act-cards-holo-0')
    await vi.advanceTimersByTimeAsync(100)
    expect(resolved).toBeNull()

    // 最后一个组件就绪后，等待双 rAF（32ms）提交绘制才真正 resolve
    session.markReady('act-finale-lanyard')
    expect(session.getPendingTasks()).toEqual([])
    await vi.advanceTimersByTimeAsync(15)
    expect(resolved).toBeNull()

    await vi.advanceTimersByTimeAsync(25)
    expect(resolved).toBe('ready')
    expect(session.settled).toBe(true)
    expect(session.outcome).toBe('ready')
  })

  it('所有组件在封口前已同步就绪时，seal 后经过双帧立即放行', async () => {
    const { coordinator } = createHarness()
    const session = coordinator.attachMount()
    session.register('act-intro-magic-bento')
    session.markReady('act-intro-magic-bento')

    let resolved: string | null = null
    void coordinator.waitForReady().then((res) => {
      resolved = res
    })

    await vi.advanceTimersByTimeAsync(100)
    expect(resolved).toBeNull()

    session.seal()
    await vi.advanceTimersByTimeAsync(40)
    expect(resolved).toBe('ready')
  })

  it('无活跃首页会话时 waitForReady 立即返回 unmounted 不阻塞非首页路由', async () => {
    const { coordinator } = createHarness()
    const outcome = await coordinator.waitForReady()
    expect(outcome).toBe('unmounted')
  })

  it('某组件异常长期未就绪时触发超时兜底，绝不永久锁屏', async () => {
    const { coordinator } = createHarness(3000)
    coordinator.expectNextMount()
    const session = coordinator.attachMount()
    session.register('hero-aero-shards')
    session.register('act-finale-lanyard')
    session.markReady('hero-aero-shards')
    session.seal()

    let resolved: string | null = null
    void coordinator.waitForReady().then((res) => {
      resolved = res
    })

    await vi.advanceTimersByTimeAsync(2900)
    expect(resolved).toBeNull()

    await vi.advanceTimersByTimeAsync(150)
    expect(resolved).toBe('timeout')
    expect(session.settled).toBe(true)
  })

  it('加载期间离开首页或导航被取消时安全中止旧会话，且二次回首页重新开启全新屏障', async () => {
    const { coordinator } = createHarness()

    // 第一次进首页，中途切走
    coordinator.expectNextMount()
    const firstWait = coordinator.waitForReady()
    const firstSession = coordinator.attachMount()
    firstSession.register('act-finale-lanyard')
    firstSession.seal()
    firstSession.abort()

    expect(await firstWait).toBe('aborted')

    // 第二次切回首页
    coordinator.expectNextMount()
    const secondWait = coordinator.waitForReady()
    const secondSession = coordinator.attachMount()
    expect(secondSession.id).toBeGreaterThan(firstSession.id)
    secondSession.register('hero-aero-shards')
    secondSession.seal()
    secondSession.markReady('hero-aero-shards')

    await vi.advanceTimersByTimeAsync(40)
    expect(await secondWait).toBe('ready')
  })

  it('路由预期进入首页但实际被取消或跳往他页时 cancelExpected 可清理待挂载态', async () => {
    const { coordinator } = createHarness()
    coordinator.expectNextMount()
    const waitPromise = coordinator.waitForReady()

    coordinator.cancelExpected()
    expect(await waitPromise).toBe('aborted')
    expect(coordinator.getActiveSession()).toBeNull()
  })
})

describe('桌宠首帧出画状态总线（PetWidget visual readiness）', () => {
  afterEach(() => {
    resetPetVisualReady()
  })

  it('未就绪时先订阅，收到 markPetVisualReady 后立即触发且仅触发一次；已就绪后再次订阅立刻同步回调', () => {
    resetPetVisualReady()
    expect(isPetVisualReady()).toBe(false)

    const lateCb = vi.fn()
    const unsub = onPetVisualReady(lateCb)
    expect(lateCb).not.toHaveBeenCalled()

    markPetVisualReady()
    expect(isPetVisualReady()).toBe(true)
    expect(lateCb).toHaveBeenCalledTimes(1)

    // 重复标记不重复回调
    markPetVisualReady()
    expect(lateCb).toHaveBeenCalledTimes(1)
    unsub()

    // 已就绪后（例如站内切回首页）新订阅立刻同步回调
    const immediateCb = vi.fn()
    onPetVisualReady(immediateCb)
    expect(immediateCb).toHaveBeenCalledTimes(1)
  })

  it('取消订阅后不再收到通知', () => {
    resetPetVisualReady()
    const cb = vi.fn()
    const off = onPetVisualReady(cb)
    off()
    markPetVisualReady()
    expect(cb).not.toHaveBeenCalled()
  })
})
