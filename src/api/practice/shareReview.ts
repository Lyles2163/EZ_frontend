// src/api/practice/shareReview.ts
/**
 * 普通题库（SUBJECT）与编程题（OJ_PROBLEM）统一的共享申请、撤回、审计日志与管理员审核中心 API。
 */
import { HttpError, request } from '../request'
import { buildQuery } from './http'
import {
  asObject,
  needArray,
  needBool,
  needNum,
  needStr,
  optBool,
  optNum,
  optStr,
  type PageVO,
} from './types'

export type ShareResourceType = 'SUBJECT' | 'OJ_PROBLEM'
export type ShareStatus = 'PRIVATE' | 'PENDING' | 'APPROVED' | 'REJECTED'

export const SHARE_STATUS_TEXT: Record<ShareStatus, string> = {
  PRIVATE: '仅自己可见',
  PENDING: '共享审核中',
  APPROVED: '全站已共享',
  REJECTED: '审核未通过',
}

export const SHARE_STATUS_TONE: Record<ShareStatus, 'idle' | 'pending' | 'correct' | 'wrong'> = {
  PRIVATE: 'idle',
  PENDING: 'pending',
  APPROVED: 'correct',
  REJECTED: 'wrong',
}

export const SHARE_RESOURCE_TYPE_TEXT: Record<ShareResourceType, string> = {
  SUBJECT: '普通题库',
  OJ_PROBLEM: '编程题 OJ',
}

export const SHARE_ACTION_TEXT: Record<string, string> = {
  SUBMIT: '提交共享申请',
  APPROVE: '审核通过并共享',
  REJECT: '审核驳回',
  WITHDRAW: '作者撤回',
  FORCE_UNSHARE: '管理员强制下架',
  AUTO_RESET_ON_EDIT: '编辑后自动退回私有',
}

export function normalizeShareStatus(raw: string | null | undefined): ShareStatus {
  const up = (raw ?? '').trim().toUpperCase()
  if (up === 'PENDING' || up === 'APPROVED' || up === 'REJECTED') return up
  return 'PRIVATE'
}

export function shareStatusLabel(raw: string | null | undefined): string {
  return SHARE_STATUS_TEXT[normalizeShareStatus(raw)]
}

export function shareStatusTone(raw: string | null | undefined): 'idle' | 'pending' | 'correct' | 'wrong' {
  return SHARE_STATUS_TONE[normalizeShareStatus(raw)]
}

export function shareActionLabel(action: string | null | undefined): string {
  if (!action) return '状态变更'
  return SHARE_ACTION_TEXT[action] ?? action
}

/** 个人资源「上传至公共题库 / 公共 OJ」动作按钮文案 */
export function shareActionButtonLabel(
  raw: string | null | undefined,
  target = '公共题库',
): string {
  const status = normalizeShareStatus(raw)
  if (status === 'PENDING') return '审核中 · 查看'
  if (status === 'APPROVED') return '已共享 · 管理'
  if (status === 'REJECTED') return '驳回 · 重新上传'
  return `上传至${target}`
}

export type SubjectScopeFilter = 'all' | 'public' | 'personal'

/** 科目总览筛选口径：本人已过审的个人题库同时出现在「公共题库」与「个人题库」 */
export function subjectScopeMatches(
  item: { personal?: boolean; shared?: boolean },
  scope: SubjectScopeFilter,
): boolean {
  if (scope === 'public') return !item.personal || Boolean(item.shared)
  if (scope === 'personal') return Boolean(item.personal)
  return true
}

export interface SubjectBadgeMeta {
  label: string
  tone: 'public' | 'personal' | 'pending' | 'shared' | 'rejected'
}

/** 科目卡片来源与共享状态徽标 */
export function subjectBadgeMeta(item: {
  personal?: boolean
  shared?: boolean
  shareStatus?: string | null
  authorName?: string | null
}): SubjectBadgeMeta {
  if (item.personal) {
    const status = normalizeShareStatus(item.shareStatus)
    if (item.shared || status === 'APPROVED') {
      return { label: '个人 · 已上传公共库', tone: 'shared' }
    }
    if (status === 'PENDING') {
      return { label: '个人 · 审核中', tone: 'pending' }
    }
    if (status === 'REJECTED') {
      return { label: '个人 · 审核未通过', tone: 'rejected' }
    }
    return { label: '个人题库', tone: 'personal' }
  }
  if (item.shared) {
    return {
      label: item.authorName ? `共享 · ${item.authorName}` : '共享题库',
      tone: 'shared',
    }
  }
  return { label: '公共题库', tone: 'public' }
}

export interface ShareStatusResult {
  resourceType: ShareResourceType
  resourceId: number
  ownerId: number
  shareStatus: ShareStatus
  submitNote: string | null
  reviewerId: number | null
  reviewNote: string | null
  submittedAt: number | null
  reviewedAt: number | null
}

