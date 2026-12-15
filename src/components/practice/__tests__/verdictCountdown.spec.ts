// src/components/practice/__tests__/verdictCountdown.spec.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createVerdictCountdown,
  shouldAutoAdvanceVerdict,
  type VerdictCountdownState,
} from '../verdictCountdown'

describe('shouldAutoAdvanceVerdict', () => {
  const base = {
    open: true,
    allowAutoNext: true,
    canJudge: false,
    isCorrect: true as boolean | null,
    autoNextSeconds: 3,
  }

  it('仅在弹窗开启、允许自动切题、无需自评、答对且秒数 > 0 时返回 true', () => {
    expect(shouldAutoAdvanceVerdict(base)).toBe(true)
  })

  it('答错时绝不自动跳转', () => {
    expect(shouldAutoAdvanceVerdict({ ...base, isCorrect: false })).toBe(false)
    expect(shouldAutoAdvanceVerdict({ ...base, isCorrect: null })).toBe(false)
  })

  it('简答题待自评时不自动跳转', () => {
    expect(shouldAutoAdvanceVerdict({ ...base, canJudge: true })).toBe(false)
  })

  it('回看模式（allowAutoNext=false）不自动跳转', () => {
    expect(shouldAutoAdvanceVerdict({ ...base, allowAutoNext: false })).toBe(false)
  })

  it('用户关闭自动跳转（0 秒）或弹窗未打开时不自动跳转', () => {
    expect(shouldAutoAdvanceVerdict({ ...base, autoNextSeconds: 0 })).toBe(false)
    expect(shouldAutoAdvanceVerdict({ ...base, autoNextSeconds: -1 })).toBe(false)
    expect(shouldAutoAdvanceVerdict({ ...base, open: false })).toBe(false)
  })
})

describe('createVerdictCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('倒计时走满设定秒数后仅触发一次 onComplete', () => {
    const onComplete = vi.fn()
    const states: VerdictCountdownState[] = []
    const ctrl = createVerdictCountdown({
      tickMs: 100,
      now: () => Date.now(),
      onStateChange: s => states.push(s),
      onComplete,
    })

    ctrl.start(3)
    expect(ctrl.getState().running).toBe(true)
    expect(ctrl.getState().remainingSeconds).toBe(3)
    expect(ctrl.getState().progress).toBe(1)

    vi.advanceTimersByTime(1500)
    expect(ctrl.getState().remainingSeconds).toBe(2)
    expect(onComplete).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1500)
    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(ctrl.getState().running).toBe(false)
    expect(ctrl.getState().remainingMs).toBe(0)

    vi.advanceTimersByTime(3000)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('pause 冻结剩余时间且不触发，resume 后走完剩余时间触发', () => {
    const onComplete = vi.fn()
    const ctrl = createVerdictCountdown({
      tickMs: 100,
      now: () => Date.now(),
      onComplete,
    })

    ctrl.start(3)
    vi.advanceTimersByTime(1200)
    ctrl.pause()
    expect(ctrl.getState().paused).toBe(true)
    expect(ctrl.getState().remainingMs).toBe(1800)

    vi.advanceTimersByTime(5000)
    expect(onComplete).not.toHaveBeenCalled()
    expect(ctrl.getState().remainingMs).toBe(1800)

    ctrl.resume()
    expect(ctrl.getState().paused).toBe(false)
    vi.advanceTimersByTime(1700)
    expect(onComplete).not.toHaveBeenCalled()
    vi.advanceTimersByTime(100)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('运行中 resetDuration 按新秒数重计，改为 0 则停止并不触发', () => {
    const onComplete = vi.fn()
    const ctrl = createVerdictCountdown({
      tickMs: 100,
      now: () => Date.now(),
      onComplete,
    })

    ctrl.start(3)
    vi.advanceTimersByTime(2000)
    ctrl.resetDuration(5)
    expect(ctrl.getState().remainingSeconds).toBe(5)
    vi.advanceTimersByTime(2500)
    expect(onComplete).not.toHaveBeenCalled()

    ctrl.resetDuration(0)
    expect(ctrl.getState().running).toBe(false)
    vi.advanceTimersByTime(10000)
    expect(onComplete).not.toHaveBeenCalled()
  })

  it('暂停态下 resetDuration 刷新时长并保持暂停，resume 后按新时长走满触发', () => {
    const onComplete = vi.fn()
    const ctrl = createVerdictCountdown({
      tickMs: 100,
      now: () => Date.now(),
      onComplete,
    })

    ctrl.start(3)
    vi.advanceTimersByTime(1000)
    ctrl.pause()
    ctrl.resetDuration(5)

    expect(ctrl.getState().paused).toBe(true)
    expect(ctrl.getState().remainingMs).toBe(5000)
    vi.advanceTimersByTime(8000)
    expect(onComplete).not.toHaveBeenCalled()

    ctrl.resume()
    vi.advanceTimersByTime(4900)
    expect(onComplete).not.toHaveBeenCalled()
    vi.advanceTimersByTime(100)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('cancel 彻底停止且绝不再触发 onComplete', () => {
    const onComplete = vi.fn()
    const ctrl = createVerdictCountdown({
      tickMs: 100,
      now: () => Date.now(),
      onComplete,
    })

    ctrl.start(2)
    vi.advanceTimersByTime(1000)
    ctrl.cancel()
    expect(ctrl.getState().running).toBe(false)
    vi.advanceTimersByTime(5000)
    expect(onComplete).not.toHaveBeenCalled()
  })
})
