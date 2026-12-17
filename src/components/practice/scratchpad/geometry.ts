// src/components/practice/scratchpad/geometry.ts

import {
  AUTO_INK_COLOR,
  DEFAULT_WINDOW_HEIGHT,
  DEFAULT_WINDOW_WIDTH,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  MOBILE_BREAKPOINT,
  VIEWPORT_MARGIN,
  type Point,
  type ResizeEdge,
  type ShapeTool,
  type ViewportSize,
  type WindowRect,
} from './types'

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface EditableTargetLike {
  tagName?: string
  isContentEditable?: boolean
  closest?: (selector: string) => unknown
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min
  return Math.min(Math.max(value, min), max)
}

function sanitizeViewport(viewport: ViewportSize): ViewportSize {
  const width = Number.isFinite(viewport.width) && viewport.width > 0 ? viewport.width : 1280
  const height = Number.isFinite(viewport.height) && viewport.height > 0 ? viewport.height : 800
  return { width, height }
}

/**
 * 计算草稿纸初次打开时的默认窗口位置与尺寸：
 * - 桌面端默认 460x340 停靠右下角（保留 24px 边距）
 * - 移动端（<= 680px）占满可用宽度，高度约 52vh 且不超过 340px
 */
export function computeDefaultWindowRect(viewport: ViewportSize): WindowRect {
  const vp = sanitizeViewport(viewport)
  if (vp.width <= MOBILE_BREAKPOINT) {
    const width = Math.max(240, Math.min(DEFAULT_WINDOW_WIDTH, vp.width - VIEWPORT_MARGIN * 2))
    const targetHeight = Math.round(vp.height * 0.52)
    const height = Math.max(
      Math.min(MIN_WINDOW_HEIGHT, vp.height - VIEWPORT_MARGIN * 2),
      Math.min(DEFAULT_WINDOW_HEIGHT, targetHeight, vp.height - VIEWPORT_MARGIN * 2),
    )
    return clampWindowRect(
      {
        x: Math.round((vp.width - width) / 2),
        y: Math.max(VIEWPORT_MARGIN, vp.height - height - VIEWPORT_MARGIN),
        width,
        height,
      },
      vp,
    )
  }

  const edgePad = 24
  const width = Math.min(DEFAULT_WINDOW_WIDTH, Math.max(MIN_WINDOW_WIDTH, vp.width - VIEWPORT_MARGIN * 2))
  const height = Math.min(DEFAULT_WINDOW_HEIGHT, Math.max(MIN_WINDOW_HEIGHT, vp.height - VIEWPORT_MARGIN * 2))
  return clampWindowRect(
    {
      x: vp.width - width - edgePad,
      y: vp.height - height - edgePad,
      width,
      height,
    },
    vp,
  )
}

/**
 * 将悬浮窗口位置和宽高约束在视口安全区内，确保标题栏与主体始终可见且可抓握。
 */
export function clampWindowRect(rect: WindowRect, viewport: ViewportSize): WindowRect {
  const vp = sanitizeViewport(viewport)
  const maxWidth = Math.max(200, vp.width - VIEWPORT_MARGIN * 2)
  const maxHeight = Math.max(180, vp.height - VIEWPORT_MARGIN * 2)
  const minWidth = Math.min(MIN_WINDOW_WIDTH, maxWidth)
  const minHeight = Math.min(MIN_WINDOW_HEIGHT, maxHeight)

  const width = Math.round(clamp(Number.isFinite(rect.width) ? rect.width : DEFAULT_WINDOW_WIDTH, minWidth, maxWidth))
  const height = Math.round(
    clamp(Number.isFinite(rect.height) ? rect.height : DEFAULT_WINDOW_HEIGHT, minHeight, maxHeight),
  )

  const maxX = Math.max(VIEWPORT_MARGIN, vp.width - width - VIEWPORT_MARGIN)
  const maxY = Math.max(VIEWPORT_MARGIN, vp.height - height - VIEWPORT_MARGIN)
  const x = Math.round(clamp(Number.isFinite(rect.x) ? rect.x : VIEWPORT_MARGIN, VIEWPORT_MARGIN, maxX))
  const y = Math.round(clamp(Number.isFinite(rect.y) ? rect.y : VIEWPORT_MARGIN, VIEWPORT_MARGIN, maxY))

  return { x, y, width, height }
}

/**
 * 按指定拖拽边/角缩放窗口，同时锁定对侧锚点，防止到达最小尺寸或视口边缘时发生位移漂移。
 */
