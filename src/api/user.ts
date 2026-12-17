// src/api/user.ts
/**
 * 个人中心接口层：用户档案（UserModule）与学习活跃热力图统计（PracticeModule）。
 * 运行时逐字段校验响应体，防止后端字段漂移造成页面静默渲染异常。
 */
import { HttpError, request, requestBlob } from './request'
import { buildQuery } from './practice/http'
import {
  asObject,
  needArray,
  needNum,
  needStr,
  optNum,
  optStr,
  type SubjectItem,
} from './practice/types'
import { resolveLearnerRank } from '../components/user/heatmapUtils'

export interface UserProfile {
  userId: number | null
  username: string
  roleId: string
  status: number
  phone: string | null
  email: string | null
  createdAt: number | null
  lastLoginAt: number | null
  lastLoginIp: string | null
  nickname: string | null
  bio: string | null
  school: string | null
  major: string | null
  avatarUrl: string | null
}

export interface UserProfileUpdateForm {
  nickname: string
  bio: string
  school: string
  major: string
  phone: string
}

export interface UserEmailBindForm {
  email: string
  emailCode: string
}

export interface DailyActivity {
  date: string
  count: number
  questionCount: number
  correctCount: number
  ojCount: number
  durationSeconds: number
}

export interface ActivitySummary {
  totalAnswered: number
  totalCorrect: number
  accuracyRate: number
  totalDurationSeconds: number
  rangeAnswered: number
  rangeDurationSeconds: number
  weekAnswered: number
  weekDurationSeconds: number
  currentStreak: number
  longestStreak: number
  activeDays: number
  totalActiveDays: number
  wrongUnmasteredCount: number
  wrongMasteredCount: number
  favoriteCount: number
  examSubmittedCount: number
  ojSolvedCount: number
  ojSubmitCount: number
  growthScore: number
  level: number
  levelTitle: string
  levelProgress: number
  badgeTier: string
  badgeGroup: string
  nextBadgeTier: string | null
  badgeProgress: number
}

export interface UserActivity {
  /** null 表示近一年滚动窗口；具体年份表示自然年 */
  year: number | null
  rangeStart: string
  rangeEnd: string
  availableYears: number[]
  summary: ActivitySummary
  daily: DailyActivity[]
}

export interface JwtDisplayClaims {
  userId: number | null
  username: string | null
  roleId: string | null
}

export function parseUserProfile(data: unknown): UserProfile {
  const where = 'GET /user/profile'
  const o = asObject(data, where)
  return {
    userId: optNum(o, 'userId', where),
    username: needStr(o, 'username', where),
    roleId: optStr(o, 'roleId', where) ?? 'USER',
    status: optNum(o, 'status', where) ?? 1,
    phone: optStr(o, 'phone', where),
    email: optStr(o, 'email', where),
    createdAt: optNum(o, 'createdAt', where),
    lastLoginAt: optNum(o, 'lastLoginAt', where),
    lastLoginIp: optStr(o, 'lastLoginIp', where),
    nickname: optStr(o, 'nickname', where),
    bio: optStr(o, 'bio', where),
    school: optStr(o, 'school', where),
    major: optStr(o, 'major', where),
    avatarUrl: optStr(o, 'avatarUrl', where),
  }
}

