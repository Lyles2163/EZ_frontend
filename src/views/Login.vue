<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CodeSlots from '../components/login/CodeSlots.vue'
import ElectricBorder from '../components/login/ElectricBorder.vue'
import SlideCommit from '../components/login/SlideCommit.vue'
import { fetchOAuthAuthorizeUrl, type OAuthProvider } from '../api/auth'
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

const cardSub = computed(() =>
  isLogin.value ? '登录后继续你的刷题与 AI 对话' : '绑定邮箱完成验证，创建你的账号',
)

async function startOAuth(provider: OAuthProvider): Promise<void> {
  if (oauthLoading.value) return
  oauthLoading.value = provider
  oauthError.value = ''
  try {
    const { authorizeUrl } = await fetchOAuthAuthorizeUrl(provider)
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
      <section class="login-card" aria-labelledby="login-title">
        <header class="card-head">
          <h1 id="login-title">EZ-Up</h1>
          <p class="card-sub">{{ cardSub }}</p>
        </header>

        <div class="tabs" role="tablist" aria-label="登录方式">
          <button
              type="button"
              class="tab"
              role="tab"
              :aria-selected="isLogin"
              :data-active="isLogin ? '' : undefined"
              @click="switchTab('login')"
          >
            登录
          </button>
          <button
              type="button"
              class="tab"
              role="tab"
              :aria-selected="!isLogin"
              :data-active="!isLogin ? '' : undefined"
              @click="switchTab('register')"
          >
            注册
          </button>
        </div>

        <div class="fields">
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

          <label class="field">
            <span class="field-label">密码</span>
            <input
                v-model="form.password"
                class="input"
                type="password"
                :autocomplete="isLogin ? 'current-password' : 'new-password'"
                :placeholder="passwordPlaceholder"
            />
          </label>

          <template v-if="isLogin">
            <div class="field">
              <div class="field-head">
                <span class="field-label">图形验证码</span>
                <button
                    type="button"
                    class="link-btn"
                    :disabled="captchaLoading"
                    @click="refreshCaptcha()"
                >
                  {{ captchaLoading ? '刷新中…' : '换一张' }}
                </button>
              </div>

              <div class="captcha-row">
                <img
                    v-if="captcha"
                    class="captcha-img"
                    :src="captcha.challenge"
                    :key="captcha.captchaKey"
                    alt="图形验证码图片"
                    title="看不清？点击换一张"
                    @click="refreshCaptcha()"
                />
                <div v-else-if="captchaLoading" class="captcha-placeholder">加载中…</div>
                <button
                    v-else
                    type="button"
                    class="captcha-placeholder is-retry"
                    :title="captchaLoadError || '点击重新加载验证码'"
                    @click="refreshCaptcha()"
                >
                  加载失败，重试
                </button>

                <CodeSlots
                    :length="6"
                    :value="form.captchaCode"
                    :status="captchaStatus"
                    :slot-size="40"
                    :gap="6"
                    :radius="10"
                    :accent-color="palette.accent"
                    :ink-color="palette.ink"
                    :slot-color="palette.slot"
                    :digit-color="palette.digit"
                    aria-label="六位数字图形验证码"
                    @change="onCodeChange"
                />
              </div>
            </div>

            <label class="remember">
              <input v-model="remember" type="checkbox" />
              <span>记住我（不勾则关闭标签页后失效）</span>
            </label>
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
                <button
                    type="button"
                    class="link-btn"
                    :disabled="emailSending || emailCooldown > 0"
                    @click="sendEmailCode"
                >
                  {{ sendEmailLabel }}
                </button>
              </div>

              <div class="email-code-row">
                <CodeSlots
                    :length="6"
                    :value="form.emailCode"
                    :status="emailCodeStatus"
                    :slot-size="40"
                    :gap="6"
                    :radius="10"
                    :accent-color="palette.accent"
                    :ink-color="palette.ink"
                    :slot-color="palette.slot"
                    :digit-color="palette.digit"
                    aria-label="六位数字邮箱验证码"
                    @change="onEmailCodeChange"
                />
              </div>

              <p v-if="emailSentHint" class="field-hint">{{ emailSentHint }}</p>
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
              :width="280"
              :height="52"
              :radius="26"
              :track-color="palette.track"
              :handle-color="palette.handle"
              :on-confirm="submit"
          />
        </div>

        <footer class="card-foot">
          <button type="button" class="link-btn" @click="switchTab(isLogin ? 'register' : 'login')">
            {{ isLogin ? '还没有账号？去注册' : '已有账号？去登录' }}
          </button>
        </footer>

        <div class="oauth-section" aria-label="第三方登录">
          <div class="oauth-divider"><span>其他登录方式</span></div>
          <div class="oauth-actions">
            <button
                class="oauth-btn"
                type="button"
                :disabled="oauthLoading !== null"
                @click="startOAuth('github')"
            >
              <svg class="oauth-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path
                    fill="currentColor"
                    d="M12 2C6.48 2 2 6.58 2 12.24c0 4.52 2.87 8.36 6.84 9.72.5.1.68-.22.68-.49 0-.24-.01-.88-.01-1.72-2.78.62-3.37-1.38-3.37-1.38-.46-1.18-1.11-1.5-1.11-1.5-.91-.63.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.9 1.57 2.35 1.12 2.92.86.09-.66.35-1.12.64-1.38-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.3.1-2.71 0 0 .84-.27 2.75 1.05a9.35 9.35 0 0 1 5 0c1.91-1.32 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.6.69.49A10.22 10.22 0 0 0 22 12.24C22 6.58 17.52 2 12 2Z"
                />
              </svg>
              <span>{{ oauthLoading === 'github' ? '跳转中…' : 'GitHub 登录' }}</span>
            </button>

            <button
                class="oauth-btn oauth-btn-qq"
                type="button"
                :disabled="oauthLoading !== null"
                @click="startOAuth('qq')"
            >
              <svg class="oauth-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path
                    fill="currentColor"
                    d="M12.003 2c-3.816 0-6.277 2.608-6.277 6.388 0 .746.088 1.49.245 2.137-.788.784-1.913 2.35-1.913 3.904 0 .887.33 1.425.792 1.425.497 0 .935-.448 1.318-1.08.352.976.968 1.883 1.773 2.548-.594.374-1.454.828-1.454 1.426 0 .797 1.384 1.252 3.168 1.252 1.097 0 1.874-.24 2.348-.472.474.232 1.25.472 2.348.472 1.784 0 3.168-.455 3.168-1.252 0-.598-.86-1.052-1.454-1.426.805-.665 1.42-1.572 1.773-2.548.383.632.82 1.08 1.318 1.08.462 0 .792-.538.792-1.425 0-1.554-1.125-3.12-1.913-3.904.157-.647.245-1.391.245-2.137C18.28 4.608 15.819 2 12.003 2Z"
                />
              </svg>
              <span>{{ oauthLoading === 'qq' ? '跳转中…' : 'QQ 登录' }}</span>
            </button>
          </div>
          <p v-if="oauthError" class="banner banner-error">{{ oauthError }}</p>
        </div>
      </section>
    </ElectricBorder>
  </div>
</template>

<style scoped>
.login-page {
  min-height: calc(100vh - 96px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 16px 48px;
  box-sizing: border-box;
  /* ElectricBorder 的 canvas 每边外扩 60px，窄屏会撑出横向滚动条。
     用 clip 而非 hidden —— 只有 clip 能让 overflow-y 保持 visible，不裁切超高的卡片 */
  overflow-x: clip;
}

/* 宽度约束必须放在 frame 上：ElectricBorder 根节点自身没有宽度，
   卡片的 width:100% 会在 shrink-to-fit 的包裹层里塌陷 */
.login-frame {
  width: 100%;
  max-width: 420px;
}

.login-card {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 28px;
  border-radius: 20px;
  background: var(--glass-bg);
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  box-shadow: 0 16px 40px var(--glass-shadow), inset 0 1px 0 var(--glass-highlight);
}

.card-head h1 {
  margin: 0;
  font-size: clamp(20px, 5vw, 24px);
  letter-spacing: -0.02em;
  color: var(--text-primary);
}

.card-sub {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--text-secondary);
}

.tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  border-radius: 999px;
  background: var(--divider);
}

.tab {
  appearance: none;
  border: 0;
  background: transparent;
  border-radius: 999px;
  padding: 9px 0;
  font: inherit;
  font-size: 14px;
  color: var(--text-secondary);
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
}

.tab[data-active] {
  background: var(--primary-500);
  color: var(--primary-contrast);
}

.fields {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.field-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.field-label {
  font-size: 13px;
  color: var(--text-secondary);
}

.field-hint {
  margin: 0;
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.4;
}

.input {
  width: 100%;
  box-sizing: border-box;
  padding: 11px 13px;
  font: inherit;
  font-size: 14px;
  color: var(--text-primary);
  background: var(--bg-elevated);
  border: 1px solid var(--glass-border-strong);
  border-radius: 12px;
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.input:focus-visible {
  border-color: var(--primary-500);
  box-shadow: 0 0 0 3px var(--divider);
}

.dev-tag {
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  color: #b45309;
  background: rgba(245, 158, 11, 0.14);
}

.link-btn {
  appearance: none;
  border: 0;
  background: transparent;
  padding: 0;
  margin-left: auto;
  font: inherit;
  font-size: 12px;
  color: var(--text-secondary);
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.link-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.captcha-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.email-code-row {
  display: flex;
  align-items: center;
}

.captcha-img,
.captcha-placeholder {
  width: 120px;
  height: 44px;
  box-sizing: border-box;
  border: 1px solid var(--glass-border-strong);
  border-radius: 8px;
  background: var(--bg-elevated);
}

.captcha-img {
  cursor: pointer;
  object-fit: cover;
}

.captcha-placeholder {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font: inherit;
  font-size: 12px;
  color: var(--text-secondary);
}

.captcha-placeholder.is-retry {
  cursor: pointer;
  color: #dc2626;
  border-color: rgba(239, 68, 68, 0.35);
}

.captcha-placeholder.is-retry:hover {
  border-color: #dc2626;
}

.remember {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--text-secondary);
  cursor: pointer;
}

.remember input {
  width: 15px;
  height: 15px;
  margin: 0;
  accent-color: var(--primary-500);
}

.banner {
  margin: 0;
  padding: 10px 12px;
  border-radius: 12px;
  font-size: 13px;
  line-height: 1.45;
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
  display: flex;
  justify-content: center;
  padding: 2px 0;
}

.card-foot {
  display: flex;
  justify-content: center;
}

.card-foot .link-btn {
  margin-left: 0;
}

.oauth-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.oauth-divider {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: var(--text-secondary);
}

.oauth-divider::before,
.oauth-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--glass-border-strong);
}

.oauth-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.oauth-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 14px;
  border: 1px solid var(--glass-border-strong);
  border-radius: 999px;
  background: var(--bg-elevated);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
  cursor: pointer;
  transition: border-color 0.2s ease, transform 0.15s ease;
}

.oauth-btn:hover:not(:disabled) {
  border-color: var(--primary-500);
}

.oauth-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.oauth-icon {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
}

.oauth-btn-qq .oauth-icon {
  color: #12b7f5;
}

@media (max-width: 767px) {
  .login-page {
    min-height: calc(100vh - 80px);
    padding-top: 8px;
  }
  .login-card {
    padding: 22px 18px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tab,
  .input,
  .link-btn {
    transition: none;
  }
}
</style>