export interface ShareReviewLog {
  id: number
  resourceType: ShareResourceType
  resourceId: number
  operatorId: number
  operatorName: string
  action: string
  fromStatus: string | null
  toStatus: string
  note: string | null
  createdAt: number | null
}

export interface ShareReviewSummary {
  pendingTotal: number
  pendingSubjects: number
  pendingOjProblems: number
  approvedTotal: number
  rejectedTotal: number
}

export interface ShareRequestItem {
  shareId: number
  resourceType: ShareResourceType
  resourceId: number
  title: string
  description: string
  resourceStatus: number
  ownerId: number
  ownerName: string
  ownerAvatarUrl: string | null
  shareStatus: ShareStatus
  submitNote: string | null
  reviewerId: number | null
  reviewerName: string | null
  reviewNote: string | null
  submittedAt: number | null
  reviewedAt: number | null
  itemCount: number
  difficulty: number | null
  sampleCount: number | null
}

export interface ShareOjTestcasePreview {
  id: number
  seq: number
  inputData: string
  expectedOutput: string
  sample: boolean
}

export interface ShareOjPreview {
  id: number
  subjectId: number
  title: string
  description: string
  templateCode: string | null
  difficulty: number
  timeLimitMs: number
  memoryLimitMb: number
  status: number
  testcases: ShareOjTestcasePreview[]
}

export interface ShareQuestionOptionPreview {
  optionKey: string
  content: string
  correct: boolean
}

export interface ShareQuestionPreview {
  questionId: number
  type: number
  typeName: string
  title: string
  options: ShareQuestionOptionPreview[]
  answerJson: string
  analysis: string
  difficulty: number
  tags: string[]
  status: number
}

export interface ShareSubjectPreview {
  id: number
  name: string
  description: string
  status: number
  totalQuestions: number
  enabledQuestions: number
  questionPageNum: number
  questionPageSize: number
  questionPages: number
  questions: ShareQuestionPreview[]
}

export interface ShareRequestDetail {
  summary: ShareRequestItem
  ojPreview: ShareOjPreview | null
  subjectPreview: ShareSubjectPreview | null
  logs: ShareReviewLog[]
}

function parseResourceType(o: Record<string, unknown>, key: string, where: string): ShareResourceType {
  const raw = needStr(o, key, where).toUpperCase()
  if (raw !== 'SUBJECT' && raw !== 'OJ_PROBLEM') {
    throw new HttpError(`${where} 响应格式异常：${key} 不支持 ${raw}`, 0)
  }
  return raw
}

function parseStrList(o: Record<string, unknown>, key: string): string[] {
  const raw = o[key]
  if (!Array.isArray(raw)) return []
  return raw.filter((x): x is string => typeof x === 'string')
}

export function parseShareStatusResult(data: unknown, where = 'ShareStatus'): ShareStatusResult {
  const o = asObject(data, where)
  return {
    resourceType: parseResourceType(o, 'resourceType', where),
    resourceId: needNum(o, 'resourceId', where),
    ownerId: needNum(o, 'ownerId', where),
    shareStatus: normalizeShareStatus(needStr(o, 'shareStatus', where)),
    submitNote: optStr(o, 'submitNote', where),
    reviewerId: optNum(o, 'reviewerId', where),
    reviewNote: optStr(o, 'reviewNote', where),
    submittedAt: optNum(o, 'submittedAt', where),
    reviewedAt: optNum(o, 'reviewedAt', where),
  }
}

export function parseShareReviewLog(raw: unknown, where = 'ShareReviewLog'): ShareReviewLog {
  const o = asObject(raw, where)
  return {
    id: needNum(o, 'id', where),
    resourceType: parseResourceType(o, 'resourceType', where),
    resourceId: needNum(o, 'resourceId', where),
    operatorId: needNum(o, 'operatorId', where),
    operatorName: optStr(o, 'operatorName', where) ?? '',
    action: needStr(o, 'action', where),
    fromStatus: optStr(o, 'fromStatus', where),
    toStatus: needStr(o, 'toStatus', where),
    note: optStr(o, 'note', where),
    createdAt: optNum(o, 'createdAt', where),
  }
}

export function parseShareReviewSummary(data: unknown): ShareReviewSummary {
  const where = 'GET /practice/admin/share/summary'
  const o = asObject(data, where)
  return {
    pendingTotal: needNum(o, 'pendingTotal', where),
    pendingSubjects: needNum(o, 'pendingSubjects', where),
    pendingOjProblems: needNum(o, 'pendingOjProblems', where),
    approvedTotal: optNum(o, 'approvedTotal', where) ?? 0,
    rejectedTotal: optNum(o, 'rejectedTotal', where) ?? 0,
  }
}

