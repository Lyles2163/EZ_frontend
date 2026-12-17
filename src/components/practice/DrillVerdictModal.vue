<!-- src/components/practice/DrillVerdictModal.vue -->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { FormattedStudyAnswer } from '../../api/practice/study'
import type { AnswerSubmitResult } from '../../api/practice/types'
import { useTheme } from '../../composables/useTheme'
import SpecularButton from '../button/SpecularButton.vue'
import ApplePillButton from '../home/ApplePillButton.vue'
import ShinyText from '../text/ShinyText.vue'
import BorderGlow from '../vuebits/BorderGlow.vue'
import {
  createVerdictCountdown,
  shouldAutoAdvanceVerdict,
  type VerdictCountdownState,
} from './verdictCountdown'

const props = defineProps<{
  open: boolean
  allowAutoNext: boolean
  canJudge: boolean
  judging: boolean
  result: AnswerSubmitResult | null
  showAnswer: boolean
  formattedAnswer: FormattedStudyAnswer | null
  judgedTip: string | null
  selfJudgeOutcome: 'correct' | 'wrong' | null
  favorited: boolean
  autoNextSeconds: number
  questionIndex: number | null
  questionTypeName: string
}>()

const emit = defineEmits<{
  close: []
  next: []
  judge: [isCorrect: boolean]
  toggleFavorite: []
}>()

const theme = useTheme()
const advancing = ref(false)

const effectiveIsCorrect = computed<boolean | null>(() => {
  if (props.canJudge) return null
  if (props.result && typeof props.result.isCorrect === 'boolean') {
    return props.result.isCorrect
  }
  if (props.selfJudgeOutcome === 'correct') return true
  if (props.selfJudgeOutcome === 'wrong') return false
  return null
})

const tone = computed<'is-pending' | 'is-correct' | 'is-wrong'>(() => {
  if (props.canJudge) return 'is-pending'
  if (effectiveIsCorrect.value === true) return 'is-correct'
  return 'is-wrong'
})

const titleText = computed(() => {
  if (props.canJudge) return '请对照思路自行判分'
  if (effectiveIsCorrect.value === true) return '回答正确'
  return '回答有误'
})

const eyebrowText = computed(() => {
  if (props.canJudge) return 'VERDICT · SELF CHECK'
  if (effectiveIsCorrect.value === true) return 'VERDICT · ANSWER CORRECT'
  return 'VERDICT · NEEDS REVIEW'
})

const modalGlow = computed(() => {
  const isDark = theme.value === 'dark'
  if (tone.value === 'is-correct') {
    return isDark
      ? {
          bg: '#0d1220',
          glowColor: '158 84 58',
          colors: ['#34d399', '#38bdf8', '#22c55e'],
          titleColor: '#6ee7b7',
          titleShine: '#ffffff',
          accent: '#34d399',
        }
      : {
          bg: '#ffffff',
          glowColor: '158 72 42',
          colors: ['#10b981', '#0284c7', '#22c55e'],
          titleColor: '#047857',
          titleShine: '#34d399',
          accent: '#059669',
        }
  }
  if (tone.value === 'is-pending') {
    return isDark
      ? {
          bg: '#0f1220',
          glowColor: '38 92 60',
          colors: ['#fbbf24', '#a78bfa', '#fb923c'],
          titleColor: '#fcd34d',
          titleShine: '#ffffff',
          accent: '#fbbf24',
        }
      : {
          bg: '#ffffff',
          glowColor: '36 82 46',
          colors: ['#f59e0b', '#7c3aed', '#ea580c'],
          titleColor: '#b45309',
          titleShine: '#fbbf24',
          accent: '#d97706',
        }
  }
  return isDark
    ? {
        bg: '#101220',
        glowColor: '350 86 64',
        colors: ['#fb7185', '#f97316', '#f43f5e'],
        titleColor: '#fda4af',
        titleShine: '#ffffff',
        accent: '#fb7185',
      }
    : {
        bg: '#ffffff',
        glowColor: '350 76 48',
        colors: ['#f43f5e', '#ea580c', '#e11d48'],
        titleColor: '#be123c',
        titleShine: '#fb7185',
        accent: '#e11d48',
      }
})

