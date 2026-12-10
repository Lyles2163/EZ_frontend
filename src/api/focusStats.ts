// src/api/focusStats.ts
import { request } from './request'

export type FocusRangeType = 'day' | 'week' | 'month' | 'custom'
export type FocusSourceType = 'STUDY' | 'DRILL' | 'OJ' | 'ASSIGNMENT'

export interface FocusSliceVO {
  topic: string
  sourceType: FocusSourceType
  durationSeconds: number
  percentage: number
  sessionCount: number
}

export interface FocusRecordVO {
  id: number | null
  topic: string
  sourceType: FocusSourceType
  durationSeconds: number
  occurredAt: number | null
  deletable: boolean
}

export interface FocusDistributionVO {
  rangeType: FocusRangeType
  startDate: string
  endDate: string
  rangeLabel: string
  totalDurationSeconds: number
  totalSessions: number
  slices: FocusSliceVO[]
  records: FocusRecordVO[]
}

export interface CreateFocusSessionReq {
  topic: string
  durationSeconds: number
  occurredDate?: string
}

// ==================== REST 接口 ====================

const BASE = '/practice/stats/focus'

export function fetchFocusDistribution(params: {
  rangeType: FocusRangeType
  date?: string
  startDate?: string
  endDate?: string
}): Promise<FocusDistributionVO> {
  const qs = new URLSearchParams({ rangeType: params.rangeType })
  if (params.date) qs.set('date', params.date)
  if (params.startDate) qs.set('startDate', params.startDate)
  if (params.endDate) qs.set('endDate', params.endDate)
  return request<FocusDistributionVO>(`${BASE}/distribution?${qs.toString()}`)
}

export function createFocusSession(req: CreateFocusSessionReq): Promise<FocusRecordVO> {
  return request<FocusRecordVO>(`${BASE}/sessions`, { method: 'POST', body: req })
}

export function deleteFocusSession(sessionId: number): Promise<null> {
  return request<null>(`${BASE}/sessions/${sessionId}`, { method: 'DELETE' })
}

// ==================== 配色板（贴合截图柔和清透的番茄统计色系） ====================

export const FOCUS_PIE_COLORS: readonly string[] = [
  '#f87b92', // 珊瑚粉（背政治）
  '#7ec9c3', // 薄荷青（看高数网课）
  '#bceef0', // 冰川浅青（英语练习题）
  '#7fa8ae', // 静谧灰蓝（看英语单词网课）
  '#f7ce98', // 奶杏暖橙（整理英语错题）
  '#9381ea', // 丁香紫（学数据结构）
  '#dbd6f7', // 雾紫（阅读理解）
  '#d8d3c8', // 暖沙灰（复习单词）
  '#52b4ea', // 晴空蓝（复习高数错题）
  '#f59e0b', // 琥珀金
]

export function focusSliceColor(index: number): string {
  return FOCUS_PIE_COLORS[index % FOCUS_PIE_COLORS.length]!
}

// ==================== 格式化与日期步进纯工具 ====================

export function todayIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function shiftAnchorDate(
  rangeType: FocusRangeType,
  anchorIso: string,
  delta: -1 | 1,
): string {
  const parts = anchorIso.split('-').map(Number)
  const y = parts[0] || new Date().getFullYear()
  const m = (parts[1] || 1) - 1
  const d = parts[2] || 1
  const dt = new Date(y, m, d)
  if (rangeType === 'week') {
    dt.setDate(dt.getDate() + delta * 7)
  } else if (rangeType === 'month') {
    dt.setDate(1)
    dt.setMonth(dt.getMonth() + delta)
  } else {
    dt.setDate(dt.getDate() + delta)
  }
  return todayIsoDate(dt)
}

/** 紧凑中文时长（如 1小时59分 / 48分钟 / 20分钟） */
export function formatFocusDurationZh(rawSeconds: number | null | undefined): string {
  const sec = Math.max(0, Math.floor(rawSeconds ?? 0))
  const totalMins = Math.round(sec / 60)
  if (sec > 0 && totalMins === 0) return '1分钟'
  if (totalMins === 0) return '0分钟'
  const h = Math.floor(totalMins / 60)
  const m = totalMins % 60
  if (h <= 0) return `${m}分钟`
  return m > 0 ? `${h}小时${m}分` : `${h}小时`
}

/** 底部总计文案（如 总计 8 小时 57 分钟 / 总计 48 分钟） */
export function formatTotalFocusDurationZh(rawSeconds: number | null | undefined): string {
  const sec = Math.max(0, Math.floor(rawSeconds ?? 0))
  const totalMins = Math.round(sec / 60)
  if (totalMins === 0) return '总计 0 分钟'
  const h = Math.floor(totalMins / 60)
  const m = totalMins % 60
  if (h <= 0) return `总计 ${m} 分钟`
  return m > 0 ? `总计 ${h} 小时 ${m} 分钟` : `总计 ${h} 小时`
}

