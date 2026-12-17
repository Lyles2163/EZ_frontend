import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  TURNSTILE_BYPASS_TOKEN,
  TURNSTILE_HEADER,
  TURNSTILE_SCRIPT_ID,
  TURNSTILE_SCRIPT_URL,
  __resetTurnstileLoaderForTest,
  buildTurnstileHeaders,
  describeTurnstileError,
  isTurnstileEnabled,
  loadTurnstileScript,
  resolveTurnstileSiteKey,
  type TurnstileApi,
  type TurnstileScriptLoaderEnv,
} from '../turnstile'

function createMockScriptElement() {
  const listeners = new Map<string, Set<() => void>>()
  let removed = false
  const el = {
    id: '',
    src: '',
    async: false,
    defer: false,
    addEventListener(type: string, fn: () => void) {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type)!.add(fn)
    },
    removeEventListener(type: string, fn: () => void) {
      listeners.get(type)?.delete(fn)
    },
    remove() {
      removed = true
    },
    emit(type: string) {
      const fns = [...(listeners.get(type) ?? [])]
      listeners.delete(type)
      for (const fn of fns) fn()
    },
    isRemoved() {
      return removed
    },
  }
  return el
}

function createFakeApi(): TurnstileApi {
  return {
    render: vi.fn(() => 'widget-1'),
    reset: vi.fn(),
    remove: vi.fn(),
    getResponse: vi.fn(() => 'tok'),
  }
}

describe('turnstile service', () => {
  afterEach(() => {
    __resetTurnstileLoaderForTest()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('resolves site key with explicit override taking precedence over env value', () => {
    expect(resolveTurnstileSiteKey('  override-key  ', 'env-key')).toBe('override-key')
    expect(resolveTurnstileSiteKey('', '  env-key  ')).toBe('env-key')
    expect(resolveTurnstileSiteKey(undefined, '0x4AAAAAAGwv9IQVvq6cLBYa')).toBe('0x4AAAAAAGwv9IQVvq6cLBYa')
  })

  it('builds X-Turnstile-Token header only when token is non-empty and not the bypass placeholder', () => {
    expect(buildTurnstileHeaders('  cf-tok-123  ')).toEqual({
      [TURNSTILE_HEADER]: 'cf-tok-123',
    })
    expect(buildTurnstileHeaders(TURNSTILE_BYPASS_TOKEN)).toEqual({})
    expect(buildTurnstileHeaders('')).toEqual({})
    expect(buildTurnstileHeaders('   ')).toEqual({})
    expect(buildTurnstileHeaders(undefined)).toEqual({})
    expect(buildTurnstileHeaders(null)).toEqual({})
  })

  it('evaluates isTurnstileEnabled with default-on semantics, explicit false disable, and raw IPv4 bypass', () => {
    expect(isTurnstileEnabled('true', 'ezupwork.l2.ink')).toBe(true)
    expect(isTurnstileEnabled('', 'localhost')).toBe(true)
    expect(isTurnstileEnabled('true', '127.0.0.1')).toBe(true)
    expect(isTurnstileEnabled('true', '103.236.98.145')).toBe(false)
    expect(isTurnstileEnabled('false', 'ezupwork.l2.ink')).toBe(false)
    expect(isTurnstileEnabled('  FALSE  ', 'ezupwork.l2.ink')).toBe(false)
  })

  it('maps known Cloudflare Turnstile error codes to actionable Chinese messages', () => {
    expect(describeTurnstileError('110200')).toContain('localhost')
    expect(describeTurnstileError('110100')).toContain('VITE_TURNSTILE_SITE_KEY')
    expect(describeTurnstileError('400020')).toContain('站点密钥无效')
    expect(describeTurnstileError('600010')).toContain('重试')
    expect(describeTurnstileError('timeout')).toContain('超时')
    expect(describeTurnstileError('999999')).toContain('999999')
    expect(describeTurnstileError()).toContain('加载失败')
  })

  it('deduplicates concurrent loadTurnstileScript calls and injects explicit render URL once', async () => {
    let api: TurnstileApi | undefined
    const scriptEl = createMockScriptElement()
    const createAndAppendScript = vi.fn((props: { id: string; src: string; async: boolean; defer: boolean }) => {
      scriptEl.id = props.id
      scriptEl.src = props.src
      scriptEl.async = props.async
      scriptEl.defer = props.defer
      return scriptEl as unknown as HTMLScriptElement
    })
    const env: TurnstileScriptLoaderEnv = {
      getTurnstile: () => api,
      getScriptById: () => null,
      createAndAppendScript,
      removeScript: (el) => el.remove(),
    }

    const p1 = loadTurnstileScript({ env })
    const p2 = loadTurnstileScript({ env })

    expect(createAndAppendScript).toHaveBeenCalledTimes(1)
    expect(scriptEl.id).toBe(TURNSTILE_SCRIPT_ID)
    expect(scriptEl.src).toBe(TURNSTILE_SCRIPT_URL)
    expect(scriptEl.async).toBe(true)
    expect(scriptEl.defer).toBe(true)

    api = createFakeApi()
    scriptEl.emit('load')

    const [r1, r2] = await Promise.all([p1, p2])
    expect(r1).toBe(api)
    expect(r2).toBe(api)
  })

  it('cleans up failed script tag and allows subsequent retry to succeed', async () => {
    let api: TurnstileApi | undefined
    const firstScript = createMockScriptElement()
    const secondScript = createMockScriptElement()
    let call = 0

    const env: TurnstileScriptLoaderEnv = {
      getTurnstile: () => api,
      getScriptById: () => null,
      createAndAppendScript: () => {
        call += 1
        return (call === 1 ? firstScript : secondScript) as unknown as HTMLScriptElement
      },
      removeScript: (el) => el.remove(),
    }

    const failedPromise = loadTurnstileScript({ env })
    firstScript.emit('error')
    await expect(failedPromise).rejects.toThrow('无法加载 Cloudflare Turnstile 脚本')
    expect(firstScript.isRemoved()).toBe(true)

    const retryPromise = loadTurnstileScript({ env })
    api = createFakeApi()
    secondScript.emit('load')
    await expect(retryPromise).resolves.toBe(api)
    expect(call).toBe(2)
  })

  it('rejects and removes injected script on load timeout', async () => {
    vi.useFakeTimers()
    const scriptEl = createMockScriptElement()
    const env: TurnstileScriptLoaderEnv = {
      getTurnstile: () => undefined,
      getScriptById: () => null,
      createAndAppendScript: () => scriptEl as unknown as HTMLScriptElement,
      removeScript: (el) => el.remove(),
    }

    const pending = loadTurnstileScript({ env, timeoutMs: 200 })
    vi.advanceTimersByTime(250)

    await expect(pending).rejects.toThrow('超时')
    expect(scriptEl.isRemoved()).toBe(true)
  })
})
