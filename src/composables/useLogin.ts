// src/composables/useLogin.ts
/**
 * 登录/注册页的唯一状态 owner：
 * - 登录页：进入页面或切回登录标签自动加载图形验证码，支持随时点图刷新与提交失败自动换图；
 * - 注册页：绑定邮箱 + 163 邮箱验证码发送（按邮箱独立 60s 冷却）与 6 位码校验；
 * - 统一把 submit 交给 SlideCommit 的 onConfirm 驱动按钮动画，校验通过后弹出 Turnstile 弹窗完成人机认证。
 */
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  CAPTCHA_LENGTH,
  fetchCaptcha,
  register,
  sendRegisterEmailCode,
  type CaptchaChallenge,
} from '../api/auth'
import { BizError } from '../api/request'
import { maskEmail } from '../components/user/heatmapUtils'
import { resolveRedirect, useAuthStore } from '../stores/auth'
import { requestTurnstileToken } from './useTurnstileModal'

export type LoginTab = 'login' | 'register'
export type CaptchaStatus = 'idle' | 'error' | 'success'

const USERNAME_RE = /^[a-zA-Z0-9_]{4,20}$/
const EMAIL_RE =
  /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/
const PASSWORD_MIN = 8
const PASSWORD_MAX = 64
const EMAIL_MAX = 128

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase()
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw)
  if (!email || email.length > EMAIL_MAX || email.includes('..')) return false
  return EMAIL_RE.test(email)
}

