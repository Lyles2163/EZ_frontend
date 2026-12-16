import { describe, expect, it, vi } from 'vitest'
import {
  exitCalmFullscreen,
  formatCalmDuration,
  isDocumentFullscreen,
  requestCalmFullscreen,
  shouldExitCalmOnEscape,
  type FullscreenDocumentLike,
} from '../calmFocus'

describe('calmFocus', () => {
  it('formats elapsed focus seconds into MM:SS and H:MM:SS', () => {
    expect(formatCalmDuration(0)).toBe('00:00')
    expect(formatCalmDuration(-10)).toBe('00:00')
    expect(formatCalmDuration(Number.NaN)).toBe('00:00')
    expect(formatCalmDuration(7)).toBe('00:07')
    expect(formatCalmDuration(65)).toBe('01:05')
    expect(formatCalmDuration(3599)).toBe('59:59')
    expect(formatCalmDuration(3600)).toBe('1:00:00')
    expect(formatCalmDuration(3729.8)).toBe('1:02:09')
  })

  it('only exits calm mode on Escape when active, no modal is open, and event is not prevented', () => {
    expect(shouldExitCalmOnEscape({ calmActive: true, hasModalOpen: false, defaultPrevented: false })).toBe(true)
    expect(shouldExitCalmOnEscape({ calmActive: false, hasModalOpen: false, defaultPrevented: false })).toBe(false)
    expect(shouldExitCalmOnEscape({ calmActive: true, hasModalOpen: true, defaultPrevented: false })).toBe(false)
    expect(shouldExitCalmOnEscape({ calmActive: true, hasModalOpen: false, defaultPrevented: true })).toBe(false)
  })

  it('requests and exits fullscreen safely across standard, webkit, and rejected cases', () => {
    const req = vi.fn(() => Promise.resolve())
    const exit = vi.fn(() => Promise.resolve())
    const doc: FullscreenDocumentLike = {
      fullscreenElement: null,
      documentElement: { requestFullscreen: req },
      exitFullscreen: exit,
    }

    expect(isDocumentFullscreen(doc)).toBe(false)
    expect(requestCalmFullscreen(doc)).toBe(true)
    expect(req).toHaveBeenCalledTimes(1)
    expect(exitCalmFullscreen(doc)).toBe(false)

    doc.fullscreenElement = {} as Element
    expect(isDocumentFullscreen(doc)).toBe(true)
    expect(requestCalmFullscreen(doc)).toBe(false)
    expect(exitCalmFullscreen(doc)).toBe(true)
    expect(exit).toHaveBeenCalledTimes(1)

    const webkitReq = vi.fn(() => Promise.reject(new Error('denied')))
    const webkitDoc: FullscreenDocumentLike = {
      webkitFullscreenElement: null,
      documentElement: { webkitRequestFullscreen: webkitReq },
    }
    expect(() => requestCalmFullscreen(webkitDoc)).not.toThrow()
    expect(webkitReq).toHaveBeenCalledTimes(1)

    expect(isDocumentFullscreen(undefined)).toBe(false)
    expect(requestCalmFullscreen(undefined)).toBe(false)
    expect(exitCalmFullscreen(undefined)).toBe(false)
  })
})
