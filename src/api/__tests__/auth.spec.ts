import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fetchCaptcha,
  fetchRegisteredUserCount,
  parseRegisteredUserCount,
  register,
  resetPasswordByEmail,
  sendRegisterEmailCode,
  sendResetPasswordEmailCode,
} from '../auth'
import { HttpError } from '../request'

function jsonResp(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('auth api registered user count', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('parses standard { count } object, integer string, zero, and bare number payloads', () => {
    expect(parseRegisteredUserCount({ count: 42 })).toBe(42)
    expect(parseRegisteredUserCount({ count: 0 })).toBe(0)
    expect(parseRegisteredUserCount({ count: '128' })).toBe(128)
    expect(parseRegisteredUserCount(19.8)).toBe(19)
  })

  it('rejects malformed or negative registered user count payloads', () => {
    expect(() => parseRegisteredUserCount(null)).toThrow(HttpError)
    expect(() => parseRegisteredUserCount({})).toThrow(HttpError)
    expect(() => parseRegisteredUserCount({ count: -1 })).toThrow(HttpError)
    expect(() => parseRegisteredUserCount({ count: 'abc' })).toThrow(HttpError)
    expect(() => parseRegisteredUserCount({ count: Number.NaN })).toThrow(HttpError)
  })

  it('fetches GET /auth/user-count publicly without Authorization header', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResp({ code: 1, msg: 'success', data: { count: 256 } }))
    vi.stubGlobal('fetch', fetchMock)

    const count = await fetchRegisteredUserCount()

    expect(count).toBe(256)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toMatch(/\/auth\/user-count$/)
    expect(init.method).toBe('GET')
    const headers = (init.headers ?? {}) as Record<string, string>
    expect(headers.Authorization).toBeUndefined()
  })
})

describe('auth api captcha and email registration', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('fetches graphical captcha publicly via GET /auth/captcha', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResp({
        code: 1,
        msg: 'success',
        data: { captchaKey: 'k-auto', imageBase64: 'data:image/png;base64,ABC' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const challenge = await fetchCaptcha()

    expect(challenge).toEqual({
      captchaKey: 'k-auto',
      challenge: 'data:image/png;base64,ABC',
      kind: 'image-base64',
    })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toMatch(/\/auth\/captcha$/)
    expect(init.method).toBe('GET')
    expect(((init.headers ?? {}) as Record<string, string>).Authorization).toBeUndefined()
  })

  it('sends register email verification code via POST /auth/email/send-code', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResp({
        code: 1,
        msg: 'success',
        data: { cooldownSeconds: 60, expireSeconds: 300 },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const res = await sendRegisterEmailCode('alice@163.com')

    expect(res).toEqual({ cooldownSeconds: 60, expireSeconds: 300 })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toMatch(/\/auth\/email\/send-code$/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ email: 'alice@163.com' })
    expect(((init.headers ?? {}) as Record<string, string>).Authorization).toBeUndefined()
  })

  it('submits username, password, email and emailCode to POST /auth/register', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResp({ code: 1, msg: 'success', data: '注册成功' }))
    vi.stubGlobal('fetch', fetchMock)

    const msg = await register({
      username: 'alice01',
      password: 'password123',
      email: 'alice@163.com',
      emailCode: '654321',
    })

    expect(msg).toBe('注册成功')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toMatch(/\/auth\/register$/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({
      username: 'alice01',
      password: 'password123',
      email: 'alice@163.com',
      emailCode: '654321',
    })
  })

  it('sends password reset email code via POST /auth/password/send-code publicly', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResp({
        code: 1,
        msg: 'success',
        data: { cooldownSeconds: 60, expireSeconds: 300 },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const res = await sendResetPasswordEmailCode('alice@163.com')

    expect(res).toEqual({ cooldownSeconds: 60, expireSeconds: 300 })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toMatch(/\/auth\/password\/send-code$/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ email: 'alice@163.com' })
    expect(((init.headers ?? {}) as Record<string, string>).Authorization).toBeUndefined()
  })

  it('submits email, emailCode, newPassword and turnstile token to POST /auth/password/reset', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResp({
        code: 1,
        msg: 'success',
        data: { username: 'alice01', message: '密码重置成功，请使用新密码登录' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const res = await resetPasswordByEmail(
      {
        email: 'alice@163.com',
        emailCode: '654321',
        newPassword: 'newPassword123',
      },
      'cf-reset-token',
    )

    expect(res).toEqual({
      username: 'alice01',
      message: '密码重置成功，请使用新密码登录',
    })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toMatch(/\/auth\/password\/reset$/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({
      email: 'alice@163.com',
      emailCode: '654321',
      newPassword: 'newPassword123',
    })
    const headers = (init.headers ?? {}) as Record<string, string>
    expect(headers.Authorization).toBeUndefined()
    expect(headers['X-Turnstile-Token']).toBe('cf-reset-token')
  })
})
