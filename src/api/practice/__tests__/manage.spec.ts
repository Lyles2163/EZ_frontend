// src/api/practice/__tests__/manage.spec.ts
import { describe, expect, it } from 'vitest'
import {
  formatAnswerSummary,
  parseImportBatch,
  parseImportResult,
  parseMyPaper,
  parseMyQuestion,
  parseMySubject,
  validateImportFile,
} from '../manage'

describe('practice manage api helpers', () => {
  it('validates allowed extensions and size', () => {
    const okMd = new File(['# q'], 'bank.md', { type: 'text/markdown' })
    const okDocx = new File(['PK..'], 'paper.docx')
    const okDoc = new File(['ole2'], 'old.doc')
    const empty = new File([], 'empty.txt')
    const badExt = new File(['pdf'], 'a.pdf')

    expect(validateImportFile(okMd)).toBeNull()
    expect(validateImportFile(okDocx)).toBeNull()
    expect(validateImportFile(okDoc)).toBeNull()
    expect(validateImportFile(empty)).toContain('空')
    expect(validateImportFile(badExt)).toContain('.pdf')
  })

  it('parses runtime contracts strictly', () => {
    const subject = parseMySubject({
      id: 9, name: 'Java题库', subjectKey: 'u20_abc', icon: '', description: '自建',
      status: 1, questionCount: 5, paperCount: 1, createdAt: 1700000000000, updatedAt: null,
    })
    expect(subject.name).toBe('Java题库')
    expect(subject.paperCount).toBe(1)

    const imported = parseImportResult({
      batchId: 11, subjectId: 9, subjectName: 'Java题库', fileName: 'demo.docx', fileType: 'docx',
      totalParsed: 6, importedCount: 5, skippedCount: 1, status: 'PARTIAL',
      warnings: ['第 6 题缺少答案'], paperId: 3, paperTitle: '模拟卷',
    })
    expect(imported.warnings).toHaveLength(1)
    expect(imported.paperId).toBe(3)

    const batch = parseImportBatch({
      id: 11, subjectId: 9, subjectName: 'Java题库', paperId: 3, paperTitle: '模拟卷',
      fileName: 'demo.docx', fileType: 'docx', fileSize: 2048,
      totalParsed: 6, importedCount: 5, skippedCount: 1, warnings: [], status: 'SUCCESS',
      createdAt: 1700000000000,
    })
    expect(batch.fileSize).toBe(2048)

    const question = parseMyQuestion({
      questionId: 101, subjectId: 9, subjectName: 'Java题库', type: 2, typeName: '多选题',
      title: '测试多选', options: [{ optionKey: 'A', content: '一', correct: true }],
      answerJson: '["A","C"]', analysis: '解析', difficulty: 2, tags: ['Java'], status: 1,
      sortOrder: 1, createdAt: null, updatedAt: null,
    })
    expect(question.options[0]?.correct).toBe(true)

    const paper = parseMyPaper({
      paperId: 3, subjectId: 9, subjectName: 'Java题库', title: '模拟卷',
      examYear: 2026, examMonth: 11, setNo: 1, badges: ['2026年', '60分钟'],
      durationMinutes: 60, totalScore: 50, questionCount: 5, description: '',
      status: 1, createdAt: null, updatedAt: null,
    })
    expect(paper.totalScore).toBe(50)
  })

  it('formats answers for display across all 5 question types', () => {
    expect(formatAnswerSummary(1, '"C"')).toBe('C')
    expect(formatAnswerSummary(2, '["A","C"]')).toBe('A、C')
    expect(formatAnswerSummary(3, 'true')).toBe('正确')
    expect(formatAnswerSummary(4, '[["JVM","Java虚拟机"],"GC"]')).toBe('JVM / Java虚拟机  |  GC')
    expect(formatAnswerSummary(5, '"三次握手"')).toBe('三次握手')
  })
})
