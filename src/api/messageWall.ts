// src/api/messageWall.ts
import { request } from './request'

export type WallNoteColor = 'yellow' | 'purple' | 'pink' | 'blue' | 'orange' | 'green'
export type WallCardStyle = 'NORMAL' | 'FEATURED' | 'MILESTONE'

export interface WallNoteVO {
  id: number
  authorId: number
  authorName: string
  authorAvatarUrl: string | null
  anonymous: boolean
  content: string
  color: WallNoteColor
  posX: number
  posY: number
  rotation: number
  cardStyle: WallCardStyle
  featured: boolean
  likeCount: number
  likedByMe: boolean
  replyCount: number
  reportedByMe: boolean
  canMove: boolean
  canDelete: boolean
  createdAt: number | null
}

export interface WallOverviewVO {
  notes: WallNoteVO[]
  totalCount: number
  featuredIds: number[]
  isAdmin: boolean
}

export interface WallLikeVO {
  noteId: number
  liked: boolean
  likeCount: number
}

export interface WallReplyVO {
  id: number
  noteId: number
  authorId: number
  authorName: string
  authorAvatarUrl: string | null
  replyToReplyId: number | null
  replyToUserId: number | null
  replyToUserName: string | null
  content: string
  canDelete: boolean
  createdAt: number | null
}

export interface WallReportVO {
  noteId: number
  reported: boolean
  reportCount: number
}

export interface CreateWallNoteReq {
  content: string
  color: WallNoteColor
  posX?: number | null
  posY?: number | null
  anonymous?: boolean
  anonymousName?: string
  cardStyle?: WallCardStyle
}

// ==================== REST 接口 ====================

const BASE = '/practice/wall'

export function fetchWallOverview(): Promise<WallOverviewVO> {
  return request<WallOverviewVO>(`${BASE}/notes`)
}

export function createWallNote(req: CreateWallNoteReq): Promise<WallNoteVO> {
  return request<WallNoteVO>(`${BASE}/notes`, { method: 'POST', body: req })
}

export function moveWallNote(noteId: number, posX: number, posY: number): Promise<WallNoteVO> {
  return request<WallNoteVO>(`${BASE}/notes/${noteId}/position`, {
    method: 'PUT',
    body: { posX: Math.round(posX), posY: Math.round(posY) },
  })
}

export function deleteWallNote(noteId: number): Promise<null> {
  return request<null>(`${BASE}/notes/${noteId}`, { method: 'DELETE' })
}

export function toggleWallNoteLike(noteId: number): Promise<WallLikeVO> {
  return request<WallLikeVO>(`${BASE}/notes/${noteId}/like`, { method: 'POST' })
}

export function toggleWallNoteFeatured(
  noteId: number,
  featured?: boolean,
  cardStyle?: WallCardStyle,
): Promise<WallNoteVO> {
  return request<WallNoteVO>(`${BASE}/notes/${noteId}/featured`, {
    method: 'PUT',
    body: { featured, cardStyle },
  })
}

export function reportWallNote(noteId: number, reason: string): Promise<WallReportVO> {
  return request<WallReportVO>(`${BASE}/notes/${noteId}/report`, {
    method: 'POST',
    body: { reason },
  })
}

export function fetchWallReplies(noteId: number): Promise<WallReplyVO[]> {
  return request<WallReplyVO[]>(`${BASE}/notes/${noteId}/replies`)
}

export function createWallReply(
  noteId: number,
  content: string,
  replyToReplyId?: number | null,
): Promise<WallReplyVO> {
  return request<WallReplyVO>(`${BASE}/notes/${noteId}/replies`, {
    method: 'POST',
    body: { content, replyToReplyId: replyToReplyId ?? null },
  })
}

export function deleteWallReply(replyId: number): Promise<null> {
  return request<null>(`${BASE}/replies/${replyId}`, { method: 'DELETE' })
}

// ==================== 便签纸色系统（参考 ExamCraft 粉彩便签 + 折角阴影） ====================

export interface StickyPalette {
  value: WallNoteColor
  label: string
  paper: string
  fold: string
  border: string
  swatch: string
}

