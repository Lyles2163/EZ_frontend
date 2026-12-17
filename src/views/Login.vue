<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CodeSlots from '../components/login/CodeSlots.vue'
import ElectricBorder from '../components/login/ElectricBorder.vue'
import ForgotPasswordModal from '../components/login/ForgotPasswordModal.vue'
import SlideCommit from '../components/login/SlideCommit.vue'
import { fetchOAuthAuthorizeUrl, type OAuthProvider, type ResetPasswordResult } from '../api/auth'
import { useTheme } from '../composables/useTheme'
import { useLogin } from '../composables/useLogin'
import { resolveRedirect } from '../stores/auth'

const theme = useTheme()
const login = useLogin()
const {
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
  error,
  notice,
  isLogin,
  submit,
  refreshCaptcha,
  onCodeChange,
  sendEmailCode,
  onEmailCodeChange,
  switchTab,
} = login

// SlideCommit / CodeSlots / ElectricBorder 默认是深色皮肤，这里按当前主题把色值当 props 传进去，组件内部零改动
// electric 对应 --primary-500 的两套值；以后接用户自定义主题色时改这一处即可
const palette = computed(() =>
  theme.value === 'dark'
    ? { track: '#27272a', handle: '#fafafa', slot: '#27272a', digit: '#fafafa', accent: '#09090b', ink: '#fafafa', electric: '#fafafa' }
    : { track: '#e4e4e7', handle: '#18181b', slot: '#e4e4e7', digit: '#18181b', accent: '#ffffff', ink: '#18181b', electric: '#18181b' },
)

const commitLabel = computed(() => (isLogin.value ? '滑动登录' : '滑动注册'))
const doneLabel = computed(() => (isLogin.value ? '登录成功' : '注册成功'))
const errorLabel = computed(() => (isLogin.value ? '登录失败' : '注册失败'))
const passwordPlaceholder = computed(() => (isLogin.value ? '请输入密码' : '8-64 位'))
const sendEmailLabel = computed(() => {
  if (emailSending.value) return '发送中…'
  if (emailCooldown.value > 0) return `${emailCooldown.value}s 后重发`
  return emailSentTo.value ? '重新发送' : '发送验证码'
})

const route = useRoute()
const router = useRouter()
const oauthLoading = ref<OAuthProvider | null>(null)
const oauthError = ref('')
const showPassword = ref(false)
const forgotModalOpen = ref(false)

// 动态测量卡片内容区宽度，使 SlideCommit 全宽对齐，并保证 6 位验证码槽与图形码/发送按钮单行严丝合缝
const cardRef = ref<HTMLElement | null>(null)
const innerWidth = ref(384)
let innerObserver: ResizeObserver | null = null

const commitWidth = computed(() => Math.max(220, Math.round(innerWidth.value)))
const isStackedCode = computed(() => innerWidth.value < 340)
const slotSize = computed(() => {
  if (isStackedCode.value) return innerWidth.value < 290 ? 34 : 36
  if (innerWidth.value >= 376) return 38
  if (innerWidth.value >= 344) return 35
  return 32
})
const slotGap = computed(() => (innerWidth.value >= 360 ? 5 : 4))
const codeRowHeight = computed(() => Math.round(slotSize.value * 1.18))

onMounted(() => {
  const el = cardRef.value
  if (!el) return
  const syncFromEl = () => {
    const cs = window.getComputedStyle(el)
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0)
    const w = el.clientWidth - padX
    if (w > 0) innerWidth.value = w
  }
  syncFromEl()
  if (typeof ResizeObserver !== 'undefined') {
    innerObserver = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0
      if (w > 0) innerWidth.value = w
    })
    innerObserver.observe(el)
  }
})

onBeforeUnmount(() => {
  innerObserver?.disconnect()
  innerObserver = null
})

const oauthActionText = computed(() => (isLogin.value ? '登录' : '注册'))

const cardSub = computed(() =>
  isLogin.value ? '登录后继续你的刷题与 AI 对话' : '绑定邮箱完成验证，创建你的账号',
)

