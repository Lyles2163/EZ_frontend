<!-- src/components/practice/QuestionBody.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import {
  TYPE_BLANK, TYPE_ESSAY, TYPE_JUDGE, TYPE_MULTI, TYPE_SINGLE, blankSlots,
  type AnswerValue,
} from '../../api/practice/answer'
import { difficultyText } from '../../api/practice/study'
import type { Question } from '../../api/practice/types'
import { resolveChoiceLayout } from './choiceLayout'
import {
  resolveJudgeOptionVerdict,
  resolveSingleOptionVerdict,
  shouldAutoSubmitOnSelect,
  type QuestionVerdictState,
} from './singleInstantJudge'

const props = defineProps<{
  question: Question
  modelValue: AnswerValue
  calm?: boolean
  disabled?: boolean
  verdict?: QuestionVerdictState | null
}>()
const emit = defineEmits<{
  'update:modelValue': [value: AnswerValue]
  instantSelect: [value: string | boolean]
}>()

const selectedKey = computed(() => (typeof props.modelValue === 'string' ? props.modelValue : ''))
const selectedJudge = computed<boolean | null>(() => (typeof props.modelValue === 'boolean' ? props.modelValue : null))
const isInstantQuestion = computed(() => shouldAutoSubmitOnSelect(props.question.type))

const multiSelected = computed<string[]>(() =>
  Array.isArray(props.modelValue) ? props.modelValue : [])

/**
 * 填空的两条分支只由 blankSlots 决定：数得出槽数 → N 个输入框；数不出来 → 一个 textarea
 * （上送的是"按行切出来的 string[]"）。
 */
const slotCount = computed<string[] | null>(() => blankSlots(props.question.title))

const blankList = computed<string[]>(() => {
  if (slotCount.value === null) return []
  return Array.isArray(props.modelValue) ? props.modelValue : slotCount.value
})

const freeformText = computed(() =>
  Array.isArray(props.modelValue) ? props.modelValue.join('\n') : '')

const essayText = computed(() => (typeof props.modelValue === 'string' ? props.modelValue : ''))

const diffLabel = computed(() => difficultyText(props.question.difficulty))
const choiceLayout = computed(() => resolveChoiceLayout(props.question.options))

function setSingle(value: string): void {
  if (props.disabled) return
  emit('update:modelValue', value)
  emit('instantSelect', value)
}

function setJudge(value: boolean): void {
  if (props.disabled) return
  emit('update:modelValue', value)
  emit('instantSelect', value)
}

function singleOptionVerdict(optionKey: string): 'correct' | 'wrong' | null {
  return resolveSingleOptionVerdict(props.question.type, optionKey, selectedKey.value, props.verdict)
}

function judgeOptionVerdict(optionValue: boolean): 'correct' | 'wrong' | null {
  return resolveJudgeOptionVerdict(props.question.type, optionValue, selectedJudge.value, props.verdict)
}

function toggleOption(key: string): void {
  const next = multiSelected.value.includes(key)
    ? multiSelected.value.filter(k => k !== key)
    : [...multiSelected.value, key]
  emit('update:modelValue', next)
}

function setBlank(index: number, value: string): void {
  const next = [...blankList.value]
  next[index] = value
  emit('update:modelValue', next)
}

function setFreeform(value: string): void {
  emit('update:modelValue', value.split('\n'))
}

const JUDGE_OPTIONS = [
  { value: true, label: '正确', mark: '✓', tone: 'true' },
  { value: false, label: '错误', mark: '✕', tone: 'false' },
] as const
</script>

