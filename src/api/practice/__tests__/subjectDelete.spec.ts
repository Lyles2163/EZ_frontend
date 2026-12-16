import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  batchDeleteSubjects,
  deleteSubject,
  fetchManageableSubjects,
  formatBatchDeleteSummaryMessage,
  formatDeleteSummaryMessage,
  parseBatchDeleteSubjectsResult,
  parseManageableSubjectList,
  parseSubjectDeleteResult,
  requiresTypedDeleteConfirmation,
} from '../subject'
import { HttpError } from '../../request'

function stubFetch(payload: unknown): ReturnType<typeof vi.fn> {
  const fn = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ code: 1, msg: 'ok', data: payload }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
  )
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('subject deletion API & parsers', () => {
  it('fetchManageableSubjects 请求 GET /practice/subject/manage-list 并解析清单', async () => {
    const fetchMock = stubFetch([
      {
        id: 11,
        name: '操作系统冲刺',
        subjectKey: 'u20_os',
        icon: '',
        description: '个人整理',
        ownerId: 20,
        ownerName: 'alice',
        scope: 'PERSONAL',
        personal: true,
        shared: false,
        canDelete: true,
        shareStatus: 'PRIVATE',
        status: 1,
        questionCount: 25,
        enabledQuestionCount: 20,
        paperCount: 2,
        createdAt: 1700000000000,
        updatedAt: 1700000100000,
      },
    ])

    const list = await fetchManageableSubjects()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('/gw/practice/subject/manage-list')
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({
      id: 11,
      name: '操作系统冲刺',
      scope: 'PERSONAL',
      questionCount: 25,
      paperCount: 2,
      canDelete: true,
    })
  })

  it('deleteSubject 请求 DELETE /practice/subject/{id}?cascade=true 并解析清理结果', async () => {
    const fetchMock = stubFetch({
      subjectId: 11,
      subjectName: '操作系统冲刺',
      deletedQuestions: 25,
      deletedPapers: 2,
      deletedBatches: 1,
      deletedAnswerRecords: 40,
      deletedWrongs: 5,
      deletedFavorites: 3,
      deletedAttempts: 1,
    })

    const res = await deleteSubject(11, true)

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('/gw/practice/subject/11?cascade=true')
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('DELETE')
    expect(res.deletedQuestions).toBe(25)
    expect(formatDeleteSummaryMessage(res)).toContain('操作系统冲刺')
    expect(formatDeleteSummaryMessage(res)).toContain('25 道题目')
    expect(formatDeleteSummaryMessage(res)).toContain('2 份套卷')
  })

  it('batchDeleteSubjects 请求 POST /practice/subject/batch-delete 并携带 subjectIds 与 cascade', async () => {
    const fetchMock = stubFetch({
      deletedCount: 2,
      deletedSubjectIds: [11, 12],
      deletedQuestions: 30,
      deletedPapers: 3,
    })

    const res = await batchDeleteSubjects([11, 12], true)

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('/gw/practice/subject/batch-delete')
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('POST')
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      subjectIds: [11, 12],
      cascade: true,
    })
    expect(res.deletedCount).toBe(2)
    expect(formatBatchDeleteSummaryMessage(res)).toContain('2 个题库')
    expect(formatBatchDeleteSummaryMessage(res)).toContain('30 道题目')
  })

  it('requiresTypedDeleteConfirmation 对公共题库、共享题库与批量删除返回 true，单个私有个人题库返回 false', () => {
    expect(requiresTypedDeleteConfirmation([{ scope: 'PERSONAL', shared: false }])).toBe(false)
    expect(requiresTypedDeleteConfirmation([{ scope: 'PUBLIC', shared: false }])).toBe(true)
    expect(requiresTypedDeleteConfirmation([{ scope: 'SHARED', shared: true }])).toBe(true)
    expect(requiresTypedDeleteConfirmation([{ scope: 'PERSONAL', shared: true }])).toBe(true)
    expect(
      requiresTypedDeleteConfirmation([
        { scope: 'PERSONAL', shared: false },
        { scope: 'PERSONAL', shared: false },
      ]),
    ).toBe(true)
  })

  it('响应结构异常时抛出 HttpError', () => {
    expect(() => parseManageableSubjectList({})).toThrowError(HttpError)
    expect(() => parseSubjectDeleteResult({ subjectId: 1 })).toThrowError(HttpError)
    expect(() => parseBatchDeleteSubjectsResult({ deletedCount: 1, deletedSubjectIds: ['bad'] })).toThrowError(HttpError)
  })
})
