<script setup lang="ts">
/**
 * Cloudflare Turnstile 通用安全验证组件。
 *
 * 特性：
 * - 按需加载官方 Explicit Render 脚本，自动联动全站 useTheme() 亮暗主题
 * - 切换 action / siteKey / theme 时安全 remove 旧实例再重渲染，防跨接口复用 token
 * - 内置加载骨架、过期与错误中文反馈及重试入口，卸载时彻底清理 widget 防止泄漏
 * - 通过 defineExpose({ reset }) 供父组件在每次提交消费 token 后立即换取新令牌
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useTheme } from '../../composables/useTheme'
import {
  describeTurnstileError,
  loadTurnstileScript,
  resolveTurnstileSiteKey,
  type TurnstileAction,
  type TurnstileAppearance,
  type TurnstileSize,
} from '../../services/turnstile'

type WidgetStatus = 'missing-key' | 'loading' | 'ready' | 'verified' | 'expired' | 'error'

const props = withDefaults(
  defineProps<{
    modelValue: string
    action: TurnstileAction
    siteKey?: string
    size?: TurnstileSize
    appearance?: TurnstileAppearance
    language?: string
    label?: string
    compactLayout?: boolean
  }>(),
  {
    siteKey: undefined,
    size: 'flexible',
    appearance: 'always',
    language: 'zh-CN',
    label: '',
    compactLayout: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [token: string]
  verify: [token: string]
  expire: []
  error: [code: string]
}>()

const theme = useTheme()
const hostRef = ref<HTMLElement | null>(null)
const status = ref<WidgetStatus>('loading')
const statusMessage = ref('')

let widgetId: string | null = null
let unmounted = false
let renderSeq = 0

const effectiveSiteKey = computed(() => resolveTurnstileSiteKey(props.siteKey))

const statusBadgeText = computed(() => {
  switch (status.value) {
    case 'verified':
      return '人机验证已通过'
    case 'loading':
      return '正在加载人机验证…'
    case 'expired':
      return '验证已过期'
    case 'error':
      return '验证异常'
    case 'missing-key':
      return '未配置站点密钥'
    default:
      return '等待完成验证'
  }
})

function clearToken(): void {
  if (props.modelValue !== '') {
    emit('update:modelValue', '')
  }
}

function removeWidget(): void {
  if (widgetId && typeof window !== 'undefined' && window.turnstile) {
    try {
      window.turnstile.remove(widgetId)
    } catch {
      // 忽略脚本销毁阶段的幂等错误
    }
  }
  widgetId = null
  if (hostRef.value) {
    hostRef.value.innerHTML = ''
  }
}

async function mountWidget(): Promise<void> {
  const seq = ++renderSeq
  removeWidget()
  clearToken()

  const key = effectiveSiteKey.value
  if (!key) {
    status.value = 'missing-key'
    statusMessage.value = '未配置 VITE_TURNSTILE_SITE_KEY，请检查 .env 配置'
    return
  }

  status.value = 'loading'
  statusMessage.value = ''

  try {
    const api = await loadTurnstileScript()
    if (unmounted || seq !== renderSeq || !hostRef.value) return

    const id = api.render(hostRef.value, {
      sitekey: key,
      action: props.action,
      theme: theme.value,
      size: props.size,
      appearance: props.appearance,
      language: props.language,
      'refresh-expired': 'auto',
      'refresh-timeout': 'auto',
      callback: (token: string) => {
        if (unmounted || seq !== renderSeq) return
        status.value = 'verified'
        statusMessage.value = ''
        emit('update:modelValue', token)
        emit('verify', token)
      },
      'expired-callback': () => {
        if (unmounted || seq !== renderSeq) return
        status.value = 'expired'
        statusMessage.value = '人机验证已过期，请重新完成验证'
        clearToken()
        emit('expire')
      },
      'timeout-callback': () => {
        if (unmounted || seq !== renderSeq) return
        status.value = 'error'
        statusMessage.value = describeTurnstileError('timeout')
        clearToken()
        emit('error', 'timeout')
      },
      'error-callback': (errorCode: string) => {
        if (unmounted || seq !== renderSeq) return
        status.value = 'error'
        statusMessage.value = describeTurnstileError(errorCode)
        clearToken()
        emit('error', String(errorCode ?? 'unknown'))
      },
    })

    if (unmounted || seq !== renderSeq) {
      if (id) {
        try {
          api.remove(id)
        } catch {
          // ignore
        }
      }
      return
    }

    widgetId = id ?? null
    if (status.value === 'loading') {
      status.value = 'ready'
    }
  } catch (err) {
    if (unmounted || seq !== renderSeq) return
    status.value = 'error'
    statusMessage.value = err instanceof Error ? err.message : describeTurnstileError()
    clearToken()
    emit('error', 'script-load-failed')
  }
}

function reset(): void {
  clearToken()
  if (widgetId && typeof window !== 'undefined' && window.turnstile && status.value !== 'error') {
    status.value = 'ready'
    statusMessage.value = ''
    try {
      window.turnstile.reset(widgetId)
      return
    } catch {
      // reset 失败时回落为整组件重渲染
    }
  }
  void mountWidget()
}

watch(
  [theme, () => props.action, effectiveSiteKey, () => props.size, () => props.appearance],
  () => {
    if (!unmounted && hostRef.value) {
      void mountWidget()
    }
  },
)

onMounted(() => {
  void mountWidget()
})

onUnmounted(() => {
  unmounted = true
  renderSeq += 1
  removeWidget()
})

defineExpose({ reset })
</script>

<template>
  <div
    class="cf-turnstile-box"
    :class="{
      'cf-turnstile-box--compact': props.compactLayout,
      'cf-turnstile-box--verified': status === 'verified',
      'cf-turnstile-box--error': status === 'error' || status === 'expired' || status === 'missing-key',
    }"
  >
    <div v-if="props.label" class="cf-turnstile-head">
      <span class="cf-turnstile-label">{{ props.label }}</span>
      <span class="cf-turnstile-state" :data-state="status">
        <span class="cf-turnstile-dot" aria-hidden="true" />
        {{ statusBadgeText }}
      </span>
    </div>

    <div class="cf-turnstile-stage">
      <div v-if="status === 'loading'" class="cf-turnstile-skeleton" role="status" aria-live="polite">
        <span class="cf-turnstile-spinner" aria-hidden="true" />
        <span>正在加载 Cloudflare 人机验证…</span>
      </div>

      <div
        ref="hostRef"
        class="cf-turnstile-host"
        :class="{ 'is-hidden': status === 'loading' || status === 'missing-key' }"
      />
    </div>

    <div v-if="statusMessage" class="cf-turnstile-feedback" role="alert">
      <span class="cf-turnstile-msg">{{ statusMessage }}</span>
      <button
        v-if="status !== 'missing-key'"
        type="button"
        class="cf-turnstile-retry"
        @click="reset"
      >
        重新验证
      </button>
    </div>
  </div>
</template>

<style scoped>
.cf-turnstile-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
}

.cf-turnstile-box--compact {
  gap: 6px;
}

.cf-turnstile-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.cf-turnstile-label {
  font-size: 13px;
  color: var(--text-secondary, var(--text-muted, #94a3b8));
}

.cf-turnstile-state {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: var(--text-secondary, var(--text-muted, #94a3b8));
}

.cf-turnstile-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.7;
}

.cf-turnstile-state[data-state='verified'] {
  color: #22c55e;
}

.cf-turnstile-state[data-state='verified'] .cf-turnstile-dot {
  opacity: 1;
  box-shadow: 0 0 8px rgba(34, 197, 94, 0.65);
}

.cf-turnstile-state[data-state='expired'],
.cf-turnstile-state[data-state='error'],
.cf-turnstile-state[data-state='missing-key'] {
  color: var(--p-error-fg, #ef4444);
}

.cf-turnstile-stage {
  position: relative;
  width: 100%;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}

.cf-turnstile-stage::-webkit-scrollbar {
  display: none;
}

.cf-turnstile-host {
  display: flex;
  align-items: center;
  min-height: 65px;
  width: 100%;
}

.cf-turnstile-host.is-hidden {
  display: none;
}

.cf-turnstile-skeleton {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 65px;
  min-width: 300px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid var(--glass-border-strong, var(--border, rgba(148, 163, 184, 0.18)));
  background: var(--bg-elevated, var(--ai-surface-2, rgba(148, 163, 184, 0.06)));
  color: var(--text-secondary, var(--text-muted, #94a3b8));
  font-size: 12.5px;
  box-sizing: border-box;
}

.cf-turnstile-spinner {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid currentColor;
  border-right-color: transparent;
  animation: cf-turnstile-spin 0.8s linear infinite;
}

.cf-turnstile-feedback {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--p-error-bg, rgba(239, 68, 68, 0.1));
  color: var(--p-error-fg, #dc2626);
  font-size: 12px;
  line-height: 1.45;
}

.cf-turnstile-msg {
  flex: 1;
  min-width: 0;
}

.cf-turnstile-retry {
  flex: none;
  appearance: none;
  border: 1px solid currentColor;
  background: transparent;
  color: inherit;
  border-radius: 999px;
  padding: 2px 9px;
  font: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: opacity 0.16s ease;
}

.cf-turnstile-retry:hover {
  opacity: 0.8;
}

@keyframes cf-turnstile-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .cf-turnstile-spinner {
    animation: none;
  }
}
</style>
