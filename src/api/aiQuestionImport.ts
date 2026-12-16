// src/api/aiQuestionImport.ts
/**
 * AI 文件识别 → 个人题库 MCP 入库前端接口与规范化工具。
 * 对应 AIModule 的 AiQuestionImportController（/ai/question-import/**）。
 */
import { apiUrl, getAuthToken, request } from './request'
import { splitFrames, type ResponseLike, type SseFrame } from './sse'

export const AI_IMPORT_ALLOWED_EXTENSIONS = [
  'pdf',
  'docx',
  'doc',
  'md',
  'markdown',
  'txt',
  'csv',
  'json',
] as const

export const AI_IMPORT_MAX_BYTES = 15 * 1024 * 1024

export const AI_IMPORT_MAX_QUESTION_PRESETS = [
  { value: 0, label: '全部提取（适合大文档/词表）' },
  { value: 20, label: '最多 20 题' },
  { value: 50, label: '最多 50 题' },
  { value: 100, label: '最多 100 题' },
  { value: 200, label: '最多 200 题' },
  { value: 500, label: '最多 500 题' },
] as const

export const AI_QUESTION_TYPE_OPTIONS = [
  { value: 1, label: '单选题' },
  { value: 2, label: '多选题' },
  { value: 3, label: '判断题' },
  { value: 4, label: '填空题' },
  { value: 5, label: '简答题' },
] as const

export interface ExtractedOption {
  optionKey: string
  content: string
}

export interface ExtractedQuestion {
  type: number
  title: string
  options: ExtractedOption[]
  answerJson: string
  analysis: string
  difficulty: number
  tags: string[]
}

export interface ExtractQuestionsResponse {
  fileName: string
  fileType: string
  extractedChars: number
  truncated: boolean
  modelUsed: string
  suggestedSubjectName: string
  questions: ExtractedQuestion[]
  warnings: string[]
}

export interface PersonalSubjectOption {
  id: number
  name: string
  subjectKey: string
  description: string
  questionCount: number
  paperCount: number
}

export interface ImportSubjectsResponse {
  via: 'mcp' | 'http-fallback' | string
  mcpToolName: string | null
  subjects: PersonalSubjectOption[]
}

export interface CommitQuestionsRequest {
  subjectId?: number | null
  newSubjectName?: string
  sourceFileName?: string
  batchId?: number | null
  questions: ExtractedQuestion[]
}

export interface CommitQuestionsResponse {
  via: 'mcp' | 'http-fallback' | string
  mcpToolName: string | null
  batchId: number | null
  subjectId: number
  subjectName: string
  totalRequested: number
  savedCount: number
  failedCount: number
  questionIds: number[]
  errors: string[]
}

export interface ParsedFileTextResponse {
  fileName: string
  fileType: string
  extractedChars: number
  truncated: boolean
  text: string
}

export type ImportJobStatus = 'RUNNING' | 'COMPLETED' | 'PARTIAL' | 'CANCELLED' | 'FAILED'

export interface CreateImportJobRequest {
  file: File
  modelKey?: string
  /** 0 表示全部提取（不限题数，受全局安全上限保护） */
  maxQuestions?: number
  instruction?: string
  autoCommit?: boolean
  subjectId?: number | null
  newSubjectName?: string
  turnstileToken?: string
}

export interface CreateImportJobResponse {
  jobId: string
  fileName: string
  fileType: string
  originalChars: number
  truncated: boolean
  totalChunks: number
  maxQuestions: number
  autoCommit: boolean
  modelUsed: string
}

export interface ImportJobStartedEvent {
  jobId: string
  fileName: string
  totalChunks: number
  maxQuestions: number
  autoCommit: boolean
  modelUsed: string
}

export interface ImportJobSnapshot {
  jobId: string
  status: ImportJobStatus
  fileName: string
  fileType: string
  originalChars: number
  truncated: boolean
  modelUsed: string
  suggestedSubjectName: string
  autoCommit: boolean
  maxQuestions: number
  totalChunks: number
  completedChunks: number
  failedChunks: number
  extractedCount: number
  dedupedCount: number
  savedCount: number
  subjectId: number | null
  subjectName: string | null
  batchId: number | null
  via: string | null
  mcpToolName: string | null
  questions: ExtractedQuestion[]
  warnings: string[]
  errorMessage: string | null
}