function handleSwitchTab(next: 'login' | 'register'): void {
  showPassword.value = false
  switchTab(next)
}

function openForgotPassword(): void {
  oauthError.value = ''
  forgotModalOpen.value = true
}

function handleForgotPasswordSuccess(result: ResetPasswordResult): void {
  forgotModalOpen.value = false
  showPassword.value = false
  if (!isLogin.value) {
    switchTab('login')
  }
  if (result.username) {
    form.username = result.username
  }
  form.password = ''
  error.value = ''
  notice.value = result.message || '密码重置成功，请使用新密码登录'
  void refreshCaptcha({ silent: true })
}

async function startOAuth(provider: OAuthProvider): Promise<void> {
  if (provider === 'qq' || provider === 'alipay' || oauthLoading.value) return
  oauthLoading.value = provider
  oauthError.value = ''
  try {
    const callbackUri = `${window.location.origin}/oauth/callback/${provider}`
    const { authorizeUrl } = await fetchOAuthAuthorizeUrl(provider, callbackUri)
    try {
      sessionStorage.setItem('ez-oauth-redirect', resolveRedirect(route.query.redirect))
      sessionStorage.setItem('ez-oauth-remember', remember.value ? '1' : '0')
    } catch {
      /* 隐私模式下无法写 sessionStorage，回调页自动回落默认页 */
    }
    if (authorizeUrl.startsWith('/')) {
      await router.push(authorizeUrl)
      return
    }
    window.location.href = authorizeUrl
  } catch (err) {
    oauthError.value = err instanceof Error && err.message ? err.message : '发起第三方登录失败'
  } finally {
    oauthLoading.value = null
  }
}
</script>

