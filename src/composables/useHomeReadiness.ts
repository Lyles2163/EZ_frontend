// src/composables/useHomeReadiness.ts
import { inject, provide, type InjectionKey } from 'vue'

export const HOME_READY_TIMEOUT_MS = 12000

export type HomeReadinessOutcome = 'ready' | 'timeout' | 'aborted' | 'unmounted'

export interface HomeReadinessSession {
  readonly id: number
  readonly settled: boolean
  readonly outcome: HomeReadinessOutcome | null
  register: (taskId: string) => void
  markReady: (taskId: string) => void
  seal: () => void
  abort: () => void
  wait: () => Promise<HomeReadinessOutcome>
  getPendingTasks: () => string[]
}

export interface HomeReadinessDeps {
  timeoutMs?: number
  scheduleFrame?: (cb: () => void) => () => void
}

export interface HomeReadinessCoordinator {
  /** 导航准备进入首页前调用：预创建等待态，避免 router 钩子与 Home.vue 挂载顺序竞态 */
  expectNextMount: () => void
  /** Home.vue setup 阶段调用：接管预期会话（或新建会话）并开始收集子组件就绪任务 */
  attachMount: () => HomeReadinessSession
  /** 等待当前首页所有已注册组件就绪（含双帧落盘）；若当前无首页会话则立即返回 */
  waitForReady: () => Promise<HomeReadinessOutcome>
  /** 导航取消或转向非首页时清理尚未挂载的预期会话 */
  cancelExpected: () => void
  /** 获取当前活跃会话（便于诊断与测试） */
  getActiveSession: () => HomeReadinessSession | null
  /** 释放全部计时器与帧回调 */
  dispose: () => void
}

function defaultScheduleFrame(cb: () => void): () => void {
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    const id = window.requestAnimationFrame(() => cb())
    return () => window.cancelAnimationFrame(id)
  }
  const id = setTimeout(cb, 16)
  return () => clearTimeout(id)
}

export const HOME_READINESS_KEY: InjectionKey<HomeReadinessSession> = Symbol('ez-home-readiness')