<template>
  <div class="qbody" :class="{ 'qbody--calm': calm }">
    <header class="qhead">
      <div class="qhead-left">
        <span class="qtype">{{ question.typeName }}</span>
        <span v-if="question.index !== null" class="qindex">#{{ String(question.index).padStart(2, '0') }}</span>
        <span
          v-if="diffLabel"
          class="qdiff"
          :class="`qdiff--${question.difficulty}`"
        >
          {{ diffLabel }}
        </span>
        <span v-if="isInstantQuestion" class="qinstant-hint">点选即判</span>
      </div>

      <div v-if="question.tags.length" class="qtags">
        <span v-for="t in question.tags" :key="t" class="qtag">{{ t }}</span>
      </div>
    </header>

    <div class="qtitle">{{ question.title }}</div>

    <!-- 1 单选：按选项视觉宽度自适应紧凑 2 列 / 等宽 2 列 / 单列卡片 -->
    <div
      v-if="question.type === TYPE_SINGLE"
      role="radiogroup"
      aria-label="选择一个选项"
      class="choice-list"
      :class="`choice-list--${choiceLayout}`"
    >
      <button
        v-for="o in question.options"
        :key="o.optionKey"
        type="button"
        role="radio"
        :aria-checked="selectedKey === o.optionKey"
        :disabled="disabled"
        class="choice-card"
        :class="{
          'choice-card--on': selectedKey === o.optionKey,
          'choice-card--correct': singleOptionVerdict(o.optionKey) === 'correct',
          'choice-card--wrong': singleOptionVerdict(o.optionKey) === 'wrong',
        }"
        @click="setSingle(o.optionKey)"
      >
        <span class="choice-key">{{ o.optionKey }}</span>
        <span class="choice-text">{{ o.content }}</span>
        <span
          v-if="singleOptionVerdict(o.optionKey) === 'correct'"
          class="choice-check choice-check--correct"
          aria-hidden="true"
        >✓</span>
        <span
          v-else-if="singleOptionVerdict(o.optionKey) === 'wrong'"
          class="choice-check choice-check--wrong"
          aria-hidden="true"
        >✕</span>
        <span v-else-if="selectedKey === o.optionKey" class="choice-check" aria-hidden="true">✓</span>
      </button>
    </div>

    <!-- 2 多选：与单选一致的自适应网格（多选支持勾选多个） -->
    <div
      v-else-if="question.type === TYPE_MULTI"
      role="group"
      aria-label="选择多个选项"
      class="choice-list"
      :class="`choice-list--${choiceLayout}`"
    >
      <button
        v-for="o in question.options"
        :key="o.optionKey"
        type="button"
        role="checkbox"
        :aria-checked="multiSelected.includes(o.optionKey)"
        class="choice-card"
        :class="{ 'choice-card--on': multiSelected.includes(o.optionKey) }"
        @click="toggleOption(o.optionKey)"
      >
        <span class="choice-key choice-key--square">{{ o.optionKey }}</span>
        <span class="choice-text">{{ o.content }}</span>
        <span
          class="choice-box"
          :class="{ 'choice-box--on': multiSelected.includes(o.optionKey) }"
          aria-hidden="true"
        >
          {{ multiSelected.includes(o.optionKey) ? '✓' : '' }}
        </span>
      </button>
    </div>

    <!-- 3 判断：双大卡片，与单选一致点选即判 -->
    <div
      v-else-if="question.type === TYPE_JUDGE"
      role="radiogroup"
      aria-label="选择正确或错误"
      class="judge-grid"
    >
      <button
        v-for="opt in JUDGE_OPTIONS"
        :key="opt.label"
        class="judge-card"
        :class="[
          `judge-card--${opt.tone}`,
          {
            'judge-card--on': selectedJudge === opt.value,
            'judge-card--correct': judgeOptionVerdict(opt.value) === 'correct',
            'judge-card--wrong': judgeOptionVerdict(opt.value) === 'wrong',
          },
        ]"
        type="button"
        role="radio"
        :aria-checked="selectedJudge === opt.value"
        :disabled="disabled"
        @click="setJudge(opt.value)"
      >
        <span class="judge-mark" aria-hidden="true">{{ opt.mark }}</span>
        <span class="judge-label">{{ opt.label }}</span>
        <span
          v-if="judgeOptionVerdict(opt.value) === 'correct'"
          class="judge-verdict judge-verdict--correct"
        >正解</span>
        <span
          v-else-if="judgeOptionVerdict(opt.value) === 'wrong'"
          class="judge-verdict judge-verdict--wrong"
        >答错</span>
      </button>
    </div>

    <!-- 4 填空 -->
    <div v-else-if="question.type === TYPE_BLANK" class="blanks">
      <template v-if="blankList.length > 0">
        <label v-for="(slot, i) in blankList" :key="i" class="blank-row">
          <span class="blank-no">第 {{ i + 1 }} 空</span>
          <input
            :value="slot"
            type="text"
            class="blank-input"
            placeholder="请输入该空答案…"
            @input="setBlank(i, ($event.target as HTMLInputElement).value)"
          />
        </label>
      </template>
      <textarea
        v-else
        class="essay"
        rows="5"
        placeholder="多个填空请按行分隔输入…"
        :value="freeformText"
        @input="setFreeform(($event.target as HTMLTextAreaElement).value)"
      />
    </div>

    <!-- 5 简答 -->
    <textarea
      v-else-if="question.type === TYPE_ESSAY"
      class="essay"
      rows="6"
      placeholder="在此整理你的解题思路与核心要点，提交后可对照标准解析自评…"
      :value="essayText"
      @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    />

    <!-- 未知题型 -->
    <p v-else class="unknown">这道题的题型（{{ question.type }}）暂不支持作答。</p>
  </div>
