// src/api/practice/manage.ts
/**
 * 个人题库管理与文档上传导入 API。
 * 对应后端 PracticeModule 的 PracticeManageController（/practice/my/**）。
 */
import { HttpError, request, requestBlob } from '../request'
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
import { normalizeShareStatus, type ShareStatus } from './shareReview'

export const ALLOWED_IMPORT_EXTENSIONS = ['md', 'markdown', 'txt', 'docx', 'doc'] as const
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024

export const QUESTION_TYPE_LABELS: Record<number, string> = {
  1: '单选题',
  2: '多选题',
  3: '判断题',
  4: '填空题',
  5: '简答题',
}

export const DIFFICULTY_LABELS: Record<number, string> = {
  1: '简单',
  2: '中等',
  3: '困难',
}

export interface MySubject {
  id: number
  name: string
  subjectKey: string
  icon: string
  description: string
  status: number
  questionCount: number
  paperCount: number
  shareStatus?: ShareStatus
  submitNote?: string | null
  reviewNote?: string | null
  submittedAt?: number | null
  reviewedAt?: number | null
  shareReset?: boolean
  createdAt: number | null
  updatedAt: number | null
}

export interface ImportResult {
  batchId: number
  subjectId: number
  subjectName: string
  fileName: string
  fileType: string
  totalParsed: number
  importedCount: number
  skippedCount: number
  status: string
  warnings: string[]
  paperId: number | null
  paperTitle: string | null
}

export interface ImportBatch {
  id: number
  subjectId: number
  subjectName: string
  paperId: number | null
  paperTitle: string | null
  fileName: string
  fileType: string
  fileSize: number
  totalParsed: number
  importedCount: number
  skippedCount: number
  warnings: string[]
  status: string
  createdAt: number | null
}

export interface MyQuestionOption {
  optionKey: string
  content: string
  correct: boolean
}

export interface MyQuestion {
  questionId: number
  subjectId: number
  subjectName: string
  type: number
  typeName: string
  title: string
  options: MyQuestionOption[]
  answerJson: string
  analysis: string
  difficulty: number
  tags: string[]
  status: number
  sortOrder: number
  createdAt: number | null
  updatedAt: number | null
}

export interface MyPaper {
  paperId: number
  subjectId: number
  subjectName: string
  title: string
  examYear: number | null
  examMonth: number | null
  setNo: number | null
  badges: string[]
  durationMinutes: number
  totalScore: number
  questionCount: number
  description: string
  status: number
  createdAt: number | null
  updatedAt: number | null
}

export interface SubjectSavePayload {
  name?: string
  icon?: string
  description?: string
  status?: number
}

export interface UploadImportPayload {
  file: File
  subjectId?: number | null
  newSubjectName?: string
  generatePaper?: boolean
  paperTitle?: string
  durationMinutes?: number
  defaultScore?: number
}

export interface QuestionSavePayload {
  subjectId: number
  type: number
  title: string
  options: Array<{ optionKey: string; content: string }>
  answerJson: string
  analysis: string
  difficulty: number
  tags: string[]
  status: number
}

export interface PaperPackPayload {
  subjectId: number
  title: string
  examYear?: number | null
  examMonth?: number | null
  setNo?: number | null
  durationMinutes: number
  description?: string
  defaultScore?: number
  items: Array<{ questionId: number; score?: number }>
}

export interface PaperUpdatePayload {
  title?: string
  examYear?: number | null
  examMonth?: number | null
  setNo?: number | null
  durationMinutes?: number
  description?: string
  status?: number
}

export function extensionOf(fileName: string): string {
  const i = fileName.lastIndexOf('.')
  return i < 0 || i === fileName.length - 1 ? '' : fileName.slice(i + 1).toLowerCase()
}

export function validateImportFile(file: File): string | null {
  if (file.size === 0) return '文件内容为空'
  if (file.size > MAX_IMPORT_BYTES) return '文件超过 10MB 上限'
  const ext = extensionOf(file.name)
  if (!ALLOWED_IMPORT_EXTENSIONS.includes(ext as (typeof ALLOWED_IMPORT_EXTENSIONS)[number])) {
    return `仅支持 .md / .txt / .docx / .doc，当前是 .${ext || '无扩展名'}`
  }
  return null
}

