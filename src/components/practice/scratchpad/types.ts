// src/components/practice/scratchpad/types.ts

export type ScratchpadTool = 'pen' | 'eraser' | 'line' | 'arrow' | 'rect' | 'ellipse'
export type ShapeTool = 'line' | 'arrow' | 'rect' | 'ellipse'
export type PaperStyle = 'grid' | 'dot' | 'blank'
export type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export interface Point {
  x: number
  y: number
}

export interface PenItem {
  kind: 'pen'
  color: string
  width: number
  points: Point[]
}

export interface EraserItem {
  kind: 'eraser'
  width: number
  points: Point[]
}

export interface ShapeItem {
  kind: ShapeTool
  color: string
  width: number
  start: Point
  end: Point
}

export type ScratchpadItem = PenItem | EraserItem | ShapeItem

export interface WindowRect {
  x: number
  y: number
  width: number
  height: number
}

export interface ViewportSize {
  width: number
  height: number
}

export interface ScratchpadPrefs {
  tool: ScratchpadTool
  color: string
  penWidth: number
  eraserWidth: number
  paperStyle: PaperStyle
  rect: WindowRect | null
  minimized: boolean
}

export interface ColorPreset {
  id: string
  label: string
  value: string
}

export const AUTO_INK_COLOR = 'auto'

export const SCRATCHPAD_COLORS: readonly ColorPreset[] = [
  { id: 'auto', label: '自适应墨色', value: AUTO_INK_COLOR },
  { id: 'red', label: '批注红', value: '#ef4444' },
  { id: 'blue', label: '演算蓝', value: '#2563eb' },
  { id: 'green', label: '翡翠绿', value: '#059669' },
  { id: 'amber', label: '醒目橙', value: '#f59e0b' },
  { id: 'purple', label: '标记紫', value: '#9333ea' },
] as const

export const PEN_WIDTH_PRESETS = [2, 4, 7, 12] as const
export const ERASER_WIDTH_PRESETS = [10, 16, 24, 32] as const

export const PEN_WIDTH_MIN = 1
export const PEN_WIDTH_MAX = 20
export const DEFAULT_PEN_WIDTH = 3

export const ERASER_WIDTH_MIN = 8
export const ERASER_WIDTH_MAX = 40
export const DEFAULT_ERASER_WIDTH = 18

export const MIN_WINDOW_WIDTH = 320
export const MIN_WINDOW_HEIGHT = 260
export const DEFAULT_WINDOW_WIDTH = 460
export const DEFAULT_WINDOW_HEIGHT = 340
export const VIEWPORT_MARGIN = 12
export const MOBILE_BREAKPOINT = 680

export const DEFAULT_SCRATCHPAD_PREFS: ScratchpadPrefs = {
  tool: 'pen',
  color: AUTO_INK_COLOR,
  penWidth: DEFAULT_PEN_WIDTH,
  eraserWidth: DEFAULT_ERASER_WIDTH,
  paperStyle: 'grid',
  rect: null,
  minimized: false,
}

export function isShapeTool(tool: ScratchpadTool): tool is ShapeTool {
  return tool === 'line' || tool === 'arrow' || tool === 'rect' || tool === 'ellipse'
}
