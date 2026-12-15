// src/components/practice/verdictCountdown.ts

export interface AutoAdvanceInput {
  open: boolean
  allowAutoNext: boolean
  canJudge: boolean
  isCorrect: boolean | null
  autoNextSeconds: number
}

/**
 * 统一判定当前弹窗是否应该启动自动切题倒计时：
 * 仅在弹窗开启、允许自动跳题（非回看态）、已完成判分（非待自评）、答对且设定秒数 > 0 时返回 true。
 */
export function shouldAutoAdvanceVerdict(input: AutoAdvanceInput): boolean {
  return (
    input.open
    && input.allowAutoNext
    && !input.canJudge
    && input.isCorrect === true
    && Number.isFinite(input.autoNextSeconds)
    && input.autoNextSeconds > 0
  )
}

export interface VerdictCountdownState {
  running: boolean
  paused: boolean
  totalMs: number
  remainingMs: number
  remainingSeconds: number
  progress: number
}

export interface VerdictCountdownOptions {
  tickMs?: number
  now?: () => number
  onStateChange?: (state: VerdictCountdownState) => void
  onComplete: () => void
}

export interface VerdictCountdownController {
  getState: () => VerdictCountdownState
  start: (seconds: number) => void
  pause: () => void
  resume: () => void
  resetDuration: (seconds: number) => void
  cancel: () => void
}

function makeState(
  running: boolean,
  paused: boolean,
  totalMs: number,
  remainingMs: number,
): VerdictCountdownState {
  const clampedRemaining = Math.max(0, remainingMs)
  return {
    running,
    paused,
    totalMs,
    remainingMs: clampedRemaining,
    remainingSeconds: clampedRemaining > 0 ? Math.ceil(clampedRemaining / 1000) : 0,
    progress: totalMs > 0 ? Math.max(0, Math.min(1, clampedRemaining / totalMs)) : 0,
  }
}

export function createVerdictCountdown(
  options: VerdictCountdownOptions,
): VerdictCountdownController {
  const tickMs = Math.max(16, options.tickMs ?? 50)
  const now = options.now ?? (() => Date.now())

  let timer: ReturnType<typeof setInterval> | null = null
  let running = false
  let paused = false
  let completed = false
  let totalMs = 0
  let remainingMs = 0
  let deadline = 0

  function clearTimer(): void {
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }

  function snapshot(): VerdictCountdownState {
    return makeState(running, paused, totalMs, remainingMs)
  }

  function notify(): void {
    options.onStateChange?.(snapshot())
  }

  function finish(): void {
    if (completed) return
    completed = true
    running = false
    paused = false
    remainingMs = 0
    clearTimer()
    notify()
    options.onComplete()
  }

  function tick(): void {
    if (!running || paused || completed) return
    remainingMs = Math.max(0, deadline - now())
    if (remainingMs <= 0) {
      finish()
      return
    }
    notify()
  }

  function armInterval(): void {
    clearTimer()
    timer = setInterval(tick, tickMs)
  }

  function cancel(): void {
    clearTimer()
    running = false
    paused = false
    completed = false
    totalMs = 0
    remainingMs = 0
    deadline = 0
    notify()
  }

  function start(seconds: number): void {
    clearTimer()
    if (!Number.isFinite(seconds) || seconds <= 0) {
      cancel()
      return
    }
    totalMs = Math.round(seconds * 1000)
    remainingMs = totalMs
    running = true
    paused = false
    completed = false
    deadline = now() + totalMs
    armInterval()
    notify()
  }

  function pause(): void {
    if (!running || paused || completed) return
    remainingMs = Math.max(0, deadline - now())
    paused = true
    clearTimer()
    notify()
  }

  function resume(): void {
    if (!running || !paused || completed) return
    if (remainingMs <= 0) {
      finish()
      return
    }
    paused = false
    deadline = now() + remainingMs
    armInterval()
    notify()
  }

  function resetDuration(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds <= 0) {
      cancel()
      return
    }
    if (!running) return
    if (paused) {
      totalMs = Math.round(seconds * 1000)
      remainingMs = totalMs
      notify()
      return
    }
    start(seconds)
  }

  return {
    getState: snapshot,
    start,
    pause,
    resume,
    resetDuration,
    cancel,
  }
}