export function sourceTypeLabel(src: FocusSourceType): string {
  switch (src) {
    case 'STUDY': return '专注打卡'
    case 'DRILL': return '题库刷题'
    case 'OJ': return '编程题 OJ'
    case 'ASSIGNMENT': return '班级练习'
  }
}

// ==================== 饼图弧线与防碰撞折线标注纯算法 ====================

export interface PieSliceGeometry {
  index: number
  slice: FocusSliceVO
  color: string
  isFullCircle: boolean
  pathD: string
  startAngle: number
  endAngle: number
  midAngle: number
  /** 扇区内部主题名坐标（扇区过窄时 showInnerLabel = false 避免文字重叠） */
  innerX: number
  innerY: number
  showInnerLabel: boolean
  /** 外部折线引出标注三点坐标：(p1 扇区边缘内侧) -> (p2 折点) -> (p3 文字起点) */
  p1x: number
  p1y: number
  p2x: number
  p2y: number
  p3x: number
  p3y: number
  side: 'left' | 'right'
  durationText: string
}

export function computePieChartLayout(
  slices: FocusSliceVO[],
  cx: number,
  cy: number,
  radius: number,
): PieSliceGeometry[] {
  const valid = slices.filter(s => s.durationSeconds > 0)
  if (valid.length === 0) return []

  const total = valid.reduce((sum, s) => sum + s.durationSeconds, 0)
  if (total <= 0) return []

  // 从正上方 -90° (-π/2) 顺时针绘制，与参考截图一致
  let cursor = -Math.PI / 2
  const items: PieSliceGeometry[] = valid.map((slice, index) => {
    const frac = slice.durationSeconds / total
    const sweep = frac * Math.PI * 2
    const startAngle = cursor
    const endAngle = cursor + sweep
    const midAngle = startAngle + sweep / 2
    cursor = endAngle

    const isFullCircle = valid.length === 1 || frac >= 0.999
    let pathD = ''
    if (!isFullCircle) {
      const sx = cx + radius * Math.cos(startAngle)
      const sy = cy + radius * Math.sin(startAngle)
      const ex = cx + radius * Math.cos(endAngle)
      const ey = cy + radius * Math.sin(endAngle)
      const largeArc = sweep > Math.PI ? 1 : 0
      pathD = `M ${cx} ${cy} L ${sx.toFixed(2)} ${sy.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${ex.toFixed(2)} ${ey.toFixed(2)} Z`
    }

    const innerR = radius * 0.6
    const innerX = cx + innerR * Math.cos(midAngle)
    const innerY = cy + innerR * Math.sin(midAngle)
    const showInnerLabel = sweep >= 0.42 // 约 >= 24° 才在扇区内部显示标题，窄扇区靠悬停与底部图例展示，杜绝叠字

    const cosM = Math.cos(midAngle)
    const sinM = Math.sin(midAngle)
    const side: 'left' | 'right' = cosM >= 0 ? 'right' : 'left'

    const p1x = cx + radius * 0.84 * cosM
    const p1y = cy + radius * 0.84 * sinM
    const p2x = cx + (radius + 18) * cosM
    const p2y = cy + (radius + 18) * sinM
    const p3x = side === 'right' ? cx + radius + 42 : cx - radius - 42
    const p3y = p2y

    return {
      index,
      slice,
      color: focusSliceColor(index),
      isFullCircle,
      pathD,
      startAngle,
      endAngle,
      midAngle,
      innerX,
      innerY,
      showInnerLabel,
      p1x,
      p1y,
      p2x,
      p2y,
      p3x,
      p3y,
      side,
      durationText: formatFocusDurationZh(slice.durationSeconds),
    }
  })

  // 对左右两侧的折线引出标签分别做纵向防碰撞推开（最小间距 22px）
  const resolveSide = (side: 'left' | 'right') => {
    const group = items.filter(it => it.side === side).sort((a, b) => a.p3y - b.p3y)
    const minGap = 22
    const topBound = cy - radius - 22
    const bottomBound = cy + radius + 24

    for (let i = 1; i < group.length; i++) {
      const prev = group[i - 1]!
      const cur = group[i]!
      if (cur.p3y - prev.p3y < minGap) {
        cur.p3y = prev.p3y + minGap
      }
    }
    // 若底部越界，回压向上平移
    if (group.length > 0 && group[group.length - 1]!.p3y > bottomBound) {
      let overflow = group[group.length - 1]!.p3y - bottomBound
      for (let i = group.length - 1; i >= 0; i--) {
        group[i]!.p3y -= overflow
        if (i > 0 && group[i]!.p3y - group[i - 1]!.p3y < minGap) {
          overflow = minGap - (group[i]!.p3y - group[i - 1]!.p3y)
        } else {
          break
        }
      }
    }
    for (const it of group) {
      it.p3y = Math.max(topBound, Math.min(bottomBound, it.p3y))
      it.p2y = it.p3y
    }
  }

  resolveSide('right')
  resolveSide('left')
  return items
}