<template>
  <div class="login-page">
    <ElectricBorder class="login-frame" :color="palette.electric" :border-radius="20">
      <section ref="cardRef" class="login-card" aria-labelledby="login-title">
        <header class="card-head">
          <div class="head-row">
            <h1 id="login-title">EZ-Up</h1>
            <div class="tabs" role="tablist" aria-label="登录方式">
              <button
                  type="button"
                  class="tab"
                  role="tab"
                  :aria-selected="isLogin"
                  :data-active="isLogin ? '' : undefined"
                  @click="handleSwitchTab('login')"
              >
                登录
              </button>
              <button
                  type="button"
                  class="tab"
                  role="tab"
                  :aria-selected="!isLogin"
                  :data-active="!isLogin ? '' : undefined"
                  @click="handleSwitchTab('register')"
              >
                注册
              </button>
            </div>
          </div>
          <p class="card-sub">{{ cardSub }}</p>
        </header>

        <div class="fields" :style="{ '--code-h': `${codeRowHeight}px` }">
          <label class="field">
            <span class="field-label">用户名</span>
            <input
                v-model="form.username"
                class="input"
                type="text"
                autocomplete="username"
                placeholder="4-20 位字母、数字或下划线"
            />
          </label>

          <div class="field">
            <div class="field-head">
              <label for="login-password-input" class="field-label">密码</label>
              <button
                  v-if="isLogin"
                  type="button"
                  class="switch-btn"
                  @click="openForgotPassword"
              >
                忘记密码？
              </button>
            </div>
            <div class="input-wrap">
              <input
                  id="login-password-input"
                  v-model="form.password"
                  class="input input-has-action"
                  :type="showPassword ? 'text' : 'password'"
                  :autocomplete="isLogin ? 'current-password' : 'new-password'"
                  :placeholder="passwordPlaceholder"
              />
              <button
                  type="button"
                  class="input-action"
                  :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                  :title="showPassword ? '隐藏密码' : '显示密码'"
                  @click="showPassword = !showPassword"
              >
                <svg v-if="showPassword" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.8"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M3 3l18 18M10.58 10.58A2 2 0 0 0 13.42 13.42M9.88 5.09A10.94 10.94 0 0 1 12 4.9c5 0 9.27 3.11 10.5 7.1a11.3 11.3 0 0 1-3.16 4.58M6.61 6.61A11.2 11.2 0 0 0 1.5 12c1.23 3.99 5.5 7.1 10.5 7.1 1.61 0 3.14-.33 4.52-.92"
                  />
                </svg>
                <svg v-else viewBox="0 0 24 24" aria-hidden="true">
                  <path
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.8"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M1.5 12C2.73 8.01 7 4.9 12 4.9s9.27 3.11 10.5 7.1c-1.23 3.99-5.5 7.1-10.5 7.1S2.73 15.99 1.5 12Z"
                  />
                  <circle cx="12" cy="12" r="2.8" fill="none" stroke="currentColor" stroke-width="1.8" />
                </svg>
              </button>
            </div>
          </div>

          <template v-if="isLogin">
            <div class="field">
              <div class="field-head">
                <span class="field-label">图形验证码</span>
                <button
                    type="button"
                    class="refresh-btn"
                    :disabled="captchaLoading"
                    @click="refreshCaptcha()"
                >
                  <svg
                      class="refresh-icon"
                      :class="{ 'is-spinning': captchaLoading }"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                  >
                    <path
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6"
                    />
                  </svg>
                  <span>{{ captchaLoading ? '刷新中…' : '换一张' }}</span>
                </button>
              </div>

              <div class="code-row" :class="{ 'is-stacked': isStackedCode }">
                <CodeSlots
                    class-name="code-slots-host"
                    :length="6"
                    :value="form.captchaCode"
                    :status="captchaStatus"
                    :slot-size="slotSize"
                    :gap="slotGap"
                    :radius="9"
                    :accent-color="palette.accent"
                    :ink-color="palette.ink"
                    :slot-color="palette.slot"
                    :digit-color="palette.digit"
                    aria-label="六位数字图形验证码"
                    @change="onCodeChange"
                />

                <button
                    type="button"
                    class="captcha-box"
                    :class="{
                      'has-img': Boolean(captcha),
                      'is-loading': captchaLoading,
                      'is-retry': !captcha && !captchaLoading,
                    }"
                    :disabled="captchaLoading"
                    :title="captcha ? '看不清？点击换一张' : (captchaLoadError || '点击重新加载验证码')"
                    :aria-label="captcha ? '刷新图形验证码' : '重新加载图形验证码'"
                    @click="refreshCaptcha()"
                >
                  <img
                      v-if="captcha"
                      class="captcha-img"
                      :src="captcha.challenge"
                      :key="captcha.captchaKey"
                      alt="图形验证码图片"
                  />
                  <span v-else-if="captchaLoading" class="captcha-text">加载中…</span>
                  <span v-else class="captcha-text">点击重试</span>
                </button>
              </div>
            </div>

            <div class="meta-row">
              <label class="remember">
                <input v-model="remember" type="checkbox" />
                <span>记住我<em>（不勾则关闭标签页后失效）</em></span>
              </label>
              <button type="button" class="switch-btn" @click="handleSwitchTab('register')">
                去注册
              </button>
            </div>
          </template>

          <template v-else>
            <label class="field">
              <span class="field-label">绑定邮箱</span>
              <input
                  v-model="form.email"
                  class="input"
                  type="email"
                  autocomplete="email"
                  placeholder="请输入常用邮箱（QQ / 163 / Gmail 等）"
              />
            </label>

            <div class="field">
              <div class="field-head">
                <span class="field-label">邮箱验证码</span>
              </div>

              <div class="code-row" :class="{ 'is-stacked': isStackedCode }">
                <CodeSlots
                    class-name="code-slots-host"
                    :length="6"
                    :value="form.emailCode"
                    :status="emailCodeStatus"
                    :slot-size="slotSize"
                    :gap="slotGap"
                    :radius="9"
                    :accent-color="palette.accent"
                    :ink-color="palette.ink"
                    :slot-color="palette.slot"
                    :digit-color="palette.digit"
                    aria-label="六位数字邮箱验证码"
                    @change="onEmailCodeChange"
                />

                <button
                    type="button"
                    class="send-code-btn"
                    :disabled="emailSending || emailCooldown > 0"
                    @click="sendEmailCode"
                >
                  {{ sendEmailLabel }}
                </button>
              </div>

              <p v-if="emailSentHint" class="field-hint">{{ emailSentHint }}</p>
            </div>

            <div class="meta-row is-end">
              <button type="button" class="switch-btn" @click="handleSwitchTab('login')">
                已有账号？去登录
              </button>
            </div>
          </template>
        </div>

        <p v-if="error" class="banner banner-error">{{ error }}</p>
        <p v-if="notice" class="banner banner-ok">{{ notice }}</p>

        <div class="commit">
          <SlideCommit
              :label="commitLabel"
              :done-label="doneLabel"
              :error-label="errorLabel"
              :width="commitWidth"
              :height="46"
              :radius="23"
              :track-color="palette.track"
              :handle-color="palette.handle"
              :on-confirm="submit"
          />
        </div>

        <div class="oauth-section" aria-label="第三方快捷登录或注册">
          <div class="oauth-divider"><span>其他登录 / 注册方式</span></div>
          <div class="oauth-actions">
            <button
                class="oauth-icon-trigger"
                type="button"
                :disabled="oauthLoading !== null"
                :title="oauthLoading === 'github' ? '正在跳转 GitHub…' : `使用 GitHub ${oauthActionText}`"
                :aria-label="oauthLoading === 'github' ? `正在跳转 GitHub ${oauthActionText}` : `使用 GitHub ${oauthActionText}`"
                @click="startOAuth('github')"
            >
              <svg
                  v-if="oauthLoading === 'github'"
                  class="oauth-icon is-spinning"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
              >
                <circle
                    cx="12"
                    cy="12"
                    r="9"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.2"
                    stroke-opacity="0.25"
                />
                <path
                    d="M12 3a9 9 0 0 1 9 9"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.2"
                    stroke-linecap="round"
                />
              </svg>
              <svg v-else class="oauth-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path
                    fill="currentColor"
                    d="M12 2C6.48 2 2 6.58 2 12.24c0 4.52 2.87 8.36 6.84 9.72.5.1.68-.22.68-.49 0-.24-.01-.88-.01-1.72-2.78.62-3.37-1.38-3.37-1.38-.46-1.18-1.11-1.5-1.11-1.5-.91-.63.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.9 1.57 2.35 1.12 2.92.86.09-.66.35-1.12.64-1.38-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.3.1-2.71 0 0 .84-.27 2.75 1.05a9.35 9.35 0 0 1 5 0c1.91-1.32 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.6.69.49A10.22 10.22 0 0 0 22 12.24C22 6.58 17.52 2 12 2Z"
                />
              </svg>
            </button>

            <button
                class="oauth-icon-trigger"
                type="button"
                :disabled="oauthLoading !== null"
                :title="oauthLoading === 'google' ? '正在跳转 Google…' : `使用 Google ${oauthActionText}`"
                :aria-label="oauthLoading === 'google' ? `正在跳转 Google ${oauthActionText}` : `使用 Google ${oauthActionText}`"
                @click="startOAuth('google')"
            >
              <svg
                  v-if="oauthLoading === 'google'"
                  class="oauth-icon is-spinning"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
              >
                <circle
                    cx="12"
                    cy="12"
                    r="9"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.2"
                    stroke-opacity="0.25"
                />
                <path
                    d="M12 3a9 9 0 0 1 9 9"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.2"
                    stroke-linecap="round"
                />
              </svg>
              <svg v-else class="oauth-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.89c2.28-2.1 3.53-5.19 3.53-8.87Z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.89-3c-1.08.72-2.46 1.15-4.04 1.15-3.11 0-5.74-2.1-6.68-4.92H1.3v3.09A12 12 0 0 0 12 24Z" />
                <path fill="#FBBC05" d="M5.32 14.32a7.22 7.22 0 0 1 0-4.64V6.59H1.3a12 12 0 0 0 0 10.82l4.02-3.09Z" />
                <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.59 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.59l4.02 3.09C6.26 6.86 8.89 4.76 12 4.76Z" />
              </svg>
            </button>

            <button
                class="oauth-icon-trigger oauth-icon-gitee"
                type="button"
                :disabled="oauthLoading !== null"
                :title="oauthLoading === 'gitee' ? '正在跳转 Gitee…' : `使用 Gitee（码云）${oauthActionText}`"
                :aria-label="oauthLoading === 'gitee' ? `正在跳转 Gitee ${oauthActionText}` : `使用 Gitee ${oauthActionText}`"
                @click="startOAuth('gitee')"
            >
              <svg
                  v-if="oauthLoading === 'gitee'"
                  class="oauth-icon is-spinning"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
              >
                <circle
                    cx="12"
                    cy="12"
                    r="9"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.2"
                    stroke-opacity="0.25"
                />
                <path
                    d="M12 3a9 9 0 0 1 9 9"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.2"
                    stroke-linecap="round"
                />
              </svg>
              <svg v-else class="oauth-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path
                    fill="currentColor"
                    d="M11.984 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.016 0zm6.09 5.333c.328 0 .593.266.592.593v1.482a.594.594 0 0 1-.593.592H9.777c-.982 0-1.778.796-1.778 1.778v5.63c0 .327.266.592.593.592h5.63c.982 0 1.778-.796 1.778-1.778v-.296a.593.593 0 0 0-.592-.593h-4.15a.592.592 0 0 1-.592-.592v-1.482a.593.593 0 0 1 .593-.592h6.815c.327 0 .593.265.593.592v3.408a4 4 0 0 1-4 4H5.926a.593.593 0 0 1-.593-.593V9.778a4.444 4.444 0 0 1 4.445-4.444h8.296z"
                />
              </svg>
            </button>

            <span class="oauth-disabled-wrap" title="微信登录暂未开放">
              <button
                  class="oauth-icon-trigger oauth-icon-wechat"
                  type="button"
                  disabled
                  aria-disabled="true"
                  aria-label="微信登录（暂未开放）"
              >
                <svg class="oauth-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                      fill="currentColor"
                      d="M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 0 1 .213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.29.295a.326.326 0 0 0 .167-.054l1.903-1.114a.864.864 0 0 1 .717-.098 10.16 10.16 0 0 0 2.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348zM5.785 5.991c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178A1.17 1.17 0 0 1 4.623 7.17c0-.651.52-1.18 1.162-1.18zm5.813 0c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178 1.17 1.17 0 0 1-1.162-1.178c0-.651.52-1.18 1.162-1.18zm5.34 2.867c-1.797-.052-3.746.512-5.28 1.786-1.72 1.428-2.687 3.72-1.78 6.22.942 2.453 3.666 4.229 6.884 4.229.826 0 1.622-.12 2.361-.336a.722.722 0 0 1 .598.082l1.584.926a.272.272 0 0 0 .14.047c.134 0 .24-.111.24-.247 0-.06-.023-.12-.038-.177l-.327-1.233a.582.582 0 0 1-.023-.156.49.49 0 0 1 .201-.398C23.024 18.48 24 16.82 24 14.98c0-3.21-2.931-5.837-6.656-6.088V8.89c-.135-.01-.27-.027-.407-.032zm-2.53 3.274c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.97-.982zm4.844 0c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.969-.982z"
                  />
                </svg>
              </button>
            </span>

            <span class="oauth-disabled-wrap" title="QQ 登录暂未开放">
              <button
                  class="oauth-icon-trigger oauth-icon-qq"
                  type="button"
                  disabled
                  aria-disabled="true"
                  aria-label="QQ 登录（暂未开放）"
              >
                <svg class="oauth-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                      fill="currentColor"
                      d="M12.003 2c-3.816 0-6.277 2.608-6.277 6.388 0 .746.088 1.49.245 2.137-.788.784-1.913 2.35-1.913 3.904 0 .887.33 1.425.792 1.425.497 0 .935-.448 1.318-1.08.352.976.968 1.883 1.773 2.548-.594.374-1.454.828-1.454 1.426 0 .797 1.384 1.252 3.168 1.252 1.097 0 1.874-.24 2.348-.472.474.232 1.25.472 2.348.472 1.784 0 3.168-.455 3.168-1.252 0-.598-.86-1.052-1.454-1.426.805-.665 1.42-1.572 1.773-2.548.383.632.82 1.08 1.318 1.08.462 0 .792-.538.792-1.425 0-1.554-1.125-3.12-1.913-3.904.157-.647.245-1.391.245-2.137C18.28 4.608 15.819 2 12.003 2Z"
                  />
                </svg>
              </button>
            </span>

            <span class="oauth-disabled-wrap" title="支付宝登录暂未开放">
              <button
                  class="oauth-icon-trigger oauth-icon-alipay"
                  type="button"
                  disabled
                  aria-disabled="true"
                  aria-label="支付宝登录（暂未开放）"
              >
                <svg class="oauth-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="2" y="2" width="20" height="20" rx="5" fill="currentColor" />
                  <path
                      fill="#ffffff"
                      d="M17.9 14.95c-1.74-.62-3.44-1.3-4.62-1.84.56-1.04 1.02-2.25 1.28-3.45h-3.12V8.24h3.88V7.12h-3.88V5.4h-1.6c-.25 0-.27.22-.27.22v1.5H5.8v1.12h3.77v1.42H6.54v1.1h6.06c-.2.78-.54 1.56-.94 2.24-1.52-.54-3.14-.88-4.4-.66-1.46.26-2.32 1.3-2.16 2.58.18 1.4 1.56 2.24 3.46 2.02 1.52-.18 2.94-.98 4.02-2.26 1.52.74 3.64 1.72 5.42 2.46v-2.19h-.1Zm-9.6.83c-1.08.08-1.82-.34-1.92-1.02-.08-.6.44-1.14 1.28-1.26.96-.14 2.2.16 3.4.66-.82.92-1.8 1.54-2.76 1.62Z"
                  />
                </svg>
              </button>
            </span>
          </div>
          <p v-if="oauthError" class="banner banner-error">{{ oauthError }}</p>
        </div>
      </section>
    </ElectricBorder>

    <ForgotPasswordModal
      :open="forgotModalOpen"
      :theme="theme"
      @close="forgotModalOpen = false"
      @success="handleForgotPasswordSuccess"
    />
  </div>
