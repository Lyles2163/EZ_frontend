// src/api/community.ts
import { request, requestBlob } from './request'

// ==================== 类型定义（与后端 CommunityVOs / CommunityRequests 严格对齐） ====================

export type ClassRole = 'TEACHER' | 'STUDENT'
export type AssignmentStatus = 'PUBLISHED' | 'CLOSED'
export type LeaderboardMetric = 'drill' | 'study'
export type LeaderboardPeriod = 'week' | 'month' | 'all'
export type PostVisibility = 'PUBLIC' | 'CLASS'
export type PostFeedScope = 'all' | 'class'
export type ClassCoverTone = 'amber' | 'indigo' | 'emerald' | 'rose' | 'cyan' | 'violet'

export interface ClassCardVO {
  id: number
  name: string
  description: string | null
  inviteCode: string | null
  coverTone: string
  isPublic: boolean
  teacherId: number
  teacherName: string
  teacherAvatarUrl: string | null
  memberCount: number
  assignmentCount: number
  myRole: ClassRole | null
  joined: boolean
  createdAt: number | null
}

export interface ClassesOverviewVO {
  myClasses: ClassCardVO[]
  discoverClasses: ClassCardVO[]
}

export interface ClassMemberVO {
  userId: number
  username: string
  displayName: string
  avatarUrl: string | null
  role: ClassRole
  drillDurationSeconds: number
  studyDurationSeconds: number
  answeredCount: number
  accuracyRate: number
  badgeTier: string
  joinedAt: number | null
}

export interface ClassDetailVO {
  info: ClassCardVO
  members: ClassMemberVO[]
  weekClassDrillSeconds: number
  weekClassStudySeconds: number
}

export interface QuestionOptionVO {
  optionKey: string
  content: string
}

export interface QuestionBankPickVO {
  id: number
  subjectId: number
  subjectName: string
  type: number
  title: string
  difficulty: number
  options: QuestionOptionVO[]
}

export interface AssignmentSummaryVO {
  id: number
  classId: number
  title: string
  description: string | null
  subjectId: number | null
  subjectName: string | null
  teacherName: string
  status: AssignmentStatus
  questionCount: number
  submittedCount: number
  memberCount: number
  deadlineAt: number | null
  createdAt: number | null
  mySubmitted: boolean
  myCorrectCount: number | null
  myEarnedScore: number | null
  myMaxScore: number | null
  myDurationSeconds: number | null
}

export interface AssignmentQuestionVO {
  id: number
  sourceQuestionId: number | null
  type: number
  title: string
  options: QuestionOptionVO[]
  difficulty: number
  score: number
  sortOrder: number
  answerJson: string | null
  analysis: string | null
  myAnswerJson: string | null
  myCorrect: boolean | null
  needSelfJudge: boolean | null
  myEarnedScore: number | null
}

export interface AssignmentSubmissionRowVO {
  userId: number
  displayName: string
  avatarUrl: string | null
  correctCount: number
  totalQuestions: number
  earnedScore: number
  maxScore: number
  accuracyRate: number
  durationSeconds: number
  submittedAt: number | null
}

export interface AssignmentDetailVO {
  summary: AssignmentSummaryVO
  canManage: boolean
  questions: AssignmentQuestionVO[]
  submissions: AssignmentSubmissionRowVO[]
}

export interface GradedQuestionVO {
  questionId: number
  userAnswerJson: string | null
  correctAnswerJson: string | null
  analysis: string | null
  isCorrect: boolean | null
  needSelfJudge: boolean
  earnedScore: number
  maxScore: number
}

export interface SubmitAssignmentVO {
  assignmentId: number
  totalQuestions: number
  correctCount: number
  earnedScore: number
  maxScore: number
  accuracyRate: number
  durationSeconds: number
  items: GradedQuestionVO[]
}

export interface LeaderboardEntryVO {
  rank: number
  userId: number
  username: string
  displayName: string
  avatarUrl: string | null
  classRole: ClassRole
  badgeTier: string
  level: number
  drillDurationSeconds: number
  studyDurationSeconds: number
  answeredCount: number
  correctCount: number
  accuracyRate: number
  ojSolvedCount: number
  assignmentDoneCount: number
  studySessionCount: number
  isMe: boolean
}

