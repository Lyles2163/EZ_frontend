// src/components/practice/scratchpad/renderer.ts

import { computeArrowHead, normalizeBox, resolveStrokeColor } from './geometry'
import type { Point, ScratchpadItem } from './types'

export interface CanvasContext2DLike {
  globalCompositeOperation: GlobalCompositeOperation
  strokeStyle: string | CanvasGradient | CanvasPattern
  fillStyle: string | CanvasGradient | CanvasPattern
  lineWidth: number
  lineCap: CanvasLineCap
  lineJoin: CanvasLineJoin
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void
  clearRect(x: number, y: number, w: number, h: number): void
  save(): void
  restore(): void
  beginPath(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void
  arc(x: number, y: number, radius: number, startAngle: number, endAngle: number): void
  ellipse(
    x: number,
    y: number,
    radiusX: number,
    radiusY: number,
    rotation: number,
    startAngle: number,
    endAngle: number,
  ): void
  strokeRect(x: number, y: number, w: number, h: number): void
  stroke(): void
  fill(): void
}

export interface RenderOptions {
  width: number
  height: number
  dpr: number
  isDark: boolean
}

function drawFreehandPoints(
  ctx: CanvasContext2DLike,
  points: readonly Point[],
  width: number,
): void {
  if (points.length === 0) return

  if (points.length === 1) {
    const p = points[0]!
    ctx.beginPath()
    ctx.arc(p.x, p.y, Math.max(width / 2, 0.75), 0, Math.PI * 2)
    ctx.fill()
    return
  }

  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  const first = points[0]!
  ctx.moveTo(first.x, first.y)

  if (points.length === 2) {
    const second = points[1]!
    ctx.lineTo(second.x, second.y)
    ctx.stroke()
    return
  }

  for (let i = 1; i < points.length - 1; i += 1) {
    const curr = points[i]!
    const next = points[i + 1]!
    const midX = (curr.x + next.x) / 2
    const midY = (curr.y + next.y) / 2
    ctx.quadraticCurveTo(curr.x, curr.y, midX, midY)
  }

  const last = points[points.length - 1]!
  ctx.lineTo(last.x, last.y)
  ctx.stroke()
}

function drawItem(ctx: CanvasContext2DLike, item: ScratchpadItem, isDark: boolean): void {
  if (item.kind === 'eraser') {
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.strokeStyle = '#000000'
    ctx.fillStyle = '#000000'
    drawFreehandPoints(ctx, item.points, item.width)
    ctx.restore()
    return
  }

  const resolvedColor = resolveStrokeColor(item.color, isDark)
  ctx.strokeStyle = resolvedColor
  ctx.fillStyle = resolvedColor
  ctx.lineWidth = item.width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (item.kind === 'pen') {
    drawFreehandPoints(ctx, item.points, item.width)
    return
  }

  if (item.kind === 'line') {
    ctx.beginPath()
    ctx.moveTo(item.start.x, item.start.y)
    ctx.lineTo(item.end.x, item.end.y)
    ctx.stroke()
    return
  }

  if (item.kind === 'arrow') {
    ctx.beginPath()
    ctx.moveTo(item.start.x, item.start.y)
    ctx.lineTo(item.end.x, item.end.y)
    const wings = computeArrowHead(item.start, item.end, item.width)
    if (wings) {
      const [left, right] = wings
      ctx.moveTo(left.x, left.y)
      ctx.lineTo(item.end.x, item.end.y)
      ctx.lineTo(right.x, right.y)
    }
    ctx.stroke()
    return
  }

  if (item.kind === 'rect') {
    const box = normalizeBox(item.start, item.end)
    ctx.strokeRect(box.x, box.y, box.width, box.height)
    return
  }

  if (item.kind === 'ellipse') {
    const box = normalizeBox(item.start, item.end)
    const rx = box.width / 2
    const ry = box.height / 2
    if (rx <= 0 && ry <= 0) return
    ctx.beginPath()
    ctx.ellipse(
      box.x + rx,
      box.y + ry,
      Math.max(rx, 0.5),
      Math.max(ry, 0.5),
      0,
      0,
      Math.PI * 2,
    )
    ctx.stroke()
  }
}

/**
 * 将已提交的矢量图元与当前拖拽中的实时预览图元完整重绘到透明墨迹层画布。
 */
export function renderScratchpad(
  ctx: CanvasContext2DLike,
  items: readonly ScratchpadItem[],
  draftItem: ScratchpadItem | null,
  options: RenderOptions,
): void {
  const dpr = Number.isFinite(options.dpr) && options.dpr > 0 ? options.dpr : 1
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, options.width, options.height)
  ctx.globalCompositeOperation = 'source-over'

  for (const item of items) {
    drawItem(ctx, item, options.isDark)
  }
  if (draftItem) {
    drawItem(ctx, draftItem, options.isDark)
  }
}