export function createHomeReadinessCoordinator(
  deps: HomeReadinessDeps = {},
): HomeReadinessCoordinator {
  const timeoutMs = deps.timeoutMs ?? HOME_READY_TIMEOUT_MS
  const scheduleFrame = deps.scheduleFrame ?? defaultScheduleFrame

  let nextId = 0

  interface InternalSession extends HomeReadinessSession {
    attached: boolean
    sealed: boolean
    tasks: Set<string>
    completed: Set<string>
    settle: (outcome: HomeReadinessOutcome) => void
    clearWork: () => void
  }

  let activeSession: InternalSession | null = null

  function createSession(attached: boolean): InternalSession {
    const id = ++nextId
    const tasks = new Set<string>()
    const completed = new Set<string>()
    let sealed = false
    let settled = false
    let outcome: HomeReadinessOutcome | null = null
    let finalizing = false
    let timeoutId: ReturnType<typeof setTimeout> | null = null
    const cancelFrames = new Set<() => void>()

    let resolvePromise!: (result: HomeReadinessOutcome) => void
    const promise = new Promise<HomeReadinessOutcome>((resolve) => {
      resolvePromise = resolve
    })

    const clearWork = () => {
      if (timeoutId !== null) {
        clearTimeout(timeoutId)
        timeoutId = null
      }
      for (const cancel of cancelFrames) cancel()
      cancelFrames.clear()
    }

    const settle = (nextOutcome: HomeReadinessOutcome) => {
      if (settled) return
      settled = true
      outcome = nextOutcome
      clearWork()
      resolvePromise(nextOutcome)
    }

    const scheduleDoubleFrameCommit = () => {
      if (settled || finalizing) return
      finalizing = true
      const cancel1 = scheduleFrame(() => {
        cancelFrames.delete(cancel1)
        if (settled) return
        const cancel2 = scheduleFrame(() => {
          cancelFrames.delete(cancel2)
          settle('ready')
        })
        cancelFrames.add(cancel2)
      })
      cancelFrames.add(cancel1)
    }

    const evaluate = () => {
      if (settled || !sealed) return
      for (const taskId of tasks) {
        if (!completed.has(taskId)) return
      }
      scheduleDoubleFrameCommit()
    }

    timeoutId = setTimeout(() => {
      timeoutId = null
      settle('timeout')
    }, Math.max(0, timeoutMs))

    const session: InternalSession = {
      id,
      attached,
      get sealed() {
        return sealed
      },
      set sealed(v: boolean) {
        sealed = v
      },
      get settled() {
        return settled
      },
      get outcome() {
        return outcome
      },
      tasks,
      completed,
      settle,
      clearWork,
      register(taskId: string) {
        if (settled || !taskId) return
        tasks.add(taskId)
      },
      markReady(taskId: string) {
        if (settled || !taskId) return
        tasks.add(taskId)
        completed.add(taskId)
        evaluate()
      },
      seal() {
        if (settled || sealed) return
        sealed = true
        evaluate()
      },
      abort() {
        settle('aborted')
        if (activeSession?.id === id) {
          activeSession = null
        }
      },
      wait() {
        return promise
      },
      getPendingTasks() {
        const pending: string[] = []
        for (const taskId of tasks) {
          if (!completed.has(taskId)) pending.push(taskId)
        }
        return pending
      },
    }

    return session
  }

  function expectNextMount(): void {
    if (activeSession && !activeSession.attached && !activeSession.settled) {
      return
    }
    if (activeSession && !activeSession.settled) {
      activeSession.settle('aborted')
    }
    activeSession = createSession(false)
  }

  function attachMount(): HomeReadinessSession {
    if (activeSession && !activeSession.attached && !activeSession.settled) {
      activeSession.attached = true
      return activeSession
    }
    if (activeSession && !activeSession.settled) {
      activeSession.settle('aborted')
    }
    const fresh = createSession(true)
    activeSession = fresh
    return fresh
  }

  function waitForReady(): Promise<HomeReadinessOutcome> {
    if (!activeSession) {
      return Promise.resolve('unmounted')
    }
    return activeSession.wait()
  }

  function cancelExpected(): void {
    if (activeSession && !activeSession.attached && !activeSession.settled) {
      const target = activeSession
      activeSession = null
      target.settle('aborted')
    }
  }

  function getActiveSession(): HomeReadinessSession | null {
    return activeSession
  }

  function dispose(): void {
    if (activeSession) {
      const target = activeSession
      activeSession = null
      target.settle('aborted')
    }
  }

  return {
    expectNextMount,
    attachMount,
    waitForReady,
    cancelExpected,
    getActiveSession,
    dispose,
  }
}

/** 全局单实例：main.ts 冷启动开屏、router 切页幕布与 Home.vue 及其五幕子组件共享 */
export const homeReadiness = createHomeReadinessCoordinator()

export function provideHomeReadiness(): HomeReadinessSession {
  const session = homeReadiness.attachMount()
  provide(HOME_READINESS_KEY, session)
  return session
}

export function useHomeReadiness(): HomeReadinessSession | null {
  return inject(HOME_READINESS_KEY, null)
}

/* ==========================================================================
   全局桌宠首帧出画状态总线：
   PetWidget 常驻在 App.vue 中，跨路由存活；冷启动与回首页时 Home.vue 据此等待
   桌宠视频首帧真正渲染完成（或精灵球落位 / 服务不可用兜底）后再放行 loading。
   ========================================================================== */

let petVisualReady = false
const petReadyListeners = new Set<() => void>()

export function isPetVisualReady(): boolean {
  return petVisualReady
}

export function markPetVisualReady(): void {
  if (petVisualReady) return
  petVisualReady = true
  for (const listener of petReadyListeners) {
    listener()
  }
  petReadyListeners.clear()
}

export function resetPetVisualReady(): void {
  petVisualReady = false
  petReadyListeners.clear()
}

export function onPetVisualReady(listener: () => void): () => void {
  if (petVisualReady) {
    listener()
    return () => {}
  }
  petReadyListeners.add(listener)
  return () => {
    petReadyListeners.delete(listener)
  }
}
