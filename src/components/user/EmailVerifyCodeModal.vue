<script setup lang="ts">
/**
 * 邮箱验证码校验弹窗（叠在个人资料修改弹窗之上）：
 * - 向目标邮箱发送 6 位数字验证码后弹出，展示倒计时重发与 6 格验证码输入；
 * - 提交后调用 POST /user/email/bind 完成校验与持久化，通过后播放成功勾并回调父级。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import SpecularButton from '../button/SpecularButton.vue'
import CodeSlots, { type CodeSlotsStatus } from '../login/CodeSlots.vue'
import BorderGlow from '../vuebits/BorderGlow.vue'
import type { Theme } from '../../composables/useTheme'
import { sendRegisterEmailCode } from '../../api/auth'
import { bindUserEmail, type UserProfile } from '../../api/user'
import { applyEmailVerifyCodeChange, formatEmailBindError } from './emailVerifyModalState'

const props = withDefaults(
  defineProps<{
    open: boolean
    email: string
    theme: Theme
    initialCooldown?: number
    expireSeconds?: number
  }>(),
  {
    initialCooldown: 60,
    expireSeconds: 300,
  },
)

const emit = defineEmits<{
  (e: 'back'): void
  (e: 'verified', profile: UserProfile): void
}>()

const code = ref('')
const codeStatus = ref<CodeSlotsStatus>('idle')
const verifying = ref(false)
const resending = ref(false)
const cooldown = ref(0)
const errorMessage = ref<string | null>(null)
const noticeMessage = ref<string | null>(null)

let cooldownTimer: ReturnType<typeof setInterval> | null = null
let successTimer: ReturnType<typeof setTimeout> | null = null

const expireMinutes = computed(() => Math.max(1, Math.round(props.expireSeconds / 60)))

const modalGlow = computed(() =>
  props.theme === 'dark'
    ? { bg: '#0c0f1a', glowColor: '268 88 68', colors: ['#a78bfa', '#38bdf8', '#34d399'] }
    : { bg: '#ffffff', glowColor: '268 75 50', colors: ['#7c3aed', '#0284c7', '#10b981'] },
)

const slotPalette = computed(() =>
  props.theme === 'dark'
    ? { accent: '#a78bfa', ink: '#fafafa', slot: 'rgba(255, 255, 255, 0.08)', digit: '#09090b', danger: '#f87171' }
    : { accent: '#18181b', ink: '#18181b', slot: '#f1f5f9', digit: '#ffffff', danger: '#dc2626' },
)

const confirmBtnStyle = computed(() =>
  props.theme === 'dark'
    ? { tint: '#a78bfa', textColor: '#ffffff', lineColor: '#ddd6fe', baseColor: '#7c3aed' }
    : { tint: '#18181b', textColor: '#ffffff', lineColor: '#3f3f46', baseColor: '#18181b' },
)

function clearTimers(): void {
  if (cooldownTimer !== null) {
    clearInterval(cooldownTimer)
    cooldownTimer = null
  }
  if (successTimer !== null) {
    clearTimeout(successTimer)
    successTimer = null
  }
}

function startCooldown(seconds: number): void {
  if (cooldownTimer !== null) {
    clearInterval(cooldownTimer)
    cooldownTimer = null
  }
  const safe = Math.max(0, Math.floor(seconds))
  cooldown.value = safe
  if (safe <= 0) return
  cooldownTimer = setInterval(() => {
    if (cooldown.value <= 1) {
      cooldown.value = 0
      if (cooldownTimer !== null) {
        clearInterval(cooldownTimer)
        cooldownTimer = null
      }
    } else {
      cooldown.value -= 1
    }
  }, 1000)
}

watch(
  () => props.open,
  (isOpen) => {
    clearTimers()
    if (isOpen) {
      code.value = ''
      codeStatus.value = 'idle'
      verifying.value = false
      resending.value = false
      errorMessage.value = null
      noticeMessage.value = `验证码已发送至 ${props.email}，${expireMinutes.value} 分钟内有效`
      startCooldown(props.initialCooldown)
    }
  },
  { immediate: true },
)

function handleCodeChange(next: string): void {
  const updated = applyEmailVerifyCodeChange(
    {
      codeStatus: codeStatus.value,
      errorMessage: errorMessage.value,
    },
    next,
  )
  code.value = updated.code
  codeStatus.value = updated.codeStatus
  errorMessage.value = updated.errorMessage
}

async function handleResend(): Promise<void> {
  if (resending.value || verifying.value || cooldown.value > 0) return
  errorMessage.value = null
  noticeMessage.value = null
  resending.value = true
  try {
    const res = await sendRegisterEmailCode(props.email)
    code.value = ''
    codeStatus.value = 'idle'
    noticeMessage.value = `新验证码已重新发送至 ${props.email}，请查收邮箱`
    startCooldown(res.cooldownSeconds)
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : '重新发送验证码失败，请稍后重试'
  } finally {
    resending.value = false
  }
}

async function handleVerify(): Promise<void> {
  if (verifying.value || codeStatus.value === 'success') return
  const clean = code.value.trim()
  if (!/^\d{6}$/.test(clean)) {
    errorMessage.value = '请输入完整的 6 位数字验证码'
    return
  }

  verifying.value = true
  errorMessage.value = null
  try {
    const updated = await bindUserEmail({
      email: props.email,
      emailCode: clean,
    })
    codeStatus.value = 'success'
    noticeMessage.value = '邮箱验证通过，正在进入平台...'
    successTimer = setTimeout(() => {
      emit('verified', updated)
    }, 420)
  } catch (err) {
    codeStatus.value = 'error'
    errorMessage.value = formatEmailBindError(err)
  } finally {
    verifying.value = false
  }
}

function handleKeyDown(e: KeyboardEvent): void {
  if (!props.open) return
  if (e.key === 'Enter' && /^\d{6}$/.test(code.value.trim()) && !verifying.value) {
    e.preventDefault()
    void handleVerify()
  }
}

onMounted(() => window.addEventListener('keydown', handleKeyDown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeyDown)
  clearTimers()
})
</script>

<template>
  <Teleport to="body">
    <Transition name="verify-fade">
      <div
        v-if="open"
        class="verify-modal-overlay"
        :class="`is-${theme}`"
        role="dialog"
        aria-modal="true"
        aria-label="邮箱验证码安全校验"
      >
        <div class="verify-backdrop" />

        <div class="verify-modal-wrap">
          <BorderGlow
            :background-color="modalGlow.bg"
            :glow-color="modalGlow.glowColor"
            :colors="modalGlow.colors"
            :border-radius="24"
            :glow-radius="38"
            :glow-intensity="theme === 'dark' ? 0.95 : 0.65"
            :fill-opacity="theme === 'dark' ? 0.34 : 0.22"
            class-name="verify-glow-shell"
          >
            <div class="verify-card">
              <header class="verify-header">
                <div class="verify-eyebrow">EMAIL VERIFICATION</div>
                <h3 class="verify-title">输入邮箱验证码</h3>
                <p class="verify-subtitle">
                  我们已向 <strong class="verify-email mono">{{ email }}</strong> 发送了 6 位数字验证码，验证通过后即可继续使用。
                </p>
              </header>

              <div class="verify-slots-stage">
                <CodeSlots
                  :length="6"
                  :value="code"
                  :status="codeStatus"
                  :disabled="verifying"
                  :auto-focus="open"
                  :slot-size="46"
                  :gap="10"
                  :radius="11"
                  :accent-color="slotPalette.accent"
                  :ink-color="slotPalette.ink"
                  :slot-color="slotPalette.slot"
                  :digit-color="slotPalette.digit"
                  :danger-color="slotPalette.danger"
                  aria-label="6 位邮箱验证码"
                  @change="handleCodeChange"
                />
              </div>

              <div class="verify-resend-row">
                <span class="verify-tip">未收到邮件？请检查垃圾箱或广告邮件</span>
                <button
                  type="button"
                  class="resend-link"
                  :disabled="resending || verifying || cooldown > 0 || codeStatus === 'success'"
                  @click="handleResend"
                >
                  <template v-if="resending">发送中...</template>
                  <template v-else-if="cooldown > 0">{{ cooldown }}s 后重发</template>
                  <template v-else>重新发送验证码</template>
                </button>
              </div>

              <div v-if="errorMessage" class="verify-feedback is-error" role="alert">
                {{ errorMessage }}
              </div>
              <div v-else-if="noticeMessage" class="verify-feedback is-info" role="status">
                {{ noticeMessage }}
              </div>

              <footer class="verify-footer">
                <button
                  type="button"
                  class="back-btn"
                  :disabled="verifying || codeStatus === 'success'"
                  @click="emit('back')"
                >
                  返回修改邮箱
                </button>
                <SpecularButton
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
                  :disabled="verifying || codeStatus === 'success' || code.trim().length < 6"
                  @click="handleVerify"
                >
                  {{ verifying ? '验证中...' : codeStatus === 'success' ? '验证通过' : '确认验证' }}
                </SpecularButton>
              </footer>
            </div>
          </BorderGlow>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.verify-modal-overlay {
  --vm-ink: #f4f4f5;
  --vm-muted: #9ca3af;
  --vm-faint: #6b7280;
  --vm-line: rgba(255, 255, 255, 0.11);
  --vm-surface: rgba(255, 255, 255, 0.05);

  position: fixed;
  inset: 0;
  z-index: 10030;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  box-sizing: border-box;
  color: var(--vm-ink);
}

.verify-modal-overlay.is-light {
  --vm-ink: #18181b;
  --vm-muted: #52525b;
  --vm-faint: #71717a;
  --vm-line: rgba(24, 24, 27, 0.12);
  --vm-surface: #f8fafc;
}

.verify-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(5, 6, 14, 0.78);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.verify-modal-overlay.is-light .verify-backdrop {
  background: rgba(15, 23, 42, 0.42);
}

.verify-modal-wrap {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 460px;
}

.verify-glow-shell {
  width: 100%;
  display: block;
}

.verify-card {
  padding: 26px 26px 22px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  box-sizing: border-box;
}

.verify-header {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.verify-eyebrow {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #a78bfa;
}

.verify-modal-overlay.is-light .verify-eyebrow {
  color: #7c3aed;
}

.verify-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.verify-subtitle {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--vm-muted);
}

.verify-email {
  color: var(--vm-ink);
  word-break: break-all;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.verify-slots-stage {
  display: flex;
  justify-content: center;
  padding: 10px 0 4px;
}

.verify-resend-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12px;
}

.verify-tip {
  color: var(--vm-faint);
}

.resend-link {
  border: none;
  background: transparent;
  padding: 0;
  color: #38bdf8;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 150ms ease;
}

.verify-modal-overlay.is-light .resend-link {
  color: #0284c7;
}

.resend-link:disabled {
  color: var(--vm-faint);
  cursor: not-allowed;
}

.verify-feedback {
  padding: 9px 12px;
  border-radius: 12px;
  font-size: 12.5px;
  line-height: 1.45;
}

.verify-feedback.is-error {
  color: #fca5a5;
  background: rgba(239, 68, 68, 0.14);
  border: 1px solid rgba(239, 68, 68, 0.34);
}

.verify-modal-overlay.is-light .verify-feedback.is-error {
  color: #dc2626;
}

.verify-feedback.is-info {
  color: #bae6fd;
  background: rgba(56, 189, 248, 0.12);
  border: 1px solid rgba(56, 189, 248, 0.28);
}

.verify-modal-overlay.is-light .verify-feedback.is-info {
  color: #0369a1;
}

.verify-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 8px;
  border-top: 1px solid var(--vm-line);
}

.back-btn {
  height: 40px;
  padding: 0 16px;
  border-radius: 999px;
  border: 1px solid var(--vm-line);
  background: transparent;
  color: var(--vm-muted);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: color 150ms ease, background-color 150ms ease;
}

.back-btn:hover:not(:disabled) {
  color: var(--vm-ink);
  background: var(--vm-surface);
}

.back-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.verify-fade-enter-active,
.verify-fade-leave-active {
  transition: opacity 200ms ease;
}
.verify-fade-enter-from,
.verify-fade-leave-to {
  opacity: 0;
}
</style>