export function parseUserActivity(data: unknown): UserActivity {
  const where = 'GET /practice/stats/activity'
  const o = asObject(data, where)
  const rawSummary = asObject(o.summary, `${where}.summary`)
  const rawYears = needArray(o, 'availableYears', where)
  const rawDaily = needArray(o, 'daily', where)

  const availableYears = rawYears.map((v) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new HttpError(`${where} 响应格式异常：availableYears 元素期望数字`, 0)
    }
    return v
  })

  const daily: DailyActivity[] = rawDaily.map((item) => {
    const d = asObject(item, `${where}.daily`)
    return {
      date: needStr(d, 'date', `${where}.daily`),
      count: needNum(d, 'count', `${where}.daily`),
      questionCount: optNum(d, 'questionCount', `${where}.daily`) ?? 0,
      correctCount: optNum(d, 'correctCount', `${where}.daily`) ?? 0,
      ojCount: optNum(d, 'ojCount', `${where}.daily`) ?? 0,
      durationSeconds: needNum(d, 'durationSeconds', `${where}.daily`),
    }
  })

  const totalAnswered = needNum(rawSummary, 'totalAnswered', `${where}.summary`)
  const totalCorrect = needNum(rawSummary, 'totalCorrect', `${where}.summary`)
  const totalDurationSeconds = needNum(rawSummary, 'totalDurationSeconds', `${where}.summary`)
  const longestStreak = needNum(rawSummary, 'longestStreak', `${where}.summary`)
  const ojSolvedCount = optNum(rawSummary, 'ojSolvedCount', `${where}.summary`) ?? 0
  const fallbackRank = resolveLearnerRank(
    totalAnswered,
    totalCorrect,
    totalDurationSeconds,
    ojSolvedCount,
    longestStreak,
  )

  return {
    year: optNum(o, 'year', where),
    rangeStart: needStr(o, 'rangeStart', where),
    rangeEnd: needStr(o, 'rangeEnd', where),
    availableYears,
    summary: {
      totalAnswered,
      totalCorrect,
      accuracyRate: needNum(rawSummary, 'accuracyRate', `${where}.summary`),
      totalDurationSeconds,
      rangeAnswered: needNum(rawSummary, 'rangeAnswered', `${where}.summary`),
      rangeDurationSeconds: needNum(rawSummary, 'rangeDurationSeconds', `${where}.summary`),
      weekAnswered: needNum(rawSummary, 'weekAnswered', `${where}.summary`),
      weekDurationSeconds: needNum(rawSummary, 'weekDurationSeconds', `${where}.summary`),
      currentStreak: needNum(rawSummary, 'currentStreak', `${where}.summary`),
      longestStreak,
      activeDays: needNum(rawSummary, 'activeDays', `${where}.summary`),
      totalActiveDays: needNum(rawSummary, 'totalActiveDays', `${where}.summary`),
      wrongUnmasteredCount: optNum(rawSummary, 'wrongUnmasteredCount', `${where}.summary`) ?? 0,
      wrongMasteredCount: optNum(rawSummary, 'wrongMasteredCount', `${where}.summary`) ?? 0,
      favoriteCount: optNum(rawSummary, 'favoriteCount', `${where}.summary`) ?? 0,
      examSubmittedCount: optNum(rawSummary, 'examSubmittedCount', `${where}.summary`) ?? 0,
      ojSolvedCount,
      ojSubmitCount: optNum(rawSummary, 'ojSubmitCount', `${where}.summary`) ?? 0,
      growthScore: optNum(rawSummary, 'growthScore', `${where}.summary`) ?? fallbackRank.growthScore,
      level: optNum(rawSummary, 'level', `${where}.summary`) ?? fallbackRank.level,
      levelTitle: optStr(rawSummary, 'levelTitle', `${where}.summary`) ?? fallbackRank.title,
      levelProgress: optNum(rawSummary, 'levelProgress', `${where}.summary`) ?? fallbackRank.progress,
      badgeTier: optStr(rawSummary, 'badgeTier', `${where}.summary`) ?? fallbackRank.badgeTier,
      badgeGroup: optStr(rawSummary, 'badgeGroup', `${where}.summary`) ?? fallbackRank.badgeGroup,
      nextBadgeTier:
        rawSummary.nextBadgeTier === null
          ? null
          : (optStr(rawSummary, 'nextBadgeTier', `${where}.summary`) ?? fallbackRank.nextBadgeTier),
      badgeProgress: optNum(rawSummary, 'badgeProgress', `${where}.summary`) ?? fallbackRank.badgeProgress,
    },
    daily,
  }
}

export async function fetchUserProfile(): Promise<UserProfile> {
  return parseUserProfile(await request<unknown>('/user/profile'))
}

export async function updateUserProfile(form: UserProfileUpdateForm): Promise<UserProfile> {
  return parseUserProfile(
    await request<unknown>('/user/profile', {
      method: 'PUT',
      body: form,
    }),
  )
}

export async function bindUserEmail(form: UserEmailBindForm): Promise<UserProfile> {
  return parseUserProfile(
    await request<unknown>('/user/email/bind', {
      method: 'POST',
      body: form,
    }),
  )
}

export async function uploadUserAvatar(file: File): Promise<string> {
  const form = new FormData()
  form.append('file', file)
  const data = await request<unknown>('/user/avatar', {
    method: 'POST',
    rawBody: form,
    timeoutMs: 30000,
  })
  const obj = asObject(data, 'POST /user/avatar')
  return needStr(obj, 'avatarUrl', 'POST /user/avatar')
}

export async function fetchAvatarObjectUrl(avatarUrl: string): Promise<string> {
  const blob = await requestBlob(avatarUrl, { timeoutMs: 20000 })
  return URL.createObjectURL(blob)
}

