<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import AiVoiceOrb, { type VoiceOrbState } from './AiVoiceOrb.vue'
import MarkdownBody from './MarkdownBody.vue'
import ThoughtLine from './ThoughtLine.vue'
import type { ChatTurn } from '../../composables/useChat'
import { useTheme } from '../../composables/useTheme'
import { usePracticeStore } from '../../stores/practice'

const props = withDefaults(
  defineProps<{
    turn: ChatTurn
    /** 是否为当前会话里最新一条 AI 回复（用于控制实时 WebGL 晶球挂载数量） */
    isLatestAssistant?: boolean
  }>(),
  {
    isLatestAssistant: false,
  }
)

// retry 不带 id：重试的语义是「复用上一次 payload 与幂等键」，状态在 useChat 里，
// 气泡不该决定重试哪一条。
const emit = defineEmits<{
  retry: []
  regenerate: []
}>()

const theme = useTheme()
const router = useRouter()
const practiceStore = usePracticeStore()

function jumpPractice(mode: 'memorize' | 'seq' | 'manage' | 'share'): void {
  const receipt = props.turn.importReceipt
  if (!receipt) return
  practiceStore.setSubject(receipt.subjectId)
  if (mode === 'share') {
    void router.push({
      name: 'practice-manage',
      query: { tab: 'collections', shareSubjectId: String(receipt.subjectId) },
    })
    return
  }
  if (mode === 'manage') {
    void router.push({ name: 'practice-manage', query: { tab: 'collections' } })
    return
  }
  void router.push({
    name: 'practice-drill',
    query: mode === 'memorize'
      ? { subjectId: String(receipt.subjectId), mode: 'memorize' }
      : { subjectId: String(receipt.subjectId) },
  })
}

/**
 * 兼容两类思考内容来源：
 * 1. 后端标准 SSE `thought_step` 帧（优先，存于 turn.steps）
 * 2. 部分自建 OpenAI 兼容端点直接在正文中输出 `<think>...</think>`（无 thought_step 时自动拆出）
 */
const parsedInlineThought = computed(() => {
  const raw = props.turn.content
  if (props.turn.steps.length > 0 || !raw) {
    return { steps: [] as string[], open: false, body: raw }
  }
  const openMatch = /^\s*<think>\s*/i.exec(raw)
  if (!openMatch) {
    return { steps: [] as string[], open: false, body: raw }
  }
  const afterOpen = raw.slice(openMatch[0].length)
  const closeIdx = afterOpen.search(/<\/think>/i)
  if (closeIdx === -1) {
    const lines = afterOpen
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean)
    return { steps: lines, open: !props.turn.settled, body: '' }
  }
  const thoughtText = afterOpen.slice(0, closeIdx)
  const body = afterOpen.slice(closeIdx).replace(/^<\/think>\s*/i, '')
  const lines = thoughtText
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean)
  return { steps: lines, open: false, body }
})

const effectiveSteps = computed(() =>
  props.turn.steps.length > 0 ? props.turn.steps : parsedInlineThought.value.steps
)
const effectiveThinkingOpen = computed(
  () => props.turn.thinkingOpen || parsedInlineThought.value.open
)
const displayContent = computed(() => parsedInlineThought.value.body)

/**
 * 只有真的跑过流才渲染思考线：reasoning 不落库，历史行的 steps 恒空，
 * 刷新重进会话时思考线消失是预期结果，不是 bug。
 */
const showThought = computed(() => effectiveSteps.value.length > 0 || effectiveThinkingOpen.value)

/** truncated + 空正文 = 用户在模型还在思考时就按了停止。 */
const stoppedWhileThinking = computed(
  () => props.turn.status === 'truncated' && props.turn.settled && !displayContent.value
)
const label = computed(() => (props.turn.failed ? '思考中断' : '思考中…'))
const doneLabel = computed(() => {
  if (props.turn.failed) return '思考中断'
  if (props.turn.elapsed != null) return `已思考 ${props.turn.elapsed.toFixed(1)} 秒`
  return '思考完成'
})
/** 历史行的失败不能就地重试（手里没有那一轮的 payload）。 */
const showActions = computed(() => props.turn.failed && !props.turn.fromHistory)