</template>

<style scoped>
.login-page {
  min-height: calc(100vh - 96px);
  min-height: calc(100svh - 96px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px 16px 32px;
  box-sizing: border-box;
  /* ElectricBorder 的 canvas 每边外扩 60px，窄屏会撑出横向滚动条。
     用 clip 而非 hidden —— 只有 clip 能让 overflow-y 保持 visible，不裁切超高的卡片 */
  overflow-x: clip;
}

/* 宽度约束必须放在 frame 上：ElectricBorder 根节点自身没有宽度，
   卡片的 width:100% 会在 shrink-to-fit 的包裹层里塌陷 */
.login-frame {
  width: 100%;
  max-width: 432px;
}

.login-card {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 22px 24px;
  border-radius: 20px;
  background: var(--glass-bg);
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  box-shadow: 0 16px 40px var(--glass-shadow), inset 0 1px 0 var(--glass-highlight);
}

.card-head {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.card-head h1 {
  margin: 0;
  font-size: clamp(20px, 4.5vw, 22px);
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -0.025em;
  color: var(--text-primary);
}

.card-sub {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.4;
  color: var(--text-secondary);
}

.tabs {
  display: inline-grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px;
  padding: 3px;
  border-radius: 999px;
  background: var(--divider);
  flex-shrink: 0;
}

.tab {
  appearance: none;
  border: 0;
  background: transparent;
  border-radius: 999px;
  min-width: 58px;
  padding: 5px 14px;
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.3;
  color: var(--text-secondary);
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease, box-shadow 0.2s ease;
}

.tab:hover:not([data-active]) {
  color: var(--text-primary);
}

.tab[data-active] {
  background: var(--primary-500);
  color: var(--primary-contrast);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14);
}

.fields {
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.field-label {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--text-secondary);
}

.field-hint {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: var(--text-secondary);
  line-height: 1.4;
}

.input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.input {
  width: 100%;
  height: 40px;
  box-sizing: border-box;
  padding: 0 12px;
  font: inherit;
  font-size: 14px;
  color: var(--text-primary);
  background: var(--bg-elevated);
  border: 1px solid var(--glass-border-strong);
  border-radius: 10px;
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.input-has-action {
  padding-right: 38px;
}

.input:hover:not(:focus-visible) {
  border-color: var(--text-muted);
}

.input:focus-visible {
  border-color: var(--primary-500);
  box-shadow: 0 0 0 3px var(--divider);
}

.input-action {
  position: absolute;
  right: 6px;
  appearance: none;
  border: 0;
  background: transparent;
  width: 28px;
  height: 28px;
  padding: 0;
  border-radius: 7px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  cursor: pointer;
  transition: color 0.16s ease, background 0.16s ease;
}

.input-action:hover {
  color: var(--text-primary);
  background: var(--divider);
}

.input-action svg {
  width: 16px;
  height: 16px;
}

.refresh-btn {
  appearance: none;
  border: 0;
  background: transparent;
  padding: 2px 4px;
  margin: -2px -4px -2px auto;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font: inherit;
  font-size: 12px;
  color: var(--text-secondary);
  cursor: pointer;
  transition: color 0.16s ease, background 0.16s ease;
}

.refresh-btn:hover:not(:disabled) {
  color: var(--text-primary);
  background: var(--divider);
}

.refresh-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.refresh-icon {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
}

.refresh-icon.is-spinning {
  animation: login-spin 0.8s linear infinite;
}

@keyframes login-spin {
  to {
    transform: rotate(360deg);
  }
}

.code-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: nowrap;
}

.code-row.is-stacked {
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}

.code-row.is-stacked > :first-child {
  align-self: center;
}

/* 消除 CodeSlots 根元素 inline-block 基线留白，保证与图形码/发送按钮等高齐平 */
.code-row :deep(.code-slots-host) {
  display: inline-flex;
  flex-shrink: 0;
}

/* 增强 CodeSlots 填满态与聚焦态边界清晰度（绘制于子填充层之上，不改动组件源码） */
.code-row :deep([data-status='idle'] [data-filled]::after),
.code-row :deep([data-status='idle'] [data-active]::after) {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  z-index: 3;
}

.code-row :deep([data-status='idle'] [data-filled]::after) {
  box-shadow: inset 0 0 0 1px var(--glass-border-strong);
}

.code-row :deep([data-status='idle'] [data-active]::after) {
  box-shadow: inset 0 0 0 1.5px var(--primary-500);
}

.captcha-box,
.send-code-btn {
  appearance: none;
  flex: 1;
  min-width: 0;
  height: var(--code-h, 45px);
  box-sizing: border-box;
  border: 1px solid var(--glass-border-strong);
  border-radius: 9px;
  background: var(--bg-elevated);
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--text-primary);
  cursor: pointer;
  overflow: hidden;
  transition: border-color 0.2s ease, opacity 0.2s ease, background 0.2s ease;
}

