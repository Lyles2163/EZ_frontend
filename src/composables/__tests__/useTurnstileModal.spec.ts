import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TURNSTILE_BYPASS_TOKEN } from '../../services/turnstile'
import {
  __resetTurnstileModalForTest,
  cancelTurnstileVerification,
  completeTurnstileVerification,
  requestTurnstileToken,
  useTurnstileModal,
} from '../useTurnstileModal'

describe('useTurnstileModal', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    __resetTurnstileModalForTest()
  })

  afterEach(() => {
    __resetTurnstileModalForTest()
    vi.useRealTimers()
  })

  it('opens modal, transitions to verified phase, auto-closes after delay, and resolves token', async () => {
    const modal = useTurnstileModal()
    expect(modal.open.value).toBe(false)

    const promise = requestTurnstileToken({
      action: 'ai-chat',
      title: 'AI 对话安全验证',
      subtitle: '验证后自动发送',
      autoCloseMs: 300,
    })

    expect(modal.open.value).toBe(true)
    expect(modal.phase.value).toBe('verifying')
    expect(modal.requestId.value).toBe(1)
    expect(modal.state.value.action).toBe('ai-chat')
    expect(modal.state.value.title).toBe('AI 对话安全验证')

    // 空白 token 不应触发通过
    completeTurnstileVerification('   ')
    expect(modal.phase.value).toBe('verifying')
    expect(modal.open.value).toBe(true)

    completeTurnstileVerification('  cf-token-xyz  ')
    expect(modal.phase.value).toBe('verified')
    expect(modal.open.value).toBe(true)

    vi.advanceTimersByTime(300)
    await expect(promise).resolves.toBe('cf-token-xyz')
    expect(modal.open.value).toBe(false)
    expect(modal.phase.value).toBe('verifying')
  })

  it('closes immediately and resolves null when user cancels during verifying phase', async () => {
    const modal = useTurnstileModal()
    const promise = requestTurnstileToken({ action: 'login' })

    expect(modal.open.value).toBe(true)
    cancelTurnstileVerification()

    await expect(promise).resolves.toBeNull()
    expect(modal.open.value).toBe(false)
  })

  it('preserves verified token if modal is closed manually during auto-close grace window', async () => {
    const modal = useTurnstileModal()
    const promise = requestTurnstileToken({ action: 'register', autoCloseMs: 500 })

    completeTurnstileVerification('cf-tok-already-ok')
    expect(modal.phase.value).toBe('verified')

    cancelTurnstileVerification()
    await expect(promise).resolves.toBe('cf-tok-already-ok')
    expect(modal.open.value).toBe(false)
  })

  it('resolves superseded pending request with null when a newer request opens', async () => {
    const modal = useTurnstileModal()
    const first = requestTurnstileToken({ action: 'login' })
    const second = requestTurnstileToken({ action: 'ai-image', autoCloseMs: 0 })

    await expect(first).resolves.toBeNull()
    expect(modal.open.value).toBe(true)
    expect(modal.requestId.value).toBe(2)
    expect(modal.state.value.action).toBe('ai-image')

    completeTurnstileVerification('tok-second')
    await expect(second).resolves.toBe('tok-second')
    expect(modal.open.value).toBe(false)
  })

  it('bypasses modal and resolves immediately when Turnstile is disabled', async () => {
    const modal = useTurnstileModal()
    const token = await requestTurnstileToken({ action: 'login', enabled: false })

    expect(token).toBe(TURNSTILE_BYPASS_TOKEN)
    expect(modal.open.value).toBe(false)
    expect(modal.requestId.value).toBe(0)
  })
})
