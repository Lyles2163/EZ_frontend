// src/components/user/heatmapUtils.ts
/**
 * GitHub 风格学习贡献热力图纯算法与格式化工具。
 * 统一服务于「刷题数量」与「学习时长」双维度切换，保持周日对齐的 52/53 列网格。
 */
import type { DailyActivity } from '../../api/user'

export type HeatmapMetric = 'count' | 'duration'

export interface HeatmapCell {
  date: string
  inRange: boolean
  isFuture: boolean
  weekday: number
  count: number
  questionCount: number
  correctCount: number
  ojCount: number
  durationSeconds: number
  level: 0 | 1 | 2 | 3 | 4
}

export interface MonthLabel {
  label: string
  colIndex: number
}

export interface HeatmapGrid {
  weeks: HeatmapCell[][]
  months: MonthLabel[]
  maxMetricValue: number
  activeDays: number
  totalMetricValue: number
}

export type BadgeGroup = 'D' | 'C' | 'B' | 'A' | 'S' | 'SSR'

export type BadgeTier =
  | 'D-' | 'D' | 'D+'
  | 'C-' | 'C' | 'C+'
  | 'B-' | 'B' | 'B+'
  | 'A-' | 'A' | 'A+'
  | 'S-' | 'S' | 'S+'
  | 'SSR'

export const BADGE_TIER_LIST: readonly BadgeTier[] = [
  'D-', 'D', 'D+',
  'C-', 'C', 'C+',
  'B-', 'B', 'B+',
  'A-', 'A', 'A+',
  'S-', 'S', 'S+',
  'SSR',
] as const

export interface BadgeTierStyle {
  group: BadgeGroup
  /** 颜色语义名称：浅白 / 浅绿 / 中蓝 / 紫 / 红 / 金 */
  label: string
  text: string
  bg: string
  border: string
  glow: string
  /** 3D Lanyard 工牌左上角徽标专用金属渐变化绘色 */
  canvasFillStart: string
  canvasFillEnd: string
  canvasStroke: string
  canvasText: string
}

export interface LearnerRank {
  growthScore: number
  level: number
  code: string
  title: string
  subtitle: string
  accentColor: string
  nextTarget: number
  progress: number
  badgeTier: BadgeTier
  badgeGroup: BadgeGroup
  nextBadgeTier: BadgeTier | null
  badgeProgress: number
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const
const WEEKDAY_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const

function parseUtcDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1))
}

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function addUtcDays(date: Date, days: number): Date {
  const next = new Date(date.getTime())
  next.setUTCDate(next.getUTCDate() + days)
  return next
}

