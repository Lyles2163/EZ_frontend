// src/stores/practice.ts
import { defineStore } from 'pinia'
import { ref } from 'vue'

const SUBJECT_KEY = 'practice:subjectId'
const AUTO_NEXT_KEY = 'practice:autoNextSeconds'
const FLASHCARD_PRESET_KEY = 'practice:flashcardPreset'
const CALM_FOCUS_KEY = 'practice:calmFocus'

export const DEFAULT_AUTO_NEXT_SECONDS = 3
export const MAX_AUTO_NEXT_SECONDS = 30
export const AUTO_NEXT_PRESETS = [0, 1, 2, 3, 5, 8] as const

export const FLASHCARD_PRESETS = ['none', 'shards', 'gold', 'cosmos', 'rainbow', 'bursts'] as const
export type FlashcardPreset = (typeof FLASHCARD_PRESETS)[number]
export const DEFAULT_FLASHCARD_PRESET: FlashcardPreset = 'shards'

/** 从存储原串还原科目 id。任何不合法形态都回 null，让调用方退回"第一个科目"。 */
export function readStoredSubject(raw: string | null): number | null {
  if (raw === null || raw === '') return null
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

/** 将秒数裁剪为合法值：0 表示关闭自动下一题，正数裁剪为 1~30 整数，非有限数回退默认值。 */
export function clampAutoNextSeconds(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_AUTO_NEXT_SECONDS
  if (value <= 0) return 0
  return Math.min(MAX_AUTO_NEXT_SECONDS, Math.max(1, Math.round(value)))
}

/** 解析用户输入或存储串：拒绝空串/非数字/负数（返回 null），0 保留关闭态，正数裁剪至 1~30。 */
export function parseAutoNextInput(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const num = Number(trimmed)
  if (!Number.isFinite(num) || num < 0) return null
  if (num === 0) return 0
  return Math.min(MAX_AUTO_NEXT_SECONDS, Math.max(1, Math.round(num)))
}

/** 从 localStorage 原串还原自动切题秒数；脏值或负数统一回退默认 3 秒。 */
export function readStoredAutoNextSeconds(raw: string | null): number {
  if (raw === null) return DEFAULT_AUTO_NEXT_SECONDS
  const parsed = parseAutoNextInput(raw)
  return parsed === null ? DEFAULT_AUTO_NEXT_SECONDS : parsed
}

/** 从 localStorage 原串还原背题卡片质感（含纯净无条纹 'none'）；非法值回退默认。 */
export function readStoredFlashcardPreset(raw: string | null): FlashcardPreset {
  if (raw !== null && (FLASHCARD_PRESETS as readonly string[]).includes(raw)) {
    return raw as FlashcardPreset
  }
  return DEFAULT_FLASHCARD_PRESET
}

/** 从 localStorage 原串还原沉静式黑白极简刷题开关，缺省或异常值一律关闭。 */
export function readStoredCalmFocus(raw: string | null): boolean {
  return raw === '1' || raw === 'true'
}

function readKey(key: string): string | null {
  // Node（测试环境）里 localStorage 是未声明的标识符，取它本身就抛 ReferenceError ——
  // 必须发生在 try 块内才接得住，跟 auth store 保持同一形态
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeKey(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* 隐私模式或配额：内存态仍然正确，本次会话不受影响（照 auth store 的处理） */
  }
}

function removeKey(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    /* 忽略无 storage 环境 */
  }
}

/**
 * 存放刷题工作台跨页/跨会话持久化偏好：当前科目、自动切题秒数、背题卡片质感与沉静刷题开关。
 * 题目、答题卡、分页等业务瞬态一律留在页面与 composable 里。
 */
export const usePracticeStore = defineStore('practice', () => {
  const currentSubjectId = ref<number | null>(readStoredSubject(readKey(SUBJECT_KEY)))
  const autoNextSeconds = ref<number>(readStoredAutoNextSeconds(readKey(AUTO_NEXT_KEY)))
  const flashcardPreset = ref<FlashcardPreset>(readStoredFlashcardPreset(readKey(FLASHCARD_PRESET_KEY)))
  const calmFocus = ref<boolean>(readStoredCalmFocus(readKey(CALM_FOCUS_KEY)))

  function setSubject(id: number): void {
    currentSubjectId.value = id
    writeKey(SUBJECT_KEY, String(id))
  }

  function clearSubject(): void {
    currentSubjectId.value = null
    removeKey(SUBJECT_KEY)
  }

  function setAutoNextSeconds(seconds: number): void {
    const next = clampAutoNextSeconds(seconds)
    autoNextSeconds.value = next
    writeKey(AUTO_NEXT_KEY, String(next))
  }

  function setFlashcardPreset(preset: FlashcardPreset): void {
    const next = readStoredFlashcardPreset(preset)
    flashcardPreset.value = next
    writeKey(FLASHCARD_PRESET_KEY, next)
  }

  function setCalmFocus(enabled: boolean): void {
    const next = Boolean(enabled)
    calmFocus.value = next
    writeKey(CALM_FOCUS_KEY, next ? '1' : '0')
  }

  function toggleCalmFocus(): void {
    setCalmFocus(!calmFocus.value)
  }

  return {
    currentSubjectId,
    setSubject,
    clearSubject,
    autoNextSeconds,
    setAutoNextSeconds,
    flashcardPreset,
    setFlashcardPreset,
    calmFocus,
    setCalmFocus,
    toggleCalmFocus,
  }
})
