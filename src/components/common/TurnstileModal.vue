<!-- src/components/common/TurnstileModal.vue -->
<script setup lang="ts">
/**
 * 全局 Cloudflare Turnstile 安全验证弹窗。
 * 极简克制的单色磨砂卡片风格：细微 1px 描边 + 干净留白 + 利落进出动效，
 * 原生适配全站亮/暗色与极简模式，验证通过后短暂展示确认态并自动收起。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import TurnstileWidget from './TurnstileWidget.vue'
import { useTheme } from '../../composables/useTheme'
import { useTurnstileModal } from '../../composables/useTurnstileModal'

const theme = useTheme()
const route = useRoute()
const modal = useTurnstileModal()

const widgetToken = ref('')
const widgetRef = ref<{ reset: () => void } | null>(null)
const hasError = ref(false)

const isDark = computed(() => theme.value === 'dark')
const isVerified = computed(() => modal.phase.value === 'verified')

function onVerified(token: string): void {
  hasError.value = false
  modal.complete(token)
}

function onError(): void {
  hasError.value = true
}

function onExpire(): void {
  hasError.value = false
}

function retryWidget(): void {
  hasError.value = false
  widgetRef.value?.reset()
}

function onKeydown(e: KeyboardEvent): void {
  if (!modal.open.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    modal.cancel()
  }
}

watch(
  () => modal.open.value,
  (isOpen) => {
    widgetToken.value = ''
    hasError.value = false
    if (typeof window === 'undefined') return
    if (isOpen) {
      window.addEventListener('keydown', onKeydown)
    } else {
      window.removeEventListener('keydown', onKeydown)
    }
  },
  { immediate: true },
)

watch(
  () => route.fullPath,
  () => {
    if (modal.open.value) {
      modal.cancel()
    }
  },
)

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onKeydown)
  }
})
</script>

<template>
  <Teleport to="body">
    <Transition name="cf-modal">
      <div
        v-if="modal.open.value"
        class="cf-modal-backdrop"
        :class="isDark ? 'is-dark' : 'is-light'"
        role="dialog"
        aria-modal="true"
        :aria-label="modal.state.value.title"
        @click.self="modal.cancel()"
      >
        <section class="cf-modal-dialog" :class="{ 'is-verified': isVerified }">
          <header class="cf-modal-head">
            <div class="cf-modal-heading">
              <h2 class="cf-modal-title">{{ modal.state.value.title }}</h2>
              <p class="cf-modal-sub">{{ modal.state.value.subtitle }}</p>
            </div>

            <button
              type="button"
              class="cf-modal-close"
              aria-label="关闭弹窗"
              @click="modal.cancel()"
            >
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
                <path d="M4 4l8 8M12 4l-8 8" />
              </svg>
            </button>
          </header>

          <div class="cf-modal-body">
            <TurnstileWidget
              :key="modal.requestId.value"
              ref="widgetRef"
              v-model="widgetToken"
              :action="modal.state.value.action"
              size="normal"
              compact-layout
              @verify="onVerified"
              @error="onError"
              @expire="onExpire"
            />
          </div>

          <footer class="cf-modal-foot">
            <div class="cf-modal-hint" :class="{ 'is-ok': isVerified }" role="status" aria-live="polite">
              <svg
                v-if="isVerified"
                viewBox="0 0 16 16"
                width="13"
                height="13"
                fill="none"
                stroke="currentColor"
                stroke-width="1.9"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M3.5 8.5 6.5 11.5 12.5 5" />
              </svg>
              <svg
                v-else
                viewBox="0 0 16 16"
                width="13"
                height="13"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M8 2 3.2 4v3.7c0 3 2 5.6 4.8 6.3 2.8-.7 4.8-3.3 4.8-6.3V4L8 2Z" />
              </svg>
              <span>{{ isVerified ? '验证通过，正在继续…' : '验证通过后自动关闭' }}</span>
            </div>

            <div class="cf-modal-actions">
              <button
                v-if="hasError && !isVerified"
                type="button"
                class="cf-modal-btn cf-modal-btn--primary"
                @click="retryWidget"
              >
                重试
              </button>
              <button
                type="button"
                class="cf-modal-btn"
                :disabled="isVerified"
                @click="modal.cancel()"
              >
                取消
              </button>
            </div>
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.cf-modal-backdrop {
  --cfm-surface: #ffffff;
  --cfm-border: rgba(15, 23, 42, 0.09);
  --cfm-divider: rgba(15, 23, 42, 0.07);
  --cfm-highlight: rgba(255, 255, 255, 0.9);
  --cfm-shadow: 0 22px 54px -14px rgba(15, 23, 42, 0.16), 0 2px 6px rgba(15, 23, 42, 0.04);
  --cfm-ink: #111827;
  --cfm-muted: #6b7280;
  --cfm-hover: rgba(15, 23, 42, 0.05);
  --cfm-btn-border: rgba(15, 23, 42, 0.12);
  --cfm-primary-bg: #111827;
  --cfm-primary-ink: #ffffff;
  --cfm-ok: #15803d;

  position: fixed;
  inset: 0;
  z-index: 10000;
  display: grid;
  place-items: center;
  padding: 20px 16px;
  background: rgba(15, 23, 42, 0.32);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}

.cf-modal-backdrop.is-dark {
  --cfm-surface: #141519;
  --cfm-border: rgba(255, 255, 255, 0.09);
  --cfm-divider: rgba(255, 255, 255, 0.07);
  --cfm-highlight: rgba(255, 255, 255, 0.06);
  --cfm-shadow: 0 26px 64px -16px rgba(0, 0, 0, 0.72), 0 1px 0 rgba(255, 255, 255, 0.04);
  --cfm-ink: #f4f4f5;
  --cfm-muted: #8b8f99;
  --cfm-hover: rgba(255, 255, 255, 0.07);
  --cfm-btn-border: rgba(255, 255, 255, 0.12);
  --cfm-primary-bg: #f4f4f5;
  --cfm-primary-ink: #111215;
  --cfm-ok: #34d399;

  background: rgba(0, 0, 0, 0.56);
}

.cf-modal-dialog {
  width: min(368px, calc(100vw - 32px));
  border-radius: 16px;
  background: var(--cfm-surface);
  border: 1px solid var(--cfm-border);
  box-shadow: var(--cfm-shadow), inset 0 1px 0 var(--cfm-highlight);
  color: var(--cfm-ink);
  overflow: hidden;
  transition: border-color 0.2s ease;
}

.cf-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 20px 20px 0 22px;
}

.cf-modal-heading {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.cf-modal-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 600;
  letter-spacing: -0.015em;
  line-height: 1.3;
  color: var(--cfm-ink);
}

.cf-modal-sub {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--cfm-muted);
}

.cf-modal-close {
  flex: none;
  width: 28px;
  height: 28px;
  margin: -2px -2px 0 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--cfm-muted);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.cf-modal-close:hover {
  background: var(--cfm-hover);
  color: var(--cfm-ink);
}

.cf-modal-body {
  padding: 20px 22px 22px;
  display: flex;
  justify-content: center;
}

.cf-modal-body :deep(.cf-turnstile-box) {
  align-items: center;
}

.cf-modal-body :deep(.cf-turnstile-host) {
  justify-content: center;
}

.cf-modal-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 20px 14px 22px;
  border-top: 1px solid var(--cfm-divider);
}

.cf-modal-hint {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--cfm-muted);
  transition: color 0.18s ease;
}

.cf-modal-hint.is-ok {
  color: var(--cfm-ok);
  font-weight: 500;
}

.cf-modal-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.cf-modal-btn {
  appearance: none;
  height: 30px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--cfm-btn-border);
  background: transparent;
  color: var(--cfm-muted);
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
}

.cf-modal-btn:hover:not(:disabled) {
  background: var(--cfm-hover);
  color: var(--cfm-ink);
}

.cf-modal-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.cf-modal-btn--primary {
  border-color: transparent;
  background: var(--cfm-primary-bg);
  color: var(--cfm-primary-ink);
}

.cf-modal-btn--primary:hover:not(:disabled) {
  background: var(--cfm-primary-bg);
  color: var(--cfm-primary-ink);
  opacity: 0.88;
}

/* 利落克制的淡入与微距缩放动效 */
.cf-modal-enter-active,
.cf-modal-leave-active {
  transition: opacity 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}

.cf-modal-enter-active .cf-modal-dialog,
.cf-modal-leave-active .cf-modal-dialog {
  transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}

.cf-modal-enter-from,
.cf-modal-leave-to {
  opacity: 0;
}

.cf-modal-enter-from .cf-modal-dialog,
.cf-modal-leave-to .cf-modal-dialog {
  opacity: 0;
  transform: translateY(6px) scale(0.98);
}

@media (prefers-reduced-motion: reduce) {
  .cf-modal-enter-active,
  .cf-modal-leave-active,
  .cf-modal-enter-active .cf-modal-dialog,
  .cf-modal-leave-active .cf-modal-dialog {
    transition-duration: 0.01ms;
  }
}
</style>