function todayIsoLocal(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * 将单日数值映射到 GitHub 0~4 级色阶。
 * 为避免仅做 1 题或学 3 分钟就误亮最高深色，刷题数基准下限为 4 题、时长基准下限为 30 分钟（1800 秒）。
 */
export function computeLevel(
  value: number,
  maxMetricValue: number,
  metric: HeatmapMetric,
): 0 | 1 | 2 | 3 | 4 {
  if (!Number.isFinite(value) || value <= 0) return 0
  const floor = metric === 'count' ? 4 : 1800
  const scale = Math.max(maxMetricValue, floor)
  const ratio = value / scale
  if (ratio <= 0.25) return 1
  if (ratio <= 0.5) return 2
  if (ratio <= 0.75) return 3
  return 4
}

export function buildHeatmapGrid(
  rangeStart: string,
  rangeEnd: string,
  daily: DailyActivity[],
  metric: HeatmapMetric,
  todayIso: string = todayIsoLocal(),
): HeatmapGrid {
  const startDate = parseUtcDate(rangeStart)
  const endDate = parseUtcDate(rangeEnd)

  const byDate = new Map<string, DailyActivity>()
  let maxMetricValue = 0
  let activeDays = 0
  let totalMetricValue = 0

  for (const item of daily) {
    if (item.date < rangeStart || item.date > rangeEnd) continue
    byDate.set(item.date, item)
    const val = metric === 'count' ? item.count : item.durationSeconds
    if (val > 0) {
      activeDays++
      totalMetricValue += val
      if (val > maxMetricValue) maxMetricValue = val
    }
  }

  // 对齐到起始周的周日与结束周的周六，保证每列固定 7 行
  const gridStart = addUtcDays(startDate, -startDate.getUTCDay())
  const gridEnd = addUtcDays(endDate, 6 - endDate.getUTCDay())

  const weeks: HeatmapCell[][] = []
  const months: MonthLabel[] = []
  let lastMonth = -1
  let lastLabelCol = -10

  let cursor = gridStart
  let colIndex = 0

  while (cursor.getTime() <= gridEnd.getTime()) {
    const week: HeatmapCell[] = []
    let monthAnchor: Date | null = null

    for (let weekday = 0; weekday < 7; weekday++) {
      const iso = formatUtcDate(cursor)
      const inRange = iso >= rangeStart && iso <= rangeEnd
      const record = inRange ? byDate.get(iso) : undefined
      const count = record?.count ?? 0
      const durationSeconds = record?.durationSeconds ?? 0
      const val = metric === 'count' ? count : durationSeconds

      if (inRange && monthAnchor === null) {
        monthAnchor = cursor
      }
      if (inRange && cursor.getUTCDate() === 1) {
        monthAnchor = cursor
      }

      week.push({
        date: iso,
        inRange,
        isFuture: iso > todayIso,
        weekday,
        count,
        questionCount: record?.questionCount ?? 0,
        correctCount: record?.correctCount ?? 0,
        ojCount: record?.ojCount ?? 0,
        durationSeconds,
        level: inRange ? computeLevel(val, maxMetricValue, metric) : 0,
      })

      cursor = addUtcDays(cursor, 1)
    }

    if (monthAnchor) {
      const month = monthAnchor.getUTCMonth()
      if (month !== lastMonth) {
        // 避免首列残缺月与次月标签贴得太近重叠
        if (colIndex - lastLabelCol >= 3) {
          months.push({ label: MONTH_SHORT[month]!, colIndex })
          lastLabelCol = colIndex
        } else if (months.length > 0) {
          months[months.length - 1] = { label: MONTH_SHORT[month]!, colIndex }
          lastLabelCol = colIndex
        }
        lastMonth = month
      }
    }

    weeks.push(week)
    colIndex++
  }

  return {
    weeks,
    months,
    maxMetricValue,
    activeDays,
    totalMetricValue,
  }
}

export interface DurationCountPart {
  value: number
  suffix: string
  decimals: number
}

export function splitStudyDuration(seconds: number): DurationCountPart[] {
  const safe = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0))
  if (safe === 0) return [{ value: 0, suffix: ' 分钟', decimals: 0 }]
  if (safe < 60) return [{ value: safe, suffix: ' 秒', decimals: 0 }]
  const totalMinutes = Math.round(safe / 60)
  if (totalMinutes < 60) return [{ value: totalMinutes, suffix: ' 分钟', decimals: 0 }]
  const hours = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  return mins > 0
    ? [
        { value: hours, suffix: ' 小时 ', decimals: 0 },
        { value: mins, suffix: ' 分钟', decimals: 0 },
      ]
    : [{ value: hours, suffix: ' 小时', decimals: 0 }]
}

export function formatStudyDuration(seconds: number): string {
  return splitStudyDuration(seconds)
    .map((p) => `${p.value}${p.suffix}`)
    .join('')
}

export function splitCompactDuration(seconds: number): DurationCountPart {
  const safe = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0))
  if (safe === 0) return { value: 0, suffix: 'm', decimals: 0 }
  if (safe < 60) return { value: safe, suffix: 's', decimals: 0 }
  const totalMinutes = Math.round(safe / 60)
  if (totalMinutes < 60) return { value: totalMinutes, suffix: 'm', decimals: 0 }
  const hours = Math.round((safe / 3600) * 10) / 10
  return { value: hours, suffix: 'h', decimals: Number.isInteger(hours) ? 0 : 1 }
}

export function formatCompactDuration(seconds: number): string {
  const part = splitCompactDuration(seconds)
  return `${part.value}${part.suffix}`
}

export function maskPhone(phone: string | null): string {
  if (!phone) return '未绑定'
  const clean = phone.trim()
  if (clean.length === 11) {
    return `${clean.slice(0, 3)}****${clean.slice(7)}`
  }
  if (clean.length >= 7) {
    return `${clean.slice(0, 3)}****${clean.slice(-3)}`
  }
  return clean
}

export function maskEmail(email: string | null): string {
  if (!email) return '未绑定'
  const clean = email.trim()
  const atIndex = clean.indexOf('@')
  if (atIndex <= 0) return clean
  const local = clean.slice(0, atIndex)
  const domain = clean.slice(atIndex)
  if (local.length <= 2) {
    return `${local.slice(0, 1)}***${domain}`
  }
  const keep = Math.min(2, local.length - 1)
  return `${local.slice(0, keep)}***${domain}`
}