export interface ImportJobChunkDoneEvent {
  jobId: string
  chunkIndex: number
  totalChunks: number
  completedChunks: number
  failedChunks: number
  extractedCount: number
  dedupedCount: number
  savedCount: number
  subjectId: number | null
  subjectName: string | null
  batchId: number | null
  via: string | null
  mcpToolName: string | null
  suggestedSubjectName: string | null
  newQuestions: ExtractedQuestion[]
  warning?: string
}

export interface ImportJobChunkFailedEvent {
  jobId: string
  chunkIndex: number
  totalChunks: number
  completedChunks: number
  failedChunks: number
  extractedCount: number
  dedupedCount: number
  savedCount: number
  error: string
}

export interface ImportJobDoneEvent {
  jobId: string
  status: ImportJobStatus
  fileName: string
  fileType: string
  extractedChars: number
  truncated: boolean
  modelUsed: string
  suggestedSubjectName: string
  totalChunks: number
  completedChunks: number
  failedChunks: number
  totalExtracted: number
  dedupedCount: number
  totalSaved: number
  subjectId: number | null
  subjectName: string | null
  batchId: number | null
  via: string | null
  mcpToolName: string | null
  warnings: string[]
}

export interface CancelImportJobResponse {
  jobId: string
  status: string
  completedChunks: number
  totalChunks: number
  extractedCount: number
  savedCount: number
  subjectId: number | null
  subjectName: string | null
  batchId: number | null
}

export interface ImportJobStreamHandlers {
  onStarted?(event: ImportJobStartedEvent): void
  onSnapshot?(snapshot: ImportJobSnapshot): void
  onChunkDone?(event: ImportJobChunkDoneEvent): void
  onChunkFailed?(event: ImportJobChunkFailedEvent): void
  onDone?(event: ImportJobDoneEvent): void
  onError?(message: string): void
}

export function extensionOfFile(fileName: string): string {
  const idx = fileName.lastIndexOf('.')
  return idx < 0 || idx === fileName.length - 1 ? '' : fileName.slice(idx + 1).toLowerCase()
}

export function validateAiImportFile(file: Pick<File, 'name' | 'size'>): string | null {
  if (file.size <= 0) return '文件内容为空，请重新选择'
  if (file.size > AI_IMPORT_MAX_BYTES) return '文件超过 15MB 上限，请拆分后上传'
  const ext = extensionOfFile(file.name)
  if (!AI_IMPORT_ALLOWED_EXTENSIONS.includes(ext as (typeof AI_IMPORT_ALLOWED_EXTENSIONS)[number])) {
    return `不支持 .${ext || '无扩展名'} 格式，仅支持 PDF / Word / Markdown / TXT / CSV / JSON`
  }
  return null
}

/** 将 canonical answerJson 解码成便于人工微调的纯文本 */
export function decodeDraftAnswer(type: number, answerJson: string): string {
  try {
    const parsed: unknown = JSON.parse(answerJson)
    if (type === 1 && typeof parsed === 'string') return parsed
    if (type === 2 && Array.isArray(parsed)) return parsed.map(String).join(',')
    if (type === 3 && typeof parsed === 'boolean') return parsed ? 'true' : 'false'
    if (type === 4 && Array.isArray(parsed)) {
      return parsed
        .map(slot => (Array.isArray(slot) ? slot.join(' / ') : String(slot)))
        .join(' | ')
    }
    if (typeof parsed === 'string') return parsed
    return answerJson
  } catch {
    return answerJson
  }
}

/** 将人工微调后的纯文本重新编码为严格符合 PracticeModule 校验规范的 answerJson */
export function encodeDraftAnswer(type: number, rawInput: string): string {
  const trimmed = rawInput.trim()
  if (type === 1) {
    const letter = trimmed.toUpperCase().replace(/[^A-H]/g, '').slice(0, 1) || 'A'
    return JSON.stringify(letter)
  }
  if (type === 2) {
    const letters = [...new Set(trimmed.toUpperCase().replace(/[^A-H]/g, '').split(''))].sort()
    return JSON.stringify(letters.length ? letters : ['A'])
  }
  if (type === 3) {
    const lower = trimmed.toLowerCase()
    const isTrue = ['true', 't', '1', '对', '正确', '是', 'yes'].includes(lower)
    return isTrue ? 'true' : 'false'
  }
  if (type === 4) {
    const slots = trimmed
      .split(/[|｜;\n]/)
      .map(s => s.trim())
      .filter(Boolean)
    return JSON.stringify(slots.length ? slots : [''])
  }
  return JSON.stringify(trimmed)
}

