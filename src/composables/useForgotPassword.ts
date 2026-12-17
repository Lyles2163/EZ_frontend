// src/composables/useForgotPassword.ts
/**
 * 忘记密码（邮箱验证码重置）弹窗状态机：
 * - 按邮箱独立维护 60s 发码冷却与有效期提示；
 * - 校验邮箱、6 位验证码、新密码长度（8-64 位）与两次密码一致；
 * - 兼容 CodeSlots 错码抖动排空后回调空串的时序，不误清错误文案；
 * - 提交前走 Turnstile 安全校验（action: 'password-reset'），成功后返回对应用户名供登录页自动回填。
 */
import { computed, reactive, ref } from 'vue'
import {
  CAPTCHA_LENGTH,
  resetPasswordByEmail,
  sendResetPasswordEmailCode,
  type ResetPasswordResult,
} from '../api/auth'
import { BizError, HttpError } from '../api/request'
import { maskEmail } from '../components/user/heatmapUtils'
import { isValidEmail, normalizeEmail, type CaptchaStatus } from './useLogin'
import { requestTurnstileToken } from './useTurnstileModal'

const PASSWORD_MIN = 8
const PASSWORD_MAX = 64

function parseCooldownSeconds(message: string): number | null {
  const match = message.match(/(\d+)\s*秒后再试/)
  if (!match) return null
  const secs = Number(match[1])
  return Number.isFinite(secs) && secs > 0 ? secs : null
}

function formatResetError(err: unknown, fallback: string): string {
  if (err instanceof HttpError && (err.status === 404 || err.status === 503)) {
    return '忘记密码接口尚未就绪，请先重启 AuthModule 与 GatewayModule 服务后再试'
  }
  return err instanceof Error && err.message ? err.message : fallback
}

export function useForgotPassword() {
  const form = reactive({
    email: '',
    emailCode: '',
    newPassword: '',
    confirmPassword: '',
  })

  const sending = ref(false)
  const submitting = ref(false)
  const codeStatus = ref<CaptchaStatus>('idle')
  const sentTo = ref('')
  const expireMinutes = ref(5)
  const error = ref('')
  const notice = ref('')

  const cooldownUntil = new Map<string, number>()
  const nowMs = ref(Date.now())
  let tickTimer: ReturnType<typeof setInterval> | undefined

  const cooldown = computed(() => {
    const normalized = normalizeEmail(form.email)
    if (!normalized) return 0
    const until = cooldownUntil.get(normalized) ?? 0
    return Math.max(0, Math.ceil((until - nowMs.value) / 1000))
  })

  const busy = computed(() => sending.value || submitting.value)

  const sentHint = computed(() => {
    if (!sentTo.value) return ''
    const current = normalizeEmail(form.email)
    if (current && current !== sentTo.value) return ''
    return `验证码已发送至 ${maskEmail(sentTo.value)}，${expireMinutes.value} 分钟内有效`
  })

  function stopTicker(): void {
    if (tickTimer !== undefined) {
      clearInterval(tickTimer)
      tickTimer = undefined
    }
  }

  function ensureTicker(): void {
    nowMs.value = Date.now()
    if (tickTimer !== undefined) return
    tickTimer = setInterval(() => {
      const current = Date.now()
      nowMs.value = current
      let hasActive = false
      for (const [key, until] of cooldownUntil.entries()) {
        if (until <= current) {
          cooldownUntil.delete(key)
        } else {
          hasActive = true
        }
      }
      if (!hasActive) stopTicker()
    }, 1000)
  }

  function onCodeChange(next: string): void {
    form.emailCode = next
    if (codeStatus.value === 'error') {
      codeStatus.value = 'idle'
    }
    // 仅当用户重新键入数字时清除报错，防止 CodeSlots 错码排空回调 '' 时把刚显示的错误文案抹掉
    if (next.length > 0 && error.value) {
      error.value = ''
    }
  }

  function validate(): string | null {
    if (!isValidEmail(form.email)) return '请输入有效的绑定邮箱地址'
    if (form.emailCode.trim().length !== CAPTCHA_LENGTH || !/^\d{6}$/.test(form.emailCode.trim())) {
      return `请输入 ${CAPTCHA_LENGTH} 位数字邮箱验证码`
    }
    if (!form.newPassword || form.newPassword.length < PASSWORD_MIN || form.newPassword.length > PASSWORD_MAX) {
      return `新密码长度需为 ${PASSWORD_MIN}-${PASSWORD_MAX} 位`
    }
    if (form.confirmPassword !== form.newPassword) {
      return '两次输入的新密码不一致'
    }
    return null
  }

  const canSubmit = computed(() => !busy.value && codeStatus.value !== 'success' && validate() === null)

  async function sendCode(): Promise<void> {
    if (busy.value || cooldown.value > 0 || codeStatus.value === 'success') return

    const email = normalizeEmail(form.email)
    if (!isValidEmail(email)) {
      error.value = '请输入有效的绑定邮箱地址'
      return
    }

    error.value = ''
    notice.value = ''
    sending.value = true
    try {
      const res = await sendResetPasswordEmailCode(email)
      form.email = email
      form.emailCode = ''
      codeStatus.value = 'idle'
      sentTo.value = email
      expireMinutes.value = Math.max(1, Math.ceil(res.expireSeconds / 60))
      cooldownUntil.set(email, Date.now() + res.cooldownSeconds * 1000)
      ensureTicker()
      notice.value = `验证码已发送至 ${maskEmail(email)}，请查收邮箱`
    } catch (err) {
      const msg = formatResetError(err, '发送验证码失败，请稍后重试')
      const remain = parseCooldownSeconds(msg)
      if (remain !== null) {
        cooldownUntil.set(email, Date.now() + remain * 1000)
        ensureTicker()
      }
      error.value = msg
    } finally {
      sending.value = false
    }
  }

  async function submit(): Promise<ResetPasswordResult | null> {
    if (busy.value || codeStatus.value === 'success') return null

    const validationError = validate()
    if (validationError) {
      error.value = validationError
      return null
    }

    error.value = ''
    notice.value = ''

    const cfToken = await requestTurnstileToken({
      action: 'password-reset',
      title: '重置密码安全验证',
      subtitle: '完成人机验证后将自动提交重置请求',
    })
    if (!cfToken) {
      return null
    }

    submitting.value = true
    try {
      const email = normalizeEmail(form.email)
      const result = await resetPasswordByEmail(
        {
          email,
          emailCode: form.emailCode.trim(),
          newPassword: form.newPassword,
        },
        cfToken,
      )
      codeStatus.value = 'success'
      notice.value = result.message
      return result
    } catch (err) {
      error.value = formatResetError(err, '重置密码失败，请稍后重试')
      if (err instanceof BizError && err.message.includes('验证码')) {
        codeStatus.value = 'error'
      }
      return null
    } finally {
      submitting.value = false
    }
  }

  function reset(): void {
    form.email = ''
    form.emailCode = ''
    form.newPassword = ''
    form.confirmPassword = ''
    codeStatus.value = 'idle'
    sentTo.value = ''
    error.value = ''
    notice.value = ''
    sending.value = false
    submitting.value = false
  }

  function dispose(): void {
    stopTicker()
  }

  return {
    form,
    sending,
    submitting,
    busy,
    cooldown,
    codeStatus,
    sentTo,
    sentHint,
    error,
    notice,
    canSubmit,
    onCodeChange,
    sendCode,
    submit,
    reset,
    dispose,
  }
}
