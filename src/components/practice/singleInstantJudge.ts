import { TYPE_JUDGE, TYPE_SINGLE } from '../../api/practice/answer'

export interface QuestionVerdictState {
  isCorrect: boolean | null
  correctKeys: string[]
  correctJudge?: boolean | null
}

/**
 * 单选题与判断题点击选项后立即判题，多选、填空、简答仍需主动点击「提交答案」。
 */
export function shouldAutoSubmitOnSelect(questionType: number | null | undefined): boolean {
  return questionType === TYPE_SINGLE || questionType === TYPE_JUDGE
}

/**
 * 解析判断题标准答案（兼容 boolean JSON 与字符串形态）。
 */
export function parseJudgeCorrectValue(answerJson: string | null | undefined): boolean | null {
  const raw = (answerJson ?? '').trim()
  if (!raw) return null
  let parsed: unknown = raw
  try {
    parsed = JSON.parse(raw)
  } catch {
    parsed = raw
  }
  if (parsed === true) return true
  if (parsed === false) return false
  if (typeof parsed === 'string') {
    const lower = parsed.trim().toLowerCase()
    if (lower === 'true') return true
    if (lower === 'false') return false
  }
  return null
}

/**
 * 判题后在单选题选项卡片上直接给出对/错状态高亮。
 */
export function resolveSingleOptionVerdict(
  questionType: number,
  optionKey: string,
  selectedKey: string,
  verdict: QuestionVerdictState | null | undefined,
): 'correct' | 'wrong' | null {
  if (questionType !== TYPE_SINGLE || !verdict) return null
  const upper = optionKey.toUpperCase()
  if (verdict.correctKeys.map(k => k.toUpperCase()).includes(upper)) return 'correct'
  if (selectedKey.toUpperCase() === upper && verdict.isCorrect === false) return 'wrong'
  return null
}

/**
 * 判题后在判断题「正确 / 错误」卡片上直接给出对/错状态高亮。
 */
export function resolveJudgeOptionVerdict(
  questionType: number,
  optionValue: boolean,
  selectedValue: boolean | null,
  verdict: QuestionVerdictState | null | undefined,
): 'correct' | 'wrong' | null {
  if (questionType !== TYPE_JUDGE || !verdict) return null
  if (typeof verdict.correctJudge === 'boolean') {
    if (optionValue === verdict.correctJudge) return 'correct'
    if (selectedValue === optionValue && verdict.isCorrect === false) return 'wrong'
    return null
  }
  if (selectedValue === optionValue && verdict.isCorrect === true) return 'correct'
  if (selectedValue === optionValue && verdict.isCorrect === false) return 'wrong'
  return null
}