</template>

<style scoped>
.qbody {
  display: flex;
  flex-direction: column;
  gap: 22px;
  min-width: 0;
  max-width: 100%;
}

.qhead {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.qhead-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.qtype {
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--p-accent-soft);
  border: 1px solid color-mix(in srgb, var(--p-accent) 32%, transparent);
  color: var(--p-accent);
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.qindex {
  font-size: 13px;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--text-muted);
  padding: 3px 9px;
  border-radius: 8px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
}

.qdiff {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}

.qdiff--1 {
  background: rgba(34, 197, 94, 0.12);
  color: var(--p-correct);
}

.qdiff--2 {
  background: rgba(245, 158, 11, 0.12);
  color: var(--p-pending);
}

.qdiff--3 {
  background: rgba(239, 68, 68, 0.12);
  color: var(--p-wrong);
}

.qinstant-hint {
  margin-left: auto;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  white-space: nowrap;
}

.qtags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.qtag {
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  font-size: 12px;
  color: var(--text-muted);
}

.qtitle {
  margin: 0;
  min-width: 0;
  max-width: 100%;
  font-size: 18.5px;
  font-weight: 600;
  line-height: 1.82;
  letter-spacing: -0.01em;
  color: var(--text-primary);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.choice-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.choice-list--compact-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 320px));
  gap: 12px 14px;
}

.choice-list--wide-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 14px;
}

.choice-list--compact-2 .choice-card {
  align-items: center;
  padding: 14px 16px;
}

.choice-list--compact-2 .choice-key,
.choice-list--compact-2 .choice-check,
.choice-list--compact-2 .choice-box {
  margin-top: 0;
}

.choice-list--wide-2 .choice-card {
  height: 100%;
}

.choice-card {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 15px 18px;
  border-radius: 15px;
  text-align: left;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-primary);
  font: inherit;
  font-size: 15.5px;
  line-height: 1.65;
  cursor: pointer;
  transition: border-color 160ms ease, background-color 160ms ease, transform 150ms ease, box-shadow 160ms ease;
}

.choice-card:hover:not(:disabled) {
  border-color: var(--p-border-strong);
  background: var(--p-surface-hover);
  transform: translateY(-1px);
}

.choice-card:active:not(:disabled) {
  transform: scale(0.99);
}

.choice-card:disabled {
  cursor: wait;
  opacity: 0.85;
}

.choice-card--on {
  border-color: var(--p-accent);
  background: color-mix(in srgb, var(--p-accent) 11%, var(--p-surface-2));
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--p-accent) 30%, transparent);
}

.choice-card--correct {
  border-color: var(--p-correct);
  background: color-mix(in srgb, var(--p-correct) 13%, var(--p-surface-2));
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--p-correct) 32%, transparent);
}

.choice-card--wrong {
  border-color: var(--p-wrong);
  background: color-mix(in srgb, var(--p-wrong) 12%, var(--p-surface-2));
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--p-wrong) 30%, transparent);
}

.choice-key {
  flex: none;
  width: 28px;
  height: 28px;
  margin-top: 1px;
  border-radius: 999px;
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 700;
  border: 1px solid var(--p-border-strong);
  background: var(--p-surface);
  color: var(--text-secondary);
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
}

.choice-key--square {
  border-radius: 8px;
}

.choice-card--on .choice-key {
  background: var(--p-accent);
  border-color: var(--p-accent);
  color: var(--p-accent-contrast, #052e16);
}

.choice-card--correct .choice-key {
  background: var(--p-correct);
  border-color: var(--p-correct);
  color: #052e16;
}

.choice-card--wrong .choice-key {
  background: var(--p-wrong);
  border-color: var(--p-wrong);
  color: #ffffff;
}

.choice-text {
  flex: 1;
  min-width: 0;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.choice-check {
  flex: none;
  font-size: 15px;
  font-weight: 800;
  color: var(--p-accent);
  margin-top: 2px;
}

.choice-check--correct {
  color: var(--p-correct);
}

.choice-check--wrong {
  color: var(--p-wrong);
}

.choice-box {
  flex: none;
  width: 20px;
  height: 20px;
  margin-top: 3px;
  border-radius: 6px;
  border: 1.5px solid var(--p-border-strong);
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 800;
  color: transparent;
  transition: all 150ms ease;
}

.choice-box--on {
  border-color: var(--p-accent);
  background: var(--p-accent);
  color: var(--p-accent-contrast, #052e16);
}

.judge-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 220px));
  gap: 14px;
}