export interface LeaderboardVO {
  classId: number
  metric: LeaderboardMetric
  period: LeaderboardPeriod
  myRank: number | null
  totalMembers: number
  totalDrillDurationSeconds: number
  totalStudyDurationSeconds: number
  entries: LeaderboardEntryVO[]
}

export interface StudyCheckinVO {
  id: number
  classId: number | null
  durationSeconds: number
  topic: string | null
  createdAt: number | null
}

export interface PostLikerVO {
  userId: number
  displayName: string
}

export interface PostCommentVO {
  id: number
  postId: number
  authorId: number
  authorName: string
  authorAvatarUrl: string | null
  replyToCommentId: number | null
  replyToUserId: number | null
  replyToUserName: string | null
  content: string
  canDelete: boolean
  createdAt: number | null
}

export interface PostVO {
  id: number
  authorId: number
  authorName: string
  authorAvatarUrl: string | null
  authorRoleTag: string
  classId: number | null
  className: string | null
  visibility: PostVisibility
  content: string
  images: string[]
  tags: string[]
  likeCount: number
  likedByMe: boolean
  likers: PostLikerVO[]
  commentCount: number
  comments: PostCommentVO[]
  canDelete: boolean
  createdAt: number | null
}

export interface PostFeedVO {
  items: PostVO[]
  nextCursor: number | null
  hasMore: boolean
}

export interface LikeToggleVO {
  postId: number
  liked: boolean
  likeCount: number
  likers: PostLikerVO[]
}

export interface CreateClassReq {
  name: string
  description?: string
  coverTone?: ClassCoverTone
  isPublic?: boolean
}

export interface CustomQuestionInput {
  type: number
  title: string
  options?: QuestionOptionVO[]
  answerJson: string
  analysis?: string
  difficulty?: number
  score?: number
}

export interface CreateAssignmentReq {
  title: string
  description?: string
  subjectId?: number | null
  deadlineAt?: number | null
  questionIds?: number[]
  customQuestions?: CustomQuestionInput[]
}

export interface SubmitAssignmentReq {
  answers: Array<{ questionId: number; userAnswerJson: string | null }>
  durationSeconds: number
}

export interface CreatePostReq {
  content: string
  classId?: number | null
  visibility: PostVisibility
  images?: string[]
  tags?: string[]
}

// ==================== REST API 方法 ====================

const BASE = '/practice/community'

export function fetchClassesOverview(): Promise<ClassesOverviewVO> {
  return request<ClassesOverviewVO>(`${BASE}/classes`)
}

export function createClassroom(req: CreateClassReq): Promise<ClassCardVO> {
  return request<ClassCardVO>(`${BASE}/classes`, { method: 'POST', body: req })
}

export function joinClassroom(req: { inviteCode?: string; classId?: number }): Promise<ClassCardVO> {
  return request<ClassCardVO>(`${BASE}/classes/join`, { method: 'POST', body: req })
}

export function fetchClassDetail(classId: number): Promise<ClassDetailVO> {
  return request<ClassDetailVO>(`${BASE}/classes/${classId}`)
}

export function leaveClassroom(classId: number): Promise<null> {
  return request<null>(`${BASE}/classes/${classId}/leave`, { method: 'POST' })
}

export function updateClassMemberRole(
  classId: number,
  targetUserId: number,
  role: ClassRole,
): Promise<null> {
  return request<null>(`${BASE}/classes/${classId}/members/${targetUserId}/role`, {
    method: 'PUT',
    body: { role },
  })
}

export function removeClassMember(classId: number, targetUserId: number): Promise<null> {
  return request<null>(`${BASE}/classes/${classId}/members/${targetUserId}`, { method: 'DELETE' })
}

export function searchCommunityQuestionBank(params: {
  subjectId?: number | null
  keyword?: string
  limit?: number
}): Promise<QuestionBankPickVO[]> {
  const qs = new URLSearchParams()
  if (params.subjectId != null) qs.set('subjectId', String(params.subjectId))
  if (params.keyword?.trim()) qs.set('keyword', params.keyword.trim())
  if (params.limit != null) qs.set('limit', String(params.limit))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return request<QuestionBankPickVO[]>(`${BASE}/question-bank/search${suffix}`)
}

export function fetchClassAssignments(classId: number): Promise<AssignmentSummaryVO[]> {
  return request<AssignmentSummaryVO[]>(`${BASE}/classes/${classId}/assignments`)
}