const judgeCardGlow = computed(() => {
  const isDark = theme.value === 'dark'
  return {
    correct: isDark
      ? { bg: '#111a2c', glowColor: '158 80 56', colors: ['#34d399', '#38bdf8', '#22c55e'] }
      : { bg: '#f8fafc', glowColor: '158 70 42', colors: ['#10b981', '#0284c7', '#22c55e'] },
    wrong: isDark
      ? { bg: '#161626', glowColor: '350 84 62', colors: ['#fb7185', '#f97316', '#f43f5e'] }
      : { bg: '#f8fafc', glowColor: '350 74 48', colors: ['#f43f5e', '#ea580c', '#e11d48'] },
  }
})

const nextBtnStyle = computed(() =>
  theme.value === 'dark'
    ? {
        tint: '#ffffff',
        textColor: '#09090b',
        lineColor: modalGlow.value.accent,
        baseColor: '#f4f4f5',
      }
    : {
        tint: '#18181b',
        textColor: '#ffffff',
        lineColor: modalGlow.value.accent,
        baseColor: '#27272a',
      },
)

const revealedResult = computed(() => (props.showAnswer ? props.result : null))

const analysisText = computed(() => (revealedResult.value?.analysis ?? '').trim())

interface ParsedAnswerDetail {
  key: string | null
  text: string
}

const parsedAnswerDetails = computed<ParsedAnswerDetail[]>(() => {
  const list = props.formattedAnswer?.details ?? []
  return list.map(raw => {
    const m = raw.match(/^([A-Z])[.、．]\s*(.+)$/)
    if (m) return { key: m[1]!, text: m[2]! }
    return { key: null, text: raw }
  })
})

const singleInlineOption = computed<ParsedAnswerDetail | null>(() => {
  if (
    parsedAnswerDetails.value.length === 1
    && parsedAnswerDetails.value[0]?.key
    && parsedAnswerDetails.value[0].key === props.formattedAnswer?.headline
  ) {
    return parsedAnswerDetails.value[0]
  }
  return null
})

const isEssayReference = computed(() =>
  props.formattedAnswer?.headline === '参考答案' && parsedAnswerDetails.value.length > 0,
)

const countdownState = ref<VerdictCountdownState>({
  running: false,
  paused: false,
  totalMs: 0,
  remainingMs: 0,
  remainingSeconds: 0,
  progress: 0,
})

const countdown = createVerdictCountdown({
  tickMs: 50,
  onStateChange: next => {
    countdownState.value = next
  },
  onComplete: () => {
    triggerNext()
  },
})

function shouldAutoAdvance(): boolean {
  return shouldAutoAdvanceVerdict({
    open: props.open,
    allowAutoNext: props.allowAutoNext,
    canJudge: props.canJudge,
    isCorrect: effectiveIsCorrect.value,
    autoNextSeconds: props.autoNextSeconds,
  })
}

function triggerNext(): void {
  if (advancing.value || !props.open || props.canJudge || props.judging) return
  advancing.value = true
  countdown.cancel()
  emit('next')
}

function handleClose(): void {
  countdown.cancel()
  emit('close')
}

function togglePause(): void {
  if (!countdownState.value.running) return
  if (countdownState.value.paused) countdown.resume()
  else countdown.pause()
}

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

function onWindowKeydown(event: KeyboardEvent): void {
  if (!props.open) return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    handleClose()
    return
  }
  if (event.key === 'Enter' && !isEditableTarget(event.target)) {
    if (!props.canJudge && !props.judging) {
      event.preventDefault()
      triggerNext()
    }
  }
}

function bindKeydown(): void {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onWindowKeydown)
  }
}

function unbindKeydown(): void {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onWindowKeydown)
  }
}

watch(
  () => [props.open, props.allowAutoNext, props.canJudge, effectiveIsCorrect.value] as const,
  ([open]) => {
    if (open) {
      advancing.value = false
      bindKeydown()
    } else {
      unbindKeydown()
    }
    if (shouldAutoAdvance()) {
      countdown.start(props.autoNextSeconds)
    } else {
      countdown.cancel()
    }
  },
  { immediate: true },
)

watch(
  () => props.autoNextSeconds,
  nextSeconds => {
    if (!props.open) return
    if (shouldAutoAdvance()) {
      if (countdownState.value.running) {
        countdown.resetDuration(nextSeconds)
      } else {
        countdown.start(nextSeconds)
      }
    } else {
      countdown.cancel()
    }
  },
)

onBeforeUnmount(() => {
  countdown.cancel()
  unbindKeydown()
})
</script>

