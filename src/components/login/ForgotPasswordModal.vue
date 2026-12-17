<script setup lang="ts">
/**
 * 忘记密码弹窗：
 * - 支持通过账号绑定的邮箱发送 6 位数字验证码并重置登录密码；
 * - 视觉复用 BorderGlow + CodeSlots + SpecularButton，层级置于 TurnstileModal (10000) 之下以保证人机弹窗可见。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import SpecularButton from '../button/SpecularButton.vue'
import CodeSlots from './CodeSlots.vue'
import BorderGlow from '../vuebits/BorderGlow.vue'
import type { Theme } from '../../composables/useTheme'
import { useForgotPassword } from '../../composables/useForgotPassword'
import type { ResetPasswordResult } from '../../api/auth'

const props = defineProps<{
  open: boolean
  theme: Theme
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'success', payload: ResetPasswordResult): void
}>()

const fp = useForgotPassword()
const {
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
} = fp

const showNewPassword = ref(false)
const showConfirmPassword = ref(false)
let closeTimer: ReturnType<typeof setTimeout> | null = null

const modalGlow = computed(() =>
  props.theme === 'dark'
    ? { bg: '#0c0f1a', glowColor: '205 85 66', colors: ['#38bdf8', '#a78bfa', '#34d399'] }
    : { bg: '#ffffff', glowColor: '205 75 48', colors: ['#0284c7', '#7c3aed', '#10b981'] },
)

const slotPalette = computed(() =>
  props.theme === 'dark'
    ? { accent: '#38bdf8', ink: '#fafafa', slot: 'rgba(255, 255, 255, 0.08)', digit: '#09090b', danger: '#f87171' }
    : { accent: '#18181b', ink: '#18181b', slot: '#f1f5f9', digit: '#ffffff', danger: '#dc2626' },
)

const confirmBtnStyle = computed(() =>
  props.theme === 'dark'
    ? { tint: '#fafafa', textColor: '#09090b', lineColor: '#e4e4e7', baseColor: '#fafafa' }
    : { tint: '#18181b', textColor: '#ffffff', lineColor: '#3f3f46', baseColor: '#18181b' },
)

const sendBtnLabel = computed(() => {
  if (sending.value) return '发送中…'
  if (cooldown.value > 0) return `${cooldown.value}s 后重发`
  return sentTo.value ? '重新发送' : '发送验证码'
})

function clearCloseTimer(): void {
  if (closeTimer !== null) {
    clearTimeout(closeTimer)
    closeTimer = null
  }
}

watch(
  () => props.open,
  (isOpen) => {
    clearCloseTimer()
    if (isOpen) {
      reset()
      showNewPassword.value = false
      showConfirmPassword.value = false
    }
  },
  { immediate: true },
)

function handleRequestClose(): void {
  if (busy.value || codeStatus.value === 'success') return
  emit('close')
}

async function handleSubmit(): Promise<void> {
  const result = await submit()
  if (!result) return
  clearCloseTimer()
  closeTimer = setTimeout(() => {
    emit('success', result)
  }, 520)
}

function handleKeyDown(e: KeyboardEvent): void {
  if (!props.open) return
  if (e.key === 'Escape') {
    handleRequestClose()
  }
}

onMounted(() => window.addEventListener('keydown', handleKeyDown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeyDown)
  clearCloseTimer()
  dispose()
})
</script>

<template>
  <Teleport to="body">
    <Transition name="forgot-fade">
      <div
        v-if="open"
        class="forgot-modal-overlay"
        :class="`is-${theme}`"
        role="dialog"
        aria-modal="true"
        aria-labelledby="forgot-modal-title"
      >
        <div class="forgot-backdrop" @click="handleRequestClose" />

        <div class="forgot-modal-wrap">
          <BorderGlow
            :background-color="modalGlow.bg"
            :glow-color="modalGlow.glowColor"
            :colors="modalGlow.colors"
            :border-radius="24"
            :glow-radius="36"
            :glow-intensity="theme === 'dark' ? 0.92 : 0.62"
            :fill-opacity="theme === 'dark' ? 0.3 : 0.2"
            class-name="forgot-glow-shell"
          >
            <form class="forgot-card" @submit.prevent="handleSubmit">
              <header class="forgot-header">
                <div>
                  <div class="forgot-eyebrow">PASSWORD RECOVERY</div>
                  <h2 id="forgot-modal-title" class="forgot-title">重置登录密码</h2>
                  <p class="forgot-subtitle">
                    向账号绑定的常用邮箱发送 6 位验证码，校验通过后即可设置新密码。
                  </p>
                </div>
                <button
                  type="button"
                  class="close-btn"
                  aria-label="关闭忘记密码弹窗"
                  :disabled="busy || codeStatus === 'success'"
                  @click="handleRequestClose"
                >
                  ×
                </button>
              </header>

              <div class="forgot-fields">
                <div class="field">
                  <label for="forgot-email-input" class="field-label">绑定邮箱</label>
                  <div class="email-send-row">
                    <input
                      id="forgot-email-input"
                      v-model="form.email"
                      type="email"
                      maxlength="128"
                      autocomplete="email"
                      class="field-input mono"
                      :disabled="busy || codeStatus === 'success'"
                      placeholder="请输入账号已绑定的邮箱"
                    />
                    <button
                      type="button"
                      class="send-code-btn"
                      :disabled="busy || cooldown > 0 || codeStatus === 'success'"
                      @click="sendCode"
                    >
                      {{ sendBtnLabel }}
                    </button>
                  </div>
                  <p v-if="sentHint" class="field-hint">{{ sentHint }}</p>
                </div>

                <div class="field">
                  <span class="field-label">6 位邮箱验证码</span>
                  <div class="slots-stage">
                    <CodeSlots
                      :length="6"
                      :value="form.emailCode"
                      :status="codeStatus"
                      :disabled="submitting"
                      :slot-size="44"
                      :gap="9"
                      :radius="10"
                      :accent-color="slotPalette.accent"
                      :ink-color="slotPalette.ink"
                      :slot-color="slotPalette.slot"
                      :digit-color="slotPalette.digit"
                      :danger-color="slotPalette.danger"
                      aria-label="6 位重置密码邮箱验证码"
                      @change="onCodeChange"
                    />
                  </div>
                </div>

                <div class="field">
                  <label for="forgot-new-password" class="field-label">新密码</label>
                  <div class="input-wrap">
                    <input
                      id="forgot-new-password"
                      v-model="form.newPassword"
                      :type="showNewPassword ? 'text' : 'password'"
                      maxlength="64"
                      autocomplete="new-password"
                      class="field-input input-has-action"
                      :disabled="submitting || codeStatus === 'success'"
                      placeholder="请输入 8-64 位新密码"
                    />
                    <button
                      type="button"
                      class="input-action"
                      :aria-label="showNewPassword ? '隐藏新密码' : '显示新密码'"
                      @click="showNewPassword = !showNewPassword"
                    >
                      <svg v-if="showNewPassword" viewBox="0 0 24 24" aria-hidden="true">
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

                <div class="field">
                  <label for="forgot-confirm-password" class="field-label">确认新密码</label>
                  <div class="input-wrap">
                    <input
                      id="forgot-confirm-password"
                      v-model="form.confirmPassword"
                      :type="showConfirmPassword ? 'text' : 'password'"
                      maxlength="64"
                      autocomplete="new-password"
                      class="field-input input-has-action"
                      :disabled="submitting || codeStatus === 'success'"
                      placeholder="请再次输入新密码"
                    />
                    <button
                      type="button"
                      class="input-action"
                      :aria-label="showConfirmPassword ? '隐藏确认密码' : '显示确认密码'"
                      @click="showConfirmPassword = !showConfirmPassword"
                    >
                      <svg v-if="showConfirmPassword" viewBox="0 0 24 24" aria-hidden="true">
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
              </div>

              <div v-if="error" class="forgot-feedback is-error" role="alert">
                {{ error }}
              </div>
              <div
                v-else-if="notice"
                class="forgot-feedback"
                :class="codeStatus === 'success' ? 'is-ok' : 'is-info'"
                role="status"
              >
                {{ notice }}
              </div>

              <footer class="forgot-footer">
                <button
                  type="button"
                  class="cancel-btn"
                  :disabled="busy || codeStatus === 'success'"
                  @click="handleRequestClose"
                >
                  取消
                </button>
                <SpecularButton
                  type="submit"
                  size="md"
                  :radius="999"
                  :tint="confirmBtnStyle.tint"
                  :tint-opacity="1"
                  :blur="0"
                  :text-color="confirmBtnStyle.textColor"
                  :line-color="confirmBtnStyle.lineColor"
                  :base-color="confirmBtnStyle.baseColor"
                  :intensity="0.9"
                  :shine-size="14"
                  :shine-fade="42"
                  :thickness="1"
                  :speed="0.35"
                  follow-mouse
                  :proximity="200"
                  :auto-animate="false"
                  :disabled="!canSubmit"
                >
                  {{ submitting ? '重置中...' : codeStatus === 'success' ? '重置成功' : '确认重置密码' }}
                </SpecularButton>
              </footer>
            </form>
          </BorderGlow>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.forgot-modal-overlay {
  --fm-ink: #f4f4f5;
  --fm-muted: #9ca3af;
  --fm-faint: #6b7280;
  --fm-line: rgba(255, 255, 255, 0.11);
  --fm-input-bg: rgba(255, 255, 255, 0.05);
  --fm-input-focus: rgba(56, 189, 248, 0.55);

  position: fixed;
  inset: 0;
  /* 严格低于 TurnstileModal (10000)，避免人机弹窗被遮挡 */
  z-index: 9900;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  box-sizing: border-box;
  color: var(--fm-ink);
}