export function useLogin() {
  const auth = useAuthStore()
  const route = useRoute()
  const router = useRouter()

  const tab = ref<LoginTab>('login')
  const form = reactive({
    username: '',
    password: '',
    captchaCode: '',
    captchaKey: '',
    email: '',
    emailCode: '',
  })

  // 登录图形验证码状态（无 60s 冷却，挂载自动拉取，可随时刷新）
  const captcha = ref<CaptchaChallenge | null>(null)
  const captchaLoading = ref(false)
  const captchaLoadError = ref('')
  const captchaStatus = ref<CaptchaStatus>('idle')

  // 注册邮箱验证码状态（按邮箱独立记录冷却截止时间）
  const emailSending = ref(false)
  const emailCodeStatus = ref<CaptchaStatus>('idle')
  const emailSentTo = ref('')
  const emailExpireMinutes = ref(5)
  const emailCooldownUntil = new Map<string, number>()
  const nowMs = ref(Date.now())

  const remember = ref(false)
  const submitting = ref(false)
  const error = ref('')
  const notice = ref('')

  let captchaRequestSeq = 0
  let emailTickTimer: ReturnType<typeof setInterval> | undefined

  const isLogin = computed(() => tab.value === 'login')

  const emailCooldown = computed(() => {
    const normalized = normalizeEmail(form.email)
    if (!normalized) return 0
    const until = emailCooldownUntil.get(normalized) ?? 0
    return Math.max(0, Math.ceil((until - nowMs.value) / 1000))
  })

  const emailSentHint = computed(() => {
    if (!emailSentTo.value) return ''
    const current = normalizeEmail(form.email)
    if (current && current !== emailSentTo.value) return ''
    return `验证码已发送至 ${maskEmail(emailSentTo.value)}，${emailExpireMinutes.value} 分钟内有效`
  })

  function stopEmailTicker(): void {
    if (emailTickTimer !== undefined) {
      clearInterval(emailTickTimer)
      emailTickTimer = undefined
    }
  }

  function ensureEmailTicker(): void {
    nowMs.value = Date.now()
    if (emailTickTimer !== undefined) return
    emailTickTimer = setInterval(() => {
      const current = Date.now()
      nowMs.value = current
      let hasActive = false
      for (const [key, until] of emailCooldownUntil.entries()) {
        if (until <= current) {
          emailCooldownUntil.delete(key)
        } else {
          hasActive = true
        }
      }
      if (!hasActive) stopEmailTicker()
    }, 1000)
  }

  function validate(): string | null {
    if (!form.username.trim()) return '请输入用户名'
    if (!form.password) return '请输入密码'
    if (isLogin.value) {
      if (!captcha.value) return '图形验证码尚未就绪，请点击刷新'
      if (form.captchaCode.length !== CAPTCHA_LENGTH) return `请输入 ${CAPTCHA_LENGTH} 位图形验证码`
    } else {
      // 严格规则只用于注册：那是写入约束。登录不能拒绝服务端已认可的存量短密码账号。
      if (!USERNAME_RE.test(form.username.trim())) return '用户名需为 4-20 位字母、数字或下划线'
      if (form.password.length < PASSWORD_MIN || form.password.length > PASSWORD_MAX) {
        return `密码长度需为 ${PASSWORD_MIN}-${PASSWORD_MAX} 位`
      }
      if (!isValidEmail(form.email)) return '请输入有效的邮箱地址'
      if (form.emailCode.length !== CAPTCHA_LENGTH) return `请输入 ${CAPTCHA_LENGTH} 位邮箱验证码`
    }
    return null
  }

  const canSubmit = computed(() => !submitting.value && validate() === null)

  function clearCaptcha(): void {
    captchaRequestSeq += 1
    captcha.value = null
    captchaLoading.value = false
    captchaLoadError.value = ''
    form.captchaCode = ''
    form.captchaKey = ''
    captchaStatus.value = 'idle'
  }

  /**
   * 拉取一张新的登录图形验证码。
   * - preserveErrorStatus=true：验证码判错后自动换图时保留 'error'，让 CodeSlots 完整播完抖动排空动画；
   * - silent=true：进页自动加载或后台换图失败时只在图片框内提示重试，不强弹出顶部大红横幅。
   */
  async function refreshCaptcha(options?: {
    preserveErrorStatus?: boolean
    silent?: boolean
  }): Promise<void> {
    if (submitting.value && !options?.preserveErrorStatus && !options?.silent) return
    const seq = ++captchaRequestSeq
    captchaLoading.value = true
    captchaLoadError.value = ''
    if (!options?.silent) {
      error.value = ''
    }

    try {
      const challenge = await fetchCaptcha()
      if (seq !== captchaRequestSeq) return
      captcha.value = challenge
      form.captchaKey = challenge.captchaKey
      if (!options?.preserveErrorStatus) {
        form.captchaCode = ''
        captchaStatus.value = 'idle'
      }
    } catch (err) {
      if (seq !== captchaRequestSeq) return
      const msg = err instanceof Error ? err.message : '图形验证码加载失败'
      captcha.value = null
      form.captchaKey = ''
      captchaLoadError.value = msg
      if (!options?.silent) {
        error.value = msg
      }
    } finally {
      if (seq === captchaRequestSeq) {
        captchaLoading.value = false
      }
    }
  }

  /** 兼容旧调用名，直接刷新图形验证码 */
  async function requestCode(): Promise<void> {
    await refreshCaptcha()
  }

  function onCodeChange(code: string): void {
    form.captchaCode = code
    if (captchaStatus.value === 'error') captchaStatus.value = 'idle'
  }

  async function sendEmailCode(): Promise<void> {
    if (emailSending.value || submitting.value || emailCooldown.value > 0) return

    const email = normalizeEmail(form.email)
    if (!isValidEmail(email)) {
      error.value = '请输入有效的邮箱地址'
      return
    }

    error.value = ''
    notice.value = ''
    emailSending.value = true

    try {
      const result = await sendRegisterEmailCode(email)
      form.email = email
      form.emailCode = ''
      emailCodeStatus.value = 'idle'
      emailSentTo.value = email
      emailExpireMinutes.value = Math.max(1, Math.ceil(result.expireSeconds / 60))
      emailCooldownUntil.set(email, Date.now() + result.cooldownSeconds * 1000)
      ensureEmailTicker()
      notice.value = `验证码已发送至 ${maskEmail(email)}，请查收邮箱`
    } catch (err) {
      error.value = err instanceof Error ? err.message : '发送邮箱验证码失败，请稍后重试'
    } finally {
      emailSending.value = false
    }
  }

  function onEmailCodeChange(code: string): void {
    form.emailCode = code
    if (emailCodeStatus.value === 'error') emailCodeStatus.value = 'idle'
  }

  // SlideCommit 用它 await：reject 才会触发抖动复位，所以本地校验失败也必须 reject
  async function submit(): Promise<void> {
    const message = validate()
    if (message) {
      error.value = message
      throw new Error(message)
    }

    error.value = ''
    notice.value = ''

    const cfToken = await requestTurnstileToken({
      action: isLogin.value ? 'login' : 'register',
      title: isLogin.value ? '登录安全验证' : '注册安全验证',
      subtitle: isLogin.value
        ? '完成人机验证后弹窗将自动关闭并提交登录'
        : '完成人机验证后弹窗将自动关闭并完成注册',
    })
    if (!cfToken) {
      // 用户主动关闭弹窗：只让 SlideCommit 复位，不弹红色报错横幅
      throw new Error('已取消安全验证')
    }

    submitting.value = true

    try {
      if (isLogin.value) {
        await auth.login({
          username: form.username,
          password: form.password,
          captchaCode: form.captchaCode,
          captchaKey: form.captchaKey,
          remember: remember.value,
          turnstileToken: cfToken,
        })
        captchaStatus.value = 'success'
        router.replace(resolveRedirect(route.query.redirect))
        return
      }

      const normalizedEmail = normalizeEmail(form.email)
      await register(
        {
          username: form.username.trim(),
          password: form.password,
          email: normalizedEmail,
          emailCode: form.emailCode,
        },
        cfToken,
      )
      emailCodeStatus.value = 'success'
      form.password = ''
      form.email = ''
      form.emailCode = ''
      emailSentTo.value = ''
      emailCodeStatus.value = 'idle'
      clearCaptcha()
      tab.value = 'login'
      notice.value = '注册成功，请登录'
      void refreshCaptcha({ silent: true })
    } catch (err) {
      error.value =
        err instanceof Error
          ? err.message
          : isLogin.value
            ? '登录失败，请稍后重试'
            : '注册失败，请稍后重试'

      if (isLogin.value) {
        // 后端 verifyAndConsume 每次登录提交都会一次性作废图形码：
        // 验证码报错时保留 error 态让 CodeSlots 抖动，同时静默换新图；
        // 密码/账号错时也自动换新图并清空已填码，避免用户改完密码提交时踩旧图失效。
        if (err instanceof BizError && err.message.includes('验证码')) {
          captchaStatus.value = 'error'
          void refreshCaptcha({ preserveErrorStatus: true, silent: true })
        } else if (err instanceof BizError) {
          void refreshCaptcha({ silent: true })
        }
      } else if (err instanceof BizError && err.message.includes('验证码')) {
        emailCodeStatus.value = 'error'
      }

      throw err
    } finally {
      submitting.value = false
    }
  }

  function switchTab(next: LoginTab): void {
    if (next === tab.value) return
    tab.value = next
    error.value = ''
    notice.value = ''
    if (next === 'register') {
      clearCaptcha()
    } else if (!captcha.value && !captchaLoading.value) {
      void refreshCaptcha({ silent: true })
    }
  }

  onMounted(() => {
    if (tab.value === 'login' && !captcha.value) {
      void refreshCaptcha({ silent: true })
    }
  })

  onUnmounted(() => {
    captchaRequestSeq += 1
    stopEmailTicker()
  })

  return {
    tab,
    form,
    captcha,
    captchaLoading,
    captchaLoadError,
    captchaStatus,
    emailSending,
    emailCooldown,
    emailCodeStatus,
    emailSentTo,
    emailSentHint,
    remember,
    submitting,
    error,
    notice,
    isLogin,
    canSubmit,
    refreshCaptcha,
    requestCode,
    onCodeChange,
    sendEmailCode,
    onEmailCodeChange,
    submit,
    switchTab,
  }
}
