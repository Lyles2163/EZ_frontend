// src/stores/__tests__/practice.spec.ts
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  AUTO_NEXT_PRESETS,
  DEFAULT_AUTO_NEXT_SECONDS,
  DEFAULT_FLASHCARD_PRESET,
  FLASHCARD_PRESETS,
  MAX_AUTO_NEXT_SECONDS,
  clampAutoNextSeconds,
  parseAutoNextInput,
  readStoredAutoNextSeconds,
  readStoredCalmFocus,
  readStoredFlashcardPreset,
  readStoredSubject,
  usePracticeStore,
} from '../practice'

describe('readStoredSubject：localStorage 里的值不可信', () => {
  it('正常值', () => expect(readStoredSubject('2')).toBe(2))
  it('脏值一律 null', () => {
    expect(readStoredSubject(null)).toBeNull()
    expect(readStoredSubject('')).toBeNull()
    expect(readStoredSubject('abc')).toBeNull()
    // 0 会被原样带上 /practice/question/page，后端回 40400 —— 不如在这里就回落"第一科"
    expect(readStoredSubject('0')).toBeNull()
    expect(readStoredSubject('-3')).toBeNull()
    expect(readStoredSubject('1.5')).toBeNull()
    expect(readStoredSubject('NaN')).toBeNull()
    expect(readStoredSubject('Infinity')).toBeNull()
    expect(readStoredSubject('2 次')).toBeNull()
  })
})

describe('usePracticeStore', () => {
  beforeEach(() => { setActivePinia(createPinia()) })

  it('node 环境没有 localStorage：初始化与写入都不许崩', () => {
    const store = usePracticeStore()
    expect(store.currentSubjectId).toBeNull()
    expect(() => store.setSubject(1)).not.toThrow()
    expect(store.currentSubjectId).toBe(1)
  })

  it('多处取到的是同一个 store 实例（Layout 与 Drill 共用一个当前科目）', () => {
    const a = usePracticeStore()
    a.setSubject(2)
    expect(usePracticeStore().currentSubjectId).toBe(2)
  })

  it('换科目是覆盖而不是并存', () => {
    const store = usePracticeStore()
    store.setSubject(1)
    store.setSubject(2)
    expect(store.currentSubjectId).toBe(2)
  })

  it('autoNextSeconds 默认 3s，可设置关闭(0)与自定义正整数且在 node 环境不崩', () => {
    const store = usePracticeStore()
    expect(store.autoNextSeconds).toBe(DEFAULT_AUTO_NEXT_SECONDS)
    expect(AUTO_NEXT_PRESETS).toEqual([0, 1, 2, 3, 5, 8])

    expect(() => store.setAutoNextSeconds(5)).not.toThrow()
    expect(store.autoNextSeconds).toBe(5)

    store.setAutoNextSeconds(0)
    expect(store.autoNextSeconds).toBe(0)

    store.setAutoNextSeconds(99)
    expect(store.autoNextSeconds).toBe(MAX_AUTO_NEXT_SECONDS)
  })

  it('flashcardPreset 默认 shards，可切换为无条纹 none 且在 node 环境不崩', () => {
    const store = usePracticeStore()
    expect(store.flashcardPreset).toBe(DEFAULT_FLASHCARD_PRESET)
    expect(FLASHCARD_PRESETS[0]).toBe('none')

    expect(() => store.setFlashcardPreset('none')).not.toThrow()
    expect(store.flashcardPreset).toBe('none')

    store.setFlashcardPreset('gold')
    expect(store.flashcardPreset).toBe('gold')
  })

  it('calmFocus 默认关闭，支持 setCalmFocus 与 toggleCalmFocus 且在 node 环境不崩', () => {
    const store = usePracticeStore()
    expect(store.calmFocus).toBe(false)

    expect(() => store.toggleCalmFocus()).not.toThrow()
    expect(store.calmFocus).toBe(true)

    store.setCalmFocus(false)
    expect(store.calmFocus).toBe(false)
  })
})

describe('自动下一题秒数解析与裁剪', () => {
  it('clampAutoNextSeconds 裁剪边界并兜底非有限值', () => {
    expect(clampAutoNextSeconds(0)).toBe(0)
    expect(clampAutoNextSeconds(-5)).toBe(0)
    expect(clampAutoNextSeconds(0.4)).toBe(1)
    expect(clampAutoNextSeconds(3.6)).toBe(4)
    expect(clampAutoNextSeconds(30)).toBe(30)
    expect(clampAutoNextSeconds(88)).toBe(30)
    expect(clampAutoNextSeconds(Number.NaN)).toBe(DEFAULT_AUTO_NEXT_SECONDS)
    expect(clampAutoNextSeconds(Number.POSITIVE_INFINITY)).toBe(DEFAULT_AUTO_NEXT_SECONDS)
  })

  it('parseAutoNextInput 拒绝空串/非法串/负数，接受 0 与正数裁剪', () => {
    expect(parseAutoNextInput('')).toBeNull()
    expect(parseAutoNextInput('   ')).toBeNull()
    expect(parseAutoNextInput('abc')).toBeNull()
    expect(parseAutoNextInput('-2')).toBeNull()
    expect(parseAutoNextInput('0')).toBe(0)
    expect(parseAutoNextInput(' 3 ')).toBe(3)
    expect(parseAutoNextInput('2.6')).toBe(3)
    expect(parseAutoNextInput('0.2')).toBe(1)
    expect(parseAutoNextInput('60')).toBe(30)
  })

  it('readStoredAutoNextSeconds：合法值保留，脏值与负数回退默认 3s', () => {
    expect(readStoredAutoNextSeconds('0')).toBe(0)
    expect(readStoredAutoNextSeconds('5')).toBe(5)
    expect(readStoredAutoNextSeconds('40')).toBe(30)
    expect(readStoredAutoNextSeconds(null)).toBe(DEFAULT_AUTO_NEXT_SECONDS)
    expect(readStoredAutoNextSeconds('')).toBe(DEFAULT_AUTO_NEXT_SECONDS)
    expect(readStoredAutoNextSeconds('abc')).toBe(DEFAULT_AUTO_NEXT_SECONDS)
    expect(readStoredAutoNextSeconds('-3')).toBe(DEFAULT_AUTO_NEXT_SECONDS)
  })
})

describe('背题卡片质感与沉静模式持久化解析', () => {
  it('readStoredFlashcardPreset 接受全部合法质感（含无条纹 none），脏值回退默认', () => {
    for (const preset of FLASHCARD_PRESETS) {
      expect(readStoredFlashcardPreset(preset)).toBe(preset)
    }
    expect(readStoredFlashcardPreset(null)).toBe(DEFAULT_FLASHCARD_PRESET)
    expect(readStoredFlashcardPreset('')).toBe(DEFAULT_FLASHCARD_PRESET)
    expect(readStoredFlashcardPreset('striped')).toBe(DEFAULT_FLASHCARD_PRESET)
  })

  it('readStoredCalmFocus 仅接受 1 / true 为开启，其余一律关闭', () => {
    expect(readStoredCalmFocus('1')).toBe(true)
    expect(readStoredCalmFocus('true')).toBe(true)
    expect(readStoredCalmFocus('0')).toBe(false)
    expect(readStoredCalmFocus('false')).toBe(false)
    expect(readStoredCalmFocus(null)).toBe(false)
    expect(readStoredCalmFocus('yes')).toBe(false)
  })
})
