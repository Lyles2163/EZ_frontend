<!-- src/components/practice/QuestionBody.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import {
  TYPE_BLANK, TYPE_ESSAY, TYPE_JUDGE, TYPE_MULTI, TYPE_SINGLE, blankSlots,
  type AnswerValue,
} from '../../api/practice/answer'
import type { Question } from '../../api/practice/types'

const props = defineProps<{ question: Question; modelValue: AnswerValue }>()
const emit = defineEmits<{ 'update:modelValue': [value: AnswerValue] }>()

const selectedKey = computed(() => (typeof props.modelValue === 'string' ? props.modelValue : ''))

const multiSelected = computed<string[]>(() =>
  Array.isArray(props.modelValue) ? props.modelValue : [])

/**
 * 填空的两条分支只由 blankSlots 决定：数得出槽数 → N 个输入框；数不出来 → 一个 textarea
 * （上送的是"按行切出来的 string[]"）。blankList 为空就是"该走 textarea"的信号，
 * 所以它只从 blankSlots 取，不看 modelValue 的长度。
 */
const slotCount = computed<string[] | null>(() => blankSlots(props.question.title))

const blankList = computed<string[]>(() => {
  if (slotCount.value === null) return []
  return Array.isArray(props.modelValue) ? props.modelValue : slotCount.value
})

const freeformText = computed(() =>
  Array.isArray(props.modelValue) ? props.modelValue.join('\n') : '')

const essayText = computed(() => (typeof props.modelValue === 'string' ? props.modelValue : ''))