.judge-card {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 16px 20px;
  border-radius: 15px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-primary);
  font: inherit;
  font-size: 15.5px;
  font-weight: 700;
  cursor: pointer;
  transition: all 160ms ease;
}

.judge-card:hover:not(:disabled) {
  border-color: var(--p-border-strong);
  background: var(--p-surface-hover);
  transform: translateY(-1px);
}

.judge-card:active:not(:disabled) {
  transform: scale(0.99);
}

.judge-card:disabled {
  cursor: wait;
  opacity: 0.85;
}

.judge-mark {
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: 999px;
  display: grid;
  place-items: center;
  font-size: 14px;
  border: 1px solid var(--p-border-strong);
}

.judge-card--true.judge-card--on {
  border-color: var(--p-correct);
  background: rgba(34, 197, 94, 0.13);
  color: var(--p-correct);
}

.judge-card--true.judge-card--on .judge-mark {
  background: var(--p-correct);
  border-color: var(--p-correct);
  color: #052e16;
}

.judge-card--false.judge-card--on {
  border-color: var(--p-wrong);
  background: rgba(239, 68, 68, 0.12);
  color: var(--p-wrong);
}

.judge-card--false.judge-card--on .judge-mark {
  background: var(--p-wrong);
  border-color: var(--p-wrong);
  color: #ffffff;
}

.judge-card.judge-card--correct {
  border-color: var(--p-correct);
  background: color-mix(in srgb, var(--p-correct) 13%, var(--p-surface-2));
  color: var(--p-correct);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--p-correct) 32%, transparent);
}

.judge-card.judge-card--correct .judge-mark {
  background: var(--p-correct);
  border-color: var(--p-correct);
  color: #052e16;
}

.judge-card.judge-card--wrong {
  border-color: var(--p-wrong);
  background: color-mix(in srgb, var(--p-wrong) 12%, var(--p-surface-2));
  color: var(--p-wrong);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--p-wrong) 30%, transparent);
}

.judge-card.judge-card--wrong .judge-mark {
  background: var(--p-wrong);
  border-color: var(--p-wrong);
  color: #ffffff;
}

.judge-verdict {
  flex: none;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.25;
}

.judge-verdict--correct {
  background: color-mix(in srgb, var(--p-correct) 16%, transparent);
  color: var(--p-correct);
}

.judge-verdict--wrong {
  background: color-mix(in srgb, var(--p-wrong) 16%, transparent);
  color: var(--p-wrong);
}

.blanks {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.blank-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.blank-no {
  flex: none;
  min-width: 64px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-muted);
}

.blank-input {
  flex: 1;
  min-width: 0;
  padding: 12px 15px;
  border: 1px solid var(--p-border);
  border-radius: 12px;
  background: var(--p-surface-2);
  color: var(--text-primary);
  font: inherit;
  font-size: 15px;
  outline: none;
  transition: border-color 150ms ease, box-shadow 150ms ease;
}

.blank-input::placeholder,
.essay::placeholder {
  color: var(--text-muted);
  opacity: 0.82;
}

.blank-input:focus,
.essay:focus {
  border-color: var(--p-accent);
  box-shadow: 0 0 0 3px var(--p-accent-soft);
}

.essay {
  width: 100%;
  min-height: 152px;
  padding: 14px 16px;
  border: 1px solid var(--p-border);
  border-radius: 14px;
  background: var(--p-surface-2);
  color: var(--text-primary);
  font: inherit;
  font-size: 15px;
  line-height: 1.7;
  resize: vertical;
  outline: none;
  box-sizing: border-box;
  transition: border-color 150ms ease, box-shadow 150ms ease;
}

.unknown {
  color: var(--p-wrong);
  font-size: 14px;
}

