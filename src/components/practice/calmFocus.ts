// src/components/practice/calmFocus.ts

/**
 * 将沉静刷题专注秒数格式化为等宽计时文本：
 * - 小于 1 小时：`MM:SS`（如 `04:18`）
 * - 1 小时及以上：`H:MM:SS`（如 `1:05:09`）
 */
export function formatCalmDuration(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return hours > 0 ? `${hours}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`
}

export interface EscapeCalmContext {
  calmActive: boolean
  hasModalOpen: boolean
  defaultPrevented: boolean
}

/**
 * 仅在沉静模式已开启、未打开弹窗/弹层且事件未被子控件消费时，允许 Esc 快捷退出沉静模式。
 */
export function shouldExitCalmOnEscape(ctx: EscapeCalmContext): boolean {
  return ctx.calmActive && !ctx.hasModalOpen && !ctx.defaultPrevented
}

export interface FullscreenDocumentLike {
  fullscreenElement?: Element | null
  webkitFullscreenElement?: Element | null
  exitFullscreen?: () => Promise<void> | void
  webkitExitFullscreen?: () => Promise<void> | void
  documentElement?: {
    requestFullscreen?: () => Promise<void> | void
    webkitRequestFullscreen?: () => Promise<void> | void
  } | null
}

function defaultDocument(): FullscreenDocumentLike | undefined {
  return typeof document !== 'undefined' ? (document as unknown as FullscreenDocumentLike) : undefined
}

/**
 * 判断当前文档是否处于浏览器全屏状态。
 */
export function isDocumentFullscreen(doc: FullscreenDocumentLike | undefined = defaultDocument()): boolean {
  if (!doc) return false
  return Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement)
}

/**
 * 在用户点击手势内同步请求进入浏览器全屏；若已全屏或浏览器不支持则静默跳过。
 */
export function requestCalmFullscreen(doc: FullscreenDocumentLike | undefined = defaultDocument()): boolean {
  if (!doc || isDocumentFullscreen(doc)) return false
  const root = doc.documentElement
  const req = root?.requestFullscreen ?? root?.webkitRequestFullscreen
  if (typeof req !== 'function' || !root) return false
  try {
    const result = req.call(root)
    if (result && typeof (result as Promise<void>).catch === 'function') {
      void (result as Promise<void>).catch(() => {})
    }
    return true
  } catch {
    return false
  }
}

/**
 * 退出当前浏览器全屏状态；非全屏或浏览器不支持时静默跳过。
 */
export function exitCalmFullscreen(doc: FullscreenDocumentLike | undefined = defaultDocument()): boolean {
  if (!doc || !isDocumentFullscreen(doc)) return false
  const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen
  if (typeof exit !== 'function') return false
  try {
    const result = exit.call(doc)
    if (result && typeof (result as Promise<void>).catch === 'function') {
      void (result as Promise<void>).catch(() => {})
    }
    return true
  } catch {
    return false
  }
}
