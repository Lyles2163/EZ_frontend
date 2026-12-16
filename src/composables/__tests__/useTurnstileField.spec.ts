import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_TURNSTILE_REQUIRED_MESSAGE, useTurnstileField } from '../useTurnstileField'

describe('useTurnstileField', () => {
  it('starts unverified and returns null until a non-blank token is provided', () => {
    const field = useTurnstileField()
    expect(field.verified.value).toBe(false)
    expect(field.requiredMessage).toBe(DEFAULT_TURNSTILE_REQUIRED_MESSAGE)
    expect(field.requireToken()).toBeNull()
    expect(field.consumeToken()).toBeNull()

    field.token.value = '   '
    expect(field.verified.value).toBe(false)
    expect(field.requireToken()).toBeNull()
  })

  it('consumes token once, clears local state, and resets attached widget ref', () => {
    const resetMock = vi.fn()
    const field = useTurnstileField({ requiredMessage: '请完成校验' })
    field.widgetRef.value = { reset: resetMock }
    field.token.value = '  cf-live-token-01  '

    expect(field.requiredMessage).toBe('请完成校验')
    expect(field.verified.value).toBe(true)
    expect(field.requireToken()).toBe('cf-live-token-01')

    const consumed = field.consumeToken()
    expect(consumed).toBe('cf-live-token-01')
    expect(field.token.value).toBe('')
    expect(field.verified.value).toBe(false)
    expect(resetMock).toHaveBeenCalledTimes(1)

    // 二次消费应直接拦截，且不重复 reset
    expect(field.consumeToken()).toBeNull()
    expect(resetMock).toHaveBeenCalledTimes(1)
  })

  it('resets token and delegates to widgetRef safely even when unmounted', () => {
    const field = useTurnstileField()
    field.token.value = 'tok-abc'
    expect(() => field.reset()).not.toThrow()
    expect(field.token.value).toBe('')

    const resetMock = vi.fn()
    field.widgetRef.value = { reset: resetMock }
    field.token.value = 'tok-def'
    field.reset()
    expect(field.token.value).toBe('')
    expect(resetMock).toHaveBeenCalledTimes(1)
  })
})
