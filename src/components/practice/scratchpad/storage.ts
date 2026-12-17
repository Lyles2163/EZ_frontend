// src/components/practice/scratchpad/storage.ts

import {
  AUTO_INK_COLOR,
  DEFAULT_ERASER_WIDTH,
  DEFAULT_PEN_WIDTH,
  DEFAULT_SCRATCHPAD_PREFS,
  ERASER_WIDTH_MAX,
  ERASER_WIDTH_MIN,
  PEN_WIDTH_MAX,
  PEN_WIDTH_MIN,
  type PaperStyle,
  type Point,
  type ScratchpadItem,
  type ScratchpadPrefs,
  type ScratchpadTool,
  type WindowRect,
} from './types'

export const DRAFTS_STORAGE_KEY = 'practice:scratchpad:drafts:v1'
export const PREFS_STORAGE_KEY = 'practice:scratchpad:prefs:v1'
export const MAX_STORED_DRAFTS = 30
export const MAX_ITEMS_PER_DRAFT = 500

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

interface StoredDraftEntry {
  updatedAt: number
  items: ScratchpadItem[]
}

interface StoredDraftsPayload {
  version: 1
  drafts: Record<string, StoredDraftEntry>
}

const VALID_TOOLS: ReadonlySet<ScratchpadTool> = new Set([
  'pen',
  'eraser',
  'line',
  'arrow',
  'rect',
  'ellipse',
])

const VALID_PAPERS: ReadonlySet<PaperStyle> = new Set(['grid', 'dot', 'blank'])

function getDefaultStorage(): StorageLike | undefined {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage
    }
  } catch {
    // 隐私模式或受限环境静默降级
  }
  return undefined
}

function roundCoord(value: number): number {
  return Math.round(value * 100) / 100
}

function sanitizePoint(raw: unknown): Point | null {
  if (!raw || typeof raw !== 'object') return null
  const { x, y } = raw as Record<string, unknown>
  if (typeof x !== 'number' || !Number.isFinite(x)) return null
  if (typeof y !== 'number' || !Number.isFinite(y)) return null
  return { x: roundCoord(x), y: roundCoord(y) }
}

function sanitizePoints(raw: unknown): Point[] {
  if (!Array.isArray(raw)) return []
  const result: Point[] = []
  for (const item of raw) {
    const pt = sanitizePoint(item)
    if (pt) result.push(pt)
  }
  return result
}

function sanitizeItem(raw: unknown): ScratchpadItem | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  const kind = obj.kind
  const width = obj.width
  if (typeof width !== 'number' || !Number.isFinite(width) || width <= 0) return null

  if (kind === 'pen') {
    if (typeof obj.color !== 'string' || !obj.color) return null
    const points = sanitizePoints(obj.points)
    if (points.length === 0) return null
    return { kind: 'pen', color: obj.color, width, points }
  }

  if (kind === 'eraser') {
    const points = sanitizePoints(obj.points)
    if (points.length === 0) return null
    return { kind: 'eraser', width, points }
  }

  if (kind === 'line' || kind === 'arrow' || kind === 'rect' || kind === 'ellipse') {
    if (typeof obj.color !== 'string' || !obj.color) return null
    const start = sanitizePoint(obj.start)
    const end = sanitizePoint(obj.end)
    if (!start || !end) return null
    return { kind, color: obj.color, width, start, end }
  }

  return null
}

function sanitizeItems(raw: unknown): ScratchpadItem[] {
  if (!Array.isArray(raw)) return []
  const result: ScratchpadItem[] = []
  for (const entry of raw) {
    const item = sanitizeItem(entry)
    if (item) result.push(item)
  }
  return result.length > MAX_ITEMS_PER_DRAFT ? result.slice(-MAX_ITEMS_PER_DRAFT) : result
}

function readDraftsPayload(storage: StorageLike | undefined): StoredDraftsPayload {
  const empty: StoredDraftsPayload = { version: 1, drafts: {} }
  if (!storage) return empty

  try {
    const raw = storage.getItem(DRAFTS_STORAGE_KEY)
    if (!raw) return empty
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return empty
    const draftsRaw = (parsed as Record<string, unknown>).drafts
    if (!draftsRaw || typeof draftsRaw !== 'object') return empty

    const drafts: Record<string, StoredDraftEntry> = {}
    for (const [key, value] of Object.entries(draftsRaw as Record<string, unknown>)) {
      if (!key || !value || typeof value !== 'object') continue
      const entry = value as Record<string, unknown>
      const items = sanitizeItems(entry.items)
      if (items.length === 0) continue
      const updatedAt =
        typeof entry.updatedAt === 'number' && Number.isFinite(entry.updatedAt) ? entry.updatedAt : 0
      drafts[key] = { updatedAt, items }
    }
    return { version: 1, drafts }
  } catch {
    return empty
  }
}

function pruneDrafts(
  drafts: Record<string, StoredDraftEntry>,
  maxCount: number,
  protectedKey?: string,
): Record<string, StoredDraftEntry> {
  const entries = Object.entries(drafts)
  if (entries.length <= maxCount) return drafts

  entries.sort((a, b) => {
    if (protectedKey && a[0] === protectedKey) return -1
    if (protectedKey && b[0] === protectedKey) return 1
    return b[1].updatedAt - a[1].updatedAt
  })

  const next: Record<string, StoredDraftEntry> = {}
  for (const [k, v] of entries.slice(0, Math.max(1, maxCount))) {
    next[k] = v
  }
  return next
}