<template>
  <Teleport to="body">
    <Transition name="verdict-pop">
      <div
        v-if="open"
        class="verdict-backdrop"
        :class="theme === 'dark' ? 'is-dark' : 'is-light'"
        role="dialog"
        aria-modal="true"
        :aria-label="titleText"
        @click.self="handleClose"
      >
        <div class="verdict-modal-wrap">
          <BorderGlow
            :background-color="modalGlow.bg"
            :glow-color="modalGlow.glowColor"
            :colors="modalGlow.colors"
            :border-radius="26"
            :glow-radius="42"
            :glow-intensity="theme === 'dark' ? 1.0 : 0.65"
            :fill-opacity="theme === 'dark' ? 0.34 : 0.2"
            animated
            class-name="verdict-glow-shell"
          >
            <div class="verdict-dialog" :class="tone">
              <div class="verdict-aura" aria-hidden="true" />

              <header class="verdict-head">
                <div class="head-main">
                  <span class="verdict-badge" aria-hidden="true">
                    <svg v-if="tone === 'is-correct'" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M5 13l4.5 4.5L19 7" />
                    </svg>
                    <svg v-else-if="tone === 'is-pending'" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
                    </svg>
                    <svg v-else viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
                    </svg>
                  </span>

                  <div class="head-text">
                    <div class="head-eyebrow">{{ eyebrowText }}</div>
                    <h2 class="verdict-title">
                      <ShinyText
                        :text="titleText"
                        :color="modalGlow.titleColor"
                        :shine-color="modalGlow.titleShine"
                        :speed="2.8"
                        :spread="115"
                      />
                    </h2>
                    <div class="head-sub">
                      <span v-if="questionTypeName" class="meta-chip">{{ questionTypeName }}</span>
                      <span v-if="questionIndex !== null" class="meta-chip meta-chip--mono">
                        #{{ String(questionIndex).padStart(2, '0') }}
                      </span>
                      <span v-if="revealedResult" class="meta-text">
                        累计答错 {{ revealedResult.wrongCount }} 次 ·
                        <em class="meta-status" :class="{ 'is-mastered': revealedResult.wrongMastered }">
                          {{ revealedResult.wrongMastered ? '已掌握' : '待巩固' }}
                        </em>
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  class="close-btn"
                  title="关闭弹窗并留在此题 (Esc)"
                  aria-label="关闭弹窗并留在此题"
                  @click="handleClose"
                >
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
                    <path d="M6 6l12 12M18 6l-12 12" />
                  </svg>
                </button>
              </header>

              <div class="verdict-body">
                <!-- 待自评时严格隐藏参考答案与解析 -->
                <template v-if="canJudge">
                  <div class="judge-guide">
                    <p class="judge-guide-title">主观题自评后再核对标准解析</p>
                    <p class="judge-guide-desc">
                      请先依据你的作答思路选择判分结果。确认后将立即展开参考答案与答案解析。
                    </p>
                  </div>

                  <div class="judge-grid">
                    <BorderGlow
                      :background-color="judgeCardGlow.correct.bg"
                      :glow-color="judgeCardGlow.correct.glowColor"
                      :colors="judgeCardGlow.correct.colors"
                      :border-radius="18"
                      :glow-radius="24"
                      :glow-intensity="theme === 'dark' ? 0.85 : 0.55"
                      :fill-opacity="theme === 'dark' ? 0.28 : 0.16"
                      class-name="judge-glow-card"
                    >
                      <button
                        type="button"
                        class="judge-choice judge-choice--correct"
                        :disabled="judging"
                        @click="emit('judge', true)"
                      >
                        <span class="judge-choice-mark" aria-hidden="true">
                          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M5 13l4.5 4.5L19 7" />
                          </svg>
                        </span>
                        <span class="judge-choice-copy">
                          <strong>我答对了</strong>
                          <small>展开解析并按设定切题</small>
                        </span>
                      </button>
                    </BorderGlow>

                    <BorderGlow
                      :background-color="judgeCardGlow.wrong.bg"
                      :glow-color="judgeCardGlow.wrong.glowColor"
                      :colors="judgeCardGlow.wrong.colors"
                      :border-radius="18"
                      :glow-radius="24"
                      :glow-intensity="theme === 'dark' ? 0.85 : 0.55"
                      :fill-opacity="theme === 'dark' ? 0.28 : 0.16"
                      class-name="judge-glow-card"
                    >
                      <button
                        type="button"
                        class="judge-choice judge-choice--wrong"
                        :disabled="judging"
                        @click="emit('judge', false)"
                      >
                        <span class="judge-choice-mark" aria-hidden="true">
                          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
                            <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
                          </svg>
                        </span>
                        <span class="judge-choice-copy">
                          <strong>我答错了</strong>
                          <small>展开解析并停留复盘</small>
                        </span>
                      </button>
                    </BorderGlow>
                  </div>
                </template>

                <!-- 已出结果态：精简答案条 + 重点突出答案解析 -->
                <template v-else>
                  <section v-if="revealedResult && formattedAnswer" class="answer-strip">
                    <!-- 单选等单选项场景：一行紧凑呈现正确答案与选项文案 -->
                    <div v-if="singleInlineOption" class="answer-inline-row">
                      <span class="section-pill">
                        <i class="section-dot" aria-hidden="true" />
                        正确答案
                      </span>
                      <span class="option-key option-key--prominent">{{ singleInlineOption.key }}</span>
                      <span class="answer-inline-text">{{ singleInlineOption.text }}</span>
                    </div>

                    <!-- 多选 / 判断 / 填空 / 主观参考答案 -->
                    <template v-else>
                      <div class="answer-strip-head">
                        <span class="section-pill">
                          <i class="section-dot" aria-hidden="true" />
                          {{ isEssayReference ? '参考答案' : '正确答案' }}
                        </span>
                        <strong v-if="!isEssayReference" class="answer-headline">
                          {{ formattedAnswer.headline }}
                        </strong>
                      </div>

                      <ul v-if="parsedAnswerDetails.length" class="answer-details">
                        <li v-for="(item, i) in parsedAnswerDetails" :key="i" class="answer-detail-row">
                          <span v-if="item.key" class="option-key">{{ item.key }}</span>
                          <span class="option-text">{{ item.text }}</span>
                        </li>
                      </ul>
                    </template>
                  </section>

                  <!-- 视觉核心：答案解析卡片 -->
                  <section v-if="revealedResult" class="analysis-hero" aria-label="答案解析">
                    <div class="analysis-head">
                      <div class="analysis-title-group">
                        <span class="analysis-icon" aria-hidden="true">
                          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                            <path d="M8.5 7.5h7M8.5 11.5h5.5" />
                          </svg>
                        </span>
                        <h3 class="analysis-heading">答案解析</h3>
                      </div>
                      <span class="analysis-tag">
                        {{ tone === 'is-wrong' ? '重点复盘' : '解析要点' }}
                      </span>
                    </div>

                    <p v-if="analysisText" class="analysis-text">{{ analysisText }}</p>
                    <p v-else class="analysis-empty">本题暂未录入文字解析，可结合上方正确答案进行复盘。</p>
                  </section>

                  <div v-if="!revealedResult && judgedTip" class="tip-box">
                    <strong class="tip-title">{{ judgedTip }}</strong>
                    <p class="tip-desc">该题为刷新前的历史待自评记录，自评结果已同步更新至答题卡与统计。</p>
                  </div>
                </template>
              </div>

              <footer class="verdict-foot" :class="{ 'has-countdown': countdownState.running }">
                <!-- 仅在自动切题倒计时进行中展示轻量进度条与暂停按钮 -->
                <template v-if="countdownState.running">
                  <div class="countdown-edge-track" aria-hidden="true">
                    <div
                      class="countdown-edge-fill"
                      :class="{ 'is-paused': countdownState.paused }"
                      :style="{ transform: `scaleX(${countdownState.progress})` }"
                    />
                  </div>
                  <div class="countdown-strip">
                    <span class="countdown-text">
                      <i class="status-pulse" :class="{ 'is-paused': countdownState.paused }" aria-hidden="true" />
                      <template v-if="countdownState.paused">
                        已暂停自动切题 · 剩余 <b>{{ countdownState.remainingSeconds }}s</b>
                      </template>
                      <template v-else>
                        <b>{{ countdownState.remainingSeconds }}s</b> 后自动进入下一题
                      </template>
                    </span>
                    <button
                      type="button"
                      class="countdown-toggle-btn"
                      @click="togglePause"
                    >
                      {{ countdownState.paused ? '继续' : '暂停' }}
                    </button>
                  </div>
                </template>

                <div class="foot-actions">
                  <div class="foot-left">
                    <ApplePillButton
                      :theme="theme"
                      variant="ghost"
                      size="sm"
                      :accent-color="modalGlow.accent"
                      @click="handleClose"
                    >
                      留在此题
                    </ApplePillButton>

                    <ApplePillButton
                      :theme="theme"
                      variant="ghost"
                      size="sm"
                      :accent-color="favorited ? '#fbbf24' : modalGlow.accent"
                      :class="{ 'fav-pill-active': favorited }"
                      @click="emit('toggleFavorite')"
                    >
                      <span class="pill-inner">
                        <svg viewBox="0 0 24 24" width="14" height="14" :fill="favorited ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">
                          <path d="M12 2.7l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.7z" />
                        </svg>
                        <span>{{ favorited ? '已收藏' : '收藏' }}</span>
                      </span>
                    </ApplePillButton>
                  </div>

                  <div v-if="!canJudge" class="foot-right">
                    <span class="kbd-hint">
                      <kbd>Enter</kbd> 下一题 · <kbd>Esc</kbd> 关闭
                    </span>
                    <SpecularButton
                      size="sm"
                      :radius="999"
                      :tint="nextBtnStyle.tint"
                      :tint-opacity="1"
                      :blur="0"
                      :text-color="nextBtnStyle.textColor"
                      :line-color="nextBtnStyle.lineColor"
                      :base-color="nextBtnStyle.baseColor"
                      :intensity="0.95"
                      :shine-size="14"
                      :shine-fade="42"
                      :thickness="1"
                      :speed="0.35"
                      follow-mouse
                      :proximity="220"
                      :auto-animate="false"
                      :disabled="judging || advancing"
                      @click="triggerNext"
                    >
                      <span class="next-btn-inner">
                        <span>{{ countdownState.running && !countdownState.paused ? '立即下一题' : '下一题' }}</span>
                        <span aria-hidden="true">→</span>
                      </span>
                    </SpecularButton>
                  </div>
                </div>
              </footer>
            </div>
          </BorderGlow>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.verdict-backdrop {
  /* 亮色默认令牌：与 Practice/Layout.vue 保持一致 */
  --text-primary: #18181b;
  --text-secondary: #3f3f46;
  --text-muted: #71717a;
  --p-surface: #ffffff;
  --p-surface-2: #f8fafc;
  --p-surface-hover: #f1f5f9;
  --p-border: rgba(24, 24, 27, 0.10);
  --p-border-strong: rgba(24, 24, 27, 0.18);
  --p-accent: #059669;
  --p-accent-soft: rgba(5, 150, 105, 0.12);
  --p-correct: #16a34a;
  --p-wrong: #e11d48;
  --p-pending: #d97706;
  --v-glass: rgba(24, 24, 27, 0.028);
  --v-glass-strong: rgba(24, 24, 27, 0.048);

  position: fixed;
  inset: 0;
  z-index: 160;
  display: grid;
  place-items: center;
  padding: 20px 16px;
  background: rgba(15, 23, 42, 0.38);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.verdict-backdrop.is-dark {
  --text-primary: #f8fafc;
  --text-secondary: #dbe4f0;
  --text-muted: #94a3b8;
  --p-surface: #0d1220;
  --p-surface-2: #141d31;
  --p-surface-hover: #1e2a45;
  --p-border: rgba(148, 163, 184, 0.16);
  --p-border-strong: rgba(203, 213, 225, 0.28);
  --p-accent: #34d399;
  --p-accent-soft: rgba(52, 211, 153, 0.18);
  --p-correct: #34d399;
  --p-wrong: #fb7185;
  --p-pending: #fbbf24;
  --v-glass: rgba(255, 255, 255, 0.036);
  --v-glass-strong: rgba(255, 255, 255, 0.065);

  background: rgba(4, 7, 16, 0.72);
}

.verdict-modal-wrap {
  position: relative;
  width: min(660px, calc(100vw - 28px));
  max-width: 100%;
}

.verdict-glow-shell {
  width: 100%;
  display: block;
}

.verdict-glow-shell :deep(.border-glow-inner) {
  overflow: hidden;
  border-radius: inherit;
}

.verdict-dialog {
  --tone-color: var(--p-accent);
  position: relative;
  max-height: min(86vh, 740px);
  max-height: min(86dvh, 740px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: inherit;
  color: var(--text-primary);
}

.verdict-dialog.is-correct { --tone-color: var(--p-correct); }
.verdict-dialog.is-wrong { --tone-color: var(--p-wrong); }
.verdict-dialog.is-pending { --tone-color: var(--p-pending); }

/* 顶部柔和语义光晕（绿/红/琥珀） */
.verdict-aura {
  position: absolute;
  top: -84px;
  left: -40px;
  right: -40px;
  height: 196px;
  pointer-events: none;
  background: radial-gradient(
    ellipse 62% 72% at 22% 18%,
    color-mix(in srgb, var(--tone-color) 22%, transparent) 0%,
    color-mix(in srgb, var(--tone-color) 7%, transparent) 48%,
    transparent 78%
  );
}

.verdict-backdrop.is-light .verdict-aura {
  background: radial-gradient(
    ellipse 62% 72% at 22% 18%,
    color-mix(in srgb, var(--tone-color) 14%, transparent) 0%,
    transparent 72%
  );
}

/* ============ 顶部判分头部 ============ */
.verdict-head {
  position: relative;
  z-index: 1;
  flex: none;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding: 18px 24px 15px;
  border-bottom: 1px solid var(--p-border);
}

.head-main {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.verdict-badge {
  flex: none;
  width: 44px;
  height: 44px;
  border-radius: 14px;
  display: grid;
  place-items: center;
  background: linear-gradient(
    145deg,
    color-mix(in srgb, var(--tone-color) 24%, transparent) 0%,
    color-mix(in srgb, var(--tone-color) 10%, transparent) 100%
  );
  border: 1px solid color-mix(in srgb, var(--tone-color) 42%, transparent);
  color: var(--tone-color);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.24),
    0 10px 24px -10px color-mix(in srgb, var(--tone-color) 65%, transparent);
}

.head-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.head-eyebrow {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: color-mix(in srgb, var(--tone-color) 78%, var(--text-muted));
  line-height: 1;
}

.verdict-title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.22;
}

.head-sub {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-muted);
}

