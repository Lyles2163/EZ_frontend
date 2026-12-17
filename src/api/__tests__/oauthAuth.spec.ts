import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  completeOAuthLogin,
  extractOAuthCallbackCode,
  fetchOAuthAuthorizeUrl,
  parseOAuthProvider,
} from '../auth'
import { HttpError } from '../request'

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('auth api github & qq oauth login', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('fetches github authorize url via GET without Authorization header', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        code: 1,
        msg: 'success',
        data: {
          provider: 'github',
          authorizeUrl: 'https://github.com/login/oauth/authorize?client_id=c1&state=s1',
          mock: false,
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await fetchOAuthAuthorizeUrl('github', 'http://103.236.98.145:9878/oauth/callback/github')

    expect(result).toEqual({
      provider: 'github',
      authorizeUrl: 'https://github.com/login/oauth/authorize?client_id=c1&state=s1',
      mock: false,
    })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toMatch(/\/auth\/oauth\/github\/authorize-url\?redirectUri=http%3A%2F%2F103\.236\.98\.145%3A9878%2Foauth%2Fcallback%2Fgithub$/)
    expect(init.method).toBe('GET')
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined()
  })

  it('fetches qq mock authorize url', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        code: 1,
        data: {
          provider: 'qq',
          authorizeUrl: '/oauth/callback/qq?code=mock_qq_code&state=s2',
          mock: true,
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await fetchOAuthAuthorizeUrl('qq')

    expect(result.provider).toBe('qq')
    expect(result.mock).toBe(true)
    expect(result.authorizeUrl).toBe('/oauth/callback/qq?code=mock_qq_code&state=s2')
  })

  it('rejects malformed authorize url payload', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ code: 1, data: { provider: 'github' } })))

    await expect(fetchOAuthAuthorizeUrl('github')).rejects.toBeInstanceOf(HttpError)
  })

  it('posts code and state to callback endpoint and parses login result', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        code: 1,
        msg: 'success',
        data: {
          token: 'jwt-oauth-1',
          userName: 'gh_abc1234567',
          exp: '2026-12-16T12:00:00.000+00:00',
          provider: 'github',
          nickname: 'Octocat',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await completeOAuthLogin('github', 'code-1', 'state-1')

    expect(result).toEqual({
      token: 'jwt-oauth-1',
      userName: 'gh_abc1234567',
      exp: '2026-12-16T12:00:00.000+00:00',
      provider: 'github',
      nickname: 'Octocat',
    })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toMatch(/\/auth\/oauth\/github\/callback$/)
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ code: 'code-1', state: 'state-1' }))
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined()
  })

  it('rejects malformed callback login payload', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ code: 1, data: { token: 'only-token' } })))

    await expect(completeOAuthLogin('qq', 'c', 's')).rejects.toBeInstanceOf(HttpError)
  })

  it('supports google and alipay providers and extracts alipay auth_code query param', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          code: 1,
          data: {
            provider: 'google',
            authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=g1&state=sg',
            mock: false,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          code: 1,
          data: {
            token: 'jwt-ali',
            userName: 'ali_1234567890',
            exp: '2026-12-17T00:00:00.000+00:00',
            provider: 'alipay',
            nickname: '蓝鲸',
          },
        }),
      )
    vi.stubGlobal('fetch', fetchMock)

    const authRes = await fetchOAuthAuthorizeUrl('google', 'http://localhost:5173/oauth/callback/google')
    expect(authRes.provider).toBe('google')

    const cbRes = await completeOAuthLogin('alipay', 'ali_auth_code', 'st_ali')
    expect(cbRes.provider).toBe('alipay')
    expect(cbRes.userName).toBe('ali_1234567890')

    expect(parseOAuthProvider('Google')).toBe('google')
    expect(parseOAuthProvider('alipay')).toBe('alipay')
    expect(parseOAuthProvider('Gitee')).toBe('gitee')
    expect(parseOAuthProvider('wechat')).toBeNull()
    expect(extractOAuthCallbackCode({ code: 'gh-code' })).toBe('gh-code')
    expect(extractOAuthCallbackCode({ auth_code: 'ali-auth-code' })).toBe('ali-auth-code')
    expect(extractOAuthCallbackCode({})).toBe('')
  })

  it('supports gitee authorize-url and callback login', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          code: 1,
          data: {
            provider: 'gitee',
            authorizeUrl: 'https://gitee.com/oauth/authorize?client_id=gt1&state=sgt',
            mock: false,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          code: 1,
          data: {
            token: 'jwt-gt',
            userName: 'gt_1234567890',
            exp: '2026-12-17T00:00:00.000+00:00',
            provider: 'gitee',
            nickname: '码云同学',
          },
        }),
      )
    vi.stubGlobal('fetch', fetchMock)

    const authRes = await fetchOAuthAuthorizeUrl('gitee', 'https://ezupwork.l2.ink/oauth/callback/gitee')
    expect(authRes.provider).toBe('gitee')
    expect(authRes.authorizeUrl).toContain('gitee.com/oauth/authorize')

    const cbRes = await completeOAuthLogin('gitee', 'gt-code', 'sgt')
    expect(cbRes.provider).toBe('gitee')
    expect(cbRes.userName).toBe('gt_1234567890')
    expect(cbRes.nickname).toBe('码云同学')
  })
})