.forgot-modal-overlay.is-light {
  --fm-ink: #18181b;
  --fm-muted: #52525b;
  --fm-faint: #71717a;
  --fm-line: rgba(24, 24, 27, 0.12);
  --fm-input-bg: #f8fafc;
  --fm-input-focus: rgba(2, 132, 199, 0.55);
}

.forgot-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(5, 6, 14, 0.74);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.forgot-modal-overlay.is-light .forgot-backdrop {
  background: rgba(15, 23, 42, 0.4);
}

.forgot-modal-wrap {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 472px;
}

.forgot-glow-shell {
  width: 100%;
  display: block;
}

.forgot-card {
  padding: 24px 26px 22px;
  max-height: calc(100vh - 48px);
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: thin;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.forgot-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.forgot-eyebrow {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #38bdf8;
  margin-bottom: 4px;
}

.forgot-modal-overlay.is-light .forgot-eyebrow {
  color: #0284c7;
}

.forgot-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.forgot-subtitle {
  margin: 5px 0 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--fm-muted);
}

.close-btn {
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border-radius: 50%;
  border: 1px solid var(--fm-line);
  background: var(--fm-input-bg);
  color: var(--fm-muted);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: color 150ms ease, border-color 150ms ease;
}

.close-btn:hover:not(:disabled) {
  color: var(--fm-ink);
  border-color: var(--fm-input-focus);
}