function parseStrArray(o: Record<string, unknown>, key: string, where: string): string[] {
  const raw = o[key]
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) {
    throw new HttpError(`${where} 响应格式异常：${key} 期望数组`, 0)
  }
  return raw.map(item => {
    if (typeof item !== 'string') {
      throw new HttpError(`${where} 响应格式异常：${key} 元素期望字符串`, 0)
    }
    return item
  })
}

function parsePageShell<T>(
  data: unknown,
  where: string,
  mapItem: (raw: unknown) => T,
): PageVO<T> {
  const o = asObject(data, where)
  const list = needArray(o, 'list', where).map(mapItem)
  return {
    pageNum: needNum(o, 'pageNum', where),
    pageSize: needNum(o, 'pageSize', where),
    total: needNum(o, 'total', where),
    pages: needNum(o, 'pages', where),
    list,
  }
}

export function parseMySubject(raw: unknown, where = 'MySubject'): MySubject {
  const o = asObject(raw, where)
  return {
    id: needNum(o, 'id', where),
    name: needStr(o, 'name', where),
    subjectKey: needStr(o, 'subjectKey', where),
    icon: optStr(o, 'icon', where) ?? '',
    description: optStr(o, 'description', where) ?? '',
    status: needNum(o, 'status', where),
    questionCount: needNum(o, 'questionCount', where),
    paperCount: needNum(o, 'paperCount', where),
    shareStatus: normalizeShareStatus(optStr(o, 'shareStatus', where)),
    submitNote: optStr(o, 'submitNote', where),
    reviewNote: optStr(o, 'reviewNote', where),
    submittedAt: optNum(o, 'submittedAt', where),
    reviewedAt: optNum(o, 'reviewedAt', where),
    shareReset: optBool(o, 'shareReset', where) ?? false,
    createdAt: optNum(o, 'createdAt', where),
    updatedAt: optNum(o, 'updatedAt', where),
  }
}

export function parseImportResult(data: unknown): ImportResult {
  const where = 'POST /practice/my/import/upload'
  const o = asObject(data, where)
  return {
    batchId: needNum(o, 'batchId', where),
    subjectId: needNum(o, 'subjectId', where),
    subjectName: needStr(o, 'subjectName', where),
    fileName: needStr(o, 'fileName', where),
    fileType: needStr(o, 'fileType', where),
    totalParsed: needNum(o, 'totalParsed', where),
    importedCount: needNum(o, 'importedCount', where),
    skippedCount: needNum(o, 'skippedCount', where),
    status: needStr(o, 'status', where),
    warnings: parseStrArray(o, 'warnings', where),
    paperId: optNum(o, 'paperId', where),
    paperTitle: optStr(o, 'paperTitle', where),
  }
}

export function parseImportBatch(raw: unknown, where = 'ImportBatch'): ImportBatch {
  const o = asObject(raw, where)
  return {
    id: needNum(o, 'id', where),
    subjectId: needNum(o, 'subjectId', where),
    subjectName: optStr(o, 'subjectName', where) ?? '',
    paperId: optNum(o, 'paperId', where),
    paperTitle: optStr(o, 'paperTitle', where),
    fileName: needStr(o, 'fileName', where),
    fileType: needStr(o, 'fileType', where),
    fileSize: needNum(o, 'fileSize', where),
    totalParsed: needNum(o, 'totalParsed', where),
    importedCount: needNum(o, 'importedCount', where),
    skippedCount: needNum(o, 'skippedCount', where),
    warnings: parseStrArray(o, 'warnings', where),
    status: needStr(o, 'status', where),
    createdAt: optNum(o, 'createdAt', where),
  }
}

