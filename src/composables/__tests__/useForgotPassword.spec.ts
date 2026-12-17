import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BizError } from '../../api/request'

const authApiMocks = vi.hoisted(() => ({
  sendResetPasswordEmailCode: vi.fn(),
  resetPasswordByEmail: vi.fn(),
}))

const turnstileMocks = vi.hoisted(() => ({
  requestTurnstileToken: vi.fn(),
}))

vi.mock('../../api/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/auth')>()
  return {
    ...actual,
    sendResetPasswordEmailCode: authApiMocks.sendResetPasswordEmailCode,
    resetPasswordByEmail: authApiMocks.resetPasswordByEmail,
  }
})

vi.mock('../useTurnstileModal', () => ({
  requestTurnstileToken: turnstileMocks.requestTurnstileToken,
}))

import { useForgotPassword } from '../useForgotPassword'

describe('useForgotPassword', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    authApiMocks.sendResetPasswordEmailCode.mockReset()
    authApiMocks.resetPasswordByEmail.mockReset()
    turnstileMocks.requestTurnstileToken.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('validates email, sends reset code, starts 60s cooldown and blocks duplicate clicks', async () => {
    authApiMocks.sendResetPasswordEmailCode.mockResolvedValue({
      cooldownSeconds: 60,
      expireSeconds: 300,
    })

    const fp = useForgotPassword()
    fp.form.email = 'bad-email'
    await fp.sendCode()
    expect(fp.error.value).toContain('邮箱')
    expect(authApiMocks.sendResetPasswordEmailCode).not.toHaveBeenCalled()

    fp.form.email = '  Alice@163.COM '
    await fp.sendCode()

    expect(authApiMocks.sendResetPasswordEmailCode).toHaveBeenCalledWith('alice@163.com')
    expect(fp.form.email).toBe('alice@163.com')
    expect(fp.cooldown.value).toBe(60)
    expect(fp.notice.value).toContain('验证码已发送')

    await fp.sendCode()
    expect(authApiMocks.sendResetPasswordEmailCode).toHaveBeenCalledTimes(1)
    fp.dispose()
  })

  it('validates password confirmation, verifies turnstile, resets password and returns username', async () => {
    turnstileMocks.requestTurnstileToken.mockResolvedValue('cf-token-1')
    authApiMocks.resetPasswordByEmail.mockResolvedValue({
      username: 'alice01',
      message: '密码重置成功，请使用新密码登录',
    })

    const fp = useForgotPassword()
    fp.form.email = 'alice@163.com'
    fp.form.emailCode = '123456'
    fp.form.newPassword = 'Password123'
    fp.form.confirmPassword = 'Mismatch123'

    const bad = await fp.submit()
    expect(bad).toBeNull()
    expect(fp.error.value).toContain('两次输入')
    expect(turnstileMocks.requestTurnstileToken).not.toHaveBeenCalled()

    fp.form.confirmPassword = 'Password123'
    const ok = await fp.submit()

    expect(turnstileMocks.requestTurnstileToken).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'password-reset' }),
    )
    expect(authApiMocks.resetPasswordByEmail).toHaveBeenCalledWith(
      {
        email: 'alice@163.com',
        emailCode: '123456',
        newPassword: 'Password123',
      },
      'cf-token-1',
    )
    expect(ok).toEqual({
      username: 'alice01',
      message: '密码重置成功，请使用新密码登录',
    })
    expect(fp.codeStatus.value).toBe('success')
    fp.dispose()
  })

  it('preserves error banner when CodeSlots drains to empty string after invalid code error', async () => {
    turnstileMocks.requestTurnstileToken.mockResolvedValue('cf-token-2')
    authApiMocks.resetPasswordByEmail.mockRejectedValue(new BizError('邮箱验证码错误或已过期', 0))

    const fp = useForgotPassword()
    fp.form.email = 'alice@163.com'
    fp.form.emailCode = '000000'
    fp.form.newPassword = 'Password123'
    fp.form.confirmPassword = 'Password123'

    const res = await fp.submit()
    expect(res).toBeNull()
    expect(fp.codeStatus.value).toBe('error')
    expect(fp.error.value).toBe('邮箱验证码错误或已过期')

    // CodeSlots 动画结束回调空串：状态归位，但错误提示不得被抹掉
    fp.onCodeChange('')
    expect(fp.codeStatus.value).toBe('idle')
    expect(fp.error.value).toBe('邮箱验证码错误或已过期')

    // 用户开始重新输入数字时清除报错
    fp.onCodeChange('5')
    expect(fp.error.value).toBe('')
    fp.dispose()
  })

  it('does not show red error banner when Turnstile modal is cancelled by user', async () => {
    turnstileMocks.requestTurnstileToken.mockResolvedValue(null)

    const fp = useForgotPassword()
    fp.form.email = 'alice@163.com'
    fp.form.emailCode = '123456'
    fp.form.newPassword = 'Password123'
    fp.form.confirmPassword = 'Password123'

    const res = await fp.submit()
    expect(res).toBeNull()
    expect(fp.error.value).toBe('')
    expect(authApiMocks.resetPasswordByEmail).not.toHaveBeenCalled()
    fp.dispose()
  })
})
