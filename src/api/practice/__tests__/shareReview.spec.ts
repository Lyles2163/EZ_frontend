// src/api/practice/__tests__/shareReview.spec.ts
import { describe, expect, it } from 'vitest'
import { HttpError } from '../../request'
import {
  normalizeShareStatus,
  parseShareRequestDetail,
  parseShareReviewSummary,
  parseShareStatusResult,
  shareActionButtonLabel,
  shareActionLabel,
  shareStatusLabel,
  subjectBadgeMeta,
  subjectScopeMatches,
} from '../shareReview'

describe('shareReview helpers and parsers', () => {
  it('normalizes share status and maps Chinese labels', () => {
    expect(normalizeShareStatus('approved')).toBe('APPROVED')
    expect(normalizeShareStatus('unknown')).toBe('PRIVATE')
    expect(shareStatusLabel('PENDING')).toBe('共享审核中')
    expect(shareActionLabel('AUTO_RESET_ON_EDIT')).toBe('编辑后自动退回私有')
  })

  it('parses ShareStatusResult and ShareReviewSummary', () => {
    const status = parseShareStatusResult({
      resourceType: 'OJ_PROBLEM',
      resourceId: 42,
      ownerId: 9,
      shareStatus: 'PENDING',
      submitNote: '已自测通过',
      reviewerId: null,
      reviewNote: null,
      submittedAt: 1700000000000,
      reviewedAt: null,
    })
    expect(status.resourceType).toBe('OJ_PROBLEM')
    expect(status.shareStatus).toBe('PENDING')

    const summary = parseShareReviewSummary({
      pendingTotal: 5,
      pendingSubjects: 2,
      pendingOjProblems: 3,
      approvedTotal: 8,
      rejectedTotal: 1,
    })
    expect(summary.pendingTotal).toBe(5)
    expect(summary.pendingOjProblems).toBe(3)
  })

  it('parses ShareRequestDetail for OJ_PROBLEM with hidden testcases and logs', () => {
    const detail = parseShareRequestDetail({
      summary: {
        shareId: 1,
        resourceType: 'OJ_PROBLEM',
        resourceId: 42,
        title: '最大子数组和',
        description: '求连续子数组最大和',
        resourceStatus: 1,
        ownerId: 9,
        ownerName: '张三',
        ownerAvatarUrl: null,
        shareStatus: 'PENDING',
        submitNote: '请审核',
        reviewerId: null,
        reviewerName: null,
        reviewNote: null,
        submittedAt: 1700000000000,
        reviewedAt: null,
        itemCount: 4,
        difficulty: 2,
        sampleCount: 2,
      },
      ojPreview: {
        id: 42,
        subjectId: 0,
        title: '最大子数组和',
        description: '完整题面',
        templateCode: null,
        difficulty: 2,
        timeLimitMs: 2000,
        memoryLimitMb: 256,
        status: 1,
        testcases: [
          { id: 1, seq: 1, inputData: '3\n1 2 3\n', expectedOutput: '6\n', sample: true },
          { id: 2, seq: 2, inputData: '1\n-5\n', expectedOutput: '-5\n', sample: false },
        ],
      },
      subjectPreview: null,
      logs: [
        {
          id: 10,
          resourceType: 'OJ_PROBLEM',
          resourceId: 42,
          operatorId: 9,
          operatorName: '张三',
          action: 'SUBMIT',
          fromStatus: 'PRIVATE',
          toStatus: 'PENDING',
          note: '请审核',
          createdAt: 1700000000000,
        },
      ],
    })
    expect(detail.ojPreview?.testcases).toHaveLength(2)
    expect(detail.ojPreview?.testcases[1]?.sample).toBe(false)
    expect(detail.logs).toHaveLength(1)
  })

  it('rejects unknown resourceType with HttpError', () => {
    expect(() =>
      parseShareStatusResult({
        resourceType: 'UNKNOWN',
        resourceId: 1,
        ownerId: 1,
        shareStatus: 'PENDING',
      }),
    ).toThrowError(HttpError)
  })

  it('builds clear upload-to-public button labels across all four share statuses', () => {
    expect(shareActionButtonLabel(undefined)).toBe('上传至公共题库')
    expect(shareActionButtonLabel('PRIVATE')).toBe('上传至公共题库')
    expect(shareActionButtonLabel('PRIVATE', '公共 OJ')).toBe('上传至公共 OJ')
    expect(shareActionButtonLabel('PENDING')).toBe('审核中 · 查看')
    expect(shareActionButtonLabel('APPROVED')).toBe('已共享 · 管理')
    expect(shareActionButtonLabel('REJECTED')).toBe('驳回 · 重新上传')
  })

  it('matches subject scope filters including own approved shared subjects in public tab', () => {
    const builtin = { personal: false, shared: false }
    const othersShared = { personal: false, shared: true }
    const myPrivate = { personal: true, shared: false }
    const myApproved = { personal: true, shared: true }

    expect(subjectScopeMatches(builtin, 'public')).toBe(true)
    expect(subjectScopeMatches(othersShared, 'public')).toBe(true)
    expect(subjectScopeMatches(myPrivate, 'public')).toBe(false)
    expect(subjectScopeMatches(myApproved, 'public')).toBe(true)

    expect(subjectScopeMatches(builtin, 'personal')).toBe(false)
    expect(subjectScopeMatches(myPrivate, 'personal')).toBe(true)
    expect(subjectScopeMatches(myApproved, 'personal')).toBe(true)
    expect(subjectScopeMatches(myPrivate, 'all')).toBe(true)
  })

  it('produces accurate subject card badges for personal and public states', () => {
    expect(subjectBadgeMeta({ personal: false, shared: false })).toEqual({ label: '公共题库', tone: 'public' })
    expect(subjectBadgeMeta({ personal: false, shared: true, authorName: '李明' })).toEqual({
      label: '共享 · 李明',
      tone: 'shared',
    })
    expect(subjectBadgeMeta({ personal: true, shared: false, shareStatus: 'PRIVATE' })).toEqual({
      label: '个人题库',
      tone: 'personal',
    })
    expect(subjectBadgeMeta({ personal: true, shared: false, shareStatus: 'PENDING' })).toEqual({
      label: '个人 · 审核中',
      tone: 'pending',
    })
    expect(subjectBadgeMeta({ personal: true, shared: true, shareStatus: 'APPROVED' })).toEqual({
      label: '个人 · 已上传公共库',
      tone: 'shared',
    })
    expect(subjectBadgeMeta({ personal: true, shared: false, shareStatus: 'REJECTED' })).toEqual({
      label: '个人 · 审核未通过',
      tone: 'rejected',
    })
  })
})
