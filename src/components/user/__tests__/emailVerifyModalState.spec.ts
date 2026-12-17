import { describe, expect, it } from 'vitest'
import { BizError, HttpError } from '../../../api/request'
import {
  applyEmailVerifyCodeChange,
  formatEmailBindError,
} from '../emailVerifyModalState'

describe('emailVerifyModalState', () => {
  it('preserves error message when CodeSlots auto-clears to empty string after error animation', () => {
    const next = applyEmailVerifyCodeChange(
      { codeStatus: 'error', errorMessage: '邮箱绑定接口尚未就绪，请先重启 UserModule 服务后再试' },
      '',
    )
    expect(next.code).toBe('')
    expect(next.codeStatus).toBe('idle')
    expect(next.errorMessage).toBe('邮箱绑定接口尚未就绪，请先重启 UserModule 服务后再试')
  })

  it('clears error message and resets error status when user starts typing a new code', () => {
    const next = applyEmailVerifyCodeChange(
      { codeStatus: 'error', errorMessage: '邮箱验证码错误或已过期' },
      '3',
    )
    expect(next.code).toBe('3')
    expect(next.codeStatus).toBe('idle')
    expect(next.errorMessage).toBeNull()
  })

  it('formats 404/503 HttpError with explicit UserModule restart guidance', () => {
    expect(formatEmailBindError(new HttpError('Not Found', 404))).toContain('UserModule')
    expect(formatEmailBindError(new HttpError('Service Unavailable', 503))).toContain('UserModule')
    expect(formatEmailBindError(new BizError('邮箱验证码错误或已过期', 0))).toBe('邮箱验证码错误或已过期')
    expect(formatEmailBindError('unknown')).toBe('验证码校验失败，请重试')
  })
})
