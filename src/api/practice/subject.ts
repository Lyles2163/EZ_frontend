// src/api/practice/subject.ts
import { HttpError, request } from '../request'
import { buildQuery } from './http'
import {
  asObject,
  needArray,
  needNum,
  needStr,
  optBool,
  optNum,
  optStr,
  parseSubjectList,
  type SubjectItem,
} from './types'

export type ManageableSubjectScope = 'PUBLIC' | 'SHARED' | 'PERSONAL'

export interface ManageableSubject {
  id: number
  name: string
  subjectKey: string
  icon: string
  description: string
  ownerId: number
  ownerName: string
  scope: ManageableSubjectScope
  personal: boolean
  shared: boolean
  canDelete: boolean
  shareStatus: string | null
  status: number
  questionCount: number
  enabledQuestionCount: number
  paperCount: number
  createdAt: number | null
  updatedAt: number | null
}

export interface SubjectDeleteResult {
  subjectId: number
  subjectName: string
  deletedQuestions: number
  deletedPapers: number
  deletedBatches: number
  deletedAnswerRecords: number
  deletedWrongs: number
  deletedFavorites: number
  deletedAttempts: number
}

export interface BatchDeleteSubjectsResult {
  deletedCount: number
  deletedSubjectIds: number[]
  deletedQuestions: number
  deletedPapers: number
}

function normalizeScope(raw: string | null): ManageableSubjectScope {
  if (raw === 'PUBLIC' || raw === 'SHARED' || raw === 'PERSONAL') return raw
  return 'PERSONAL'
}

export function parseManageableSubject(raw: unknown, where = 'GET /practice/subject/manage-list'): ManageableSubject {
  const o = asObject(raw, where)
  return {
    id: needNum(o, 'id', where),
    name: needStr(o, 'name', where),
    subjectKey: optStr(o, 'subjectKey', where) ?? '',
    icon: optStr(o, 'icon', where) ?? '',
    description: optStr(o, 'description', where) ?? '',
    ownerId: optNum(o, 'ownerId', where) ?? 1,
    ownerName: optStr(o, 'ownerName', where) ?? '',
    scope: normalizeScope(optStr(o, 'scope', where)),
    personal: optBool(o, 'personal', where) ?? false,
    shared: optBool(o, 'shared', where) ?? false,
    canDelete: optBool(o, 'canDelete', where) ?? true,
    shareStatus: optStr(o, 'shareStatus', where),
    status: optNum(o, 'status', where) ?? 1,
    questionCount: needNum(o, 'questionCount', where),
    enabledQuestionCount: optNum(o, 'enabledQuestionCount', where) ?? needNum(o, 'questionCount', where),
    paperCount: optNum(o, 'paperCount', where) ?? 0,
    createdAt: optNum(o, 'createdAt', where),
    updatedAt: optNum(o, 'updatedAt', where),
  }
}

export function parseManageableSubjectList(data: unknown): ManageableSubject[] {
  const where = 'GET /practice/subject/manage-list'
  if (!Array.isArray(data)) {
    throw new HttpError(`${where} 响应格式异常：期望数组`, 0)
  }
  return data.map(item => parseManageableSubject(item, where))
}

export function parseSubjectDeleteResult(data: unknown): SubjectDeleteResult {
  const where = 'DELETE /practice/subject/{id}'
  const o = asObject(data, where)
  return {
    subjectId: needNum(o, 'subjectId', where),
    subjectName: needStr(o, 'subjectName', where),
    deletedQuestions: needNum(o, 'deletedQuestions', where),
    deletedPapers: optNum(o, 'deletedPapers', where) ?? 0,
    deletedBatches: optNum(o, 'deletedBatches', where) ?? 0,
    deletedAnswerRecords: optNum(o, 'deletedAnswerRecords', where) ?? 0,
    deletedWrongs: optNum(o, 'deletedWrongs', where) ?? 0,
    deletedFavorites: optNum(o, 'deletedFavorites', where) ?? 0,
    deletedAttempts: optNum(o, 'deletedAttempts', where) ?? 0,
  }
}

export function parseBatchDeleteSubjectsResult(data: unknown): BatchDeleteSubjectsResult {
  const where = 'POST /practice/subject/batch-delete'
  const o = asObject(data, where)
  const rawIds = needArray(o, 'deletedSubjectIds', where)
  const deletedSubjectIds = rawIds.map(v => {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new HttpError(`${where} 响应格式异常：deletedSubjectIds 元素期望数字`, 0)
    }
    return v
  })
  return {
    deletedCount: needNum(o, 'deletedCount', where),
    deletedSubjectIds,
    deletedQuestions: optNum(o, 'deletedQuestions', where) ?? 0,
    deletedPapers: optNum(o, 'deletedPapers', where) ?? 0,
  }
}

/** data 是裸数组（不是 PageVO）—— 科目只有几科，后端一次给全 */
export async function fetchSubjects(): Promise<SubjectItem[]> {
  return parseSubjectList(await request<unknown>('/practice/subject/list'))
}

/** 题库删除与清理管理页列表（普通用户看个人全部题库含停用，管理员看全站全部题库） */
export async function fetchManageableSubjects(): Promise<ManageableSubject[]> {
  return parseManageableSubjectList(await request<unknown>('/practice/subject/manage-list'))
}

/** 删除单个题库并级联清理题目、套卷、导入记录及作答/错题/收藏/统计数据 */
export async function deleteSubject(id: number, cascade = true): Promise<SubjectDeleteResult> {
  return parseSubjectDeleteResult(
    await request<unknown>(`/practice/subject/${id}${buildQuery({ cascade })}`, { method: 'DELETE' }),
  )
}

/** 批量删除题库 */
export async function batchDeleteSubjects(
  subjectIds: number[],
  cascade = true,
): Promise<BatchDeleteSubjectsResult> {
  return parseBatchDeleteSubjectsResult(
    await request<unknown>('/practice/subject/batch-delete', {
      method: 'POST',
      body: { subjectIds, cascade },
    }),
  )
}

/** 判断删除目标是否属于高风险操作（公共题库、全站已共享题库或批量删除 ≥ 2 个题库），需二次键入确认 */
export function requiresTypedDeleteConfirmation(
  targets: ReadonlyArray<{ scope?: ManageableSubjectScope; shared?: boolean }>,
): boolean {
  if (targets.length > 1) return true
  return targets.some(t => t.scope === 'PUBLIC' || t.scope === 'SHARED' || Boolean(t.shared))
}

export function formatDeleteSummaryMessage(res: SubjectDeleteResult): string {
  const parts: string[] = []
  if (res.deletedQuestions > 0) parts.push(`${res.deletedQuestions} 道题目`)
  if (res.deletedPapers > 0) parts.push(`${res.deletedPapers} 份套卷`)
  if (res.deletedAnswerRecords > 0) parts.push(`${res.deletedAnswerRecords} 条作答记录`)
  const extra = parts.length > 0 ? `，同步清理 ${parts.join('、')}` : ''
  return `已永久删除题库「${res.subjectName}」${extra}`
}

export function formatBatchDeleteSummaryMessage(res: BatchDeleteSubjectsResult): string {
  const parts: string[] = []
  if (res.deletedQuestions > 0) parts.push(`${res.deletedQuestions} 道题目`)
  if (res.deletedPapers > 0) parts.push(`${res.deletedPapers} 份套卷`)
  const extra = parts.length > 0 ? `，同步清理 ${parts.join('、')}` : ''
  return `已批量永久删除 ${res.deletedCount} 个题库${extra}`
}
