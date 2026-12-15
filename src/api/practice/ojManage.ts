// src/api/practice/ojManage.ts
/**
 * 个人编程题导入与管理 API（对应 PracticeModule 的 OjManageController: /practice/my/oj/**）。
 */
import { HttpError, request, requestBlob } from '../request'
import { buildQuery } from './http'
import { normalizeShareStatus, type ShareStatus } from './shareReview'
import {
  asObject,
  needArray,
  needNum,
  needStr,
  optBool,
  optNum,
  optStr,
  type PageVO,
} from './types'

export const ALLOWED_OJ_IMPORT_EXTENSIONS = ['json', 'md', 'markdown'] as const
export const MAX_OJ_IMPORT_BYTES = 5 * 1024 * 1024

export interface OjTestcaseDraft {
  id?: number
  seq?: number
  inputData: string
  expectedOutput: string
  sample: boolean
}

export interface SaveOjProblemPayload {
  subjectId?: number
  title: string
  description: string
  templateCode?: string | null
  difficulty: number
  timeLimitMs: number
  memoryLimitMb: number
  status: number
  testcases: Array<{
    inputData: string
    expectedOutput: string
    sample: boolean
  }>
}

export interface MyOjProblemItem {
  id: number
  subjectId: number
  title: string
  descriptionBrief: string
  difficulty: number
  timeLimitMs: number
  memoryLimitMb: number
  status: number
  testcaseCount: number
  sampleCount: number
  submitCount: number
  acceptedCount: number
  shareStatus: ShareStatus
  submitNote: string | null
  reviewNote: string | null
  submittedAt: number | null
  reviewedAt: number | null
  createTime: number | null
  updateTime: number | null
}

export interface MyOjProblemDetail {
  id: number
  subjectId: number
  title: string
  description: string
  templateCode: string | null
  difficulty: number
  timeLimitMs: number
  memoryLimitMb: number
  status: number
  shareStatus: ShareStatus
  submitNote: string | null
  reviewNote: string | null
  submittedAt: number | null
  reviewedAt: number | null
  shareReset: boolean
  testcases: OjTestcaseDraft[]
  createTime: number | null
  updateTime: number | null
}

export interface OjImportResult {
  fileName: string
  fileType: string
  totalParsed: number
  importedCount: number
  skippedCount: number
  problemIds: number[]
  warnings: string[]
}

export function ojExtensionOf(fileName: string): string {
  const i = fileName.lastIndexOf('.')
  return i < 0 || i === fileName.length - 1 ? '' : fileName.slice(i + 1).toLowerCase()
}

export function validateOjImportFile(file: Pick<File, 'name' | 'size'>): string | null {
  if (file.size <= 0) return '文件内容为空，请重新选择'
  if (file.size > MAX_OJ_IMPORT_BYTES) return '文件超过 5MB 上限'
  const ext = ojExtensionOf(file.name)
  if (!ALLOWED_OJ_IMPORT_EXTENSIONS.includes(ext as (typeof ALLOWED_OJ_IMPORT_EXTENSIONS)[number])) {
    return `编程题模板导入仅支持 .json / .md，当前是 .${ext || '无扩展名'}`
  }
  return null
}

function parseStrArray(o: Record<string, unknown>, key: string): string[] {
  const raw = o[key]
  if (!Array.isArray(raw)) return []
  return raw.filter((x): x is string => typeof x === 'string')
}

function parseNumArray(o: Record<string, unknown>, key: string): number[] {
  const raw = o[key]
  if (!Array.isArray(raw)) return []
  return raw.filter((x): x is number => typeof x === 'number' && Number.isFinite(x))
}

export function parseMyOjProblemItem(raw: unknown, where = 'MyOjProblemItem'): MyOjProblemItem {
  const o = asObject(raw, where)
  return {
    id: needNum(o, 'id', where),
    subjectId: optNum(o, 'subjectId', where) ?? 0,
    title: needStr(o, 'title', where),
    descriptionBrief: optStr(o, 'descriptionBrief', where) ?? '',
    difficulty: optNum(o, 'difficulty', where) ?? 1,
    timeLimitMs: optNum(o, 'timeLimitMs', where) ?? 2000,
    memoryLimitMb: optNum(o, 'memoryLimitMb', where) ?? 256,
    status: optNum(o, 'status', where) ?? 1,
    testcaseCount: optNum(o, 'testcaseCount', where) ?? 0,
    sampleCount: optNum(o, 'sampleCount', where) ?? 0,
    submitCount: optNum(o, 'submitCount', where) ?? 0,
    acceptedCount: optNum(o, 'acceptedCount', where) ?? 0,
    shareStatus: normalizeShareStatus(optStr(o, 'shareStatus', where)),
    submitNote: optStr(o, 'submitNote', where),
    reviewNote: optStr(o, 'reviewNote', where),
    submittedAt: optNum(o, 'submittedAt', where),
    reviewedAt: optNum(o, 'reviewedAt', where),
    createTime: optNum(o, 'createTime', where),
    updateTime: optNum(o, 'updateTime', where),
  }
}

