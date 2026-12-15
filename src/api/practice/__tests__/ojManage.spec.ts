// src/api/practice/__tests__/ojManage.spec.ts
import { describe, expect, it } from 'vitest'
import { HttpError } from '../../request'
import {
  parseMyOjProblemDetail,
  parseMyOjProblemItem,
  parseOjImportResult,
  validateOjImportFile,
} from '../ojManage'

describe('validateOjImportFile', () => {
  it('accepts .json and .md within 5MB', () => {
    expect(validateOjImportFile({ name: 'algo.json', size: 1024 })).toBeNull()
    expect(validateOjImportFile({ name: 'algo.md', size: 2048 })).toBeNull()
    expect(validateOjImportFile({ name: 'algo.markdown', size: 512 })).toBeNull()
  })

  it('rejects empty, oversized, and unsupported files', () => {
    expect(validateOjImportFile({ name: 'empty.json', size: 0 })).toMatch(/为空/)
    expect(validateOjImportFile({ name: 'big.json', size: 6 * 1024 * 1024 })).toMatch(/5MB/)
    expect(validateOjImportFile({ name: 'doc.pdf', size: 1024 })).toMatch(/\.json \/ \.md/)
  })
})

describe('ojManage response parsers', () => {
  it('parses MyOjProblemItem with share metadata', () => {
    const item = parseMyOjProblemItem({
      id: 12,
      subjectId: 0,
      title: '两数之和',
      descriptionBrief: '求两个数之和',
      difficulty: 1,
      timeLimitMs: 2000,
      memoryLimitMb: 256,
      status: 1,
      testcaseCount: 5,
      sampleCount: 2,
      submitCount: 10,
      acceptedCount: 6,
      shareStatus: 'PENDING',
      submitNote: '经典题',
      reviewNote: null,
    })
    expect(item.id).toBe(12)
    expect(item.shareStatus).toBe('PENDING')
    expect(item.testcaseCount).toBe(5)
    expect(item.sampleCount).toBe(2)
  })

  it('parses MyOjProblemDetail including hidden testcases and shareReset', () => {
    const detail = parseMyOjProblemDetail({
      id: 12,
      title: '两数之和',
      description: '完整题面',
      templateCode: null,
      difficulty: 1,
      timeLimitMs: 2000,
      memoryLimitMb: 256,
      status: 1,
      shareStatus: 'PRIVATE',
      shareReset: true,
      testcases: [
        { id: 1, seq: 1, inputData: '1 2\n', expectedOutput: '3\n', sample: true },
        { id: 2, seq: 2, inputData: '-1 1\n', expectedOutput: '0\n', sample: false },
      ],
    })
    expect(detail.shareReset).toBe(true)
    expect(detail.testcases).toHaveLength(2)
    expect(detail.testcases[0]?.sample).toBe(true)
    expect(detail.testcases[1]?.sample).toBe(false)
  })

  it('parses OjImportResult and rejects invalid payload', () => {
    const res = parseOjImportResult({
      fileName: 'pack.md',
      fileType: 'md',
      totalParsed: 3,
      importedCount: 2,
      skippedCount: 1,
      problemIds: [11, 12],
      warnings: ['第 3 题缺少用例'],
    })
    expect(res.importedCount).toBe(2)
    expect(res.problemIds).toEqual([11, 12])
    expect(() => parseOjImportResult({})).toThrowError(HttpError)
  })
})