export function parseMyQuestion(raw: unknown, where = 'MyQuestion'): MyQuestion {
  const o = asObject(raw, where)
  const options = needArray(o, 'options', where).map(item => {
    const opt = asObject(item, `${where}.options`)
    return {
      optionKey: needStr(opt, 'optionKey', `${where}.options`),
      content: needStr(opt, 'content', `${where}.options`),
      correct: needBool(opt, 'correct', `${where}.options`),
    }
  })
  return {
    questionId: needNum(o, 'questionId', where),
    subjectId: needNum(o, 'subjectId', where),
    subjectName: optStr(o, 'subjectName', where) ?? '',
    type: needNum(o, 'type', where),
    typeName: optStr(o, 'typeName', where) ?? QUESTION_TYPE_LABELS[needNum(o, 'type', where)] ?? '未知',
    title: needStr(o, 'title', where),
    options,
    answerJson: needStr(o, 'answerJson', where),
    analysis: optStr(o, 'analysis', where) ?? '',
    difficulty: optNum(o, 'difficulty', where) ?? 2,
    tags: parseStrArray(o, 'tags', where),
    status: optNum(o, 'status', where) ?? 1,
    sortOrder: optNum(o, 'sortOrder', where) ?? 0,
    createdAt: optNum(o, 'createdAt', where),
    updatedAt: optNum(o, 'updatedAt', where),
  }
}

export function parseMyPaper(raw: unknown, where = 'MyPaper'): MyPaper {
  const o = asObject(raw, where)
  const rawTotalScore = o.totalScore
  const totalScore = typeof rawTotalScore === 'number'
    ? rawTotalScore
    : typeof rawTotalScore === 'string' && Number.isFinite(Number(rawTotalScore))
      ? Number(rawTotalScore)
      : NaN
  if (!Number.isFinite(totalScore)) {
    throw new HttpError(`${where} 响应格式异常：totalScore 期望数字`, 0)
  }
  return {
    paperId: needNum(o, 'paperId', where),
    subjectId: needNum(o, 'subjectId', where),
    subjectName: optStr(o, 'subjectName', where) ?? '',
    title: needStr(o, 'title', where),
    examYear: optNum(o, 'examYear', where),
    examMonth: optNum(o, 'examMonth', where),
    setNo: optNum(o, 'setNo', where),
    badges: parseStrArray(o, 'badges', where),
    durationMinutes: needNum(o, 'durationMinutes', where),
    totalScore,
    questionCount: needNum(o, 'questionCount', where),
    description: optStr(o, 'description', where) ?? '',
    status: optNum(o, 'status', where) ?? 1,
    createdAt: optNum(o, 'createdAt', where),
    updatedAt: optNum(o, 'updatedAt', where),
  }
}

// ---- 个人科目 ----

export async function fetchMySubjects(): Promise<MySubject[]> {
  const data = await request<unknown>('/practice/my/subjects')
  if (!Array.isArray(data)) {
    throw new HttpError('GET /practice/my/subjects 响应格式异常：期望数组', 0)
  }
  return data.map(item => parseMySubject(item, 'GET /practice/my/subjects'))
}

export async function createMySubject(payload: SubjectSavePayload): Promise<MySubject> {
  return parseMySubject(
    await request<unknown>('/practice/my/subjects', { method: 'POST', body: payload }),
    'POST /practice/my/subjects',
  )
}

export async function updateMySubject(id: number, payload: SubjectSavePayload): Promise<MySubject> {
  return parseMySubject(
    await request<unknown>(`/practice/my/subjects/${id}`, { method: 'PUT', body: payload }),
    'PUT /practice/my/subjects',
  )
}

export async function deleteMySubject(id: number, cascade = false): Promise<void> {
  await request<unknown>(`/practice/my/subjects/${id}${buildQuery({ cascade })}`, { method: 'DELETE' })
}

// ---- 文档上传与模板 ----

export async function uploadImportDocument(payload: UploadImportPayload): Promise<ImportResult> {
  const fd = new FormData()
  fd.append('file', payload.file, payload.file.name)
  if (payload.subjectId != null) fd.append('subjectId', String(payload.subjectId))
  if (payload.newSubjectName?.trim()) fd.append('newSubjectName', payload.newSubjectName.trim())
  fd.append('generatePaper', String(Boolean(payload.generatePaper)))
  if (payload.paperTitle?.trim()) fd.append('paperTitle', payload.paperTitle.trim())
  if (payload.durationMinutes != null) fd.append('durationMinutes', String(payload.durationMinutes))
  if (payload.defaultScore != null) fd.append('defaultScore', String(payload.defaultScore))

  return parseImportResult(
    await request<unknown>('/practice/my/import/upload', {
      method: 'POST',
      rawBody: fd,
      timeoutMs: 60_000,
    }),
  )
}