export function parseMyOjProblemDetail(raw: unknown, where = 'MyOjProblemDetail'): MyOjProblemDetail {
  const o = asObject(raw, where)
  const testcases = needArray(o, 'testcases', where).map(tcRaw => {
    const tc = asObject(tcRaw, `${where}.testcases`)
    return {
      id: optNum(tc, 'id', `${where}.testcases`) ?? undefined,
      seq: optNum(tc, 'seq', `${where}.testcases`) ?? undefined,
      inputData: optStr(tc, 'inputData', `${where}.testcases`) ?? '',
      expectedOutput: optStr(tc, 'expectedOutput', `${where}.testcases`) ?? '',
      sample: optBool(tc, 'sample', `${where}.testcases`) ?? false,
    }
  })
  return {
    id: needNum(o, 'id', where),
    subjectId: optNum(o, 'subjectId', where) ?? 0,
    title: needStr(o, 'title', where),
    description: optStr(o, 'description', where) ?? '',
    templateCode: optStr(o, 'templateCode', where),
    difficulty: optNum(o, 'difficulty', where) ?? 1,
    timeLimitMs: optNum(o, 'timeLimitMs', where) ?? 2000,
    memoryLimitMb: optNum(o, 'memoryLimitMb', where) ?? 256,
    status: optNum(o, 'status', where) ?? 1,
    shareStatus: normalizeShareStatus(optStr(o, 'shareStatus', where)),
    submitNote: optStr(o, 'submitNote', where),
    reviewNote: optStr(o, 'reviewNote', where),
    submittedAt: optNum(o, 'submittedAt', where),
    reviewedAt: optNum(o, 'reviewedAt', where),
    shareReset: optBool(o, 'shareReset', where) ?? false,
    testcases,
    createTime: optNum(o, 'createTime', where),
    updateTime: optNum(o, 'updateTime', where),
  }
}

export function parseOjImportResult(data: unknown): OjImportResult {
  const where = 'POST /practice/my/oj/import/upload'
  const o = asObject(data, where)
  return {
    fileName: needStr(o, 'fileName', where),
    fileType: needStr(o, 'fileType', where),
    totalParsed: optNum(o, 'totalParsed', where) ?? 0,
    importedCount: needNum(o, 'importedCount', where),
    skippedCount: optNum(o, 'skippedCount', where) ?? 0,
    problemIds: parseNumArray(o, 'problemIds'),
    warnings: parseStrArray(o, 'warnings'),
  }
}

export async function fetchMyOjProblems(params: {
  difficulty?: number | null
  status?: number | null
  shareStatus?: string | null
  keyword?: string
  pageNum?: number
  pageSize?: number
} = {}): Promise<PageVO<MyOjProblemItem>> {
  const where = 'GET /practice/my/oj/problems'
  const data = await request<unknown>(`/practice/my/oj/problems${buildQuery(params)}`)
  const o = asObject(data, where)
  const list = needArray(o, 'list', where).map(raw => parseMyOjProblemItem(raw, where))
  return {
    pageNum: needNum(o, 'pageNum', where),
    pageSize: needNum(o, 'pageSize', where),
    total: needNum(o, 'total', where),
    pages: needNum(o, 'pages', where),
    list,
  }
}

export async function fetchMyOjProblemDetail(id: number): Promise<MyOjProblemDetail> {
  return parseMyOjProblemDetail(
    await request<unknown>(`/practice/my/oj/problems/${id}`),
    'GET /practice/my/oj/problems/{id}',
  )
}

export async function createMyOjProblem(payload: SaveOjProblemPayload): Promise<MyOjProblemDetail> {
  return parseMyOjProblemDetail(
    await request<unknown>('/practice/my/oj/problems', { method: 'POST', body: payload }),
    'POST /practice/my/oj/problems',
  )
}

export async function updateMyOjProblem(
  id: number,
  payload: SaveOjProblemPayload,
): Promise<MyOjProblemDetail> {
  return parseMyOjProblemDetail(
    await request<unknown>(`/practice/my/oj/problems/${id}`, { method: 'PUT', body: payload }),
    'PUT /practice/my/oj/problems/{id}',
  )
}

export async function deleteMyOjProblem(id: number): Promise<void> {
  await request<unknown>(`/practice/my/oj/problems/${id}`, { method: 'DELETE' })
}

export async function uploadOjImportFile(file: File): Promise<OjImportResult> {
  const err = validateOjImportFile(file)
  if (err) throw new HttpError(err, 40000)
  const fd = new FormData()
  fd.append('file', file, file.name)
  return parseOjImportResult(
    await request<unknown>('/practice/my/oj/import/upload', {
      method: 'POST',
      rawBody: fd,
      timeoutMs: 60_000,
    }),
  )
}

export async function downloadOjImportTemplate(format: 'json' | 'md'): Promise<void> {
  const blob = await requestBlob(`/practice/my/oj/import/template${buildQuery({ format })}`)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `oj-problem-import-template.${format}`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
