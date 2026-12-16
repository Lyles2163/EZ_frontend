import { describe, expect, it } from 'vitest'
import type { StudyQuestion } from '../../../api/practice/types'
import { buildStudyHoloCardSvg, escapeSvgText, wrapDisplayLines } from '../studyHoloCardSvg'

const SAMPLE_CARD: StudyQuestion = {
  index: 1,
  questionId: 101,
  subjectId: 18,
  type: 1,
  typeName: '单选题',
  title: '数据不一致的根本原因是？',
  options: [
    { optionKey: 'A', content: '数据冗余' },
    { optionKey: 'B', content: '数据缺乏完整性约束' },
    { optionKey: 'C', content: '并发操作' },
    { optionKey: 'D', content: '数据存储不当' },
  ],
  answerJson: '"A"',
  analysis: '同一数据多处重复存放会导致更新不同步，从而引发数据不一致。',
  difficulty: 1,
  tags: ['数据库', '基础概念'],
  answerStatus: 0,
  favorited: true,
}

describe('studyHoloCardSvg', () => {
  it('generates valid front and back SVG Data-URIs for both dark and light themes', () => {
    for (const theme of ['dark', 'light'] as const) {
      const res = buildStudyHoloCardSvg(SAMPLE_CARD, theme, {
        hideOptions: false,
        mastered: false,
        cardPosition: 1,
        totalCards: 52,
      })
      expect(res.frontUri.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true)
      expect(res.backUri.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true)

      const frontSvg = decodeURIComponent(res.frontUri.replace('data:image/svg+xml;charset=utf-8,', ''))
      const backSvg = decodeURIComponent(res.backUri.replace('data:image/svg+xml;charset=utf-8,', ''))

      expect(frontSvg).toContain('<svg ')
      expect(frontSvg).toContain('数据不一致的根本原因是？')
      expect(frontSvg).toContain('数据冗余')
      expect(frontSvg).toContain('1 / 52')

      expect(backSvg).toContain('<svg ')
      expect(backSvg).toContain('STANDARD ANSWER')
      expect(backSvg).toContain('A. 数据冗余')
      expect(backSvg).toContain('引发数据不一致')
    }
  })

  it('replaces option boxes with active-recall prompt when hideOptions is true', () => {
    const res = buildStudyHoloCardSvg(SAMPLE_CARD, 'light', {
      hideOptions: true,
      mastered: true,
      cardPosition: 3,
      totalCards: 10,
    })
    const frontSvg = decodeURIComponent(res.frontUri.replace('data:image/svg+xml;charset=utf-8,', ''))
    expect(frontSvg).toContain('主动回忆模式')
    expect(frontSvg).toContain('已记牢')
    expect(frontSvg).not.toContain('数据存储不当')
  })

  it('escapes XML special characters and flags truncation on ultra-long text', () => {
    expect(escapeSvgText('a < b & c > "d"')).toBe('a &lt; b &amp; c &gt; &quot;d&quot;')
    const wrapped = wrapDisplayLines('数据库事务的原子性一致性隔离性持久性'.repeat(10), 20, 2)
    expect(wrapped.lines.length).toBe(2)
    expect(wrapped.truncated).toBe(true)
    expect(wrapped.lines[1]?.endsWith('…')).toBe(true)
  })

  it('omits decorative dots, aura gradients, and dashed inner frame when plain is true', () => {
    const res = buildStudyHoloCardSvg(SAMPLE_CARD, 'light', {
      hideOptions: false,
      mastered: false,
      cardPosition: 2,
      totalCards: 10,
      plain: true,
    })
    const frontSvg = decodeURIComponent(res.frontUri.replace('data:image/svg+xml;charset=utf-8,', ''))
    const backSvg = decodeURIComponent(res.backUri.replace('data:image/svg+xml;charset=utf-8,', ''))

    expect(frontSvg).toContain('数据不一致的根本原因是？')
    expect(frontSvg).toContain('数据冗余')
    expect(frontSvg).not.toContain('dots-front')
    expect(frontSvg).not.toContain('aura-front')
    expect(frontSvg).not.toContain('stroke-dasharray="8 8"')
    expect(frontSvg).not.toContain('HOLO STUDY CARD')

    expect(backSvg).toContain('STANDARD ANSWER')
    expect(backSvg).not.toContain('dots-back')
    expect(backSvg).not.toContain('aura-back')
  })

  it('uses pure monochrome ink-and-paper palette when monochrome is true', () => {
    for (const theme of ['dark', 'light'] as const) {
      const res = buildStudyHoloCardSvg(SAMPLE_CARD, theme, {
        hideOptions: false,
        mastered: true,
        cardPosition: 1,
        totalCards: 8,
        monochrome: true,
      })
      const frontSvg = decodeURIComponent(res.frontUri.replace('data:image/svg+xml;charset=utf-8,', ''))
      const backSvg = decodeURIComponent(res.backUri.replace('data:image/svg+xml;charset=utf-8,', ''))

      expect(frontSvg).not.toContain('#34d399')
      expect(frontSvg).not.toContain('#059669')
      expect(frontSvg).not.toContain('#38bdf8')
      expect(frontSvg).not.toContain('#4ade80')
      expect(frontSvg).not.toContain('dots-front')

      expect(backSvg).not.toContain('#34d399')
      expect(backSvg).not.toContain('#059669')
      expect(backSvg).toContain('STANDARD ANSWER')
    }
  })
})