export async function fetchUserActivity(year?: number | null): Promise<UserActivity> {
  const qs = buildQuery({ year: year ?? undefined })
  return parseUserActivity(await request<unknown>(`/practice/stats/activity${qs}`))
}

/** 仅用于展示层兜底（不用于鉴权）：安全解码 JWT 载荷里的 userId / username / userRole */
export function decodeJwtClaims(token: string | null): JwtDisplayClaims {
  if (!token) return { userId: null, username: null, roleId: null }
  const parts = token.split('.')
  if (parts.length < 2 || !parts[1]) return { userId: null, username: null, roleId: null }
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4))
    const binary = atob(base64 + pad)
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
    const json = new TextDecoder().decode(bytes)
    const obj = JSON.parse(json) as Record<string, unknown>
    const rawId = obj.userId ?? obj.id
    const userId =
      typeof rawId === 'number' && Number.isFinite(rawId)
        ? rawId
        : typeof rawId === 'string' && /^\d+$/.test(rawId)
          ? Number(rawId)
          : null
    const username =
      typeof obj.username === 'string'
        ? obj.username
        : typeof obj.sub === 'string'
          ? obj.sub
          : null
    const roleId =
      typeof obj.userRole === 'string'
        ? obj.userRole
        : typeof obj.role === 'string'
          ? obj.role
          : null
    return { userId, username, roleId }
  } catch {
    return { userId: null, username: null, roleId: null }
  }
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * 兜底聚合：当 PracticeModule 尚未重启（/practice/stats/activity 返回 404）时，
 * 仍从已上线的 /practice/subject/list 实时统计出真实总做题数、正确率与最近作答日，保证页面不白屏、不报错。
 */
export function buildFallbackUserActivity(
  subjects: SubjectItem[],
  year: number | null,
  now: Date = new Date(),
): UserActivity {
  const currentYear = now.getFullYear()
  const rangeStart =
    year === null
      ? toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 364))
      : `${year}-01-01`
  const rangeEnd = year === null ? toIsoDate(now) : `${year}-12-31`

  let totalAnswered = 0
  let totalCorrect = 0
  const byDay = new Map<string, DailyActivity>()

  for (const s of subjects) {
    totalAnswered += Math.max(0, s.myTotal)
    totalCorrect += Math.max(0, s.myCorrect)
    if (s.myTotal > 0 && s.lastAnswerAt !== null) {
      const iso = toIsoDate(new Date(s.lastAnswerAt))
      if (iso >= rangeStart && iso <= rangeEnd) {
        const prev = byDay.get(iso) ?? {
          date: iso,
          count: 0,
          questionCount: 0,
          correctCount: 0,
          ojCount: 0,
          durationSeconds: 0,
        }
        prev.count += s.myTotal
        prev.questionCount += s.myTotal
        prev.correctCount += s.myCorrect
        prev.durationSeconds += s.myTotal * 45
        byDay.set(iso, prev)
      }
    }
  }

  const daily = Array.from(byDay.values()).sort((a, b) => a.date.localeCompare(b.date))
  const totalDurationSeconds = totalAnswered * 45
  const rangeAnswered = daily.reduce((acc, d) => acc + d.count, 0)
  const rangeDurationSeconds = daily.reduce((acc, d) => acc + d.durationSeconds, 0)
  const accuracyRate =
    totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) / 100 : 0

  const longestStreak = daily.length > 0 ? 1 : 0
  const rank = resolveLearnerRank(totalAnswered, totalCorrect, totalDurationSeconds, 0, longestStreak)

  return {
    year,
    rangeStart,
    rangeEnd,
    availableYears: [currentYear, currentYear - 1],
    summary: {
      totalAnswered,
      totalCorrect,
      accuracyRate,
      totalDurationSeconds,
      rangeAnswered,
      rangeDurationSeconds,
      weekAnswered: rangeAnswered,
      weekDurationSeconds: rangeDurationSeconds,
      currentStreak: longestStreak,
      longestStreak,
      activeDays: daily.length,
      totalActiveDays: daily.length,
      wrongUnmasteredCount: 0,
      wrongMasteredCount: 0,
      favoriteCount: 0,
      examSubmittedCount: 0,
      ojSolvedCount: 0,
      ojSubmitCount: 0,
      growthScore: rank.growthScore,
      level: rank.level,
      levelTitle: rank.title,
      levelProgress: rank.progress,
      badgeTier: rank.badgeTier,
      badgeGroup: rank.badgeGroup,
      nextBadgeTier: rank.nextBadgeTier,
      badgeProgress: rank.badgeProgress,
    },
    daily,
  }
}