export function parseShareRequestItem(raw: unknown, where = 'ShareRequestItem'): ShareRequestItem {
  const o = asObject(raw, where)
  return {
    shareId: needNum(o, 'shareId', where),
    resourceType: parseResourceType(o, 'resourceType', where),
    resourceId: needNum(o, 'resourceId', where),
    title: needStr(o, 'title', where),
    description: optStr(o, 'description', where) ?? '',
    resourceStatus: optNum(o, 'resourceStatus', where) ?? 1,
    ownerId: needNum(o, 'ownerId', where),
    ownerName: optStr(o, 'ownerName', where) ?? '',
    ownerAvatarUrl: optStr(o, 'ownerAvatarUrl', where),
    shareStatus: normalizeShareStatus(needStr(o, 'shareStatus', where)),
    submitNote: optStr(o, 'submitNote', where),
    reviewerId: optNum(o, 'reviewerId', where),
    reviewerName: optStr(o, 'reviewerName', where),
    reviewNote: optStr(o, 'reviewNote', where),
    submittedAt: optNum(o, 'submittedAt', where),
    reviewedAt: optNum(o, 'reviewedAt', where),
    itemCount: optNum(o, 'itemCount', where) ?? 0,
    difficulty: optNum(o, 'difficulty', where),
    sampleCount: optNum(o, 'sampleCount', where),
  }
}

export function parseShareRequestDetail(data: unknown): ShareRequestDetail {
  const where = 'GET /practice/admin/share/requests/{type}/{id}'
  const o = asObject(data, where)
  const summary = parseShareRequestItem(o.summary, `${where}.summary`)

  let ojPreview: ShareOjPreview | null = null
  if (o.ojPreview && typeof o.ojPreview === 'object') {
    const p = asObject(o.ojPreview, `${where}.ojPreview`)
    const testcases = needArray(p, 'testcases', `${where}.ojPreview`).map(tcRaw => {
      const tc = asObject(tcRaw, `${where}.ojPreview.testcases`)
      return {
        id: optNum(tc, 'id', `${where}.ojPreview.testcases`) ?? 0,
        seq: needNum(tc, 'seq', `${where}.ojPreview.testcases`),
        inputData: optStr(tc, 'inputData', `${where}.ojPreview.testcases`) ?? '',
        expectedOutput: optStr(tc, 'expectedOutput', `${where}.ojPreview.testcases`) ?? '',
        sample: optBool(tc, 'sample', `${where}.ojPreview.testcases`) ?? false,
      }
    })
    ojPreview = {
      id: needNum(p, 'id', `${where}.ojPreview`),
      subjectId: optNum(p, 'subjectId', `${where}.ojPreview`) ?? 0,
      title: needStr(p, 'title', `${where}.ojPreview`),
      description: optStr(p, 'description', `${where}.ojPreview`) ?? '',
      templateCode: optStr(p, 'templateCode', `${where}.ojPreview`),
      difficulty: optNum(p, 'difficulty', `${where}.ojPreview`) ?? 1,
      timeLimitMs: optNum(p, 'timeLimitMs', `${where}.ojPreview`) ?? 2000,
      memoryLimitMb: optNum(p, 'memoryLimitMb', `${where}.ojPreview`) ?? 256,
      status: optNum(p, 'status', `${where}.ojPreview`) ?? 1,
      testcases,
    }
  }

  let subjectPreview: ShareSubjectPreview | null = null
  if (o.subjectPreview && typeof o.subjectPreview === 'object') {
    const sp = asObject(o.subjectPreview, `${where}.subjectPreview`)
    const questions = needArray(sp, 'questions', `${where}.subjectPreview`).map(qRaw => {
      const q = asObject(qRaw, `${where}.subjectPreview.questions`)
      const options = needArray(q, 'options', `${where}.subjectPreview.questions`).map(optRaw => {
        const opt = asObject(optRaw, `${where}.subjectPreview.options`)
        return {
          optionKey: needStr(opt, 'optionKey', `${where}.subjectPreview.options`),
          content: needStr(opt, 'content', `${where}.subjectPreview.options`),
          correct: needBool(opt, 'correct', `${where}.subjectPreview.options`),
        }
      })
      return {
        questionId: needNum(q, 'questionId', `${where}.subjectPreview.questions`),
        type: needNum(q, 'type', `${where}.subjectPreview.questions`),
        typeName: optStr(q, 'typeName', `${where}.subjectPreview.questions`) ?? '练习题',
        title: needStr(q, 'title', `${where}.subjectPreview.questions`),
        options,
        answerJson: optStr(q, 'answerJson', `${where}.subjectPreview.questions`) ?? '',
        analysis: optStr(q, 'analysis', `${where}.subjectPreview.questions`) ?? '',
        difficulty: optNum(q, 'difficulty', `${where}.subjectPreview.questions`) ?? 2,
        tags: parseStrList(q, 'tags'),
        status: optNum(q, 'status', `${where}.subjectPreview.questions`) ?? 1,
      }
    })
    subjectPreview = {
      id: needNum(sp, 'id', `${where}.subjectPreview`),
      name: needStr(sp, 'name', `${where}.subjectPreview`),
      description: optStr(sp, 'description', `${where}.subjectPreview`) ?? '',
      status: optNum(sp, 'status', `${where}.subjectPreview`) ?? 1,
      totalQuestions: optNum(sp, 'totalQuestions', `${where}.subjectPreview`) ?? 0,
      enabledQuestions: optNum(sp, 'enabledQuestions', `${where}.subjectPreview`) ?? 0,
      questionPageNum: optNum(sp, 'questionPageNum', `${where}.subjectPreview`) ?? 1,
      questionPageSize: optNum(sp, 'questionPageSize', `${where}.subjectPreview`) ?? 20,
      questionPages: optNum(sp, 'questionPages', `${where}.subjectPreview`) ?? 0,
      questions,
    }
  }

  const logs = needArray(o, 'logs', where).map(raw => parseShareReviewLog(raw, `${where}.logs`))
  return { summary, ojPreview, subjectPreview, logs }
}

