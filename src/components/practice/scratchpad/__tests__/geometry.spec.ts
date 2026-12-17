import { describe, expect, it } from 'vitest'
import {
  clampWindowRect,
  computeArrowHead,
  computeDefaultWindowRect,
  constrainShapeEnd,
  isTextEditingTarget,
  normalizeBox,
  resizeWindowRect,
  resolveStrokeColor,
  shouldAppendPoint,
} from '../geometry'
import {
  AUTO_INK_COLOR,
  DEFAULT_WINDOW_HEIGHT,
  DEFAULT_WINDOW_WIDTH,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  VIEWPORT_MARGIN,
} from '../types'

describe('scratchpad geometry', () => {
  it('computes desktop default window anchored near bottom-right and adapts to small mobile viewports', () => {
    const desktop = computeDefaultWindowRect({ width: 1440, height: 900 })
    expect(desktop.width).toBe(DEFAULT_WINDOW_WIDTH)
    expect(desktop.height).toBe(DEFAULT_WINDOW_HEIGHT)
    expect(desktop.x).toBe(1440 - DEFAULT_WINDOW_WIDTH - 24)
    expect(desktop.y).toBe(900 - DEFAULT_WINDOW_HEIGHT - 24)

    const mobile = computeDefaultWindowRect({ width: 375, height: 667 })
    expect(mobile.width).toBe(375 - VIEWPORT_MARGIN * 2)
    expect(mobile.x).toBe(VIEWPORT_MARGIN)
    expect(mobile.y).toBeGreaterThanOrEqual(VIEWPORT_MARGIN)
    expect(mobile.y + mobile.height).toBeLessThanOrEqual(667 - VIEWPORT_MARGIN)
  })

  it('clamps window position and oversized dimensions inside viewport margins', () => {
    const clamped = clampWindowRect(
      { x: -120, y: 980, width: 2000, height: 1500 },
      { width: 1280, height: 720 },
    )
    expect(clamped.width).toBe(1280 - VIEWPORT_MARGIN * 2)
    expect(clamped.height).toBe(720 - VIEWPORT_MARGIN * 2)
    expect(clamped.x).toBe(VIEWPORT_MARGIN)
    expect(clamped.y).toBe(VIEWPORT_MARGIN)

    const draggedOut = clampWindowRect(
      { x: 1200, y: -50, width: 420, height: 320 },
      { width: 1280, height: 720 },
    )
    expect(draggedOut.x).toBe(1280 - 420 - VIEWPORT_MARGIN)
    expect(draggedOut.y).toBe(VIEWPORT_MARGIN)
  })

  it('resizes across edges while keeping opposite anchor fixed and enforcing minimum bounds', () => {
    const start = { x: 200, y: 150, width: 460, height: 340 }
    const vp = { width: 1280, height: 800 }

    const se = resizeWindowRect(start, 'se', 80, -40, vp)
    expect(se).toEqual({ x: 200, y: 150, width: 540, height: 300 })

    // Dragging northwest shrinks past min size without moving the right/bottom anchor
    const nwTooSmall = resizeWindowRect(start, 'nw', 300, 300, vp)
    expect(nwTooSmall.width).toBe(MIN_WINDOW_WIDTH)
    expect(nwTooSmall.height).toBe(MIN_WINDOW_HEIGHT)
    expect(nwTooSmall.x + nwTooSmall.width).toBe(start.x + start.width)
    expect(nwTooSmall.y + nwTooSmall.height).toBe(start.y + start.height)

    // Dragging west past left viewport edge clamps cleanly without shifting right edge
    const wPastEdge = resizeWindowRect(start, 'w', -400, 0, vp)
    expect(wPastEdge.x).toBe(VIEWPORT_MARGIN)
    expect(wPastEdge.x + wPastEdge.width).toBe(start.x + start.width)
  })

  it('decimates redundant closely spaced freehand points', () => {
    expect(shouldAppendPoint({ x: 10, y: 10 }, { x: 10.5, y: 10.5 })).toBe(false)
    expect(shouldAppendPoint({ x: 10, y: 10 }, { x: 12, y: 10 })).toBe(true)
    expect(shouldAppendPoint({ x: 10, y: 10 }, { x: 10, y: 13 }, 2.5)).toBe(true)
  })

  it('constrains rect/ellipse to 1:1 and line/arrow to 45-degree increments only when shiftKey is held', () => {
    const start = { x: 100, y: 100 }
    const rawEnd = { x: 180, y: 130 }

    expect(constrainShapeEnd('rect', start, rawEnd, false)).toEqual(rawEnd)

    // Shift + rect -> square preserving quadrant (+x, +y) using larger side (80)
    expect(constrainShapeEnd('rect', start, rawEnd, true)).toEqual({ x: 180, y: 180 })

    // Shift + ellipse in negative quadrant (-x, -y)
    expect(constrainShapeEnd('ellipse', start, { x: 70, y: 20 }, true)).toEqual({ x: 20, y: 20 })

    // Shift + line near 0 degrees snaps to horizontal (0 deg) preserving radius
    const snappedH = constrainShapeEnd('line', start, { x: 200, y: 112 }, true)
    expect(snappedH.y).toBeCloseTo(100, 5)
    expect(snappedH.x).toBeGreaterThan(199)

    // Shift + arrow near 45 degrees snaps cleanly to 45 deg (dx === dy)
    const snappedDiag = constrainShapeEnd('arrow', start, { x: 195, y: 180 }, true)
    expect(snappedDiag.x - start.x).toBeCloseTo(snappedDiag.y - start.y, 4)
  })

  it('normalizes bounding boxes and computes valid arrowhead wings', () => {
    expect(normalizeBox({ x: 120, y: 90 }, { x: 40, y: 20 })).toEqual({
      x: 40,
      y: 20,
      width: 80,
      height: 70,
    })

    expect(computeArrowHead({ x: 10, y: 10 }, { x: 10, y: 10 }, 3)).toBeNull()

    const head = computeArrowHead({ x: 0, y: 0 }, { x: 100, y: 0 }, 4)
    expect(head).not.toBeNull()
    const [left, right] = head!
    expect(left.x).toBeLessThan(100)
    expect(right.x).toBeLessThan(100)
    expect(left.x).toBeCloseTo(right.x, 4)
    expect(left.y).toBeCloseTo(-right.y, 4)
  })

  it('resolves adaptive ink color for light and dark themes while preserving explicit colors', () => {
    expect(resolveStrokeColor(AUTO_INK_COLOR, false)).toBe('#18181b')
    expect(resolveStrokeColor(AUTO_INK_COLOR, true)).toBe('#f4f4f5')
    expect(resolveStrokeColor('#ef4444', false)).toBe('#ef4444')
    expect(resolveStrokeColor('#ef4444', true)).toBe('#ef4444')
  })

  it('detects text editing targets including CodeMirror editors so shortcuts never hijack typing', () => {
    expect(isTextEditingTarget(null)).toBe(false)
    expect(isTextEditingTarget({ tagName: 'INPUT' })).toBe(true)
    expect(isTextEditingTarget({ tagName: 'textarea' })).toBe(true)
    expect(isTextEditingTarget({ tagName: 'SELECT' })).toBe(true)
    expect(isTextEditingTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true)
    expect(
      isTextEditingTarget({
        tagName: 'DIV',
        closest: (sel: string) => (sel.includes('.cm-editor') ? {} : null),
      }),
    ).toBe(true)
    expect(
      isTextEditingTarget({
        tagName: 'BUTTON',
        closest: () => null,
      }),
    ).toBe(false)
  })
})