.close-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.forgot-fields {
  display: flex;
  flex-direction: column;
  gap: 13px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--fm-muted);
}

.field-hint {
  margin: 0;
  font-size: 11.5px;
  color: var(--fm-muted);
  line-height: 1.4;
}

.email-send-row {
  display: flex;
  align-items: stretch;
  gap: 8px;
}

.field-input {
  width: 100%;
  height: 41px;
  box-sizing: border-box;
  padding: 0 12px;
  border-radius: 11px;
  border: 1px solid var(--fm-line);
  background: var(--fm-input-bg);
  color: var(--fm-ink);
  font: inherit;
  font-size: 13.5px;
  outline: none;
  transition: border-color 160ms ease, box-shadow 160ms ease;
}

.field-input:focus {
  border-color: var(--fm-input-focus);
  box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.14);
}

.field-input:disabled {
  opacity: 0.65;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.send-code-btn {
  flex-shrink: 0;
  min-width: 106px;
  height: 41px;
  padding: 0 12px;
  border-radius: 11px;
  border: 1px solid rgba(56, 189, 248, 0.42);
  background: rgba(56, 189, 248, 0.12);
  color: #38bdf8;
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, opacity 150ms ease;
}

.forgot-modal-overlay.is-light .send-code-btn {
  color: #0284c7;
  border-color: rgba(2, 132, 199, 0.35);
  background: rgba(2, 132, 199, 0.08);
}

.send-code-btn:hover:not(:disabled) {
  background: rgba(56, 189, 248, 0.22);
}

.send-code-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.slots-stage {
  display: flex;
  justify-content: center;
  padding: 4px 0 2px;
}

.input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.input-has-action {
  padding-right: 38px;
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
  color: var(--fm-muted);
  cursor: pointer;
  transition: color 150ms ease, background-color 150ms ease;
}

.input-action:hover {
  color: var(--fm-ink);
  background: var(--fm-input-bg);
}

.input-action svg {
  width: 16px;
  height: 16px;
}

.forgot-feedback {
  padding: 9px 12px;
  border-radius: 12px;
  font-size: 12.5px;
  line-height: 1.45;
}

.forgot-feedback.is-error {
  color: #fca5a5;
  background: rgba(239, 68, 68, 0.14);
  border: 1px solid rgba(239, 68, 68, 0.34);
}

.forgot-modal-overlay.is-light .forgot-feedback.is-error {
  color: #dc2626;
}

.forgot-feedback.is-info {
  color: #bae6fd;
  background: rgba(56, 189, 248, 0.12);
  border: 1px solid rgba(56, 189, 248, 0.28);
}

.forgot-modal-overlay.is-light .forgot-feedback.is-info {
  color: #0369a1;
}

.forgot-feedback.is-ok {
  color: #86efac;
  background: rgba(34, 197, 94, 0.14);
  border: 1px solid rgba(34, 197, 94, 0.34);
}

.forgot-modal-overlay.is-light .forgot-feedback.is-ok {
  color: #15803d;
}

.forgot-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 8px;
  border-top: 1px solid var(--fm-line);
}

.cancel-btn {
  height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  border: 1px solid var(--fm-line);
  background: transparent;
  color: var(--fm-muted);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: color 150ms ease, background-color 150ms ease;
}

.cancel-btn:hover:not(:disabled) {
  color: var(--fm-ink);
  background: var(--fm-input-bg);
}

.cancel-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.forgot-fade-enter-active,
.forgot-fade-leave-active {
  transition: opacity 200ms ease;
}
.forgot-fade-enter-from,
.forgot-fade-leave-to {
  opacity: 0;
}

@media (max-width: 440px) {
  .forgot-card {
    padding: 20px 18px 18px;
  }
  .email-send-row {
    flex-direction: column;
  }
  .send-code-btn {
    width: 100%;
  }
}
</style>