const isLive = computed(() => !props.turn.settled && !props.turn.failed)
const isSpeaking = computed(() => isLive.value && displayContent.value.length > 0)
const isThinkingState = computed(() => isLive.value && !isSpeaking.value)

const orbState = computed<VoiceOrbState>(() => {
  if (isSpeaking.value) return 'speaking'
  if (isThinkingState.value || effectiveThinkingOpen.value) return 'thinking'
  return 'idle'
})

/** 实时驱动晶球语调起伏的信号：正文增量 + 思考步数增量 */
const voiceSignal = computed(
  () => displayContent.value.length + effectiveSteps.value.reduce((acc, s) => acc + s.length, 0)
)

/** 正在生成或最新一条 AI 回复挂载真实 WebGL2 CrystalizedBall；较早历史使用同视觉 2D 晶球 */
const useWebglOrb = computed(() => isLive.value || props.isLatestAssistant)

const thoughtColor = computed(() => (theme.value === 'dark' ? '#e2e8f0' : '#0f172a'))
const thoughtGlyphColor = computed(() => (theme.value === 'dark' ? '#818cf8' : '#4f46e5'))
</script>

<template>
  <div class="turn" :class="{ 'turn-user': turn.role === 'user' }">
    <div v-if="turn.role === 'assistant'" class="turn-ai-row">
      <!-- 回复消息左侧：实时动态晶球头像（说话/思考时伴随声纹律动） -->
      <div class="ai-orb-col">
        <AiVoiceOrb
          :state="orbState"
          :signal="voiceSignal"
          :theme="theme"
          :use-webgl="useWebglOrb"
          :size="50"
        />
      </div>

      <div class="turn-ai" :data-state="orbState">
        <div class="ai-head">
          <span class="ai-name">EZ-AI</span>
          <span v-if="orbState === 'speaking'" class="ai-badge ai-badge--speaking">
            <span class="voice-eq" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>正在回复</span>
          </span>
          <span v-else-if="orbState === 'thinking'" class="ai-badge ai-badge--live">
            <span class="thinking-dot" aria-hidden="true" />
            <span>深度思考中</span>
          </span>
          <span v-else-if="turn.citations.length" class="ai-badge">
            引用 {{ turn.citations.length }} 条资料
          </span>
        </div>

        <div v-if="showThought" class="thought-shell" :data-working="effectiveThinkingOpen ? '' : undefined">
          <ThoughtLine
            :steps="effectiveSteps"
            :working="effectiveThinkingOpen"
            :elapsed="turn.elapsed ?? undefined"
            :label="label"
            :done-label="doneLabel"
            :color="thoughtColor"
            :glyph-color="thoughtGlyphColor"
            :font-size="14"
            :collapse-on-settle="false"
            :show-timer="effectiveThinkingOpen"
            :settle-after="0"
            :step-shimmer="true"
            :shimmer="false"
            :breath-depth="0"
          />
        </div>

        <div v-if="displayContent" class="ai-body" :class="{ 'is-streaming': isSpeaking }">
          <MarkdownBody :source="displayContent" :done="turn.settled" />
        </div>
        <p v-else-if="stoppedWhileThinking" class="turn-note">已停止（模型还在思考）</p>
        <p v-else-if="turn.status === 'truncated'" class="turn-note">回答在此中断</p>
        <p v-else-if="isLive && !showThought" class="turn-waiting">
          <span class="waiting-dot" aria-hidden="true" />
          正在组织回答…
        </p>

        <div v-if="turn.citations.length" class="turn-citations">
          <div class="cite-head">
            <span class="cite-dot" aria-hidden="true" />
            <p class="cite-title">参考资料</p>
            <span class="cite-count">{{ turn.citations.length }}</span>
          </div>
          <ul class="cite-list">
            <li v-for="c in turn.citations" :key="c.index" class="cite-item">
              <span class="cite-idx">{{ c.index }}</span>
              <span class="cite-text">
                《{{ c.book || '未命名文档' }}》
                <template v-if="c.chapterPath"> · {{ c.chapterPath }}</template>
                <template v-if="c.title"> · {{ c.title }}</template>
                <template v-if="c.pageNo != null">（第 {{ c.pageNo }} 页）</template>
              </span>
            </li>
          </ul>
        </div>

        <div v-if="turn.importReceipt" class="import-receipt">
          <div class="receipt-head">
            <span class="receipt-badge" :class="turn.importReceipt.via === 'mcp' ? 'is-mcp' : 'is-http'">
              {{ turn.importReceipt.via === 'mcp' ? '⚡ Practice MCP 已入库' : '✓ 个人题库已入库' }}
            </span>
            <span class="receipt-subject">
              「{{ turn.importReceipt.subjectName }}」· 共 {{ turn.importReceipt.savedCount }} 题
            </span>
            <code v-if="turn.importReceipt.mcpToolName" class="receipt-tool">
              {{ turn.importReceipt.mcpToolName }}
            </code>
          </div>
          <div class="receipt-actions">
            <button type="button" class="receipt-btn receipt-btn--accent" @click="jumpPractice('memorize')">
              ✦ 立即背题翻卡
            </button>
            <button type="button" class="receipt-btn" @click="jumpPractice('seq')">
              开始顺序刷题 →
            </button>
            <button type="button" class="receipt-btn receipt-btn--share" @click="jumpPractice('share')">
              ↑ 上传至公共题库
            </button>
            <button type="button" class="receipt-btn receipt-btn--ghost" @click="jumpPractice('manage')">
              去我的题库管理
            </button>
          </div>
        </div>

        <div v-if="showActions" class="turn-actions">
          <button type="button" class="turn-retry" @click="emit('retry')">重试</button>
          <button type="button" class="turn-regen" @click="emit('regenerate')">重新生成</button>
        </div>
      </div>
    </div>

    <div v-else class="turn-body">
      {{ turn.content }}
    </div>
  </div>
