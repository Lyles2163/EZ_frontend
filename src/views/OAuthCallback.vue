<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ElectricBorder from '../components/login/ElectricBorder.vue'
import {
  completeOAuthLogin,
  extractOAuthCallbackCode,
  parseOAuthProvider,
} from '../api/auth'
import { useTheme } from '../composables/useTheme'
import { resolveRedirect, useAuthStore } from '../stores/auth'

const OAUTH_REDIRECT_KEY = 'ez-oauth-redirect'
const OAUTH_REMEMBER_KEY = 'ez-oauth-remember'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const theme = useTheme()

const loading = ref(true)
const error = ref('')

const electricColor = computed(() => (theme.value === 'dark' ? '#fafafa' : '#18181b'))

const provider = computed(() => parseOAuthProvider(route.params.provider))
const providerLabel = computed(() => {
  if (provider.value === 'github') return 'GitHub'
  if (provider.value === 'google') return 'Google'
  if (provider.value === 'gitee') return 'Gitee'
  if (provider.value === 'qq') return 'QQ'
  if (provider.value === 'alipay') return '支付宝'
  return '第三方'
})

function queryString(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0]
  return ''
}

function consumeSavedOptions(): { redirect: string; remember: boolean } {
  let redirect = '/practice'
  let remember = false
  try {
    redirect = resolveRedirect(sessionStorage.getItem(OAUTH_REDIRECT_KEY))
    remember = sessionStorage.getItem(OAUTH_REMEMBER_KEY) === '1'
    sessionStorage.removeItem(OAUTH_REDIRECT_KEY)
    sessionStorage.removeItem(OAUTH_REMEMBER_KEY)
  } catch {
    /* 隐私模式下忽略存储读取异常 */
  }
  return { redirect, remember }
}

function backToLogin(): void {
  void router.replace('/login')
}

onMounted(async () => {
  const currentProvider = provider.value
  if (!currentProvider) {
    loading.value = false
    error.value = '不支持的第三方登录方式'
    return
  }

  const oauthErr = queryString(route.query.error)
  if (oauthErr) {
    loading.value = false
    const desc = queryString(route.query.error_description)
    error.value = desc ? `${providerLabel.value} 授权已取消或失败：${desc}` : `${providerLabel.value} 授权已取消`
    return
  }

  const code = extractOAuthCallbackCode(route.query as Record<string, unknown>)
  const state = queryString(route.query.state)
  if (!code || !state) {
    loading.value = false
    error.value = '回调参数不完整，请返回登录页重新发起授权'
    return
  }

  try {
    const result = await completeOAuthLogin(currentProvider, code, state)
    const { redirect, remember } = consumeSavedOptions()
    auth.loginByOAuth(result, remember)
    await router.replace(redirect)
  } catch (err) {
    error.value = err instanceof Error && err.message ? err.message : `${providerLabel.value} 登录失败，请重试`
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="oauth-page">
    <ElectricBorder class="oauth-frame" :color="electricColor" :border-radius="20">
      <section class="oauth-card" aria-live="polite">
        <header class="card-head">
          <h1>EZ-Up</h1>
          <p class="card-sub">{{ providerLabel }} 第三方登录</p>
        </header>

        <div v-if="loading" class="status-box">
          <span class="spinner" aria-hidden="true" />
          <p class="status-text">正在完成 {{ providerLabel }} 身份验证…</p>
        </div>

        <template v-else-if="error">
          <p class="banner banner-error">{{ error }}</p>
          <button type="button" class="back-btn" @click="backToLogin">返回登录页</button>
        </template>
      </section>
    </ElectricBorder>
  </div>
</template>

<style scoped>
.oauth-page {
  min-height: calc(100vh - 96px);
  min-height: calc(100svh - 96px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 16px 48px;
  box-sizing: border-box;
  overflow-x: clip;
}

.oauth-frame {
  width: 100%;
  max-width: 420px;
}

.oauth-card {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 32px 28px;
  box-sizing: border-box;
  border-radius: 20px;
  background: var(--glass-bg);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  border: 1px solid var(--glass-border-strong);
  box-shadow: var(--shadow-lg);
}

.card-head h1 {
  margin: 0;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--text-primary);
}

.card-sub {
  margin: 6px 0 0;
  font-size: 14px;
  color: var(--text-secondary);
}

.status-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 20px 0;
}

.spinner {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 2.5px solid var(--glass-border-strong);
  border-top-color: var(--primary-500);
  animation: oauth-spin 0.8s linear infinite;
}

@keyframes oauth-spin {
  to {
    transform: rotate(360deg);
  }
}

.status-text {
  margin: 0;
  font-size: 14px;
  color: var(--text-secondary);
}

.banner {
  margin: 0;
  padding: 10px 12px;
  border-radius: 10px;
  font-size: 13px;
  line-height: 1.5;
}

.banner-error {
  color: #dc2626;
  background: rgba(239, 68, 68, 0.12);
}

.back-btn {
  appearance: none;
  width: 100%;
  padding: 11px 16px;
  border: 1px solid var(--glass-border-strong);
  border-radius: 999px;
  background: var(--bg-elevated);
  font: inherit;
  font-size: 14px;
  color: var(--text-primary);
  cursor: pointer;
  transition: border-color 0.2s ease;
}

.back-btn:hover {
  border-color: var(--primary-500);
}

@media (max-width: 767px) {
  .oauth-page {
    min-height: calc(100vh - 80px);
    min-height: calc(100svh - 80px);
    padding: 14px 12px 32px;
  }
  .oauth-card {
    padding: 22px 18px;
    gap: 14px;
  }
}
</style>
