import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BizError } from '../../api/request'

const lifecycleHooks = vi.hoisted(() => ({
  mounted: [] as Array<() => void>,
  unmounted: [] as Array<() => void>,
}))

const authApiMocks = vi.hoisted(() => ({
  fetchCaptcha: vi.fn(),
  register: vi.fn(),
  sendRegisterEmailCode: vi.fn(),
}))

const authStoreMocks = vi.hoisted(() => ({
  login: vi.fn(),
}))

const routerMocks = vi.hoisted(() => ({
  replace: vi.fn(),
  routeQuery: {} as Record<string, unknown>,
}))

const turnstileModalMocks = vi.hoisted(() => ({
  requestTurnstileToken: vi.fn(),
}))

vi.mock('vue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue')>()
  return {
    ...actual,
    onMounted: (fn: () => void) => {
      lifecycleHooks.mounted.push(fn)
    },
    onUnmounted: (fn: () => void) => {
      lifecycleHooks.unmounted.push(fn)
    },
  }
})

vi.mock('../../api/auth', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/auth')>()
  return {
    ...original,
    fetchCaptcha: authApiMocks.fetchCaptcha,
    register: authApiMocks.register,
    sendRegisterEmailCode: authApiMocks.sendRegisterEmailCode,
  }
})

vi.mock('../../stores/auth', () => ({
  useAuthStore: () => authStoreMocks,
  resolveRedirect: (raw: unknown) => (typeof raw === 'string' && raw.startsWith('/') ? raw : '/practice'),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: routerMocks.routeQuery }),
  useRouter: () => ({ replace: routerMocks.replace }),
}))

vi.mock('../useTurnstileModal', () => ({
  requestTurnstileToken: turnstileModalMocks.requestTurnstileToken,
}))

import { isValidEmail, normalizeEmail, useLogin } from '../useLogin'

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

function setupLogin() {
  lifecycleHooks.mounted.length = 0
  lifecycleHooks.unmounted.length = 0
  const state = useLogin()
  for (const fn of lifecycleHooks.mounted) fn()
  return {
    state,
    unmount: () => {
      for (const fn of lifecycleHooks.unmounted) fn()
    },
  }
}