.captcha-box.has-img {
  background: #ffffff;
  padding: 2px 4px;
}

.captcha-box:hover:not(:disabled),
.send-code-btn:hover:not(:disabled) {
  border-color: var(--primary-500);
}

.captcha-box.is-loading .captcha-img {
  opacity: 0.45;
}

.captcha-box:disabled {
  cursor: wait;
}

.captcha-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  user-select: none;
  transition: opacity 0.18s ease;
}

.captcha-text {
  font-size: 12px;
  color: var(--text-secondary);
}

.captcha-box.is-retry {
  border-color: rgba(239, 68, 68, 0.4);
}

.captcha-box.is-retry .captcha-text {
  color: #dc2626;
}

.captcha-box.is-retry:hover:not(:disabled) {
  border-color: #dc2626;
}

.send-code-btn {
  padding: 0 10px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.send-code-btn:hover:not(:disabled) {
  background: var(--glass-bg-hover);
}

.send-code-btn:disabled {
  opacity: 0.55;
  color: var(--text-secondary);
  cursor: not-allowed;
}

.meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 1px;
}

.meta-row.is-end {
  justify-content: flex-end;
}

.remember {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-secondary);
  cursor: pointer;
  user-select: none;
}

.remember em {
  font-style: normal;
  color: var(--text-muted);
}