export function fetchAiImportSubjects(): Promise<ImportSubjectsResponse> {
  return request<ImportSubjectsResponse>('/ai/question-import/subjects')
}

export function extractQuestionsFromFile(payload: {
  file: File
  modelKey?: string
  maxQuestions?: number
  instruction?: string
  turnstileToken?: string
}): Promise<ExtractQuestionsResponse> {
  const fd = new FormData()
  fd.append('file', payload.file, payload.file.name)
  if (payload.modelKey?.trim()) fd.append('modelKey', payload.modelKey.trim())
  if (payload.maxQuestions != null) fd.append('maxQuestions', String(payload.maxQuestions))
  if (payload.instruction?.trim()) fd.append('instruction', payload.instruction.trim())

  return request<ExtractQuestionsResponse>('/ai/question-import/extract', {
    method: 'POST',
    rawBody: fd,
    timeoutMs: 180_000,
    turnstileToken: payload.turnstileToken,
  })
}

export function commitAiImportedQuestions(
  payload: CommitQuestionsRequest,
): Promise<CommitQuestionsResponse> {
  return request<CommitQuestionsResponse>('/ai/question-import/commit', {
    method: 'POST',
    body: payload,
    timeoutMs: 180_000,
  })
}

export function createQuestionImportJob(
  payload: CreateImportJobRequest,
): Promise<CreateImportJobResponse> {
  const fd = new FormData()
  fd.append('file', payload.file, payload.file.name)
  if (payload.modelKey?.trim()) fd.append('modelKey', payload.modelKey.trim())
  if (payload.maxQuestions != null) fd.append('maxQuestions', String(payload.maxQuestions))
  if (payload.instruction?.trim()) fd.append('instruction', payload.instruction.trim())
  fd.append('autoCommit', payload.autoCommit ? 'true' : 'false')
  if (payload.subjectId != null && payload.subjectId > 0) {
    fd.append('subjectId', String(payload.subjectId))
  }
  if (payload.newSubjectName?.trim()) {
    fd.append('newSubjectName', payload.newSubjectName.trim())
  }
  return request<CreateImportJobResponse>('/ai/question-import/jobs', {
    method: 'POST',
    rawBody: fd,
    timeoutMs: 60_000,
    turnstileToken: payload.turnstileToken,
  })
}

export function fetchQuestionImportJobSnapshot(jobId: string): Promise<ImportJobSnapshot> {
  return request<ImportJobSnapshot>(`/ai/question-import/jobs/${encodeURIComponent(jobId)}`)
}

export function cancelQuestionImportJob(jobId: string): Promise<CancelImportJobResponse> {
  return request<CancelImportJobResponse>(`/ai/question-import/jobs/${encodeURIComponent(jobId)}/cancel`, {
    method: 'POST',
  })
}

export function dispatchImportJobFrame(frame: SseFrame, handlers: ImportJobStreamHandlers): void {
  if (!frame.data) return
  let parsed: unknown
  try {
    parsed = JSON.parse(frame.data)
  } catch {
    return
  }
  if (!parsed || typeof parsed !== 'object') return
  const payload = parsed as Record<string, unknown>

  switch (frame.event) {
    case 'started':
      handlers.onStarted?.(payload as unknown as ImportJobStartedEvent)
      return
    case 'snapshot':
      handlers.onSnapshot?.(payload as unknown as ImportJobSnapshot)
      return
    case 'chunk_done':
      handlers.onChunkDone?.(payload as unknown as ImportJobChunkDoneEvent)
      return
    case 'chunk_failed':
      handlers.onChunkFailed?.(payload as unknown as ImportJobChunkFailedEvent)
      return
    case 'done':
      handlers.onDone?.(payload as unknown as ImportJobDoneEvent)
      return
    case 'error': {
      const msg = typeof payload.message === 'string' && payload.message
        ? payload.message
        : '文档分片识别失败'
      handlers.onError?.(msg)
      return
    }
    default:
      // ping 心跳等控制帧直接忽略
      return
  }
}

