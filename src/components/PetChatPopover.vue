<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { ChatModel } from '../api/chat'
import { computePopoverPosition, type PetChatAnchor, type PetChatTurn } from '../composables/usePetAiChat'

const MarkdownBody = defineAsyncComponent(() => import('./AI/MarkdownBody.vue'))

const props = defineProps<{
  open: boolean
  anchor: PetChatAnchor | null
  isLoggedIn: boolean
  models: ChatModel[]
  selectedModelKey: string
  catalogLoading: boolean
  catalogError: string
  useRag: boolean
  turns: PetChatTurn[]
  sending: boolean
  errorText: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'send', text: string): void
  (e: 'stop'): void
  (e: 'reset'): void
  (e: 'update:selectedModelKey', key: string): void
  (e: 'update:useRag', value: boolean): void
  (e: 'openFullChat'): void
  (e: 'goLogin'): void
}>()

const draft = ref('')
const popoverRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLTextAreaElement | null>(null)
const listRef = ref<HTMLDivElement | null>(null)
const viewport = ref({
  width: typeof window !== 'undefined' ? window.innerWidth : 1440,
  height: typeof window !== 'undefined' ? window.innerHeight : 900,
})

const QUICK_PROMPTS = [
  '帮我理清今天最值得先攻克的知识点',
  '给我出一道高频考点小测并讲思路',
  '用一句话给我打打气吧',
] as const

const positionStyle = computed(() => {
  const pos = computePopoverPosition(props.anchor, viewport.value, {
    height: props.isLoggedIn ? 448 : 236,
  })
  return {
    left: `${pos.left}px`,
    top: `${pos.top}px`,
  }
})

function onResize(): void {
  viewport.value = { width: window.innerWidth, height: window.innerHeight }
}

function onKeyDown(e: KeyboardEvent): void {
  if (!props.open) return
  if (e.key === 'Escape' && !e.isComposing) {
    e.preventDefault()
    emit('close')
  }
}