.remember input {
  width: 14px;
  height: 14px;
  margin: 0;
  accent-color: var(--primary-500);
  flex-shrink: 0;
}

.switch-btn {
  appearance: none;
  border: 0;
  background: transparent;
  padding: 0;
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-primary);
  cursor: pointer;
  opacity: 0.78;
  transition: opacity 0.16s ease;
}

.switch-btn:hover {
  opacity: 1;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.banner {
  margin: 0;
  padding: 8px 12px;
  border-radius: 10px;
  font-size: 12.5px;
  line-height: 1.4;
}

.banner-error {
  color: #dc2626;
  background: rgba(239, 68, 68, 0.12);
}

.banner-ok {
  color: #15803d;
  background: rgba(34, 197, 94, 0.14);
}

.commit {
  width: 100%;
  min-width: 0;
  display: flex;
  justify-content: center;
}

.oauth-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.oauth-divider {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 11.5px;
  color: var(--text-muted);
}

.oauth-divider::before,
.oauth-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--divider);
}

.oauth-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
}

.oauth-disabled-wrap {
  display: inline-flex;
  cursor: not-allowed;
}

.oauth-icon-trigger {
  appearance: none;
  border: 0;
  background: transparent;
  padding: 0;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-primary);
  opacity: 0.82;
  cursor: pointer;
  transition: opacity 0.18s ease, transform 0.18s ease, background 0.18s ease;
}