export function publishClassAssignment(
  classId: number,
  req: CreateAssignmentReq,
): Promise<AssignmentSummaryVO> {
  return request<AssignmentSummaryVO>(`${BASE}/classes/${classId}/assignments`, {
    method: 'POST',
    body: req,
  })
}

export function fetchAssignmentDetail(assignmentId: number): Promise<AssignmentDetailVO> {
  return request<AssignmentDetailVO>(`${BASE}/assignments/${assignmentId}`)
}

export function submitClassAssignment(
  assignmentId: number,
  req: SubmitAssignmentReq,
): Promise<SubmitAssignmentVO> {
  return request<SubmitAssignmentVO>(`${BASE}/assignments/${assignmentId}/submit`, {
    method: 'POST',
    body: req,
  })
}

export function updateAssignmentStatus(
  assignmentId: number,
  status: AssignmentStatus,
): Promise<null> {
  return request<null>(`${BASE}/assignments/${assignmentId}/status`, {
    method: 'PUT',
    body: { status },
  })
}

export function deleteAssignment(assignmentId: number): Promise<null> {
  return request<null>(`${BASE}/assignments/${assignmentId}`, { method: 'DELETE' })
}

export function fetchClassLeaderboard(
  classId: number,
  metric: LeaderboardMetric,
  period: LeaderboardPeriod,
): Promise<LeaderboardVO> {
  const qs = new URLSearchParams({ metric, period })
  return request<LeaderboardVO>(`${BASE}/classes/${classId}/leaderboard?${qs.toString()}`)
}

export function checkinStudySession(req: {
  classId?: number | null
  durationSeconds: number
  topic?: string
}): Promise<StudyCheckinVO> {
  return request<StudyCheckinVO>(`${BASE}/study/checkin`, { method: 'POST', body: req })
}

export function fetchCommunityPosts(params: {
  scope: PostFeedScope
  classId?: number | null
  cursor?: number | null
  limit?: number
}): Promise<PostFeedVO> {
  const qs = new URLSearchParams({ scope: params.scope })
  if (params.classId != null) qs.set('classId', String(params.classId))
  if (params.cursor != null) qs.set('cursor', String(params.cursor))
  if (params.limit != null) qs.set('limit', String(params.limit))
  return request<PostFeedVO>(`${BASE}/posts?${qs.toString()}`)
}

export function createCommunityPost(req: CreatePostReq): Promise<PostVO> {
  return request<PostVO>(`${BASE}/posts`, { method: 'POST', body: req })
}

export function deleteCommunityPost(postId: number): Promise<null> {
  return request<null>(`${BASE}/posts/${postId}`, { method: 'DELETE' })
}

export function toggleCommunityPostLike(postId: number): Promise<LikeToggleVO> {
  return request<LikeToggleVO>(`${BASE}/posts/${postId}/like`, { method: 'POST' })
}

export function createCommunityComment(
  postId: number,
  req: { content: string; replyToCommentId?: number | null },
): Promise<PostCommentVO> {
  return request<PostCommentVO>(`${BASE}/posts/${postId}/comments`, {
    method: 'POST',
    body: req,
  })
}

export function deleteCommunityComment(commentId: number): Promise<null> {
  return request<null>(`${BASE}/comments/${commentId}`, { method: 'DELETE' })
}

export async function uploadCommunityMedia(file: File): Promise<string> {
  const form = new FormData()
  form.append('file', file)
  const res = await request<{ url: string }>(`${BASE}/media/upload`, {
    method: 'POST',
    rawBody: form,
    timeoutMs: 30000,
  })
  return res.url
}

// ==================== 鉴权媒体 / 头像 ObjectURL 缓存 ====================

const mediaUrlCache = new Map<string, string>()
const mediaInflight = new Map<string, Promise<string | null>>()

/**
 * 加载需要 JWT 鉴权的后端图片（头像 `/user/avatar/*` 或朋友圈配图 `/practice/community/media/*`）。
 * 外链 http(s):// 或 data:/blob: 直接原样放行；带内置去重缓存，避免列表刷新重复请求。
 */
