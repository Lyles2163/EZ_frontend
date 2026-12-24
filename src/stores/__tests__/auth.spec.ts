import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { toMillis } from '../../api/auth'
import { AuthError, request, requestBlob, setTokenGetter, setUnauthorizedHandler } from '../../api/request'
import { useAuthStore } from '../auth'

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000

function createMemoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k)
    },
    setItem: (k: string, v: string) => {
      map.set(k, String(v))
    },
  }
}

describe('auth store 30-day session persistence and 401/403 isolation', () => {
  let localStore: Storage
  let sessionStore: Storage

  beforeEach(() => {
    localStore = createMemoryStorage()
    sessionStore = createMemoryStorage()
    vi.stubGlobal('localStorage', localStore)
    vi.stubGlobal('sessionStorage', sessionStore)
    setActivePinia(createPinia())
  })

  afterEach(() => {
    setUnauthorizedHandler(() => {})
    setTokenGetter(() => null)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('persists login to localStorage by default and survives browser tab reopen', async () => {
    const expIso = new Date(Date.now() + THIRTY_DAYS_MS).toISOString()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            code: 1,
            msg: 'success',
            data: { token: 'jwt-30d-token', userName: 'alice', exp: expIso },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )

    const auth = useAuthStore()
    await auth.login({ username: 'alice', password: 'password123', captchaKey: 'k1', captchaCode: '123456' })

    expect(auth.isLoggedIn).toBe(true)
    expect(auth.remember).toBe(true)
    expect(localStore.getItem('ez-auth')).toContain('jwt-30d-token')
    expect(sessionStore.getItem('ez-auth')).toBeNull()

    // Simulate closing and reopening the browser tab: sessionStorage is wiped, new Pinia instance hydrates
    sessionStore.clear()
    setActivePinia(createPinia())
    const reopened = useAuthStore()

    expect(reopened.isLoggedIn).toBe(true)
    expect(reopened.token).toBe('jwt-30d-token')
    expect(reopened.userName).toBe('alice')
    expect(reopened.remember).toBe(true)
  })

  it('stores in sessionStorage only when user explicitly unchecks remember', async () => {
    const expMs = Date.now() + THIRTY_DAYS_MS
    localStore.setItem('ez-auth', JSON.stringify({ token: 'old', userName: 'old', exp: expMs }))

    const auth = useAuthStore()
    auth.loginByOAuth({ token: 'jwt-session-only', userName: 'bob', exp: expMs }, false)

    expect(auth.remember).toBe(false)
    expect(sessionStore.getItem('ez-auth')).toContain('jwt-session-only')
    expect(localStore.getItem('ez-auth')).toBeNull()
  })

  it('defaults OAuth login to localStorage persistence and supports epoch-second exp values', () => {
    const expSeconds = Math.floor((Date.now() + THIRTY_DAYS_MS) / 1000)
    expect(toMillis(expSeconds)).toBe(expSeconds * 1000)

    const auth = useAuthStore()
    auth.loginByOAuth({ token: 'jwt-oauth-30d', userName: 'gh_alice', exp: expSeconds })

    expect(auth.isLoggedIn).toBe(true)
    expect(auth.remember).toBe(true)
    expect(localStore.getItem('ez-auth')).toContain('jwt-oauth-30d')

    sessionStore.clear()
    setActivePinia(createPinia())
    const reopened = useAuthStore()
    expect(reopened.isLoggedIn).toBe(true)
    expect(reopened.token).toBe('jwt-oauth-30d')
  })

  it('triggers unauthorizedHandler on HTTP 401 but preserves login state on HTTP 403', async () => {
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    setTokenGetter(() => 'valid-30d-jwt')

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ code: 403, msg: '权限不足' }), {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
        .mockResolvedValueOnce(new Response(null, { status: 403 }))
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ code: 401, message: '无效或过期令牌' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
        .mockResolvedValueOnce(new Response(null, { status: 401 })),
    )

    // HTTP 403 on request() and requestBlob() must NOT invoke unauthorizedHandler
    await expect(request('/user/profile')).rejects.toMatchObject({ name: 'AuthError', status: 403 })
    await expect(requestBlob('/user/avatar/a.png')).rejects.toMatchObject({ name: 'AuthError', status: 403 })
    expect(onUnauthorized).not.toHaveBeenCalled()

    // HTTP 401 on request() and requestBlob() MUST invoke unauthorizedHandler
    await expect(request('/user/profile')).rejects.toBeInstanceOf(AuthError)
    expect(onUnauthorized).toHaveBeenCalledTimes(1)

    await expect(requestBlob('/user/avatar/a.png')).rejects.toBeInstanceOf(AuthError)
    expect(onUnauthorized).toHaveBeenCalledTimes(2)
  })
})