.meta-chip {
  padding: 1.5px 8px;
  border-radius: 999px;
  background: var(--v-glass-strong);
  border: 1px solid var(--p-border);
  color: var(--text-secondary);
  font-weight: 600;
  line-height: 1.35;
}

.meta-chip--mono {
  font-variant-numeric: tabular-nums;
}

.meta-text {
  font-variant-numeric: tabular-nums;
}

.meta-status {
  font-style: normal;
  font-weight: 650;
  color: var(--tone-color);
}

.meta-status.is-mastered {
  color: var(--p-correct);
}

.close-btn {
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--v-glass);
  color: var(--text-muted);
  cursor: pointer;
  display: grid;
  place-items: center;
  transition: transform 180ms ease, border-color 150ms ease, color 150ms ease, background-color 150ms ease;
}

.close-btn:hover {
  transform: rotate(90deg);
  border-color: var(--p-border-strong);
  color: var(--text-primary);
  background: var(--v-glass-strong);
}

/* ============ 主内容区：精简答案 + 答案解析核心区 ============ */
.verdict-body {
  position: relative;
  z-index: 1;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 18px 24px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  scrollbar-width: thin;
}

/* ============ 待自评 ============ */
.judge-guide {
  flex: none;
  padding: 14px 16px;
  border-radius: 16px;
  background: color-mix(in srgb, var(--p-pending) 9%, var(--v-glass));
  border: 1px solid color-mix(in srgb, var(--p-pending) 26%, var(--p-border));
}