function setSingle(value: string): void {
  emit('update:modelValue', value)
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

const JUDGE_OPTIONS = [{ value: true, label: '对' }, { value: false, label: '错' }] as const
</script>

<template>
  <div class="qbody">
    <p class="qhead">
      <span class="qtype">{{ question.typeName }}</span>
      <span v-if="question.index !== null" class="qmeta">第 {{ question.index }} 题</span>
      <span v-if="question.difficulty !== null" class="qmeta">难度 {{ question.difficulty }}</span>
      <span v-for="t in question.tags" :key="t" class="qtag">{{ t }}</span>
    </p>

    <p class="qtitle">{{ question.title }}</p>

    <!-- 1 单选：纵向全宽选项卡，支持长题干选项自然换行，零横向溢出 -->
    <div
      v-if="question.type === TYPE_SINGLE"
      role="radiogroup"
      aria-label="选择一个选项"
      class="single-opts"
    >
      <button
        v-for="o in question.options"
        :key="o.optionKey"
        type="button"
        role="radio"
        :aria-checked="selectedKey === o.optionKey"
        class="single-opt"
        :class="{ 'single-opt--on': selectedKey === o.optionKey }"
        @click="setSingle(o.optionKey)"
      >
        <span class="opt-key">{{ o.optionKey }}</span>
        <span class="opt-text">{{ o.content }}</span>
      </button>
    </div>

    <!-- 2 多选 -->
    <ul v-else-if="question.type === TYPE_MULTI" class="opts">
      <li v-for="o in question.options" :key="o.optionKey">
        <label class="opt">
          <input
              type="checkbox"
              :checked="multiSelected.includes(o.optionKey)"
              @change="toggleOption(o.optionKey)"
          />
          <span>{{ o.optionKey }}. {{ o.content }}</span>
        </label>
      </li>
    </ul>

    <!-- 3 判断 -->
    <div v-else-if="question.type === TYPE_JUDGE" class="judge">
      <button
          v-for="opt in JUDGE_OPTIONS"
          :key="opt.label"
          class="chip"
          :class="{ 'chip--on': modelValue === opt.value }"
          type="button"
          @click="emit('update:modelValue', opt.value)"
      >{{ opt.label }}</button>
    </div>

    <!-- 4 填空 -->
    <div v-else-if="question.type === TYPE_BLANK" class="blanks">
      <template v-if="blankList.length > 0">
        <label v-for="(slot, i) in blankList" :key="i" class="blank">
          <span class="blank-no">第 {{ i + 1 }} 空</span>
          <input
              :value="slot"
              type="text"
              @input="setBlank(i, ($event.target as HTMLInputElement).value)"
          />
        </label>
      </template>
      <textarea
          v-else
          class="essay"
          rows="4"
          placeholder="多个空按行分隔"
          :value="freeformText"
          @input="setFreeform(($event.target as HTMLTextAreaElement).value)"
      />
    </div>

    <!-- 5 简答 -->
    <textarea
        v-else-if="question.type === TYPE_ESSAY"
        class="essay"
        rows="5"
        placeholder="作答后点击提交，之后自行判断是否答对"
        :value="essayText"
        @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    />

    <!-- 未知题型：明确说出来，不渲染一张空表单骗人往下点 -->
    <p v-else class="unknown">这道题的题型（{{ question.type }}）还不支持作答。</p>
  </div>
</template>

<style scoped>
.qbody { display: flex; flex-direction: column; gap: 16px; }
.qhead { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0; font-size: 12px; color: var(--text-muted); }
.qtype {
  padding: 3px 10px; border-radius: 999px;
  background: var(--p-accent-soft); color: var(--p-accent); font-weight: 700;
}
.qtag {
  padding: 2px 8px; border-radius: 999px;
  background: var(--p-surface-2); border: 1px solid var(--p-border); color: var(--text-muted);
}
.qtitle { margin: 0; font-size: 16px; font-weight: 500; line-height: 1.75; color: var(--text-primary); white-space: pre-wrap; }
.single-opts { display: flex; flex-direction: column; gap: 10px; }
.single-opt {
  width: 100%; display: flex; align-items: flex-start; gap: 12px;
  padding: 12px 14px; border-radius: 12px; text-align: left;
  border: 1px solid var(--p-border); background: var(--p-surface-2);
  color: var(--text-primary); font: inherit; line-height: 1.55; cursor: pointer;
  transition: border-color 150ms ease, background-color 150ms ease, transform 140ms ease;
}
.single-opt:hover { border-color: var(--p-border-strong); background: var(--p-surface-hover); }
.single-opt--on {
  border-color: var(--p-accent); background: var(--p-accent-soft);
}
.opt-key {
  flex: none; width: 24px; height: 24px; border-radius: 999px;
  display: grid; place-items: center; font-size: 12px; font-weight: 700;
  border: 1px solid var(--p-border-strong); color: var(--text-secondary);
}
.single-opt--on .opt-key {
  background: var(--p-accent); border-color: var(--p-accent); color: #052e16;
}
.opt-text { flex: 1; min-width: 0; word-break: break-word; }
.opts { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 10px; }
.opt {
  display: flex; align-items: center; gap: 10px; cursor: pointer;
  padding: 11px 14px; border-radius: 12px;
  border: 1px solid var(--p-border); background: var(--p-surface-2);
  transition: border-color 150ms ease, background-color 150ms ease;
}
.opt:hover { border-color: var(--p-border-strong); background: var(--p-surface-hover); }
.opt input { width: 16px; height: 16px; accent-color: var(--p-accent); }
.judge { display: flex; gap: 10px; }
.chip {
  min-width: 84px; padding: 9px 18px; border: 1px solid var(--p-border); border-radius: 999px;
  background: var(--p-surface-2); color: var(--text-primary); font: inherit; font-weight: 600; cursor: pointer;
  transition: border-color 150ms ease, background-color 150ms ease;
}
.chip--on { border-color: var(--p-accent); background: var(--p-accent-soft); color: var(--p-accent); }
.blanks { display: flex; flex-direction: column; gap: 10px; }
.blank { display: flex; align-items: center; gap: 10px; font-size: 13px; color: var(--text-muted); }
.blank input {
  flex: 1; min-width: 0; padding: 10px 12px; border: 1px solid var(--p-border);
  border-radius: 10px; background: var(--p-surface-2); color: var(--text-primary); font: inherit;
}
.essay {
  width: 100%; padding: 12px 14px; border: 1px solid var(--p-border); border-radius: 12px;
  background: var(--p-surface-2); color: var(--text-primary); font: inherit; line-height: 1.6;
  resize: vertical; box-sizing: border-box;
}
.unknown { color: var(--p-wrong); font-size: 13px; }
</style>
