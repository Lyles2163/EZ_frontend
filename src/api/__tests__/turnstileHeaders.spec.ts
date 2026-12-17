import { afterEach, describe, expect, it, vi } from 'vitest'
import { login, register } from '../auth'
import { request } from '../request'
import { TURNSTILE_HEADER } from '../../services/turnstile'

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('X-Turnstile-Token API header propagation', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('attaches X-Turnstile-Token on login and register without polluting JSON body', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          code: 1,
          msg: 'success',
          data: { token: 'jwt-1', userName: 'alice', exp: Date.now() + 60_000 },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ code: 1, msg: 'success', data: '注册成功' }))
    vi.stubGlobal('fetch', fetchMock)

    await login({ username: 'alice', password: 'secret', captchaCode: '123456', captchaKey: 'k1' }, 'tok-login')
    await register(
      { username: 'bob123', password: 'password123', email: 'bob@163.com', emailCode: '123456' },
      'tok-register',
    )

    const [, loginInit] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect((loginInit.headers as Record<string, string>)[TURNSTILE_HEADER]).toBe('tok-login')
    expect(JSON.parse(String(loginInit.body))).not.toHaveProperty('turnstileToken')

    const [, registerInit] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect((registerInit.headers as Record<string, string>)[TURNSTILE_HEADER]).toBe('tok-register')
    expect(JSON.parse(String(registerInit.body))).not.toHaveProperty('turnstileToken')
  })

  it('omits X-Turnstile-Token when token is absent or blank', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ code: 1, msg: 'success', data: 'ok' }))
      .mockResolvedValueOnce(jsonResponse({ code: 1, msg: 'success', data: 'ok' }))
    vi.stubGlobal('fetch', fetchMock)

    await request('/auth/check', { method: 'POST', body: { ok: true } })
    await request('/auth/check', { method: 'POST', body: { ok: true }, turnstileToken: '   ' })

    const [, firstInit] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect((firstInit.headers as Record<string, string>)[TURNSTILE_HEADER]).toBeUndefined()

    const [, secondInit] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect((secondInit.headers as Record<string, string>)[TURNSTILE_HEADER]).toBeUndefined()
  })
})
