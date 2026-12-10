import { describe, expect, it } from 'vitest'
import {
  cameraForWorldCenter,
  clampWallZoom,
  formatWallTimestamp,
  getStickyPalette,
  isNoteVisibleInViewport,
  screenToWorld,
  WALL_COLOR_PALETTES,
} from '../messageWall'

describe('message wall spatial geometry & formatters', () => {
  it('clamps zoom levels cleanly within [0.35, 2.0]', () => {
    expect(clampWallZoom(0.1)).toBe(0.35)
    expect(clampWallZoom(3.5)).toBe(2.0)
    expect(clampWallZoom(1.256)).toBe(1.26)
    expect(clampWallZoom(Number.NaN)).toBe(1)
  })

  it('converts screen coordinates to world space and reverses via cameraForWorldCenter', () => {
    const cam = cameraForWorldCenter(300, -150, 1.5)
    expect(cam).toEqual({ camX: -450, camY: 225 })

    // 视口中心点映射到世界坐标 (300, -150)
    const worldCenter = screenToWorld(720, 450, 1440, 900, cam.camX, cam.camY, 1.5)
    expect(worldCenter).toEqual({ x: 300, y: -150 })
  })

  it('virtualizes sticky notes based on viewport bounds plus padding margin', () => {
    // 中心附近可见
    expect(isNoteVisibleInViewport(0, 0, 1440, 900, 0, 0, 1)).toBe(true)
    // 超远距离被视口裁剪
    expect(isNoteVisibleInViewport(4000, 4000, 1440, 900, 0, 0, 1)).toBe(false)
    // 镜头平移到 (4000, 4000) 后重新可见
    const cam = cameraForWorldCenter(4000, 4000, 1)
    expect(isNoteVisibleInViewport(4000, 4000, 1440, 900, cam.camX, cam.camY, 1)).toBe(true)
  })

  it('resolves all 6 pastel palettes, milestone parchment, and fallback color', () => {
    expect(WALL_COLOR_PALETTES).toHaveLength(6)
    expect(getStickyPalette('green').paper).toBe('#bbf7d0')
    expect(getStickyPalette('unknown').paper).toBe('#fef08a')
    expect(getStickyPalette('blue', 'MILESTONE').paper).toBe('#fdf6e3')
  })

  it('formats sticky note timestamps across relative, same-year, and cross-year dates', () => {
    const now = new Date(2026, 11, 9, 12, 0).getTime()
    expect(formatWallTimestamp(now - 10_000, now)).toBe('刚刚')
    expect(formatWallTimestamp(now - 35 * 60_000, now)).toBe('35分钟前')
    expect(formatWallTimestamp(now - 2 * 86400_000, now)).toBe('2天前')
    expect(formatWallTimestamp(new Date(2026, 0, 13, 10, 0).getTime(), now)).toBe('1月13日')
    expect(formatWallTimestamp(new Date(2025, 11, 7, 10, 0).getTime(), now)).toBe('2025-12-7')
  })
})