</template>

<style scoped>
.turn {
  display: flex;
  padding: 4px 0;
}

.turn-user {
  justify-content: flex-end;
}

.turn-ai-row {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  width: 100%;
  min-width: 0;
}

.ai-orb-col {
  position: sticky;
  top: 10px;
  flex: none;
  padding-top: 2px;
}

.turn-ai {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 11px;
  padding: 16px 18px;
  border-radius: 18px;
  border: 1px solid var(--border);
  background: var(--sb-bg);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  transition: border-color 0.28s ease, box-shadow 0.28s ease;
}

.turn-ai[data-state='thinking'] {
  border-color: color-mix(in srgb, var(--ai-accent, #818cf8) 38%, var(--border));
}

.turn-ai[data-state='speaking'] {
  border-color: color-mix(in srgb, #7dd3fc 42%, var(--ai-accent, #818cf8));
  box-shadow: 0 12px 32px -20px color-mix(in srgb, var(--ai-accent, #818cf8) 42%, transparent);
}

.ai-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ai-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
  letter-spacing: 0.01em;
}

.ai-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--ai-surface-2, var(--main-bg));
  font-size: 11px;
  font-weight: 500;
  color: var(--text-muted);
}

.ai-badge--live {
  border-color: color-mix(in srgb, var(--ai-accent, #818cf8) 42%, transparent);
  background: var(--ai-accent-soft, var(--sb-active));
  color: var(--ai-accent, var(--text));
}

.ai-badge--speaking {
  border-color: rgba(125, 211, 252, 0.42);
  background: rgba(56, 189, 248, 0.14);
  color: #38bdf8;
}

.thinking-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  animation: ai-dot-pulse 1.4s ease-in-out infinite;
}

.voice-eq {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 11px;
}

.voice-eq i {
  display: block;
  width: 2px;
  height: 100%;
  border-radius: 999px;
  background: currentColor;
  transform-origin: center;
  animation: ai-voice-bar 0.72s ease-in-out infinite;
}

.voice-eq i:nth-child(2) {
  animation-delay: 0.16s;
}

.voice-eq i:nth-child(3) {
  animation-delay: 0.32s;
}

@keyframes ai-voice-bar {
  0%,
  100% {
    transform: scaleY(0.32);
  }
  50% {
    transform: scaleY(1);
  }
}

@keyframes ai-dot-pulse {
  0%,
  100% {
    opacity: 0.45;
  }
  50% {
    opacity: 1;
  }
}

.thought-shell {
  width: 100%;
  min-width: 0;
  padding: 11px 14px;
  border-radius: 13px;
  border: 1px solid color-mix(in srgb, var(--ai-accent, #818cf8) 22%, var(--border));
  border-left: 2.5px solid var(--ai-accent, #818cf8);
  background: var(--ai-surface-2, var(--main-bg));
  transition: border-color 0.25s ease;
}

.thought-shell[data-working] {
  border-color: color-mix(in srgb, var(--ai-accent, #818cf8) 45%, var(--border));
  border-left-color: var(--ai-accent, #818cf8);
}

.ai-body {
  min-width: 0;
}

.turn-waiting {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text-muted);
}

.waiting-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--ai-accent, #818cf8);
  animation: ai-dot-pulse 1.2s ease-in-out infinite;
}

.turn-body {
  margin: 0;
  max-width: 78%;
  padding: 11px 16px;
  border-radius: 18px 18px 6px 18px;
  border: 1px solid color-mix(in srgb, var(--ai-accent, #818cf8) 30%, var(--border));
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--ai-accent, #818cf8) 15%, var(--ai-surface, var(--sb-active))),
    color-mix(in srgb, var(--ai-accent-2, #38bdf8) 10%, var(--ai-surface, var(--sb-active)))
  );
  color: var(--text);
  font-size: 14.5px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  box-shadow: 0 8px 22px -16px rgba(0, 0, 0, 0.35);
}

.turn-note {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
  font-style: italic;
}

.turn-actions {
  display: flex;
  gap: 8px;
  padding-top: 2px;
}

.turn-citations {
  margin-top: 4px;
  padding: 11px 13px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--ai-surface-2, var(--main-bg));
}

.cite-head {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 8px;
}

.cite-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ai-accent-2, #38bdf8);
}

.cite-title {
  margin: 0;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.cite-count {
  padding: 0 6px;
  border-radius: 999px;
  background: var(--sb-hover);
  font-size: 10.5px;
  color: var(--text-muted);
}

.cite-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.cite-item {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.5;
}

.cite-idx {
  flex: none;
  min-width: 20px;
  padding: 0 5px;
  border-radius: 6px;
  background: var(--ai-accent-soft, var(--sb-active));
  color: var(--ai-accent, var(--text));
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  font-weight: 700;
  text-align: center;
}

.cite-text {
  min-width: 0;
}

.turn-retry,
.turn-regen {
  height: 30px;
  padding: 0 13px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--ai-surface-2, transparent);
  color: var(--text);
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.turn-retry:hover,
.turn-regen:hover {
  background: var(--sb-hover);
  border-color: var(--border-strong, var(--border));
}

.import-receipt {
  margin-top: 4px;
  padding: 13px 15px;
  border-radius: 14px;
  border: 1px solid rgba(16, 185, 129, 0.34);
  background: color-mix(in srgb, #10b981 9%, var(--ai-surface-2, transparent));
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.receipt-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.receipt-badge {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
}

.receipt-badge.is-mcp {
  background: rgba(16, 185, 129, 0.2);
  color: #10b981;
}

.receipt-badge.is-http {
  background: rgba(56, 189, 248, 0.18);
  color: #0284c7;
}

.receipt-subject {
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
}

.receipt-tool {
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 6px;
  background: var(--sb-bg);
  border: 1px solid var(--border);
  color: var(--text-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.receipt-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.receipt-btn {
  height: 32px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid var(--border-strong, var(--border));
  background: var(--ai-surface, transparent);
  color: var(--text);
  font: inherit;
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
  transition: transform 140ms ease, border-color 140ms ease;
}

.receipt-btn:hover {
  transform: translateY(-1px);
  border-color: var(--ai-accent, #4f46e5);
}

.receipt-btn--accent {
  background: #10b981;
  border-color: #10b981;
  color: #052e16;
  font-weight: 750;
}

.receipt-btn--share {
  border-color: rgba(56, 189, 248, 0.45);
  background: rgba(56, 189, 248, 0.14);
  color: #0284c7;
}

:global([data-theme='dark']) .receipt-btn--share {
  color: #38bdf8;
}

.receipt-btn--ghost {
  background: transparent;
  color: var(--text-muted);
}

@media (max-width: 640px) {
  .turn-ai-row {
    gap: 10px;
  }

  .turn-ai {
    padding: 13px 14px;
  }
}
</style>