export function resizeWindowRect(
  startRect: WindowRect,
  edge: ResizeEdge,
  dx: number,
  dy: number,
  viewport: ViewportSize,
): WindowRect {
  const vp = sanitizeViewport(viewport)
  const maxWidth = Math.max(200, vp.width - VIEWPORT_MARGIN * 2)
  const maxHeight = Math.max(180, vp.height - VIEWPORT_MARGIN * 2)
  const minWidth = Math.min(MIN_WINDOW_WIDTH, maxWidth)
  const minHeight = Math.min(MIN_WINDOW_HEIGHT, maxHeight)

  const left0 = startRect.x
  const right0 = startRect.x + startRect.width
  const top0 = startRect.y
  const bottom0 = startRect.y + startRect.height

  let left = left0
  let right = right0
  let top = top0
  let bottom = bottom0

  if (edge.includes('e')) {
    const maxRight = vp.width - VIEWPORT_MARGIN
    right = clamp(right0 + dx, left0 + minWidth, maxRight)
  }
  if (edge.includes('w')) {
    const maxLeft = right0 - minWidth
    left = clamp(left0 + dx, VIEWPORT_MARGIN, maxLeft)
  }
  if (edge.includes('s')) {
    const maxBottom = vp.height - VIEWPORT_MARGIN
    bottom = clamp(bottom0 + dy, top0 + minHeight, maxBottom)
  }
  if (edge.includes('n')) {
    const maxTop = bottom0 - minHeight
    top = clamp(top0 + dy, VIEWPORT_MARGIN, maxTop)
  }

  return {
    x: Math.round(left),
    y: Math.round(top),
    width: Math.round(right - left),
    height: Math.round(bottom - top),
  }
}

/**
 * 自由手绘点抽稀：过滤距离过近的冗余采样点，兼顾线条流畅度与本地存储体积。
 */
export function shouldAppendPoint(prev: Point, next: Point, minDistance = 1.5): boolean {
  const dx = next.x - prev.x
  const dy = next.y - prev.y
  return dx * dx + dy * dy >= minDistance * minDistance
}

/**
 * 绘制基础形状时，按住 Shift 约束比例或角度：
 * - rect / ellipse：锁定 1:1 正方形/正圆
 * - line / arrow：吸附到最近 45° 方向
 */
export function constrainShapeEnd(
  kind: ShapeTool,
  start: Point,
  end: Point,
  shiftKey: boolean,
): Point {
  if (!shiftKey) return { x: end.x, y: end.y }

  const dx = end.x - start.x
  const dy = end.y - start.y

  if (kind === 'rect' || kind === 'ellipse') {
    const side = Math.max(Math.abs(dx), Math.abs(dy))
    return {
      x: start.x + (dx < 0 ? -side : side),
      y: start.y + (dy < 0 ? -side : side),
    }
  }

  const dist = Math.hypot(dx, dy)
  if (dist === 0) return { x: start.x, y: start.y }
  const angle = Math.atan2(dy, dx)
  const step = Math.PI / 4
  const snapped = Math.round(angle / step) * step
  return {
    x: start.x + Math.cos(snapped) * dist,
    y: start.y + Math.sin(snapped) * dist,
  }
}

export function normalizeBox(start: Point, end: Point): Box {
  const x = Math.min(start.x, end.x)
  const y = Math.min(start.y, end.y)
  return {
    x,
    y,
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  }
}

/**
 * 计算箭头尖端两翼端点；若起点与终点重合则返回 null。
 */
export function computeArrowHead(
  start: Point,
  end: Point,
  strokeWidth: number,
): [Point, Point] | null {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const length = Math.hypot(dx, dy)
  if (length < 0.5) return null

  const angle = Math.atan2(dy, dx)
  const headLen = Math.min(length * 0.65, Math.max(10, strokeWidth * 3.2))
  const spread = Math.PI / 6.2 // ~29°

  return [
    {
      x: end.x - headLen * Math.cos(angle - spread),
      y: end.y - headLen * Math.sin(angle - spread),
    },
    {
      x: end.x - headLen * Math.cos(angle + spread),
      y: end.y - headLen * Math.sin(angle + spread),
    },
  ]
}

/**
 * 解析实际渲染颜色：'auto' 跟随亮/暗主题，显式色值原样保留。
 */
export function resolveStrokeColor(color: string, isDark: boolean): string {
  if (!color || color === AUTO_INK_COLOR) {
    return isDark ? '#f4f4f5' : '#18181b'
  }
  return color
}

/**
 * 判断键盘事件目标是否处于文本/代码输入控件内（含 OJ 页 CodeMirror 编辑器），
 * 防止草稿纸快捷键劫持正常输入或代码撤销操作。
 */
export function isTextEditingTarget(target: EditableTargetLike | null | undefined): boolean {
  if (!target) return false
  const tag = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : ''
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (target.isContentEditable) return true
  if (typeof target.closest === 'function') {
    if (target.closest('.cm-editor, [contenteditable="true"], [contenteditable=""]')) {
      return true
    }
  }
  return false
}