export async function loadAuthedMediaUrl(rawPath: string | null | undefined): Promise<string | null> {
  const trimmed = rawPath?.trim()
  if (!trimmed) return null
  if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed

  const cached = mediaUrlCache.get(trimmed)
  if (cached) return cached

  const existing = mediaInflight.get(trimmed)
  if (existing) return existing

  const task = requestBlob(trimmed, { timeoutMs: 20000 })
    .then(blob => {
      const objUrl = URL.createObjectURL(blob)
      mediaUrlCache.set(trimmed, objUrl)
      return objUrl
    })
    .catch(() => null)
    .finally(() => {
      mediaInflight.delete(trimmed)
    })

  mediaInflight.set(trimmed, task)
  return task
}

export function clearAuthedMediaCache(): void {
  for (const url of mediaUrlCache.values()) {
    URL.revokeObjectURL(url)
  }
  mediaUrlCache.clear()
  mediaInflight.clear()
}

// ==================== 纯展示格式化工具 ====================

export interface CommunityDurationPart {
  value: number
  suffix: string
  decimals: number
}

export function splitDurationZh(rawSeconds: number | null | undefined): CommunityDurationPart[] {
  const sec = Math.max(0, Math.floor(rawSeconds ?? 0))
  if (sec < 60) return [{ value: sec, suffix: '秒', decimals: 0 }]
  const hours = Math.floor(sec / 3600)
  const mins = Math.floor((sec % 3600) / 60)
  if (hours <= 0) return [{ value: mins, suffix: '分钟', decimals: 0 }]
  return mins > 0
    ? [
        { value: hours, suffix: '小时', decimals: 0 },
        { value: mins, suffix: '分', decimals: 0 },
      ]
    : [{ value: hours, suffix: '小时', decimals: 0 }]
}

export function formatDurationZh(rawSeconds: number | null | undefined): string {
  return splitDurationZh(rawSeconds)
    .map((p) => `${p.value}${p.suffix}`)
    .join('')
}

export function splitCompactHours(rawSeconds: number | null | undefined): CommunityDurationPart {
  const sec = Math.max(0, Math.floor(rawSeconds ?? 0))
  if (sec === 0) return { value: 0, suffix: 'm', decimals: 0 }
  if (sec < 3600) return { value: Math.max(1, Math.round(sec / 60)), suffix: 'm', decimals: 0 }
  const hours = Number((sec / 3600).toFixed(1))
  return { value: hours, suffix: 'h', decimals: 1 }
}

export function formatCompactHours(rawSeconds: number | null | undefined): string {
  const part = splitCompactHours(rawSeconds)
  return part.decimals > 0
    ? `${part.value.toFixed(part.decimals)}${part.suffix}`
    : `${part.value}${part.suffix}`
}