export function formatWeekdayZh(isoDate: string): string {
  const d = parseUtcDate(isoDate)
  return WEEKDAY_ZH[d.getUTCDay()] ?? ''
}

export function formatDateTimeZh(epochMs: number | null): string {
  if (!epochMs || !Number.isFinite(epochMs)) return '暂无记录'
  const d = new Date(epochMs)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${y}-${m}-${day} ${hh}:${mm}`
}

export function formatDateOnlyZh(epochMs: number | null): string {
  if (!epochMs || !Number.isFinite(epochMs)) return '—'
  const d = new Date(epochMs)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}.${m}.${day}`
}

const LEVEL_TIERS = [
  { level: 1, minScore: 0, code: 'LV.1', title: '启航新人', subtitle: '迈出每日精进的第一步', accentColor: '#e4e4e7' },
  { level: 2, minScore: 30, code: 'LV.2', title: '刷题新星', subtitle: '开始建立稳定答题节奏', accentColor: '#86efac' },
  { level: 3, minScore: 80, code: 'LV.3', title: '勤学行者', subtitle: '日积月累夯实知识底座', accentColor: '#4ade80' },
  { level: 4, minScore: 160, code: 'LV.4', title: '破题先锋', subtitle: '核心题型逐步得心应手', accentColor: '#60a5fa' },
  { level: 5, minScore: 280, code: 'LV.5', title: '考点捕手', subtitle: '精准击穿高频易错考点', accentColor: '#3b82f6' },
  { level: 6, minScore: 450, code: 'LV.6', title: '逻辑锐士', subtitle: '解题推导与代码双向提速', accentColor: '#a78bfa' },
  { level: 7, minScore: 680, code: 'LV.7', title: '题海匠人', subtitle: '多科融会贯通，稳扎稳打', accentColor: '#c084fc' },
  { level: 8, minScore: 980, code: 'LV.8', title: '领航智者', subtitle: '高正确率与长线自律兼备', accentColor: '#f87171' },
  { level: 9, minScore: 1380, code: 'LV.9', title: '巅峰宗师', subtitle: '直面压轴难题游刃有余', accentColor: '#ef4444' },
  { level: 10, minScore: 1900, code: 'LV.10', title: '登峰传奇', subtitle: '以长期主义沉淀硬核实力', accentColor: '#fbbf24' },
] as const

const BADGE_TIERS: ReadonlyArray<{ tier: BadgeTier; group: BadgeGroup; minScore: number }> = [
  { tier: 'D-', group: 'D', minScore: 0 },
  { tier: 'D', group: 'D', minScore: 20 },
  { tier: 'D+', group: 'D', minScore: 50 },
  { tier: 'C-', group: 'C', minScore: 90 },
  { tier: 'C', group: 'C', minScore: 145 },
  { tier: 'C+', group: 'C', minScore: 215 },
  { tier: 'B-', group: 'B', minScore: 300 },
  { tier: 'B', group: 'B', minScore: 400 },
  { tier: 'B+', group: 'B', minScore: 520 },
  { tier: 'A-', group: 'A', minScore: 660 },
  { tier: 'A', group: 'A', minScore: 820 },
  { tier: 'A+', group: 'A', minScore: 1000 },
  { tier: 'S-', group: 'S', minScore: 1220 },
  { tier: 'S', group: 'S', minScore: 1480 },
  { tier: 'S+', group: 'S', minScore: 1780 },
  { tier: 'SSR', group: 'SSR', minScore: 2150 },
]

export function normalizeBadgeGroup(raw: string | null | undefined): BadgeGroup {
  const upper = (raw || 'D').trim().toUpperCase()
  if (upper.startsWith('SSR')) return 'SSR'
  const first = upper.charAt(0)
  if (first === 'C' || first === 'B' || first === 'A' || first === 'S' || first === 'D') {
    return first
  }
  return 'D'
}

/**
 * 工牌 6 大色系令牌：浅白 D、浅绿 C、中蓝 B、紫 A、红 S、金 SSR，兼顾暗/亮主题对比度与 3D 卡面印刷质感。
 */
