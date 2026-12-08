import type { GenerationRecord, ImageSize } from '../../../api/image'

export function formatDuration(ms: number): string {
  if (ms <= 0) return '—'
  const total = Math.round(ms / 1000)
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return minutes > 0 ? `${minutes}分${seconds}秒` : `${seconds}秒`
}

export function formatDateTime(ts: number): string {
  const date = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()} ` +
      `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function recordSizeLabel(record: GenerationRecord): string {
  return record.size === '' ? '上游默认' : record.size
}

/** 尺寸是像素值，RefineFrame 要的是 CSS aspect-ratio */
export function aspectRatioOf(size: ImageSize | ''): string {
  if (!size) return '1 / 1'
  const [w, h] = size.split('x').map(Number)
  if (!w || !h) return '1 / 1'
  return `${w} / ${h}`
}
