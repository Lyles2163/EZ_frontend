import { describe, expect, it, vi } from 'vitest'
import { renderScratchpad, type CanvasContext2DLike } from '../renderer'
import { AUTO_INK_COLOR, type ScratchpadItem } from '../types'

function createSpyContext(): CanvasContext2DLike & {
  ops: Array<{ op: string; args?: unknown[] }>
  compositeHistory: string[]
  strokeStyles: string[]
  fillAtDraw: string[]
} {
  const ops: Array<{ op: string; args?: unknown[] }> = []
  const compositeHistory: string[] = []
  const strokeStyles: string[] = []
  const fillAtDraw: string[] = []

  let composite: GlobalCompositeOperation = 'source-over'
  let strokeStyle = '#000000'
  let fillStyle = '#000000'

  const ctx: CanvasContext2DLike & {
    ops: Array<{ op: string; args?: unknown[] }>
    compositeHistory: string[]
    strokeStyles: string[]
    fillAtDraw: string[]
  } = {
    ops,
    compositeHistory,
    strokeStyles,
    fillAtDraw,
    get globalCompositeOperation() {
      return composite
    },
    set globalCompositeOperation(v: GlobalCompositeOperation) {
      composite = v
      compositeHistory.push(v)
    },
    get strokeStyle() {
      return strokeStyle
    },
    set strokeStyle(v: string) {
      strokeStyle = v
      strokeStyles.push(v)
    },
    get fillStyle() {
      return fillStyle
    },
    set fillStyle(v: string) {
      fillStyle = v
    },
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    setTransform: vi.fn((...args: unknown[]) => {
      ops.push({ op: 'setTransform', args })
    }),
    clearRect: vi.fn((...args: unknown[]) => {
      ops.push({ op: 'clearRect', args })
    }),
    save: vi.fn(() => {
      ops.push({ op: 'save' })
    }),
    restore: vi.fn(() => {
      composite = 'source-over'
      ops.push({ op: 'restore' })
    }),
    beginPath: vi.fn(() => {
      ops.push({ op: 'beginPath' })
    }),
    moveTo: vi.fn((...args: unknown[]) => {
      ops.push({ op: 'moveTo', args })
    }),
    lineTo: vi.fn((...args: unknown[]) => {
      ops.push({ op: 'lineTo', args })
    }),
    quadraticCurveTo: vi.fn((...args: unknown[]) => {
      ops.push({ op: 'quadraticCurveTo', args })
    }),
    arc: vi.fn((...args: unknown[]) => {
      ops.push({ op: 'arc', args })
    }),
    ellipse: vi.fn((...args: unknown[]) => {
      ops.push({ op: 'ellipse', args })
    }),
    strokeRect: vi.fn((...args: unknown[]) => {
      ops.push({ op: 'strokeRect', args })
    }),
    stroke: vi.fn(() => {
      ops.push({ op: 'stroke' })
    }),
    fill: vi.fn(() => {
      fillAtDraw.push(fillStyle)
      ops.push({ op: 'fill' })
    }),
  }

  return ctx
}

describe('scratchpad canvas renderer', () => {
  it('applies HiDPI transform, clears transparent ink layer, and renders pen, eraser, shapes, and live draft', () => {
    const ctx = createSpyContext()
    const items: ScratchpadItem[] = [
      { kind: 'pen', color: AUTO_INK_COLOR, width: 3, points: [{ x: 10, y: 10 }] },
      {
        kind: 'pen',
        color: '#2563eb',
        width: 4,
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 15 },
          { x: 25, y: 20 },
        ],
      },
      {
        kind: 'eraser',
        width: 16,
        points: [
          { x: 5, y: 5 },
          { x: 15, y: 15 },
        ],
      },
      { kind: 'rect', color: '#ef4444', width: 2, start: { x: 80, y: 90 }, end: { x: 30, y: 40 } },
      { kind: 'ellipse', color: '#059669', width: 2, start: { x: 10, y: 20 }, end: { x: 110, y: 80 } },
      { kind: 'arrow', color: '#f59e0b', width: 3, start: { x: 0, y: 0 }, end: { x: 60, y: 0 } },
    ]
    const draft: ScratchpadItem = {
      kind: 'line',
      color: '#9333ea',
      width: 2,
      start: { x: 5, y: 5 },
      end: { x: 50, y: 50 },
    }

    renderScratchpad(ctx, items, draft, { width: 400, height: 300, dpr: 2, isDark: true })

    expect(ctx.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0)
    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 400, 300)

    // Single-point pen rendered as dot (arc + fill) with dark-mode auto ink
    expect(ctx.arc).toHaveBeenCalledWith(10, 10, 1.5, 0, Math.PI * 2)
    expect(ctx.fill).toHaveBeenCalledTimes(1)
    expect(ctx.fillAtDraw).toEqual(['#f4f4f5'])

    // Multi-point pen uses quadraticCurveTo
    expect(ctx.quadraticCurveTo).toHaveBeenCalled()

    // Eraser uses destination-out and restores composite afterwards
    expect(ctx.compositeHistory).toContain('destination-out')
    expect(ctx.globalCompositeOperation).toBe('source-over')

    // Rect normalized from (80,90)->(30,40) to (30,40,50,50)
    expect(ctx.strokeRect).toHaveBeenCalledWith(30, 40, 50, 50)

    // Ellipse centered at (60,50) with radii (50,30)
    expect(ctx.ellipse).toHaveBeenCalledWith(60, 50, 50, 30, 0, 0, Math.PI * 2)

    // Draft line color included at the end
    expect(ctx.strokeStyles).toContain('#9333ea')
  })
})
