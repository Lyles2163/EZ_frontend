import { describe, expect, it } from 'vitest'
import { TYPE_BLANK, TYPE_ESSAY, TYPE_JUDGE, TYPE_MULTI, TYPE_SINGLE } from '../../../api/practice/answer'
import {
  parseJudgeCorrectValue,
  resolveJudgeOptionVerdict,
  resolveSingleOptionVerdict,
  shouldAutoSubmitOnSelect,
} from '../singleInstantJudge'

describe('singleInstantJudge', () => {
  it('enables instant auto-submit for both single-choice and true/false judge questions', () => {
    expect(shouldAutoSubmitOnSelect(TYPE_SINGLE)).toBe(true)
    expect(shouldAutoSubmitOnSelect(TYPE_JUDGE)).toBe(true)
    expect(shouldAutoSubmitOnSelect(TYPE_MULTI)).toBe(false)
    expect(shouldAutoSubmitOnSelect(TYPE_BLANK)).toBe(false)
    expect(shouldAutoSubmitOnSelect(TYPE_ESSAY)).toBe(false)
    expect(shouldAutoSubmitOnSelect(null)).toBe(false)
    expect(shouldAutoSubmitOnSelect(undefined)).toBe(false)
  })

  it('parses judge correctAnswerJson robustly', () => {
    expect(parseJudgeCorrectValue('true')).toBe(true)
    expect(parseJudgeCorrectValue('false')).toBe(false)
    expect(parseJudgeCorrectValue('"true"')).toBe(true)
    expect(parseJudgeCorrectValue('"FALSE"')).toBe(false)
    expect(parseJudgeCorrectValue('"B"')).toBeNull()
    expect(parseJudgeCorrectValue('')).toBeNull()
    expect(parseJudgeCorrectValue(null)).toBeNull()
    expect(parseJudgeCorrectValue(undefined)).toBeNull()
  })

  it('marks correct and wrong options accurately on single-choice verdict', () => {
    const wrongVerdict = { isCorrect: false, correctKeys: ['B'] }
    expect(resolveSingleOptionVerdict(TYPE_SINGLE, 'A', 'A', wrongVerdict)).toBe('wrong')
    expect(resolveSingleOptionVerdict(TYPE_SINGLE, 'B', 'A', wrongVerdict)).toBe('correct')
    expect(resolveSingleOptionVerdict(TYPE_SINGLE, 'C', 'A', wrongVerdict)).toBeNull()

    const rightVerdict = { isCorrect: true, correctKeys: ['B'] }
    expect(resolveSingleOptionVerdict(TYPE_SINGLE, 'B', 'B', rightVerdict)).toBe('correct')
    expect(resolveSingleOptionVerdict(TYPE_SINGLE, 'A', 'B', rightVerdict)).toBeNull()
  })

  it('marks correct and wrong options accurately on judge verdict (including false as correct)', () => {
    // 正确答案为 false，用户选对 false → 错误卡高亮为 correct
    const rightFalseVerdict = { isCorrect: true, correctKeys: [], correctJudge: false }
    expect(resolveJudgeOptionVerdict(TYPE_JUDGE, false, false, rightFalseVerdict)).toBe('correct')
    expect(resolveJudgeOptionVerdict(TYPE_JUDGE, true, false, rightFalseVerdict)).toBeNull()

    // 正确答案为 true，用户选错 false → 正确卡为 correct，错误卡为 wrong
    const wrongPickedFalse = { isCorrect: false, correctKeys: [], correctJudge: true }
    expect(resolveJudgeOptionVerdict(TYPE_JUDGE, true, false, wrongPickedFalse)).toBe('correct')
    expect(resolveJudgeOptionVerdict(TYPE_JUDGE, false, false, wrongPickedFalse)).toBe('wrong')

    // 正确答案为 false，用户选错 true → 错误卡为 correct，正确卡为 wrong
    const wrongPickedTrue = { isCorrect: false, correctKeys: [], correctJudge: false }
    expect(resolveJudgeOptionVerdict(TYPE_JUDGE, false, true, wrongPickedTrue)).toBe('correct')
    expect(resolveJudgeOptionVerdict(TYPE_JUDGE, true, true, wrongPickedTrue)).toBe('wrong')

    // 兜底：无 correctJudge 字段时仍按选中项和 isCorrect 标注
    expect(resolveJudgeOptionVerdict(TYPE_JUDGE, true, true, { isCorrect: true, correctKeys: [] })).toBe('correct')
    expect(resolveJudgeOptionVerdict(TYPE_JUDGE, true, true, { isCorrect: false, correctKeys: [] })).toBe('wrong')
    expect(resolveJudgeOptionVerdict(TYPE_JUDGE, false, true, { isCorrect: false, correctKeys: [] })).toBeNull()
  })

  it('returns null for mismatched question types or unanswered state', () => {
    expect(resolveSingleOptionVerdict(TYPE_SINGLE, 'A', 'A', null)).toBeNull()
    expect(resolveSingleOptionVerdict(TYPE_MULTI, 'A', 'A', { isCorrect: false, correctKeys: ['B'] })).toBeNull()
    expect(resolveJudgeOptionVerdict(TYPE_JUDGE, true, true, null)).toBeNull()
    expect(resolveJudgeOptionVerdict(TYPE_SINGLE, true, true, { isCorrect: true, correctKeys: [], correctJudge: true })).toBeNull()
  })
})