.judge-guide-title {
  margin: 0 0 6px;
  font-size: 14.5px;
  font-weight: 750;
  color: var(--text-primary);
}

.judge-guide-desc {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--text-secondary);
}

.judge-grid {
  flex: none;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.judge-glow-card {
  width: 100%;
  display: block;
}

.judge-glow-card :deep(.border-glow-inner) {
  overflow: hidden;
  border-radius: inherit;
}

.judge-choice {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 16px 17px;
  border-radius: inherit;
  border: none;
  background: transparent;
  color: var(--text-primary);
  text-align: left;
  font: inherit;
  cursor: pointer;
  transition: transform 160ms ease, opacity 160ms ease;
}

.judge-choice:hover:not(:disabled) {
  transform: translateY(-1px);
}

.judge-choice:disabled {
  opacity: 0.58;
  cursor: default;
}

.judge-choice-mark {
  flex: none;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  display: grid;
  place-items: center;
}

.judge-choice--correct .judge-choice-mark {
  background: color-mix(in srgb, var(--p-correct) 18%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-correct) 38%, transparent);
  color: var(--p-correct);
}

.judge-choice--wrong .judge-choice-mark {
  background: color-mix(in srgb, var(--p-wrong) 16%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-wrong) 38%, transparent);
  color: var(--p-wrong);
}