function resizeTextarea(): void {
  const el = inputRef.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(108, Math.max(36, el.scrollHeight))}px`
}

function scrollToBottom(): void {
  const box = listRef.value
  if (!box) return
  box.scrollTop = box.scrollHeight
}

function submit(): void {
  const text = draft.value.trim()
  if (!text || props.sending || !props.isLoggedIn) return
  draft.value = ''
  nextTick(resizeTextarea)
  emit('send', text)
}

function sendQuickPrompt(text: string): void {
  if (props.sending || !props.isLoggedIn) return
  emit('send', text)
}

function onInputKeydown(e: KeyboardEvent): void {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    submit()
  }
}

function onModelChange(e: Event): void {
  const val = (e.target as HTMLSelectElement).value
  emit('update:selectedModelKey', val)
}

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    onResize()
    nextTick(() => {
      window.focus()
      scrollToBottom()
      if (props.isLoggedIn) {
        inputRef.value?.focus()
        resizeTextarea()
      } else {
        popoverRef.value?.focus()
      }
    })
  },
)

watch(
  () => [props.turns.length, props.turns[props.turns.length - 1]?.content, props.turns[props.turns.length - 1]?.thinkingLine],
  () => {
    if (!props.open) return
    nextTick(scrollToBottom)
  },
)

onMounted(() => {
  window.addEventListener('resize', onResize)
  window.addEventListener('keydown', onKeyDown)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  window.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <Transition name="pet-chat-pop">
    <section
      v-if="open"
      ref="popoverRef"
      tabindex="-1"
      class="pet-ai-popover"
      :style="positionStyle"
      role="dialog"
      aria-label="桌宠 AI 对话"
      @mousedown.stop
      @click.stop
    >
      <header class="pet-ai-head">
        <div class="pet-ai-brand">
          <span class="pet-ai-dot" :class="{ 'is-busy': sending }" aria-hidden="true" />
          <span class="pet-ai-title">桌宠 AI 对话</span>
          <select
            v-if="isLoggedIn && models.length"
            class="pet-ai-model"
            aria-label="选择 AI 模型"
            :value="selectedModelKey"
            :disabled="sending"
            @change="onModelChange"
          >
            <option v-for="m in models" :key="m.key" :value="m.key">
              {{ m.name }}{{ m.tag ? ` · ${m.tag}` : '' }}
            </option>
          </select>
          <span v-else-if="isLoggedIn && catalogLoading" class="pet-ai-hint">加载模型…</span>
        </div>

        <div class="pet-ai-tools">
          <button
            v-if="isLoggedIn"
            type="button"
            class="pet-ai-pill"
            :class="{ 'is-on': useRag }"
            :aria-pressed="useRag"
            title="开启后结合教材与个人知识库检索作答"
            @click="emit('update:useRag', !useRag)"
          >
            知识库
          </button>
          <button
            v-if="isLoggedIn && turns.length"
            type="button"
            class="pet-ai-icon-btn"
            title="新对话"
            aria-label="新对话"
            @click="emit('reset')"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
          <button
            v-if="isLoggedIn"
            type="button"
            class="pet-ai-icon-btn"
            title="前往完整 AI 对话页"
            aria-label="前往完整 AI 对话页"
            @click="emit('openFullChat')"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
            </svg>
          </button>
          <button
            type="button"
            class="pet-ai-icon-btn"
            title="关闭（Esc）"
            aria-label="关闭对话"
            @click="emit('close')"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      </header>

      <div ref="listRef" class="pet-ai-body">
        <div v-if="!isLoggedIn" class="pet-ai-auth">
          <p class="pet-ai-auth-title">接入你的 EZ-Up AI 服务</p>
          <p class="pet-ai-auth-desc">
            登录后即可直接用站点内已配置的模型（含「AI 设置」自定义服务商）与桌宠随时多轮对话。
          </p>
          <button type="button" class="pet-ai-login-btn" @click="emit('goLogin')">
            去登录
          </button>
        </div>

        <template v-else>
          <p v-if="catalogError" class="pet-ai-alert" role="alert">{{ catalogError }}</p>

          <div v-if="!turns.length" class="pet-ai-empty">
            <p class="pet-ai-empty-copy">已直连你的 EZ-Up AI 服务，问点什么吧~</p>
            <div class="pet-ai-chips">
              <button
                v-for="prompt in QUICK_PROMPTS"
                :key="prompt"
                type="button"
                class="pet-ai-chip"
                @click="sendQuickPrompt(prompt)"
              >
                {{ prompt }}
              </button>
            </div>
          </div>

          <div v-else class="pet-ai-turns">
            <article
              v-for="item in turns"
              :key="item.key"
              class="pet-ai-turn"
              :class="`is-${item.role}`"
            >
              <div v-if="item.role === 'user'" class="pet-ai-user-msg">
                {{ item.content }}
              </div>
              <div v-else class="pet-ai-bot-msg">
                <p v-if="item.thinkingLine" class="pet-ai-thinking">
                  <span class="pet-ai-pulse" aria-hidden="true" />
                  {{ item.thinkingLine }}
                </p>
                <div v-if="item.content" class="pet-ai-md">
                  <MarkdownBody :source="item.content" :done="item.status !== 'streaming'" />
                </div>
                <p v-else-if="item.status === 'streaming'" class="pet-ai-thinking">
                  <span class="pet-ai-pulse" aria-hidden="true" />
                  正在思考…
                </p>
                <p v-if="item.errorText" class="pet-ai-turn-err" role="alert">
                  {{ item.errorText }}
                </p>
                <p v-else-if="item.status === 'stopped'" class="pet-ai-turn-muted">已停止生成</p>
              </div>
            </article>
          </div>
        </template>
      </div>

      <footer v-if="isLoggedIn" class="pet-ai-foot">
        <p v-if="errorText && !turns.length" class="pet-ai-alert is-inline" role="alert">
          {{ errorText }}
        </p>
        <div class="pet-ai-composer">
          <textarea
            ref="inputRef"
            v-model="draft"
            class="pet-ai-input"
            rows="1"
            maxlength="2000"
            placeholder="和桌宠聊点什么…（Enter 发送）"
            :disabled="sending"
            @input="resizeTextarea"
            @keydown="onInputKeydown"
          />
          <button
            v-if="sending"
            type="button"
            class="pet-ai-send is-stop"
            title="停止生成"
            @click="emit('stop')"
          >
            停止
          </button>
          <button
            v-else
            type="button"
            class="pet-ai-send"
            :disabled="!draft.trim()"
            @click="submit"
          >
            发送
          </button>
        </div>
      </footer>
    </section>
  </Transition>
</template>

<style scoped>
.pet-ai-popover {
  position: fixed;
  z-index: 10010;
  outline: none;
  width: min(368px, calc(100vw - 28px));
  max-height: min(448px, calc(100vh - 112px));
  display: flex;
  flex-direction: column;
  border-radius: 18px;
  background: rgba(15, 18, 30, 0.88);
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
  border: 1px solid rgba(147, 197, 253, 0.22);
  box-shadow:
    0 22px 54px rgba(4, 8, 22, 0.56),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
  color: #f4f6fb;
  overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

:global(:root[data-theme='light']) .pet-ai-popover {
  background: rgba(255, 255, 255, 0.92);
  border-color: rgba(37, 99, 235, 0.16);
  box-shadow:
    0 20px 48px rgba(15, 23, 42, 0.14),
    inset 0 1px 0 rgba(255, 255, 255, 0.96);
  color: #18181b;
}

.pet-ai-head {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

:global(:root[data-theme='light']) .pet-ai-head {
  border-bottom-color: rgba(15, 23, 42, 0.08);
}

.pet-ai-brand {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 7px;
  flex: 1;
}

.pet-ai-dot {
  width: 8px;
  height: 8px;
  flex: none;
  border-radius: 50%;
  background: linear-gradient(135deg, #7dd3fc, #6366f1);
  box-shadow: 0 0 10px rgba(125, 211, 252, 0.72);
}

.pet-ai-dot.is-busy {
  animation: petAiPulse 1.1s ease-in-out infinite;
}

.pet-ai-title {
  flex: none;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.01em;
}

.pet-ai-model {
  min-width: 0;
  max-width: 132px;
  height: 24px;
  padding: 0 6px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.06);
  color: inherit;
  font-size: 11.5px;
  outline: none;
  cursor: pointer;
  text-overflow: ellipsis;
}

:global(:root[data-theme='light']) .pet-ai-model {
  border-color: rgba(15, 23, 42, 0.14);
  background: rgba(15, 23, 42, 0.04);
}

.pet-ai-hint {
  font-size: 11px;
  opacity: 0.65;
}

.pet-ai-tools {
  flex: none;
  display: flex;
  align-items: center;
  gap: 4px;
}

.pet-ai-pill {
  height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: transparent;
  color: inherit;
  font-size: 11px;
  cursor: pointer;
  opacity: 0.75;
  transition: background 0.16s ease, border-color 0.16s ease, opacity 0.16s ease;
}

:global(:root[data-theme='light']) .pet-ai-pill {
  border-color: rgba(15, 23, 42, 0.14);
}

.pet-ai-pill:hover {
  opacity: 1;
}

.pet-ai-pill.is-on {
  opacity: 1;
  border-color: rgba(96, 165, 250, 0.62);
  background: rgba(59, 130, 246, 0.22);
  color: #bae6fd;
}

:global(:root[data-theme='light']) .pet-ai-pill.is-on {
  color: #1d4ed8;
  background: rgba(59, 130, 246, 0.12);
}

.pet-ai-icon-btn {
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  opacity: 0.72;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.15s ease, opacity 0.15s ease;
}

.pet-ai-icon-btn:hover {
  opacity: 1;
  background: rgba(255, 255, 255, 0.09);
}

:global(:root[data-theme='light']) .pet-ai-icon-btn:hover {
  background: rgba(15, 23, 42, 0.07);
}

.pet-ai-icon-btn svg {
  width: 14px;
  height: 14px;
}

.pet-ai-body {
  flex: 1 1 auto;
  min-height: 150px;
  overflow-y: auto;
  padding: 12px;
  scrollbar-width: thin;
}

.pet-ai-auth {
  padding: 18px 8px 14px;
  text-align: center;
}

.pet-ai-auth-title {
  margin: 0 0 6px;
  font-size: 14px;
  font-weight: 600;
}

.pet-ai-auth-desc {
  margin: 0 0 14px;
  font-size: 12.5px;
  line-height: 1.6;
  opacity: 0.74;
}

.pet-ai-login-btn {
  padding: 7px 20px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(135deg, #4f86f7, #6366f1);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.16s ease, filter 0.16s ease;
}

.pet-ai-login-btn:hover {
  transform: translateY(-1px);
  filter: brightness(1.06);
}

.pet-ai-empty {
  padding: 6px 2px 4px;
}

.pet-ai-empty-copy {
  margin: 0 0 10px;
  font-size: 12.5px;
  opacity: 0.76;
}

.pet-ai-chips {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.pet-ai-chip {
  text-align: left;
  padding: 8px 11px;
  border-radius: 11px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.045);
  color: inherit;
  font-size: 12px;
  line-height: 1.45;
  cursor: pointer;
  transition: background 0.16s ease, border-color 0.16s ease;
}

:global(:root[data-theme='light']) .pet-ai-chip {
  border-color: rgba(15, 23, 42, 0.09);
  background: rgba(15, 23, 42, 0.03);
}

.pet-ai-chip:hover {
  background: rgba(96, 165, 250, 0.14);
  border-color: rgba(96, 165, 250, 0.38);
}

.pet-ai-turns {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pet-ai-turn {
  display: flex;
}

.pet-ai-turn.is-user {
  justify-content: flex-end;
}

.pet-ai-turn.is-assistant {
  justify-content: flex-start;
}

.pet-ai-user-msg {
  max-width: 84%;
  padding: 8px 12px;
  border-radius: 14px 14px 4px 14px;
  background: linear-gradient(135deg, rgba(79, 134, 247, 0.92), rgba(99, 102, 241, 0.92));
  color: #ffffff;
  font-size: 12.5px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
}

.pet-ai-bot-msg {
  max-width: 92%;
  padding: 9px 12px;
  border-radius: 14px 14px 14px 4px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 12.5px;
  line-height: 1.6;
  word-break: break-word;
}

:global(:root[data-theme='light']) .pet-ai-bot-msg {
  background: rgba(241, 245, 249, 0.9);
  border-color: rgba(15, 23, 42, 0.07);
}

.pet-ai-md :deep(p) {
  margin: 0 0 6px;
}

.pet-ai-md :deep(p:last-child) {
  margin-bottom: 0;
}

.pet-ai-md :deep(pre) {
  margin: 6px 0;
  padding: 8px 10px;
  border-radius: 8px;
  overflow-x: auto;
  font-size: 11.5px;
  background: rgba(0, 0, 0, 0.34);
}

:global(:root[data-theme='light']) .pet-ai-md :deep(pre) {
  background: rgba(15, 23, 42, 0.06);
}

.pet-ai-thinking {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  opacity: 0.76;
}

.pet-ai-pulse {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #7dd3fc;
  animation: petAiPulse 1s ease-in-out infinite;
}

.pet-ai-turn-err,
.pet-ai-alert {
  margin: 6px 0 0;
  padding: 6px 9px;
  border-radius: 9px;
  background: rgba(239, 68, 68, 0.14);
  border: 1px solid rgba(239, 68, 68, 0.28);
  color: #fca5a5;
  font-size: 12px;
  line-height: 1.45;
}

:global(:root[data-theme='light']) .pet-ai-turn-err,
:global(:root[data-theme='light']) .pet-ai-alert {
  color: #b91c1c;
  background: rgba(239, 68, 68, 0.09);
}

.pet-ai-alert.is-inline {
  margin: 0 0 8px;
}

.pet-ai-turn-muted {
  margin: 4px 0 0;
  font-size: 11px;
  opacity: 0.56;
}

.pet-ai-foot {
  flex: none;
  padding: 10px 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

:global(:root[data-theme='light']) .pet-ai-foot {
  border-top-color: rgba(15, 23, 42, 0.08);
}

.pet-ai-composer {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.pet-ai-input {
  flex: 1;
  min-width: 0;
  min-height: 36px;
  max-height: 108px;
  padding: 8px 11px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.06);
  color: inherit;
  font: inherit;
  font-size: 12.5px;
  line-height: 1.45;
  resize: none;
  outline: none;
  transition: border-color 0.16s ease;
}

:global(:root[data-theme='light']) .pet-ai-input {
  border-color: rgba(15, 23, 42, 0.14);
  background: rgba(15, 23, 42, 0.035);
}

.pet-ai-input:focus {
  border-color: rgba(96, 165, 250, 0.65);
}

.pet-ai-send {
  flex: none;
  height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: 11px;
  background: linear-gradient(135deg, #4f86f7, #6366f1);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.16s ease, filter 0.16s ease;
}

.pet-ai-send:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.pet-ai-send.is-stop {
  background: rgba(239, 68, 68, 0.85);
}

.pet-chat-pop-enter-active,
.pet-chat-pop-leave-active {
  transition: opacity 180ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}

.pet-chat-pop-enter-from,
.pet-chat-pop-leave-to {
  opacity: 0;
  transform: translate3d(0, 8px, 0) scale(0.96);
}

@keyframes petAiPulse {
  0%,
  100% {
    opacity: 0.45;
    transform: scale(0.88);
  }
  50% {
    opacity: 1;
    transform: scale(1.15);
  }
}

@media (prefers-reduced-motion: reduce) {
  .pet-chat-pop-enter-active,
  .pet-chat-pop-leave-active,
  .pet-ai-dot.is-busy,
  .pet-ai-pulse {
    transition: none;
    animation: none;
  }
}
</style>