function writeDraftsPayload(
  payload: StoredDraftsPayload,
  storage: StorageLike | undefined,
  protectedKey?: string,
): void {
  if (!storage) return
  try {
    if (Object.keys(payload.drafts).length === 0) {
      storage.removeItem(DRAFTS_STORAGE_KEY)
      return
    }
    storage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // 发生 QuotaExceededError 等存储异常时，淘汰最旧一半草稿后重试一次
    try {
      const count = Object.keys(payload.drafts).length
      const keep = Math.max(1, Math.floor(count / 2))
      const shrunk: StoredDraftsPayload = {
        version: 1,
        drafts: pruneDrafts(payload.drafts, keep, protectedKey),
      }
      storage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(shrunk))
    } catch {
      // 依然失败时静默降级为内存态
    }
  }
}

export function hasStoredDraft(
  draftKey: string,
  storage: StorageLike | undefined = getDefaultStorage(),
): boolean {
  if (!draftKey) return false
  const payload = readDraftsPayload(storage)
  const entry = payload.drafts[draftKey]
  return Boolean(entry && entry.items.length > 0)
}

export function loadScratchpadDraft(
  draftKey: string,
  storage: StorageLike | undefined = getDefaultStorage(),
): ScratchpadItem[] {
  if (!draftKey) return []
  const payload = readDraftsPayload(storage)
  return payload.drafts[draftKey]?.items ?? []
}

export function saveScratchpadDraft(
  draftKey: string,
  items: readonly ScratchpadItem[],
  storage: StorageLike | undefined = getDefaultStorage(),
  now: number = Date.now(),
): void {
  if (!draftKey || !storage) return
  const payload = readDraftsPayload(storage)
  const sanitized = sanitizeItems(items)

  if (sanitized.length === 0) {
    delete payload.drafts[draftKey]
    writeDraftsPayload(payload, storage)
    return
  }

  payload.drafts[draftKey] = {
    updatedAt: Number.isFinite(now) ? now : Date.now(),
    items: sanitized,
  }
  payload.drafts = pruneDrafts(payload.drafts, MAX_STORED_DRAFTS, draftKey)
  writeDraftsPayload(payload, storage, draftKey)
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(Math.max(Math.round(value), min), max)
}

function sanitizeRect(raw: unknown): WindowRect | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (
    typeof r.x !== 'number' ||
    !Number.isFinite(r.x) ||
    typeof r.y !== 'number' ||
    !Number.isFinite(r.y) ||
    typeof r.width !== 'number' ||
    !Number.isFinite(r.width) ||
    r.width <= 0 ||
    typeof r.height !== 'number' ||
    !Number.isFinite(r.height) ||
    r.height <= 0
  ) {
    return null
  }
  return {
    x: Math.round(r.x),
    y: Math.round(r.y),
    width: Math.round(r.width),
    height: Math.round(r.height),
  }
}

export function loadScratchpadPrefs(
  storage: StorageLike | undefined = getDefaultStorage(),
): ScratchpadPrefs {
  if (!storage) return { ...DEFAULT_SCRATCHPAD_PREFS }
  try {
    const raw = storage.getItem(PREFS_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_SCRATCHPAD_PREFS }
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SCRATCHPAD_PREFS }
    const obj = parsed as Record<string, unknown>

    const tool = VALID_TOOLS.has(obj.tool as ScratchpadTool)
      ? (obj.tool as ScratchpadTool)
      : DEFAULT_SCRATCHPAD_PREFS.tool
    const color =
      typeof obj.color === 'string' && obj.color.trim().length > 0 ? obj.color.trim() : AUTO_INK_COLOR
    const penWidth = clampNumber(obj.penWidth, PEN_WIDTH_MIN, PEN_WIDTH_MAX, DEFAULT_PEN_WIDTH)
    const eraserWidth = clampNumber(
      obj.eraserWidth,
      ERASER_WIDTH_MIN,
      ERASER_WIDTH_MAX,
      DEFAULT_ERASER_WIDTH,
    )
    const paperStyle = VALID_PAPERS.has(obj.paperStyle as PaperStyle)
      ? (obj.paperStyle as PaperStyle)
      : DEFAULT_SCRATCHPAD_PREFS.paperStyle
    const rect = sanitizeRect(obj.rect)
    const minimized = typeof obj.minimized === 'boolean' ? obj.minimized : false

    return { tool, color, penWidth, eraserWidth, paperStyle, rect, minimized }
  } catch {
    return { ...DEFAULT_SCRATCHPAD_PREFS }
  }
}

export function saveScratchpadPrefs(
  prefs: ScratchpadPrefs,
  storage: StorageLike | undefined = getDefaultStorage(),
): void {
  if (!storage) return
  try {
    const normalized: ScratchpadPrefs = {
      tool: VALID_TOOLS.has(prefs.tool) ? prefs.tool : DEFAULT_SCRATCHPAD_PREFS.tool,
      color: typeof prefs.color === 'string' && prefs.color.trim() ? prefs.color.trim() : AUTO_INK_COLOR,
      penWidth: clampNumber(prefs.penWidth, PEN_WIDTH_MIN, PEN_WIDTH_MAX, DEFAULT_PEN_WIDTH),
      eraserWidth: clampNumber(
        prefs.eraserWidth,
        ERASER_WIDTH_MIN,
        ERASER_WIDTH_MAX,
        DEFAULT_ERASER_WIDTH,
      ),
      paperStyle: VALID_PAPERS.has(prefs.paperStyle) ? prefs.paperStyle : DEFAULT_SCRATCHPAD_PREFS.paperStyle,
      rect: sanitizeRect(prefs.rect),
      minimized: Boolean(prefs.minimized),
    }
    storage.setItem(PREFS_STORAGE_KEY, JSON.stringify(normalized))
  } catch {
    // 忽略存储配额或隐私模式异常
  }
}