export const WALL_COLOR_PALETTES: StickyPalette[] = [
  {
    value: 'yellow',
    label: '暖阳黄',
    paper: '#fef08a',
    fold: '#eab308',
    border: 'rgba(202, 138, 4, 0.25)',
    swatch: '#fde047',
  },
  {
    value: 'orange',
    label: '蜜桃橙',
    paper: '#fed7aa',
    fold: '#fb923c',
    border: 'rgba(234, 88, 12, 0.22)',
    swatch: '#fdba74',
  },
  {
    value: 'green',
    label: '薄荷绿',
    paper: '#bbf7d0',
    fold: '#4ade80',
    border: 'rgba(22, 163, 74, 0.22)',
    swatch: '#86efac',
  },
  {
    value: 'blue',
    label: '晴空蓝',
    paper: '#bfdbfe',
    fold: '#60a5fa',
    border: 'rgba(37, 99, 235, 0.22)',
    swatch: '#93c5fd',
  },
  {
    value: 'purple',
    label: '薰衣草',
    paper: '#e9d5ff',
    fold: '#c084fc',
    border: 'rgba(147, 51, 234, 0.22)',
    swatch: '#d8b4fe',
  },
  {
    value: 'pink',
    label: '樱花粉',
    paper: '#fbcfe8',
    fold: '#f472b6',
    border: 'rgba(219, 39, 119, 0.22)',
    swatch: '#f9a8d4',
  },
]

const PALETTE_BY_KEY = new Map<WallNoteColor, StickyPalette>(
  WALL_COLOR_PALETTES.map(p => [p.value, p]),
)

export function getStickyPalette(color: string | null | undefined, cardStyle?: string): StickyPalette {
  if (cardStyle === 'MILESTONE') {
    return {
      value: 'yellow',
      label: '羊皮纪念纸',
      paper: '#fdf6e3',
      fold: '#d97706',
      border: 'rgba(217, 119, 6, 0.42)',
      swatch: '#f59e0b',
    }
  }
  return PALETTE_BY_KEY.get((color ?? 'yellow') as WallNoteColor) ?? WALL_COLOR_PALETTES[0]!
}

// ==================== 无限画布空间几何与视口虚拟化纯函数 ====================

export const WALL_MIN_ZOOM = 0.35
export const WALL_MAX_ZOOM = 2.0
export const WALL_NOTE_WIDTH = 224

export function clampWallZoom(z: number): number {
  if (!Number.isFinite(z)) return 1
  return Math.max(WALL_MIN_ZOOM, Math.min(WALL_MAX_ZOOM, Math.round(z * 100) / 100))
}

/**
 * 画布坐标映射约定：
 * 屏幕中心 (vw/2, vh/2) 对应世界坐标 (-camX/zoom, -camY/zoom)。
 * 画布容器应用 transform: translate3d(vw/2 + camX, vh/2 + camY, 0) scale(zoom)。
 */
export function screenToWorld(
  clientX: number,
  clientY: number,
  viewportW: number,
  viewportH: number,
  camX: number,
  camY: number,
  zoom: number,
): { x: number; y: number } {
  return {
    x: Math.round((clientX - viewportW / 2 - camX) / zoom),
    y: Math.round((clientY - viewportH / 2 - camY) / zoom),
  }
}

export function cameraForWorldCenter(
  worldX: number,
  worldY: number,
  zoom: number,
): { camX: number; camY: number } {
  return {
    camX: -worldX * zoom,
    camY: -worldY * zoom,
  }
}

export function isNoteVisibleInViewport(
  posX: number,
  posY: number,
  viewportW: number,
  viewportH: number,
  camX: number,
  camY: number,
  zoom: number,
  marginPx = 320,
): boolean {
  const sx = viewportW / 2 + camX + posX * zoom
  const sy = viewportH / 2 + camY + posY * zoom
  const halfW = (WALL_NOTE_WIDTH * zoom) / 2
  const approxHalfH = 220 * zoom
  return (
    sx + halfW >= -marginPx &&
    sx - halfW <= viewportW + marginPx &&
    sy + approxHalfH >= -marginPx &&
    sy - approxHalfH <= viewportH + marginPx
  )
}

export function formatWallTimestamp(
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
  const now = new Date(nowMs)
  if (d.getFullYear() === now.getFullYear()) {
    return `${d.getMonth() + 1}月${d.getDate()}日`
  }
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}