describe('useLogin', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-15T12:00:00Z'))
    authApiMocks.fetchCaptcha.mockReset()
    authApiMocks.register.mockReset()
    authApiMocks.sendRegisterEmailCode.mockReset()
    authStoreMocks.login.mockReset()
    routerMocks.replace.mockReset()
    routerMocks.routeQuery = {}
    turnstileModalMocks.requestTurnstileToken.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('validates and normalizes emails properly', () => {
    expect(normalizeEmail('  Alice@163.COM ')).toBe('alice@163.com')
    expect(isValidEmail('alice@163.com')).toBe(true)
    expect(isValidEmail('user.name+1@qq.com')).toBe(true)
    expect(isValidEmail('a@gmail.com')).toBe(true)
    expect(isValidEmail('')).toBe(false)
    expect(isValidEmail('alice@localhost')).toBe(false)
    expect(isValidEmail('a..b@163.com')).toBe(false)
  })

  it('auto-fetches graphical captcha on mount and refreshes immediately without 60s cooldown', async () => {
    authApiMocks.fetchCaptcha
      .mockResolvedValueOnce({ captchaKey: 'k1', challenge: 'data:image/png;base64,1', kind: 'image-base64' })
      .mockResolvedValueOnce({ captchaKey: 'k2', challenge: 'data:image/png;base64,2', kind: 'image-base64' })

    const { state, unmount } = setupLogin()
    await flushMicrotasks()

    expect(authApiMocks.fetchCaptcha).toHaveBeenCalledTimes(1)
    expect(state.captcha.value?.captchaKey).toBe('k1')
    expect(state.form.captchaKey).toBe('k1')

    await state.refreshCaptcha()
    expect(authApiMocks.fetchCaptcha).toHaveBeenCalledTimes(2)
    expect(state.captcha.value?.captchaKey).toBe('k2')
    expect(state.form.captchaKey).toBe('k2')
    unmount()
  })

  it('auto-refreshes graphical captcha on both captcha error and password error', async () => {
    authApiMocks.fetchCaptcha
      .mockResolvedValueOnce({ captchaKey: 'k1', challenge: 'img1', kind: 'image-base64' })
      .mockResolvedValueOnce({ captchaKey: 'k2', challenge: 'img2', kind: 'image-base64' })
      .mockResolvedValueOnce({ captchaKey: 'k3', challenge: 'img3', kind: 'image-base64' })

    const { state, unmount } = setupLogin()
    await flushMicrotasks()

    state.form.username = 'alice01'
    state.form.password = 'password123'
    state.form.captchaCode = '111111'

    turnstileModalMocks.requestTurnstileToken.mockResolvedValueOnce('cf-tok-1')
    authStoreMocks.login.mockRejectedValueOnce(new BizError('图形验证码错误或已失效'))
    await expect(state.submit()).rejects.toThrow('图形验证码错误或已失效')
    await flushMicrotasks()

    expect(state.captchaStatus.value).toBe('error')
    expect(state.captcha.value?.captchaKey).toBe('k2')
    expect(turnstileModalMocks.requestTurnstileToken).toHaveBeenCalledTimes(1)
    expect(turnstileModalMocks.requestTurnstileToken).toHaveBeenLastCalledWith(
      expect.objectContaining({ action: 'login' }),
    )

    state.onCodeChange('')
    expect(state.captchaStatus.value).toBe('idle')
    state.form.captchaCode = '222222'

    turnstileModalMocks.requestTurnstileToken.mockResolvedValueOnce('cf-tok-2')
    authStoreMocks.login.mockRejectedValueOnce(new BizError('密码错误'))
    await expect(state.submit()).rejects.toThrow('密码错误')
    await flushMicrotasks()

    expect(state.captcha.value?.captchaKey).toBe('k3')
    expect(state.form.captchaCode).toBe('')
    expect(turnstileModalMocks.requestTurnstileToken).toHaveBeenCalledTimes(2)
    unmount()
  })

  it('tracks per-email 60s cooldown so editing to another email can resend immediately', async () => {
    authApiMocks.fetchCaptcha.mockResolvedValue({ captchaKey: 'k1', challenge: 'img1', kind: 'image-base64' })
    authApiMocks.sendRegisterEmailCode.mockResolvedValue({ cooldownSeconds: 60, expireSeconds: 300 })

    const { state, unmount } = setupLogin()
    await flushMicrotasks()

    state.switchTab('register')
    state.form.email = '  Wrong@163.COM '
    await state.sendEmailCode()

    expect(authApiMocks.sendRegisterEmailCode).toHaveBeenCalledWith('wrong@163.com')
    expect(state.emailCooldown.value).toBe(60)
    expect(state.emailSentHint.value).toContain('wr***@163.com')

    vi.advanceTimersByTime(10_000)
    expect(state.emailCooldown.value).toBe(50)

    // User notices typo and switches email: cooldown immediately drops to 0 for the new email
    state.form.email = 'right@qq.com'
    expect(state.emailCooldown.value).toBe(0)

    // Switching back to original email restores its remaining cooldown
    state.form.email = 'wrong@163.com'
    expect(state.emailCooldown.value).toBe(50)
    unmount()
  })

  it('validates email + emailCode, registers, switches back to login and auto-loads captcha', async () => {
    authApiMocks.fetchCaptcha
      .mockResolvedValueOnce({ captchaKey: 'k1', challenge: 'img1', kind: 'image-base64' })
      .mockResolvedValueOnce({ captchaKey: 'k-after-reg', challenge: 'img2', kind: 'image-base64' })
    authApiMocks.register.mockResolvedValueOnce('注册成功')

    const { state, unmount } = setupLogin()
    await flushMicrotasks()

    state.switchTab('register')
    state.form.username = 'newuser01'
    state.form.password = 'password123'
    state.form.email = 'NewUser@163.com'

    // Missing 6-digit email code must reject before opening Turnstile modal
    await expect(state.submit()).rejects.toThrow('请输入 6 位邮箱验证码')
    expect(turnstileModalMocks.requestTurnstileToken).not.toHaveBeenCalled()

    state.onEmailCodeChange('654321')
    turnstileModalMocks.requestTurnstileToken.mockResolvedValueOnce('cf-tok-reg')
    await state.submit()
    await flushMicrotasks()

    expect(turnstileModalMocks.requestTurnstileToken).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'register' }),
    )
    expect(authApiMocks.register).toHaveBeenCalledWith(
      {
        username: 'newuser01',
        password: 'password123',
        email: 'newuser@163.com',
        emailCode: '654321',
      },
      'cf-tok-reg',
    )
    expect(state.tab.value).toBe('login')
    expect(state.form.username).toBe('newuser01')
    expect(state.form.password).toBe('')
    expect(state.form.email).toBe('')
    expect(state.form.emailCode).toBe('')
    expect(state.notice.value).toBe('注册成功，请登录')
    expect(state.captcha.value?.captchaKey).toBe('k-after-reg')
    unmount()
  })

  it('marks emailCodeStatus as error when register rejects with invalid email code', async () => {
    authApiMocks.fetchCaptcha.mockResolvedValue({ captchaKey: 'k1', challenge: 'img1', kind: 'image-base64' })
    authApiMocks.register.mockRejectedValueOnce(new BizError('邮箱验证码错误或已过期'))

    const { state, unmount } = setupLogin()
    await flushMicrotasks()

    state.switchTab('register')
    state.form.username = 'newuser02'
    state.form.password = 'password123'
    state.form.email = 'user02@qq.com'
    state.form.emailCode = '000000'
    turnstileModalMocks.requestTurnstileToken.mockResolvedValueOnce('cf-tok-reg')

    await expect(state.submit()).rejects.toThrow('邮箱验证码错误或已过期')
    expect(state.emailCodeStatus.value).toBe('error')
    expect(state.form.email).toBe('user02@qq.com')
    expect(turnstileModalMocks.requestTurnstileToken).toHaveBeenCalledTimes(1)
    unmount()
  })

  it('aborts silently without showing error banner when user cancels the Turnstile modal', async () => {
    authApiMocks.fetchCaptcha.mockResolvedValue({ captchaKey: 'k1', challenge: 'img1', kind: 'image-base64' })
    turnstileModalMocks.requestTurnstileToken.mockResolvedValueOnce(null)

    const { state, unmount } = setupLogin()
    await flushMicrotasks()

    state.form.username = 'alice01'
    state.form.password = 'password123'
    state.form.captchaCode = '123456'

    await expect(state.submit()).rejects.toThrow('已取消安全验证')
    expect(state.error.value).toBe('')
    expect(authStoreMocks.login).not.toHaveBeenCalled()
    unmount()
  })
})