export function getBadgeTierStyle(
  groupOrTier: BadgeGroup | BadgeTier | string,
  theme: 'dark' | 'light' = 'dark',
): BadgeTierStyle {
  const group = normalizeBadgeGroup(groupOrTier)
  const isLight = theme === 'light'
  switch (group) {
    case 'D':
      return {
        group: 'D',
        label: '浅白',
        text: isLight ? '#475569' : '#f4f4f5',
        bg: isLight ? '#f8fafc' : 'rgba(244, 244, 245, 0.13)',
        border: isLight ? '#cbd5e1' : 'rgba(244, 244, 245, 0.38)',
        glow: 'rgba(244, 244, 245, 0.25)',
        canvasFillStart: isLight ? '#ffffff' : 'rgba(244, 244, 245, 0.20)',
        canvasFillEnd: isLight ? '#e2e8f0' : 'rgba(212, 212, 216, 0.08)',
        canvasStroke: isLight ? '#94a3b8' : 'rgba(244, 244, 245, 0.65)',
        canvasText: isLight ? '#334155' : '#fafafa',
      }
    case 'C':
      return {
        group: 'C',
        label: '浅绿',
        text: isLight ? '#15803d' : '#86efac',
        bg: isLight ? '#dcfce7' : 'rgba(134, 239, 172, 0.14)',
        border: isLight ? '#86efac' : 'rgba(134, 239, 172, 0.45)',
        glow: 'rgba(74, 222, 128, 0.28)',
        canvasFillStart: isLight ? '#dcfce7' : 'rgba(74, 222, 128, 0.26)',
        canvasFillEnd: isLight ? '#bbf7d0' : 'rgba(22, 163, 74, 0.12)',
        canvasStroke: isLight ? '#22c55e' : '#86efac',
        canvasText: isLight ? '#166534' : '#bbf7d0',
      }
    case 'B':
      return {
        group: 'B',
        label: '中蓝',
        text: isLight ? '#1d4ed8' : '#60a5fa',
        bg: isLight ? '#dbeafe' : 'rgba(59, 130, 246, 0.17)',
        border: isLight ? '#60a5fa' : 'rgba(96, 165, 250, 0.50)',
        glow: 'rgba(59, 130, 246, 0.32)',
        canvasFillStart: isLight ? '#dbeafe' : 'rgba(59, 130, 246, 0.30)',
        canvasFillEnd: isLight ? '#bfdbfe' : 'rgba(37, 99, 235, 0.14)',
        canvasStroke: isLight ? '#3b82f6' : '#60a5fa',
        canvasText: isLight ? '#1e40af' : '#bfdbfe',
      }
    case 'A':
      return {
        group: 'A',
        label: '紫',
        text: isLight ? '#7e22ce' : '#c084fc',
        bg: isLight ? '#f3e8ff' : 'rgba(168, 85, 247, 0.19)',
        border: isLight ? '#c084fc' : 'rgba(192, 132, 252, 0.54)',
        glow: 'rgba(168, 85, 247, 0.36)',
        canvasFillStart: isLight ? '#f3e8ff' : 'rgba(168, 85, 247, 0.34)',
        canvasFillEnd: isLight ? '#e9d5ff' : 'rgba(126, 34, 206, 0.16)',
        canvasStroke: isLight ? '#9333ea' : '#d8b4fe',
        canvasText: isLight ? '#6b21a8' : '#f3e8ff',
      }
    case 'S':
      return {
        group: 'S',
        label: '红',
        text: isLight ? '#dc2626' : '#f87171',
        bg: isLight ? '#fee2e2' : 'rgba(239, 68, 68, 0.20)',
        border: isLight ? '#f87171' : 'rgba(248, 113, 113, 0.56)',
        glow: 'rgba(239, 68, 68, 0.38)',
        canvasFillStart: isLight ? '#fee2e2' : 'rgba(239, 68, 68, 0.36)',
        canvasFillEnd: isLight ? '#fecaca' : 'rgba(185, 28, 28, 0.18)',
        canvasStroke: isLight ? '#ef4444' : '#fca5a5',
        canvasText: isLight ? '#991b1b' : '#fee2e2',
      }
    case 'SSR':
      return {
        group: 'SSR',
        label: '金',
        text: isLight ? '#b45309' : '#fde68a',
        bg: isLight ? '#fef3c7' : 'rgba(245, 158, 11, 0.22)',
        border: isLight ? '#f59e0b' : 'rgba(251, 191, 36, 0.72)',
        glow: 'rgba(245, 158, 11, 0.48)',
        canvasFillStart: '#fde68a',
        canvasFillEnd: '#d97706',
        canvasStroke: '#fef08a',
        canvasText: '#1c1917',
      }
  }
}

