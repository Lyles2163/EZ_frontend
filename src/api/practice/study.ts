// src/api/practice/study.ts
import type { QuestionOption, StudyQuestion } from './types'

export interface FormattedStudyAnswer {
  headline: string
  details: string[]
  correctKeys: string[]
}

/**
 * 将背题/解析态的 answerJson 转成易读展示文案，并与选择题选项内容自动关联。
 */
export function formatStudyAnswer(
  question: Pick<StudyQuestion, 'type' | 'answerJson' | 'options'>,
): FormattedStudyAnswer {
  const optionMap = new Map<string, string>(
    (question.options ?? []).map((o: QuestionOption) => [o.optionKey.toUpperCase(), o.content]),
  )
  const raw = (question.answerJson ?? '').trim()
  if (!raw) {
    return { headline: '暂无标准答案', details: [], correctKeys: [] }
  }

  let parsed: unknown = raw
  try {
    parsed = JSON.parse(raw)
  } catch {
    parsed = raw
  }

  if (question.type === 1) {
    const key = String(parsed).trim().toUpperCase()
    const content = optionMap.get(key)
    return {
      headline: key,
      details: content ? [`${key}. ${content}`] : [],
      correctKeys: key ? [key] : [],
    }
  }

  if (question.type === 2) {
    const keys = Array.isArray(parsed)
      ? parsed.map(v => String(v).trim().toUpperCase()).filter(Boolean)
      : [String(parsed).trim().toUpperCase()].filter(Boolean)
    return {
      headline: keys.join('、') || raw,
      details: keys.map(k => (optionMap.has(k) ? `${k}. ${optionMap.get(k)}` : k)),
      correctKeys: keys,
    }
  }

  if (question.type === 3) {
    const isTrue = parsed === true || String(parsed).toLowerCase() === 'true'
    return {
      headline: isTrue ? '正确 ✓' : '错误 ✕',
      details: [],
      correctKeys: [],
    }
  }

  if (question.type === 4) {
    const slots = Array.isArray(parsed) ? parsed : [parsed]
    const formatted = slots.map((slot, idx) => {
      const text = Array.isArray(slot) ? slot.map(String).join(' / ') : String(slot)
      return { index: idx + 1, text }
    })
    return {
      headline: formatted.map(s => s.text).join('  |  '),
      details: formatted.map(s => `第 ${s.index} 空：${s.text}`),
      correctKeys: [],
    }
  }

  const essay = typeof parsed === 'string' ? parsed : raw
  return {
    headline: '参考答案',
    details: essay ? [essay] : [],
    correctKeys: [],
  }
}

export function difficultyText(difficulty: number | null): string {
  if (difficulty === 1) return '简单'
  if (difficulty === 3) return '困难'
  if (difficulty === 2) return '中等'
  return ''
}

export function shuffleCards<T>(items: readonly T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = copy[i]!
    copy[i] = copy[j]!
    copy[j] = tmp
  }
  return copy
}
