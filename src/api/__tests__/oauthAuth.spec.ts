import { afterEach, describe, expect, it, vi } from 'vitest'
import { completeOAuthLogin, fetchOAuthAuthorizeUrl } from '../auth'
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

    const result = await fetchOAuthAuthorizeUrl('github')

    expect(result).toEqual({
      provider: 'github',
      authorizeUrl: 'https://github.com/login/oauth/authorize?client_id=c1&state=s1',
      mock: false,
    })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toMatch(/\/auth\/oauth\/github\/authorize-url$/)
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
})
