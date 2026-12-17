import { HttpError } from '../../api/request'
import type { CodeSlotsStatus } from '../login/CodeSlots.vue'

export interface EmailVerifyInputState {
  codeStatus: CodeSlotsStatus
  errorMessage: string | null
}

/**
 * CodeSlots 在 status='error' 抖动排空动画结束后会自动 emit('change', '')。
 * 此时仅需把 codeStatus 复原为 idle 以便重新输入，绝不能把刚刚展示的错误文案一并抹掉；
 * 只有用户真正重新键入数字（nextCode.length > 0）时才清除错误提示。
 */
export function applyEmailVerifyCodeChange(
  state: EmailVerifyInputState,
  nextCode: string,
): EmailVerifyInputState & { code: string } {
  const nextStatus: CodeSlotsStatus = state.codeStatus === 'error' ? 'idle' : state.codeStatus
  const nextError = nextCode.length > 0 ? null : state.errorMessage
  return {
    code: nextCode,
    codeStatus: nextStatus,
    errorMessage: nextError,
  }
}

export function formatEmailBindError(err: unknown): string {
  if (err instanceof HttpError && (err.status === 404 || err.status === 503)) {
    return '邮箱绑定接口尚未就绪，请先重启 UserModule 服务后再试'
  }
  return err instanceof Error && err.message ? err.message : '验证码校验失败，请重试'
}