// ==================== 作者侧 API ====================

export async function submitResourceShare(payload: {
  resourceType: ShareResourceType
  resourceId: number
  note?: string
}): Promise<ShareStatusResult> {
  return parseShareStatusResult(
    await request<unknown>('/practice/share/submit', { method: 'POST', body: payload }),
    'POST /practice/share/submit',
  )
}

export async function withdrawResourceShare(payload: {
  resourceType: ShareResourceType
  resourceId: number
}): Promise<ShareStatusResult> {
  return parseShareStatusResult(
    await request<unknown>('/practice/share/withdraw', { method: 'POST', body: payload }),
    'POST /practice/share/withdraw',
  )
}

export async function fetchShareLogs(
  resourceType: ShareResourceType,
  resourceId: number,
): Promise<ShareReviewLog[]> {
  const data = await request<unknown>(
    `/practice/share/logs${buildQuery({ resourceType, resourceId })}`,
  )
  if (!Array.isArray(data)) {
    throw new HttpError('GET /practice/share/logs 响应格式异常：期望数组', 0)
  }
  return data.map(raw => parseShareReviewLog(raw, 'GET /practice/share/logs'))
}

// ==================== 管理员审核中心 API ====================

export async function fetchAdminShareSummary(): Promise<ShareReviewSummary> {
  return parseShareReviewSummary(await request<unknown>('/practice/admin/share/summary'))
}

export async function fetchAdminShareRequests(params: {
  status?: string
  resourceType?: string
  keyword?: string
  pageNum?: number
  pageSize?: number
} = {}): Promise<PageVO<ShareRequestItem>> {
  const where = 'GET /practice/admin/share/requests'
  const data = await request<unknown>(`/practice/admin/share/requests${buildQuery(params)}`)
  const o = asObject(data, where)
  const list = needArray(o, 'list', where).map(raw => parseShareRequestItem(raw, where))
  return {
    pageNum: needNum(o, 'pageNum', where),
    pageSize: needNum(o, 'pageSize', where),
    total: needNum(o, 'total', where),
    pages: needNum(o, 'pages', where),
    list,
  }
}

export async function fetchAdminShareRequestDetail(
  resourceType: ShareResourceType,
  resourceId: number,
  params: { questionPage?: number; questionPageSize?: number } = {},
): Promise<ShareRequestDetail> {
  const data = await request<unknown>(
    `/practice/admin/share/requests/${resourceType}/${resourceId}${buildQuery(params)}`,
  )
  return parseShareRequestDetail(data)
}

export async function approveShareRequest(payload: {
  resourceType: ShareResourceType
  resourceId: number
  note?: string
}): Promise<ShareStatusResult> {
  return parseShareStatusResult(
    await request<unknown>('/practice/admin/share/approve', { method: 'POST', body: payload }),
    'POST /practice/admin/share/approve',
  )
}

export async function rejectShareRequest(payload: {
  resourceType: ShareResourceType
  resourceId: number
  note: string
}): Promise<ShareStatusResult> {
  return parseShareStatusResult(
    await request<unknown>('/practice/admin/share/reject', { method: 'POST', body: payload }),
    'POST /practice/admin/share/reject',
  )
}

export async function forceUnshareResource(payload: {
  resourceType: ShareResourceType
  resourceId: number
  note: string
}): Promise<ShareStatusResult> {
  return parseShareStatusResult(
    await request<unknown>('/practice/admin/share/force-unshare', { method: 'POST', body: payload }),
    'POST /practice/admin/share/force-unshare',
  )
}