export function formatRelativeTimeZh(
  ts: number | null | undefined,
  nowMs: number = Date.now(),
): string {
  if (!ts) return '刚刚'
  const diffSec = Math.floor((nowMs - ts) / 1000)
  if (diffSec < 60) return '刚刚'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}分钟前`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}小时前`
  if (diffSec < 86400 * 7) return `${Math.floor(diffSec / 86400)}天前`
  const d = new Date(ts)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${mm}-${dd}`
}

export function formatDateTimeShort(ts: number | null | undefined): string {
  if (!ts) return '不限截止'
  const d = new Date(ts)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mi = String(d.getMinutes()).padStart(2, '0')
  return `${mm}/${dd} ${hh}:${mi}`
}

export function questionTypeLabel(type: number): string {
  switch (type) {
    case 1: return '单选题'
    case 2: return '多选题'
    case 3: return '判断题'
    case 4: return '填空题'
    case 5: return '简答题'
    default: return '练习题'
  }
}

export function parseAnswerDisplay(type: number, answerJson: string | null | undefined): string {
  if (!answerJson || !answerJson.trim()) return '未作答'
  try {
    const parsed: unknown = JSON.parse(answerJson)
    if (type === 3) {
      if (parsed === true || parsed === 'true') return '正确'
      if (parsed === false || parsed === 'false') return '错误'
    }
    if (Array.isArray(parsed)) {
      return parsed.map(x => String(x)).join(type === 2 ? '、' : ' / ')
    }
    if (typeof parsed === 'string' || typeof parsed === 'number' || typeof parsed === 'boolean') {
      return String(parsed)
    }
  } catch {
    // 非 JSON 兜底原样展示
  }
  return answerJson
}

export interface ToneStyle {
  accent: string
  soft: string
  glow: string
  label: string
}

const TONE_MAP: Record<ClassCoverTone, ToneStyle> = {
  amber: { accent: '#f59e0b', soft: 'rgba(245, 158, 11, 0.16)', glow: '38 92 58', label: '琥珀金' },
  indigo: { accent: '#818cf8', soft: 'rgba(129, 140, 248, 0.16)', glow: '236 86 68', label: '星云靛' },
  emerald: { accent: '#10b981', soft: 'rgba(16, 185, 129, 0.16)', glow: '160 84 48', label: '翡翠青' },
  rose: { accent: '#f43f5e', soft: 'rgba(244, 63, 94, 0.16)', glow: '348 86 60', label: '绯樱红' },
  cyan: { accent: '#06b6d4', soft: 'rgba(6, 182, 212, 0.16)', glow: '190 90 50', label: '天光蓝' },
  violet: { accent: '#a855f7', soft: 'rgba(168, 85, 247, 0.16)', glow: '272 86 64', label: '极光紫' },
}

export const CLASS_TONE_OPTIONS: Array<{ value: ClassCoverTone; label: string; accent: string }> =
  (Object.keys(TONE_MAP) as ClassCoverTone[]).map(k => ({
    value: k,
    label: TONE_MAP[k].label,
    accent: TONE_MAP[k].accent,
  }))

export function classToneStyle(tone: string | null | undefined): ToneStyle {
  const key = (tone ?? 'amber') as ClassCoverTone
  return TONE_MAP[key] ?? TONE_MAP.amber
}

/** 对应后端 CommunityAssignmentService.MAX_QUESTIONS_PER_ASSIGNMENT */
export const MAX_ASSIGNMENT_QUESTIONS = 50
/** 对应后端 searchQuestionBank 单次检索上限 */
export const COMMUNITY_BANK_SEARCH_LIMIT = 80

export type SelectAllBankAction =
  | 'selected_all'
  | 'selected_capped'
  | 'unselected_visible'
  | 'at_limit'

export interface SelectAllBankResult {
  nextPicked: QuestionBankPickVO[]
  action: SelectAllBankAction
  addedCount: number
  removedCount: number
}

/**
 * 班级练习题库「全选当前列表 / 取消全选」状态切换：
 * - 若当前列表全部已选，或已达单次练习上限且当前列表存在已选题，则取消当前列表中的选中项（保留其他科目已选题）；
 * - 否则将当前列表中未选题目按顺序补选，直至选满或触达单次练习上限。
 */
export function toggleSelectAllBankQuestions(params: {
  visible: ReadonlyArray<QuestionBankPickVO>
  picked: ReadonlyArray<QuestionBankPickVO>
  customCount?: number
  maxTotal?: number
}): SelectAllBankResult {
  const maxTotal = params.maxTotal ?? MAX_ASSIGNMENT_QUESTIONS
  const customCount = Math.max(0, params.customCount ?? 0)
  const pickedIds = new Set(params.picked.map(q => q.id))
  const visibleIds = new Set(params.visible.map(q => q.id))

  const unpickedVisible = params.visible.filter(q => !pickedIds.has(q.id))
  const pickedInVisibleCount = params.visible.length - unpickedVisible.length
  const remainingSlots = Math.max(0, maxTotal - params.picked.length - customCount)

  if (params.visible.length > 0 && (unpickedVisible.length === 0 || (remainingSlots === 0 && pickedInVisibleCount > 0))) {
    const nextPicked = params.picked.filter(q => !visibleIds.has(q.id))
    return {
      nextPicked,
      action: 'unselected_visible',
      addedCount: 0,
      removedCount: params.picked.length - nextPicked.length,
    }
  }

  if (remainingSlots <= 0) {
    return {
      nextPicked: [...params.picked],
      action: 'at_limit',
      addedCount: 0,
      removedCount: 0,
    }
  }

  const toAdd = unpickedVisible.slice(0, remainingSlots)
  const capped = toAdd.length < unpickedVisible.length
  return {
    nextPicked: [...params.picked, ...toAdd],
    action: capped ? 'selected_capped' : 'selected_all',
    addedCount: toAdd.length,
    removedCount: 0,
  }
}