export async function readImportJobEventStream(
  res: ResponseLike,
  handlers: ImportJobStreamHandlers,
): Promise<void> {
  const contentType = res.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    let msg = '订阅识别任务进度被拒绝'
    try {
      const body: unknown = await res.json()
      if (body && typeof body === 'object') {
        const env = body as { msg?: unknown; message?: unknown }
        if (typeof env.msg === 'string' && env.msg) msg = env.msg
        else if (typeof env.message === 'string' && env.message) msg = env.message
      }
    } catch {
      // ignore
    }
    handlers.onError?.(msg)
    return
  }
  if (!res.body) return

  const reader = res.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const { frames, rest } = splitFrames(buffer)
    buffer = rest
    for (const frame of frames) {
      dispatchImportJobFrame(frame, handlers)
    }
  }
  buffer += decoder.decode()
  const { frames } = splitFrames(`${buffer}\n\n`)
  for (const frame of frames) {
    dispatchImportJobFrame(frame, handlers)
  }
}

export async function streamQuestionImportJob(
  jobId: string,
  handlers: ImportJobStreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const headers: Record<string, string> = {
    Accept: 'text/event-stream, application/json',
  }
  const token = getAuthToken()
  if (token) headers.Authorization = `Bearer ${token}`

  const res = await fetch(apiUrl(`/ai/question-import/jobs/${encodeURIComponent(jobId)}/stream`), {
    method: 'GET',
    headers,
    signal,
  })
  if (!res.ok) {
    let msg = `连接进度流失败（HTTP ${res.status}）`
    try {
      const body: unknown = await res.json()
      if (body && typeof body === 'object') {
        const env = body as { msg?: unknown; message?: unknown }
        if (typeof env.msg === 'string' && env.msg) msg = env.msg
        else if (typeof env.message === 'string' && env.message) msg = env.message
      }
    } catch {
      // ignore
    }
    handlers.onError?.(msg)
    return
  }
  await readImportJobEventStream(res, handlers)
}

export function parseFileTextForChat(
  file: File,
  turnstileToken?: string,
): Promise<ParsedFileTextResponse> {
  const fd = new FormData()
  fd.append('file', file, file.name)
  return request<ParsedFileTextResponse>('/ai/question-import/parse-text', {
    method: 'POST',
    rawBody: fd,
    timeoutMs: 45_000,
    turnstileToken,
  })
}

// ==================== AI 智能识别编程题（OJ） ====================

export interface ExtractedOjTestcase {
  inputData: string
  expectedOutput: string
  sample: boolean
}

export interface ExtractedOjProblem {
  title: string
  description: string
  templateCode: string | null
  difficulty: number
  timeLimitMs: number
  memoryLimitMb: number
  testcases: ExtractedOjTestcase[]
}

export interface ExtractOjResponse {
  fileName: string
  fileType: string
  extractedChars: number
  truncated: boolean
  modelUsed: string
  problems: ExtractedOjProblem[]
  warnings: string[]
}

export interface CommitOjRequest {
  sourceFileName?: string
  problems: ExtractedOjProblem[]
}

export interface CommitOjResponse {
  via: 'mcp' | 'http-fallback' | string
  mcpToolName: string | null
  totalRequested: number
  savedCount: number
  failedCount: number
  problemIds: number[]
  errors: string[]
}

export function extractOjProblemsFromFile(payload: {
  file: File
  modelKey?: string
  maxProblems?: number
  instruction?: string
  turnstileToken?: string
}): Promise<ExtractOjResponse> {
  const fd = new FormData()
  fd.append('file', payload.file, payload.file.name)
  if (payload.modelKey?.trim()) fd.append('modelKey', payload.modelKey.trim())
  if (payload.maxProblems != null) fd.append('maxProblems', String(payload.maxProblems))
  if (payload.instruction?.trim()) fd.append('instruction', payload.instruction.trim())

  return request<ExtractOjResponse>('/ai/question-import/oj/extract', {
    method: 'POST',
    rawBody: fd,
    timeoutMs: 180_000,
    turnstileToken: payload.turnstileToken,
  })
}

export function commitAiImportedOjProblems(payload: CommitOjRequest): Promise<CommitOjResponse> {
  return request<CommitOjResponse>('/ai/question-import/oj/commit', {
    method: 'POST',
    body: payload,
    timeoutMs: 60_000,
  })
}