.judge-choice-copy {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.judge-choice-copy strong {
  font-size: 15px;
  font-weight: 750;
}

.judge-choice-copy small {
  font-size: 12px;
  color: var(--text-muted);
}

/* ============ 精简正确答案条 ============ */
.answer-strip {
  flex: none;
  padding: 12px 16px;
  border-radius: 15px;
  background: color-mix(in srgb, var(--p-correct) 5%, var(--v-glass));
  border: 1px solid color-mix(in srgb, var(--p-correct) 22%, var(--p-border));
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.answer-inline-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.answer-inline-text {
  min-width: 0;
  flex: 1 1 200px;
  font-size: 14.5px;
  font-weight: 600;
  line-height: 1.5;
  color: var(--text-primary);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.answer-strip-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.section-pill {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  background: color-mix(in srgb, var(--p-correct) 13%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-correct) 30%, transparent);
  color: var(--p-correct);
}

.section-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.answer-headline {
  font-size: 16.5px;
  font-weight: 800;
  letter-spacing: 0.02em;
  color: var(--p-correct);
  word-break: break-word;
  overflow-wrap: anywhere;
}

.answer-details {
  margin: 0;
  padding: 9px 0 0;
  border-top: 1px solid color-mix(in srgb, var(--p-correct) 16%, var(--p-border));
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.answer-detail-row {
  display: flex;
  align-items: baseline;
  gap: 9px;
  font-size: 14px;
  line-height: 1.58;
  color: var(--text-secondary);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.option-key {
  flex: none;
  display: inline-grid;
  place-items: center;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 800;
  background: color-mix(in srgb, var(--p-correct) 15%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-correct) 34%, transparent);
  color: var(--p-correct);
}

.option-key--prominent {
  min-width: 26px;
  height: 26px;
  border-radius: 8px;
  font-size: 13px;
}

.option-text {
  min-width: 0;
  flex: 1;
}

/* ============ 视觉核心：答案解析卡片 ============ */
.analysis-hero {
  flex: none;
  position: relative;
  overflow: hidden;
  padding: 18px 20px 22px 23px;
  border-radius: 18px;
  background: color-mix(in srgb, var(--tone-color) 5%, var(--p-surface-2));
  border: 1px solid color-mix(in srgb, var(--tone-color) 26%, var(--p-border));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    0 8px 24px -16px color-mix(in srgb, var(--tone-color) 45%, transparent);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.verdict-backdrop.is-dark .analysis-hero {
  background: color-mix(in srgb, var(--tone-color) 7%, var(--p-surface-2));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.06),
    0 12px 28px -18px color-mix(in srgb, var(--tone-color) 42%, transparent);
}

.analysis-hero::before {
  content: '';
  position: absolute;
  top: 14px;
  bottom: 14px;
  left: 0;
  width: 3.5px;
  border-radius: 0 4px 4px 0;
  background: linear-gradient(
    180deg,
    var(--tone-color) 0%,
    color-mix(in srgb, var(--tone-color) 45%, transparent) 100%
  );
}

.analysis-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.analysis-title-group {
  display: inline-flex;
  align-items: center;
  gap: 9px;
}

.analysis-icon {
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--tone-color) 15%, transparent);
  border: 1px solid color-mix(in srgb, var(--tone-color) 32%, transparent);
  color: var(--tone-color);
}

.analysis-heading {
  margin: 0;
  font-size: 14.5px;
  font-weight: 800;
  letter-spacing: 0.02em;
  color: var(--text-primary);
}

.analysis-tag {
  padding: 2.5px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  background: color-mix(in srgb, var(--tone-color) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--tone-color) 26%, transparent);
  color: var(--tone-color);
}