.oauth-icon-trigger:hover:not(:disabled) {
  opacity: 1;
  transform: translateY(-1px);
  background: var(--divider);
}

.oauth-icon-trigger:focus-visible {
  outline: 2px solid var(--primary-500);
  outline-offset: 2px;
}

.oauth-icon-trigger:disabled {
  opacity: 0.3;
  cursor: not-allowed;
  pointer-events: none;
}

.oauth-icon {
  width: 22px;
  height: 22px;
  display: block;
  flex-shrink: 0;
}

.oauth-icon.is-spinning {
  animation: login-spin 0.8s linear infinite;
}

.oauth-icon-gitee {
  color: #c71d23;
}

.oauth-icon-wechat {
  color: #07c160;
  filter: grayscale(0.85);
}

.oauth-icon-alipay {
  color: #1677ff;
  filter: grayscale(0.85);
}

.oauth-icon-qq {
  color: #12b7f5;
  filter: grayscale(0.85);
}

@media (max-width: 767px) {
  .login-page {
    min-height: calc(100vh - 80px);
    min-height: calc(100svh - 80px);
    padding: 12px 12px 28px;
  }
  .login-card {
    padding: 18px 16px;
    gap: 13px;
  }
  .code-row {
    gap: 8px;
  }
  .oauth-actions {
    gap: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tab,
  .input,
  .input-action,
  .refresh-btn,
  .captcha-box,
  .captcha-img,
  .send-code-btn,
  .switch-btn,
  .oauth-icon-trigger {
    transition: none;
  }
  .refresh-icon.is-spinning,
  .oauth-icon.is-spinning {
    animation: none;
  }
}
</style>