export async function downloadImportTemplate(format: 'md' | 'txt' | 'docx'): Promise<void> {
  const blob = await requestBlob(`/practice/my/import/template${buildQuery({ format })}`)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `question-import-template.${format}`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export async function fetchImportBatches(params: {
  subjectId?: number | null
  pageNum?: number
  pageSize?: number
} = {}): Promise<PageVO<ImportBatch>> {
  const data = await request<unknown>(`/practice/my/import/batches${buildQuery(params)}`)
  return parsePageShell(data, 'GET /practice/my/import/batches', raw =>
    parseImportBatch(raw, 'GET /practice/my/import/batches'),
  )
}

export async function deleteImportBatch(batchId: number, deleteQuestions = false): Promise<void> {
  await request<unknown>(
    `/practice/my/import/batches/${batchId}${buildQuery({ deleteQuestions })}`,
    { method: 'DELETE' },
  )
}

// ---- 个人题目 ----

export async function fetchMyQuestions(params: {
  subjectId?: number | null
  batchId?: number | null
  type?: number | null
  difficulty?: number | null
  status?: number | null
  keyword?: string
  pageNum?: number
  pageSize?: number
} = {}): Promise<PageVO<MyQuestion>> {
  const data = await request<unknown>(`/practice/my/questions${buildQuery(params)}`)
  return parsePageShell(data, 'GET /practice/my/questions', raw =>
    parseMyQuestion(raw, 'GET /practice/my/questions'),
  )
}

export async function createMyQuestion(payload: QuestionSavePayload): Promise<MyQuestion> {
  return parseMyQuestion(
    await request<unknown>('/practice/my/questions', { method: 'POST', body: payload }),
    'POST /practice/my/questions',
  )
}

export async function updateMyQuestion(id: number, payload: QuestionSavePayload): Promise<MyQuestion> {
  return parseMyQuestion(
    await request<unknown>(`/practice/my/questions/${id}`, { method: 'PUT', body: payload }),
    'PUT /practice/my/questions',
  )
}

export async function deleteMyQuestion(id: number): Promise<number> {
  return request<number>(`/practice/my/questions/${id}`, { method: 'DELETE' })
}

export async function batchDeleteMyQuestions(ids: number[]): Promise<number> {
  return request<number>('/practice/my/questions/batch-delete', {
    method: 'POST',
    body: { ids },
  })
}

// ---- 个人套卷 ----

export async function fetchMyPapers(params: {
  subjectId?: number | null
  pageNum?: number
  pageSize?: number
} = {}): Promise<PageVO<MyPaper>> {
  const data = await request<unknown>(`/practice/my/papers${buildQuery(params)}`)
  return parsePageShell(data, 'GET /practice/my/papers', raw =>
    parseMyPaper(raw, 'GET /practice/my/papers'),
  )
}

export async function packMyPaper(payload: PaperPackPayload): Promise<MyPaper> {
  return parseMyPaper(
    await request<unknown>('/practice/my/papers', { method: 'POST', body: payload }),
    'POST /practice/my/papers',
  )
}

export async function updateMyPaper(id: number, payload: PaperUpdatePayload): Promise<MyPaper> {
  return parseMyPaper(
    await request<unknown>(`/practice/my/papers/${id}`, { method: 'PUT', body: payload }),
    'PUT /practice/my/papers',
  )
}

export async function deleteMyPaper(id: number): Promise<void> {
  await request<unknown>(`/practice/my/papers/${id}`, { method: 'DELETE' })
}

/** 将后端 answerJson 转成易读摘要，供管理页题目卡片展示 */
export function formatAnswerSummary(type: number, answerJson: string): string {
  try {
    const parsed: unknown = JSON.parse(answerJson)
    if (type === 1 && typeof parsed === 'string') return parsed
    if (type === 2 && Array.isArray(parsed)) return parsed.join('、')
    if (type === 3 && typeof parsed === 'boolean') return parsed ? '正确' : '错误'
    if (type === 4 && Array.isArray(parsed)) {
      return parsed
        .map(slot => (Array.isArray(slot) ? slot.join(' / ') : String(slot)))
        .join('  |  ')
    }
    if (typeof parsed === 'string') return parsed
    return answerJson
  } catch {
    return answerJson
  }
}