export function computeGrowthScore(
  totalAnswered: number,
  totalCorrect = 0,
  totalDurationSeconds = 0,
  ojSolvedCount = 0,
  longestStreak = 0,
): number {
  return (
    Math.max(0, Math.floor(totalAnswered)) * 2 +
    Math.max(0, Math.floor(totalCorrect)) +
    Math.floor(Math.max(0, totalDurationSeconds) / 120) +
    Math.max(0, Math.floor(ojSolvedCount)) * 15 +
    Math.max(0, Math.floor(longestStreak)) * 5
  )
}

/** 与后端 LearnerRankCalculator 完全同口径：1~10 级 + 16 阶工牌等级（D-..SSR） */
export function resolveLearnerRank(
  totalAnswered: number,
  totalCorrect = 0,
  totalDurationSeconds = 0,
  ojSolvedCount = 0,
  longestStreak = 0,
): LearnerRank {
  const score = computeGrowthScore(
    totalAnswered,
    totalCorrect,
    totalDurationSeconds,
    ojSolvedCount,
    longestStreak,
  )

  let lvIdx = 0
  for (let i = 0; i < LEVEL_TIERS.length; i++) {
    if (score >= LEVEL_TIERS[i]!.minScore) lvIdx = i
  }
  const lv = LEVEL_TIERS[lvIdx]!
  const nextLv = LEVEL_TIERS[lvIdx + 1]
  const progress = nextLv
    ? Math.max(0, Math.min(100, Math.floor(((score - lv.minScore) * 100) / (nextLv.minScore - lv.minScore))))
    : 100

  let bIdx = 0
  for (let i = 0; i < BADGE_TIERS.length; i++) {
    if (score >= BADGE_TIERS[i]!.minScore) bIdx = i
  }
  const badge = BADGE_TIERS[bIdx]!
  const nextBadge = BADGE_TIERS[bIdx + 1]
  const badgeProgress = nextBadge
    ? Math.max(0, Math.min(100, Math.floor(((score - badge.minScore) * 100) / (nextBadge.minScore - badge.minScore))))
    : 100

  return {
    growthScore: score,
    level: lv.level,
    code: lv.code,
    title: lv.title,
    subtitle: lv.subtitle,
    accentColor: lv.accentColor,
    nextTarget: nextLv ? nextLv.minScore : lv.minScore,
    progress,
    badgeTier: badge.tier,
    badgeGroup: badge.group,
    nextBadgeTier: nextBadge ? nextBadge.tier : null,
    badgeProgress,
  }
}

export function resolveLearnerRankFromSummary(summary: {
  totalAnswered: number
  totalCorrect: number
  totalDurationSeconds: number
  ojSolvedCount: number
  longestStreak: number
  growthScore?: number
  level?: number
  levelTitle?: string
  levelProgress?: number
  badgeTier?: string
  badgeGroup?: string
  nextBadgeTier?: string | null
  badgeProgress?: number
}): LearnerRank {
  const computed = resolveLearnerRank(
    summary.totalAnswered,
    summary.totalCorrect,
    summary.totalDurationSeconds,
    summary.ojSolvedCount,
    summary.longestStreak,
  )
  if (!summary.level || !summary.badgeTier) {
    return computed
  }
  const clampedLv = Math.max(1, Math.min(10, summary.level))
  const tierMeta = LEVEL_TIERS[clampedLv - 1] ?? LEVEL_TIERS[0]!
  const badgeTier = (BADGE_TIER_LIST.includes(summary.badgeTier as BadgeTier)
    ? summary.badgeTier
    : computed.badgeTier) as BadgeTier
  const badgeGroup = normalizeBadgeGroup(summary.badgeGroup ?? badgeTier)
  return {
    ...computed,
    growthScore: summary.growthScore ?? computed.growthScore,
    level: clampedLv,
    code: `LV.${clampedLv}`,
    title: summary.levelTitle || tierMeta.title,
    subtitle: tierMeta.subtitle,
    accentColor: tierMeta.accentColor,
    progress: summary.levelProgress ?? computed.progress,
    badgeTier,
    badgeGroup,
    nextBadgeTier: (summary.nextBadgeTier as BadgeTier | null | undefined) ?? computed.nextBadgeTier,
    badgeProgress: summary.badgeProgress ?? computed.badgeProgress,
  }
}