@media (max-width: 820px) {
  .choice-list--wide-2 {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 640px) {
  .qbody {
    gap: 15px;
  }
  .qhead {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }
  .qhead-left {
    width: 100%;
    gap: 6px;
  }
  .qtype {
    padding: 3px 10px;
    font-size: 12px;
  }
  .qindex {
    padding: 2px 7px;
    font-size: 12px;
  }
  .qdiff {
    padding: 2px 8px;
    font-size: 11.5px;
  }
  .qtags {
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
    gap: 5px;
    padding-bottom: 1px;
  }
  .qtags::-webkit-scrollbar {
    display: none;
  }
  .qtag {
    flex: none;
    padding: 2px 8px;
    font-size: 11px;
    white-space: nowrap;
  }
  .qtitle {
    font-size: 16.5px;
    line-height: 1.72;
  }
  .choice-list {
    gap: 10px;
  }
  .choice-list--compact-2,
  .choice-list--wide-2 {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
  .choice-list--compact-2 .choice-card,
  .choice-card {
    min-height: 50px;
    padding: 13px 14px;
    border-radius: 14px;
    gap: 12px;
    font-size: 15px;
    line-height: 1.58;
    align-items: flex-start;
  }
  .choice-key {
    width: 27px;
    height: 27px;
    font-size: 12.5px;
  }
  .judge-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .judge-card {
    padding: 14px 10px;
    gap: 8px;
    border-radius: 14px;
    font-size: 15px;
  }
  .blank-row {
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
  }
  .blank-no {
    min-width: 0;
  }
}

/* ============ 沉静黑白极简题目排版 ============ */
.qbody--calm {
  gap: 26px;
}

.qbody--calm .qtype {
  border-radius: 7px;
  background: var(--p-accent-soft);
  border-color: var(--p-border-strong);
  color: var(--text-primary);
  font-weight: 700;
}

.qbody--calm .qindex,
.qbody--calm .qtag {
  border-radius: 7px;
  background: transparent;
}

.qbody--calm .qdiff {
  border-radius: 7px;
  background: transparent;
  border: 1px solid var(--p-border);
  color: var(--text-muted);
}

.qbody--calm .qtitle {
  font-size: 19.5px;
  line-height: 1.88;
  letter-spacing: -0.005em;
}

.qbody--calm .choice-card {
  border-radius: 11px;
  background: transparent;
  border: 1px solid var(--p-border);
  padding: 16px 18px;
}

.qbody--calm .choice-card:hover {
  border-color: var(--p-border-strong);
  background: var(--p-surface-2);
  transform: none;
}

.qbody--calm .choice-card--on {
  border-color: var(--p-accent);
  background: var(--p-accent-soft);
  box-shadow: inset 0 0 0 0.5px var(--p-accent);
}

.qbody--calm .choice-key {
  background: transparent;
}

.qbody--calm .choice-card--on .choice-key {
  background: var(--p-accent);
  border-color: var(--p-accent);
  color: var(--p-accent-contrast);
}

.qbody--calm .choice-check {
  color: var(--text-primary);
}

.qbody--calm .judge-card {
  border-radius: 11px;
  background: transparent;
  border: 1px solid var(--p-border);
}

.qbody--calm .judge-card:hover {
  transform: none;
  border-color: var(--p-border-strong);
  background: var(--p-surface-2);
}

.qbody--calm .judge-card--true.judge-card--on,
.qbody--calm .judge-card--false.judge-card--on {
  border-color: var(--p-accent);
  background: var(--p-accent);
  color: var(--p-accent-contrast);
}

.qbody--calm .judge-card--true.judge-card--on .judge-mark,
.qbody--calm .judge-card--false.judge-card--on .judge-mark {
  background: var(--p-accent-contrast);
  border-color: var(--p-accent-contrast);
  color: var(--p-accent);
}

.qbody--calm .judge-card.judge-card--correct,
.qbody--calm .choice-card.choice-card--correct {
  border-color: var(--p-correct);
  background: color-mix(in srgb, var(--p-correct) 13%, transparent);
  color: var(--text-primary);
}

.qbody--calm .judge-card.judge-card--correct .judge-mark,
.qbody--calm .choice-card.choice-card--correct .choice-key {
  background: var(--p-correct);
  border-color: var(--p-correct);
  color: #052e16;
}

.qbody--calm .judge-card.judge-card--wrong,
.qbody--calm .choice-card.choice-card--wrong {
  border-color: var(--p-wrong);
  background: color-mix(in srgb, var(--p-wrong) 12%, transparent);
  color: var(--text-primary);
}

.qbody--calm .judge-card.judge-card--wrong .judge-mark,
.qbody--calm .choice-card.choice-card--wrong .choice-key {
  background: var(--p-wrong);
  border-color: var(--p-wrong);
  color: #ffffff;
}

.qbody--calm .blank-input,
.qbody--calm .essay {
  border-radius: 10px;
  background: transparent;
  border-color: var(--p-border-strong);
}

.qbody--calm .blank-input:focus,
.qbody--calm .essay:focus {
  border-color: var(--p-accent);
  box-shadow: 0 0 0 2px var(--p-accent-soft);
}

.qbody--calm .unknown {
  color: var(--text-secondary);
}
</style>