.analysis-text {
  margin: 0;
  font-size: 15.5px;
  font-weight: 450;
  line-height: 1.85;
  letter-spacing: 0.01em;
  color: var(--text-primary);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.analysis-empty {
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
  color: var(--text-muted);
}

.tip-box {
  flex: none;
  padding: 14px 16px;
  border-radius: 16px;
  background: var(--v-glass);
  border: 1px solid var(--p-border);
}

.tip-title {
  display: block;
  font-size: 14.5px;
  color: var(--text-primary);
  margin-bottom: 4px;
}

.tip-desc {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
}

/* ============ 精简底部操作栏 ============ */
.verdict-foot {
  position: relative;
  z-index: 1;
  flex: none;
  padding: 14px 24px 18px;
  border-top: 1px solid var(--p-border);
  background: linear-gradient(
    180deg,
    var(--v-glass) 0%,
    transparent 100%
  );
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.verdict-foot.has-countdown {
  padding-top: 12px;
}

.countdown-edge-track {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2.5px;
  background: color-mix(in srgb, var(--p-correct) 14%, transparent);
  overflow: hidden;
}

.countdown-edge-fill {
  height: 100%;
  width: 100%;
  background: linear-gradient(90deg, var(--p-correct), #38bdf8);
  transform-origin: left center;
  will-change: transform;
}

.countdown-edge-fill.is-paused {
  background: var(--p-pending);
}

.countdown-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.countdown-text {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}

.countdown-text b {
  color: var(--p-correct);
  font-weight: 800;
}

.status-pulse {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--p-correct);
  box-shadow: 0 0 8px var(--p-correct);
}

.status-pulse.is-paused {
  background: var(--p-pending);
  box-shadow: 0 0 8px var(--p-pending);
}

.countdown-toggle-btn {
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--p-border-strong);
  background: var(--v-glass);
  color: var(--text-secondary);
  font: inherit;
  font-size: 11.5px;
  font-weight: 650;
  cursor: pointer;
  transition: color 150ms ease, border-color 150ms ease, background-color 150ms ease;
}

.countdown-toggle-btn:hover {
  color: var(--text-primary);
  border-color: var(--p-correct);
  background: var(--v-glass-strong);
}

.foot-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.foot-left,
.foot-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.pill-inner,
.next-btn-inner {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.fav-pill-active {
  border-color: rgba(251, 191, 36, 0.52) !important;
  background: rgba(251, 191, 36, 0.14) !important;
  color: #fbbf24 !important;
}

.verdict-backdrop.is-light .fav-pill-active {
  border-color: rgba(217, 119, 6, 0.45) !important;
  background: rgba(251, 191, 36, 0.16) !important;
  color: #b45309 !important;
}

.kbd-hint {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  color: var(--text-muted);
}

.kbd-hint kbd {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 6px;
  border-radius: 6px;
  border: 1px solid var(--p-border);
  background: var(--v-glass-strong);
  font-family: inherit;
  font-size: 11px;
  font-weight: 650;
  color: var(--text-secondary);
}

/* ============ 弹窗入出场动效 ============ */
.verdict-pop-enter-active,
.verdict-pop-leave-active {
  transition: opacity 200ms ease;
}

.verdict-pop-enter-active .verdict-modal-wrap,
.verdict-pop-leave-active .verdict-modal-wrap {
  transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease;
}

.verdict-pop-enter-from,
.verdict-pop-leave-to {
  opacity: 0;
}

.verdict-pop-enter-from .verdict-modal-wrap {
  opacity: 0;
  transform: translateY(10px) scale(0.975);
}

.verdict-pop-leave-to .verdict-modal-wrap {
  opacity: 0;
  transform: translateY(6px) scale(0.985);
}

@media (max-width: 600px) {
  .verdict-backdrop {
    padding: 12px;
  }
  .verdict-modal-wrap {
    width: 100%;
  }
  .verdict-dialog {
    max-height: min(90vh, 740px);
    max-height: min(90dvh, 740px);
  }
  .verdict-head {
    padding: 14px 16px 12px;
  }
  .verdict-body {
    padding: 14px 16px 16px;
  }
  .analysis-hero {
    padding: 15px 16px 18px 19px;
  }
  .analysis-text {
    font-size: 15px;
  }
  .verdict-foot {
    padding: 12px 16px 14px;
  }
  .foot-actions {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }
  .foot-left {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .foot-left .foot-btn {
    width: 100%;
    justify-content: center;
  }
  .foot-right {
    width: 100%;
  }
  .foot-right > *,
  .foot-right :deep(button) {
    width: 100%;
    justify-content: center;
  }
  .judge-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .kbd-hint {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .verdict-pop-enter-active,
  .verdict-pop-leave-active,
  .verdict-pop-enter-active .verdict-modal-wrap,
  .verdict-pop-leave-active .verdict-modal-wrap {
    transition-duration: 80ms;
  }
  .verdict-pop-enter-from .verdict-modal-wrap,
  .verdict-pop-leave-to .verdict-modal-wrap {
    transform: none;
  }
}
</style>
