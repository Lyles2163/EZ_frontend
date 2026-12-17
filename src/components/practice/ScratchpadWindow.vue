<!-- src/components/practice/ScratchpadWindow.vue -->
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useTheme } from '../../composables/useTheme'
import {
  clampWindowRect,
  computeDefaultWindowRect,
  constrainShapeEnd,
  isTextEditingTarget,
  resizeWindowRect,
  shouldAppendPoint,
} from './scratchpad/geometry'
import { createScratchpadHistory } from './scratchpad/history'
import { renderScratchpad } from './scratchpad/renderer'
import {
  loadScratchpadDraft,
  loadScratchpadPrefs,
  saveScratchpadDraft,
  saveScratchpadPrefs,
} from './scratchpad/storage'
import {
  AUTO_INK_COLOR,
  ERASER_WIDTH_MAX,
  ERASER_WIDTH_MIN,
  ERASER_WIDTH_PRESETS,
  PEN_WIDTH_MAX,
  PEN_WIDTH_MIN,
  PEN_WIDTH_PRESETS,
  SCRATCHPAD_COLORS,
  isShapeTool,
  type PaperStyle,
  type Point,
  type ResizeEdge,
  type ScratchpadItem,
  type ScratchpadTool,
  type WindowRect,
} from './scratchpad/types'

const props = withDefaults(
  defineProps<{
    open: boolean
    draftKey: string
    contextLabel?: string
    calm?: boolean
    minimal?: boolean
  }>(),
  {
    contextLabel: '',
    calm: false,
    minimal: false,
  },
)

const emit = defineEmits<{
  'update:open': [value: boolean]
  'draft-change': [payload: { hasDraft: boolean; strokeCount: number }]
}>()

const theme = useTheme()
const isDark = computed(() => theme.value === 'dark')

// ---- 工具与窗口偏好（前端 localStorage 持久化） ----
const initialPrefs = loadScratchpadPrefs()
const tool = ref<ScratchpadTool>(initialPrefs.tool)
const lastDrawTool = ref<ScratchpadTool>(initialPrefs.tool === 'eraser' ? 'pen' : initialPrefs.tool)
const color = ref<string>(initialPrefs.color)
const penWidth = ref<number>(initialPrefs.penWidth)
const eraserWidth = ref<number>(initialPrefs.eraserWidth)
const paperStyle = ref<PaperStyle>(initialPrefs.paperStyle)
const minimized = ref<boolean>(initialPrefs.minimized)

function readViewport() {
  if (typeof window === 'undefined') return { width: 1280, height: 800 }
  return { width: window.innerWidth, height: window.innerHeight }
}

const windowRect = ref<WindowRect>(
  initialPrefs.rect
    ? clampWindowRect(initialPrefs.rect, readViewport())
    : computeDefaultWindowRect(readViewport()),
)

const activeWidth = computed<number>({
  get: () => (tool.value === 'eraser' ? eraserWidth.value : penWidth.value),
  set: value => {
    const safe = Number(value)
    if (!Number.isFinite(safe)) return
    if (tool.value === 'eraser') {
      eraserWidth.value = Math.min(Math.max(Math.round(safe), ERASER_WIDTH_MIN), ERASER_WIDTH_MAX)
    } else {
      penWidth.value = Math.min(Math.max(Math.round(safe), PEN_WIDTH_MIN), PEN_WIDTH_MAX)
    }
  },
})

const widthPresets = computed(() =>
  tool.value === 'eraser' ? ERASER_WIDTH_PRESETS : PEN_WIDTH_PRESETS,
)
const widthMin = computed(() => (tool.value === 'eraser' ? ERASER_WIDTH_MIN : PEN_WIDTH_MIN))
const widthMax = computed(() => (tool.value === 'eraser' ? ERASER_WIDTH_MAX : PEN_WIDTH_MAX))

const isCustomColor = computed(
  () => !SCRATCHPAD_COLORS.some(preset => preset.value.toLowerCase() === color.value.toLowerCase()),
)
const customPickerValue = computed(() =>
  color.value === AUTO_INK_COLOR ? (isDark.value ? '#f4f4f5' : '#18181b') : color.value,
)

const PAPER_META: Record<PaperStyle, { label: string; next: PaperStyle }> = {
  grid: { label: '方格纸', next: 'dot' },
  dot: { label: '点阵纸', next: 'blank' },
  blank: { label: '空白纸', next: 'grid' },
}

const paperLabel = computed(() => PAPER_META[paperStyle.value].label)

function persistPrefs(): void {
  saveScratchpadPrefs({
    tool: tool.value,
    color: color.value,
    penWidth: penWidth.value,
    eraserWidth: eraserWidth.value,
    paperStyle: paperStyle.value,
    rect: windowRect.value,
    minimized: minimized.value,
  })
}

watch([tool, color, penWidth, eraserWidth, paperStyle, minimized], () => {
  persistPrefs()
})

function selectTool(next: ScratchpadTool): void {
  tool.value = next
  if (next !== 'eraser') {
    lastDrawTool.value = next
  }
}

function selectColor(nextColor: string): void {
  color.value = nextColor
  if (tool.value === 'eraser') {
    tool.value = lastDrawTool.value
  }
}

function onCustomColorInput(event: Event): void {
  const input = event.target as HTMLInputElement | null
  if (input?.value) {
    selectColor(input.value)
  }
}

function cyclePaperStyle(): void {
  paperStyle.value = PAPER_META[paperStyle.value].next
}

// ---- 历史栈与按题号本地缓存 ----
const history = createScratchpadHistory()
const historyVersion = ref(0)
let loadedDraftKey = ''

const strokeCount = computed(() => {
  void historyVersion.value
  return history.items.length
})
const canUndo = computed(() => {
  void historyVersion.value
  return history.canUndo
})
const canRedo = computed(() => {
  void historyVersion.value
  return history.canRedo
})
const isEmpty = computed(() => {
  void historyVersion.value
  return history.isEmpty
})

function notifyDraftChange(): void {
  const count = history.items.length
  emit('draft-change', { hasDraft: count > 0, strokeCount: count })
}

function saveCurrentDraft(key = loadedDraftKey): void {
  if (!key) return
  saveScratchpadDraft(key, history.items)
  notifyDraftChange()
}

function loadDraftForKey(nextKey: string): void {
  if (!nextKey) return
  loadedDraftKey = nextKey
  const items = loadScratchpadDraft(nextKey)
  history.reset(items)
  historyVersion.value += 1
  notifyDraftChange()
  scheduleRender()
}

// ---- Canvas 渲染与绘制状态 ----
const stageRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const stageWidth = ref(0)
const stageHeight = ref(0)

let activePointerId: number | null = null
let activeDraftItem: ScratchpadItem | null = null
let activeShapeStart: Point | null = null
let activeShapeRawEnd: Point | null = null
let rafId: number | null = null
let resizeObserver: ResizeObserver | null = null

const eraserCursor = ref<{ visible: boolean; x: number; y: number }>({
  visible: false,
  x: 0,
  y: 0,
})

function drawNow(): void {
  rafId = null
  const canvas = canvasRef.value
  if (!canvas || stageWidth.value <= 0 || stageHeight.value <= 0) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  const targetW = Math.max(1, Math.round(stageWidth.value * dpr))
  const targetH = Math.max(1, Math.round(stageHeight.value * dpr))
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }

  renderScratchpad(ctx, history.items, activeDraftItem, {
    width: stageWidth.value,
    height: stageHeight.value,
    dpr,
    isDark: isDark.value,
  })
}

function scheduleRender(): void {
  if (typeof window === 'undefined') return
  if (rafId !== null) return
  rafId = window.requestAnimationFrame(drawNow)
}

function syncStageSize(): void {
  const el = stageRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const w = Math.round(rect.width)
  const h = Math.round(rect.height)
  if (w > 0 && h > 0 && (w !== stageWidth.value || h !== stageHeight.value)) {
    stageWidth.value = w
    stageHeight.value = h
  }
  scheduleRender()
}

function attachResizeObserver(): void {
  detachResizeObserver()
  const el = stageRef.value
  if (!el || typeof ResizeObserver === 'undefined') return
  resizeObserver = new ResizeObserver(() => {
    syncStageSize()
  })
  resizeObserver.observe(el)
  syncStageSize()
}

function detachResizeObserver(): void {
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
}

function getCanvasPoint(event: PointerEvent): Point {
  const canvas = canvasRef.value
  if (!canvas) return { x: 0, y: 0 }
  const rect = canvas.getBoundingClientRect()
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
  }
}

function finalizeActiveStroke(commitToHistory: boolean, targetKey = loadedDraftKey): void {
  const draft = activeDraftItem
  activePointerId = null
  activeDraftItem = null
  activeShapeStart = null
  activeShapeRawEnd = null

  if (!draft || !commitToHistory) {
    scheduleRender()
    return
  }

  // 形状工具若起终点几乎重合（误点击），不写入无效零尺寸图元
  if (draft.kind !== 'pen' && draft.kind !== 'eraser') {
    const dist = Math.hypot(draft.end.x - draft.start.x, draft.end.y - draft.start.y)
    if (dist < 1.5) {
      scheduleRender()
      return
    }
  }

  history.commit(draft)
  historyVersion.value += 1
  saveCurrentDraft(targetKey)
  scheduleRender()
}

function onCanvasPointerDown(event: PointerEvent): void {
  if (event.button !== 0 && event.pointerType === 'mouse') return
  if (activePointerId !== null) return

  const canvas = canvasRef.value
  if (!canvas) return

  event.preventDefault()
  const pt = getCanvasPoint(event)
  activePointerId = event.pointerId

  try {
    canvas.setPointerCapture(event.pointerId)
  } catch {
    // 忽略部分合成事件环境的捕获异常
  }

  if (tool.value === 'pen') {
    activeDraftItem = {
      kind: 'pen',
      color: color.value,
      width: penWidth.value,
      points: [pt],
    }
  } else if (tool.value === 'eraser') {
    activeDraftItem = {
      kind: 'eraser',
      width: eraserWidth.value,
      points: [pt],
    }
    eraserCursor.value = { visible: true, x: pt.x, y: pt.y }
  } else if (isShapeTool(tool.value)) {
    activeShapeStart = pt
    activeShapeRawEnd = pt
    activeDraftItem = {
      kind: tool.value,
      color: color.value,
      width: penWidth.value,
      start: pt,
      end: pt,
    }
  }

  scheduleRender()
}

function onCanvasPointerMove(event: PointerEvent): void {
  const pt = getCanvasPoint(event)
  if (tool.value === 'eraser' && event.pointerType !== 'touch') {
    eraserCursor.value = { visible: true, x: pt.x, y: pt.y }
  }

  if (activePointerId !== event.pointerId || !activeDraftItem) return
  event.preventDefault()

  if (activeDraftItem.kind === 'pen' || activeDraftItem.kind === 'eraser') {
    const last = activeDraftItem.points[activeDraftItem.points.length - 1]
    if (!last || shouldAppendPoint(last, pt, 1.5)) {
      activeDraftItem.points.push(pt)
      scheduleRender()
    }
    return
  }

  if (activeShapeStart) {
    activeShapeRawEnd = pt
    activeDraftItem.end = constrainShapeEnd(
      activeDraftItem.kind,
      activeShapeStart,
      pt,
      event.shiftKey,
    )
    scheduleRender()
  }
}

function onCanvasPointerUp(event: PointerEvent): void {
  if (activePointerId !== event.pointerId) return
  const canvas = canvasRef.value
  if (canvas) {
    try {
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId)
      }
    } catch {
      // ignore
    }
  }
  finalizeActiveStroke(true)
}

function onCanvasPointerCancel(event: PointerEvent): void {
  if (activePointerId !== event.pointerId) return
  finalizeActiveStroke(false)
}

function onCanvasPointerLeave(): void {
  eraserCursor.value.visible = false
}

// ---- 历史操作 ----
function onUndo(): void {
  if (history.undo()) {
    historyVersion.value += 1
    saveCurrentDraft()
    scheduleRender()
  }
}

function onRedo(): void {
  if (history.redo()) {
    historyVersion.value += 1
    saveCurrentDraft()
    scheduleRender()
  }
}

function onClear(): void {
  if (history.clear()) {
    historyVersion.value += 1
    saveCurrentDraft()
    scheduleRender()
  }
}

// ---- 窗口拖拽、8向缩放与折叠胶囊拖拽 ----
const isDragging = ref(false)
const isResizing = ref(false)

interface DragSession {
  mode: 'move' | 'pill' | 'resize'
  pointerId: number
  startX: number
  startY: number
  startRect: WindowRect
  edge?: ResizeEdge
  moved: boolean
}

let dragSession: DragSession | null = null

function startWindowMove(event: PointerEvent): void {
  if (event.button !== 0 && event.pointerType === 'mouse') return
  const target = event.target as HTMLElement | null
  if (target?.closest('button, input, select, a')) return

  event.preventDefault()
  const el = event.currentTarget as HTMLElement | null
  try {
    el?.setPointerCapture(event.pointerId)
  } catch {
    // ignore
  }
  isDragging.value = true
  dragSession = {
    mode: 'move',
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    startRect: { ...windowRect.value },
    moved: false,
  }
}

function startPillDrag(event: PointerEvent): void {
  if (event.button !== 0 && event.pointerType === 'mouse') return
  const target = event.target as HTMLElement | null
  if (target?.closest('.sp-pill-close')) return

  event.preventDefault()
  const el = event.currentTarget as HTMLElement | null
  try {
    el?.setPointerCapture(event.pointerId)
  } catch {
    // ignore
  }
  isDragging.value = true
  dragSession = {
    mode: 'pill',
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    startRect: { ...windowRect.value },
    moved: false,
  }
}

function startResize(edge: ResizeEdge, event: PointerEvent): void {
  if (event.button !== 0 && event.pointerType === 'mouse') return
  event.preventDefault()
  event.stopPropagation()

  const el = event.currentTarget as HTMLElement | null
  try {
    el?.setPointerCapture(event.pointerId)
  } catch {
    // ignore
  }
  isResizing.value = true
  dragSession = {
    mode: 'resize',
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    startRect: { ...windowRect.value },
    edge,
    moved: false,
  }
}

function onChromePointerMove(event: PointerEvent): void {
  if (!dragSession || dragSession.pointerId !== event.pointerId) return
  const dx = event.clientX - dragSession.startX
  const dy = event.clientY - dragSession.startY

  if (!dragSession.moved && Math.hypot(dx, dy) >= 4) {
    dragSession.moved = true
  }

  const vp = readViewport()
  if (dragSession.mode === 'move') {
    windowRect.value = clampWindowRect(
      {
        ...dragSession.startRect,
        x: dragSession.startRect.x + dx,
        y: dragSession.startRect.y + dy,
      },
      vp,
    )
    return
  }

  if (dragSession.mode === 'pill') {
    const pillWidth = 176
    const pillHeight = 42
    const maxX = Math.max(12, vp.width - pillWidth - 12)
    const maxY = Math.max(12, vp.height - pillHeight - 12)
    windowRect.value = {
      ...dragSession.startRect,
      x: Math.round(Math.min(Math.max(dragSession.startRect.x + dx, 12), maxX)),
      y: Math.round(Math.min(Math.max(dragSession.startRect.y + dy, 12), maxY)),
    }
    return
  }

  if (dragSession.mode === 'resize' && dragSession.edge) {
    windowRect.value = resizeWindowRect(dragSession.startRect, dragSession.edge, dx, dy, vp)
  }
}

function onChromePointerUp(event: PointerEvent): void {
  if (!dragSession || dragSession.pointerId !== event.pointerId) return
  const session = dragSession
  dragSession = null
  isDragging.value = false
  isResizing.value = false

  const el = event.currentTarget as HTMLElement | null
  try {
    if (el && el.hasPointerCapture(event.pointerId)) {
      el.releasePointerCapture(event.pointerId)
    }
  } catch {
    // ignore
  }

  if (session.mode === 'pill' && !session.moved) {
    restoreFromPill()
    return
  }

  if (session.mode === 'move' || session.mode === 'resize') {
    windowRect.value = clampWindowRect(windowRect.value, readViewport())
  }
  persistPrefs()
}

function minimizeToPill(): void {
  if (activeDraftItem) finalizeActiveStroke(true)
  minimized.value = true
}

function restoreFromPill(): void {
  minimized.value = false
  windowRect.value = clampWindowRect(windowRect.value, readViewport())
  persistPrefs()
}

function closeWindow(): void {
  if (activeDraftItem) finalizeActiveStroke(true)
  emit('update:open', false)
}

// ---- 键盘快捷键与 Shift 实时约束 ----
function onWindowKeydown(event: KeyboardEvent): void {
  if (!props.open) return

  if (
    event.key === 'Shift' &&
    activeDraftItem &&
    activeDraftItem.kind !== 'pen' &&
    activeDraftItem.kind !== 'eraser' &&
    activeShapeStart &&
    activeShapeRawEnd
  ) {
    activeDraftItem.end = constrainShapeEnd(
      activeDraftItem.kind,
      activeShapeStart,
      activeShapeRawEnd,
      true,
    )
    scheduleRender()
    return
  }

  const target = event.target as HTMLElement | null
  if (isTextEditingTarget(target)) return

  if (event.key === 'Escape') {
    event.preventDefault()
    closeWindow()
    return
  }

  if (minimized.value) return

  const mod = event.ctrlKey || event.metaKey
  if (!mod) return

  const lower = event.key.toLowerCase()
  if (lower === 'z' && !event.shiftKey) {
    if (canUndo.value) {
      event.preventDefault()
      onUndo()
    }
  } else if ((lower === 'z' && event.shiftKey) || lower === 'y') {
    if (canRedo.value) {
      event.preventDefault()
      onRedo()
    }
  }
}

function onWindowKeyup(event: KeyboardEvent): void {
  if (
    event.key === 'Shift' &&
    activeDraftItem &&
    activeDraftItem.kind !== 'pen' &&
    activeDraftItem.kind !== 'eraser' &&
    activeShapeStart &&
    activeShapeRawEnd
  ) {
    activeDraftItem.end = constrainShapeEnd(
      activeDraftItem.kind,
      activeShapeStart,
      activeShapeRawEnd,
      false,
    )
    scheduleRender()
  }
}

function onViewportResize(): void {
  if (!minimized.value) {
    windowRect.value = clampWindowRect(windowRect.value, readViewport())
  }
  syncStageSize()
}

// ---- 监听草稿键、显示态与主题变化 ----
watch(
  () => props.draftKey,
  (nextKey, prevKey) => {
    if (prevKey && prevKey !== nextKey && activeDraftItem) {
      finalizeActiveStroke(true, prevKey)
    }
    loadDraftForKey(nextKey)
  },
  { immediate: true },
)

watch(
  () => props.open,
  (isOpen, wasOpen) => {
    if (isOpen && !wasOpen && minimized.value) {
      minimized.value = false
    }
  },
)

watch(
  [() => props.open, minimized],
  async ([isOpen, isMin]) => {
    if (isOpen && !isMin) {
      windowRect.value = clampWindowRect(windowRect.value, readViewport())
      await nextTick()
      attachResizeObserver()
      scheduleRender()
    } else {
      detachResizeObserver()
    }
  },
  { immediate: true },
)

watch(isDark, () => {
  scheduleRender()
})

const windowStyle = computed(() => ({
  left: `${windowRect.value.x}px`,
  top: `${windowRect.value.y}px`,
  width: `${windowRect.value.width}px`,
  height: `${windowRect.value.height}px`,
}))

const pillStyle = computed(() => {
  const vp = readViewport()
  const maxX = Math.max(12, vp.width - 188)
  const maxY = Math.max(12, vp.height - 54)
  return {
    left: `${Math.min(Math.max(windowRect.value.x, 12), maxX)}px`,
    top: `${Math.min(Math.max(windowRect.value.y, 12), maxY)}px`,
  }
})

const eraserCursorStyle = computed(() => ({
  width: `${eraserWidth.value}px`,
  height: `${eraserWidth.value}px`,
  transform: `translate(${eraserCursor.value.x - eraserWidth.value / 2}px, ${eraserCursor.value.y - eraserWidth.value / 2}px)`,
}))

const shellClasses = computed(() => [
  isDark.value ? 'is-dark' : 'is-light',
  {
    'is-calm': props.calm,
    'is-minimal': props.minimal && !props.calm,
    'is-dragging': isDragging.value || isResizing.value,
  },
])

const RESIZE_EDGES: readonly ResizeEdge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']

const TOOL_BUTTONS: ReadonlyArray<{ id: ScratchpadTool; label: string; title: string }> = [
  { id: 'pen', label: '画笔', title: '自由画笔' },
  { id: 'eraser', label: '橡皮', title: '橡皮擦（仅擦除墨迹，不伤纸底）' },
  { id: 'line', label: '直线', title: '直线（按住 Shift 吸附 45°）' },
  { id: 'arrow', label: '箭头', title: '箭头（按住 Shift 吸附 45°）' },
  { id: 'rect', label: '矩形', title: '矩形（按住 Shift 画正方形）' },
  { id: 'ellipse', label: '椭圆', title: '椭圆 / 圆（按住 Shift 画正圆）' },
]

onMounted(() => {
  window.addEventListener('keydown', onWindowKeydown)
  window.addEventListener('keyup', onWindowKeyup)
  window.addEventListener('resize', onViewportResize)
})

onBeforeUnmount(() => {
  if (activeDraftItem) finalizeActiveStroke(true)
  if (rafId !== null) window.cancelAnimationFrame(rafId)
  detachResizeObserver()
  window.removeEventListener('keydown', onWindowKeydown)
  window.removeEventListener('keyup', onWindowKeyup)
  window.removeEventListener('resize', onViewportResize)
})
</script>

<template>
  <Teleport to="body">
    <!-- 折叠胶囊态 -->
    <div
      v-if="open && minimized"
      class="sp-pill"
      :class="shellClasses"
      :style="pillStyle"
      role="region"
      aria-label="已折叠的草稿纸"
      title="点击展开草稿纸，按住可拖拽位置"
      @pointerdown="startPillDrag"
      @pointermove="onChromePointerMove"
      @pointerup="onChromePointerUp"
      @pointercancel="onChromePointerUp"
    >
      <span class="sp-grip" aria-hidden="true">⋮⋮</span>
      <svg
        class="sp-pill-icon"
        viewBox="0 0 24 24"
        width="14"
        height="14"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
      <span class="sp-pill-title">草稿纸</span>
      <span v-if="strokeCount > 0" class="sp-pill-count">{{ strokeCount }}笔</span>
      <button
        type="button"
        class="sp-pill-close"
        title="关闭草稿纸"
        aria-label="关闭草稿纸"
        @click.stop="closeWindow"
      >
        ✕
      </button>
    </div>

    <!-- 展开可拖拽悬浮窗口态 -->
    <section
      v-else-if="open"
      class="sp-window"
      :class="shellClasses"
      :style="windowStyle"
      role="dialog"
      aria-modal="false"
      aria-label="刷题草稿纸"
    >
      <!-- 顶部可拖拽标题栏 -->
      <header
        class="sp-head"
        title="按住拖拽移动，双击折叠为胶囊"
        @pointerdown="startWindowMove"
        @pointermove="onChromePointerMove"
        @pointerup="onChromePointerUp"
        @pointercancel="onChromePointerUp"
        @dblclick="minimizeToPill"
      >
        <div class="sp-head-left">
          <span class="sp-grip" aria-hidden="true">⋮⋮</span>
          <span class="sp-title">草稿纸</span>
          <span v-if="contextLabel" class="sp-context-tag">{{ contextLabel }}</span>
          <span v-if="strokeCount > 0" class="sp-saved-tag" title="已自动缓存在本机浏览器">
            已存 {{ strokeCount }} 笔
          </span>
        </div>

        <div class="sp-head-actions">
          <button
            type="button"
            class="sp-head-btn sp-paper-btn"
            :title="`切换纸底（当前：${paperLabel}）`"
            @click="cyclePaperStyle"
          >
            {{ paperLabel }}
          </button>
          <button
            type="button"
            class="sp-head-btn"
            title="折叠为胶囊"
            aria-label="折叠草稿纸"
            @click="minimizeToPill"
          >
            <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <path d="M3 8h10" />
            </svg>
          </button>
          <button
            type="button"
            class="sp-head-btn sp-head-btn--close"
            title="关闭草稿纸 (Esc)"
            aria-label="关闭草稿纸"
            @click="closeWindow"
          >
            <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </div>
      </header>

      <!-- 紧凑双行工具栏 -->
      <div class="sp-toolbar">
        <div class="sp-bar-row">
          <div class="sp-tool-group" role="toolbar" aria-label="绘图工具">
            <button
              v-for="item in TOOL_BUTTONS"
              :key="item.id"
              type="button"
              class="sp-tool-btn"
              :class="{ 'is-active': tool === item.id }"
              :title="item.title"
              :aria-label="item.label"
              :aria-pressed="tool === item.id"
              @click="selectTool(item.id)"
            >
              <!-- 画笔 -->
              <svg v-if="item.id === 'pen'" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
              <!-- 橡皮擦 -->
              <svg v-else-if="item.id === 'eraser'" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" />
                <path d="M22 21H7" />
                <path d="m5 11 9 9" />
              </svg>
              <!-- 直线 -->
              <svg v-else-if="item.id === 'line'" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <path d="M5 19 19 5" />
              </svg>
              <!-- 箭头 -->
              <svg v-else-if="item.id === 'arrow'" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M5 19 19 5" />
                <path d="M10 5h9v9" />
              </svg>
              <!-- 矩形 -->
              <svg v-else-if="item.id === 'rect'" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round">
                <rect x="4" y="5" width="16" height="14" rx="1.5" />
              </svg>
              <!-- 椭圆 -->
              <svg v-else viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9">
                <ellipse cx="12" cy="12" rx="8.5" ry="6.5" />
              </svg>
            </button>
          </div>

          <div class="sp-action-group">
            <button
              type="button"
              class="sp-tool-btn"
              :disabled="!canUndo"
              title="撤销 (Ctrl+Z)"
              aria-label="撤销"
              @click="onUndo"
            >
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 14 4 9l5-5" />
                <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
              </svg>
            </button>
            <button
              type="button"
              class="sp-tool-btn"
              :disabled="!canRedo"
              title="重做 (Ctrl+Shift+Z)"
              aria-label="重做"
              @click="onRedo"
            >
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="m15 14 5-5-5-5" />
                <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
              </svg>
            </button>
            <button
              type="button"
              class="sp-tool-btn sp-tool-btn--danger"
              :disabled="isEmpty"
              title="清空画布（清空后仍可用 Ctrl+Z 撤销恢复）"
              aria-label="清空画布"
              @click="onClear"
            >
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 6h18" />
                <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                <path d="M19 6v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6" />
              </svg>
            </button>
          </div>
        </div>

        <div class="sp-bar-row sp-bar-row--style">
          <!-- 颜色组 -->
          <div class="sp-colors" :class="{ 'is-dimmed': tool === 'eraser' }" aria-label="画笔颜色">
            <button
              v-for="preset in SCRATCHPAD_COLORS"
              :key="preset.id"
              type="button"
              class="sp-swatch"
              :class="{
                'is-auto': preset.value === AUTO_INK_COLOR,
                'is-selected': color === preset.value && tool !== 'eraser',
              }"
              :style="preset.value === AUTO_INK_COLOR ? undefined : { '--swatch': preset.value }"
              :title="preset.label"
              :aria-label="preset.label"
              @click="selectColor(preset.value)"
            />

            <label
              class="sp-swatch sp-swatch--custom"
              :class="{ 'is-selected': isCustomColor && tool !== 'eraser' }"
              :style="isCustomColor ? { '--swatch': color } : undefined"
              title="自定义颜色"
            >
              <input
                type="color"
                class="sp-color-input"
                :value="customPickerValue"
                aria-label="自定义颜色"
                @input="onCustomColorInput"
              />
            </label>
          </div>

          <span class="sp-divider" aria-hidden="true" />

          <!-- 粗细组 -->
          <div class="sp-widths" :aria-label="tool === 'eraser' ? '橡皮粗细' : '线条粗细'">
            <button
              v-for="(presetW, idx) in widthPresets"
              :key="presetW"
              type="button"
              class="sp-width-dot-btn"
              :class="{ 'is-active': activeWidth === presetW }"
              :title="`${tool === 'eraser' ? '橡皮' : '粗细'} ${presetW}px`"
              :aria-label="`${presetW}px`"
              @click="activeWidth = presetW"
            >
              <span
                class="sp-width-dot"
                :style="{ width: `${5 + idx * 2.5}px`, height: `${5 + idx * 2.5}px` }"
              />
            </button>
            <input
              v-model.number="activeWidth"
              type="range"
              class="sp-width-slider"
              :min="widthMin"
              :max="widthMax"
              step="1"
              :aria-label="tool === 'eraser' ? '调节橡皮粗细' : '调节笔触粗细'"
            />
            <span class="sp-width-value">{{ activeWidth }}px</span>
          </div>
        </div>
      </div>

      <!-- 纸底与矢量墨迹层画布 -->
      <div
        ref="stageRef"
        class="sp-stage"
        :class="[`paper--${paperStyle}`, `cursor--${tool}`]"
      >
        <canvas
          ref="canvasRef"
          class="sp-canvas"
          @pointerdown="onCanvasPointerDown"
          @pointermove="onCanvasPointerMove"
          @pointerup="onCanvasPointerUp"
          @pointercancel="onCanvasPointerCancel"
          @pointerleave="onCanvasPointerLeave"
        />

        <div
          v-if="tool === 'eraser' && eraserCursor.visible"
          class="sp-eraser-cursor"
          :style="eraserCursorStyle"
          aria-hidden="true"
        />

        <div v-if="isEmpty" class="sp-empty-hint" aria-hidden="true">
          自由涂鸦或绘制图形（按住 Shift 锁定正方 / 正圆 / 45°）· 仅本地缓存
        </div>
      </div>

      <!-- 8 方向缩放热区 -->
      <div
        v-for="edge in RESIZE_EDGES"
        :key="edge"
        class="sp-resize"
        :class="`sp-resize--${edge}`"
        aria-hidden="true"
        @pointerdown="startResize(edge, $event)"
        @pointermove="onChromePointerMove"
        @pointerup="onChromePointerUp"
        @pointercancel="onChromePointerUp"
      />
      <span class="sp-corner-grip" aria-hidden="true" />
    </section>
  </Teleport>
</template>

<style scoped>
.sp-window,
.sp-pill {
  --sp-chrome: rgba(255, 255, 255, 0.9);
  --sp-chrome-2: rgba(248, 250, 252, 0.85);
  --sp-border: rgba(24, 24, 27, 0.13);
  --sp-border-strong: rgba(24, 24, 27, 0.24);
  --sp-text: #18181b;
  --sp-muted: #64748b;
  --sp-accent: #059669;
  --sp-accent-soft: rgba(5, 150, 105, 0.13);
  --sp-danger: #dc2626;
  --sp-danger-soft: rgba(220, 38, 38, 0.1);
  --sp-paper: #ffffff;
  --sp-grid-line: rgba(15, 23, 42, 0.065);
  --sp-dot-color: rgba(15, 23, 42, 0.18);
  --sp-shadow: 0 18px 46px rgba(15, 23, 42, 0.18), 0 2px 8px rgba(15, 23, 42, 0.08);
  --sp-blur: blur(16px) saturate(160%);

  position: fixed;
  z-index: 145;
  color: var(--sp-text);
  font-size: 13px;
  user-select: none;
  box-sizing: border-box;
}

.sp-window.is-dark,
.sp-pill.is-dark {
  --sp-chrome: rgba(20, 29, 49, 0.92);
  --sp-chrome-2: rgba(28, 39, 64, 0.9);
  --sp-border: rgba(148, 163, 184, 0.22);
  --sp-border-strong: rgba(203, 213, 225, 0.38);
  --sp-text: #f8fafc;
  --sp-muted: #94a3b8;
  --sp-accent: #34d399;
  --sp-accent-soft: rgba(52, 211, 153, 0.18);
  --sp-danger: #f87171;
  --sp-danger-soft: rgba(248, 113, 113, 0.16);
  --sp-paper: #0f172a;
  --sp-grid-line: rgba(148, 163, 184, 0.11);
  --sp-dot-color: rgba(148, 163, 184, 0.24);
  --sp-shadow: 0 20px 52px rgba(0, 0, 0, 0.52), 0 2px 10px rgba(0, 0, 0, 0.28);
}

.sp-window.is-minimal,
.sp-pill.is-minimal {
  --sp-blur: none;
  --sp-chrome: #ffffff;
  --sp-chrome-2: #f8fafc;
  --sp-shadow: 0 8px 24px rgba(15, 23, 42, 0.1);
}

.sp-window.is-minimal.is-dark,
.sp-pill.is-minimal.is-dark {
  --sp-chrome: #141d31;
  --sp-chrome-2: #1a253d;
  --sp-shadow: 0 10px 28px rgba(0, 0, 0, 0.42);
}

.sp-window.is-calm,
.sp-pill.is-calm {
  --sp-blur: none;
  --sp-chrome: #ffffff;
  --sp-chrome-2: #f7f7f6;
  --sp-border: rgba(9, 9, 11, 0.16);
  --sp-border-strong: rgba(9, 9, 11, 0.34);
  --sp-text: #09090b;
  --sp-muted: #71717a;
  --sp-accent: #09090b;
  --sp-accent-soft: rgba(9, 9, 11, 0.08);
  --sp-danger: #18181b;
  --sp-danger-soft: rgba(9, 9, 11, 0.08);
  --sp-paper: #ffffff;
  --sp-grid-line: rgba(9, 9, 11, 0.06);
  --sp-dot-color: rgba(9, 9, 11, 0.18);
  --sp-shadow: 0 10px 30px rgba(9, 9, 11, 0.12);
}

.sp-window.is-calm.is-dark,
.sp-pill.is-calm.is-dark {
  --sp-chrome: #111111;
  --sp-chrome-2: #18181b;
  --sp-border: rgba(255, 255, 255, 0.16);
  --sp-border-strong: rgba(255, 255, 255, 0.34);
  --sp-text: #fafafa;
  --sp-muted: #a1a1aa;
  --sp-accent: #fafafa;
  --sp-accent-soft: rgba(255, 255, 255, 0.12);
  --sp-danger: #fafafa;
  --sp-danger-soft: rgba(255, 255, 255, 0.12);
  --sp-paper: #0c0c0d;
  --sp-grid-line: rgba(255, 255, 255, 0.075);
  --sp-dot-color: rgba(255, 255, 255, 0.2);
  --sp-shadow: 0 14px 36px rgba(0, 0, 0, 0.56);
}

.sp-window {
  display: flex;
  flex-direction: column;
  border-radius: 14px;
  border: 1px solid var(--sp-border);
  background: var(--sp-chrome);
  backdrop-filter: var(--sp-blur);
  -webkit-backdrop-filter: var(--sp-blur);
  box-shadow: var(--sp-shadow);
  overflow: hidden;
}

.sp-window.is-dragging {
  border-color: var(--sp-border-strong);
}

/* ---- 折叠胶囊 ---- */
.sp-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 40px;
  padding: 0 8px 0 11px;
  border-radius: 999px;
  border: 1px solid var(--sp-border-strong);
  background: var(--sp-chrome);
  backdrop-filter: var(--sp-blur);
  -webkit-backdrop-filter: var(--sp-blur);
  box-shadow: var(--sp-shadow);
  cursor: grab;
  touch-action: none;
}

.sp-pill:active {
  cursor: grabbing;
}

.sp-pill-icon {
  color: var(--sp-accent);
  flex: none;
}

.sp-pill-title {
  font-weight: 600;
  font-size: 13px;
  white-space: nowrap;
}

.sp-pill-count {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--sp-accent-soft);
  color: var(--sp-accent);
  font-size: 11px;
  font-weight: 600;
}

.sp-pill-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--sp-muted);
  cursor: pointer;
  font-size: 12px;
  transition: background-color 140ms ease, color 140ms ease;
}

.sp-pill-close:hover {
  background: var(--sp-danger-soft);
  color: var(--sp-danger);
}

/* ---- 顶部拖拽标题栏 ---- */
.sp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 36px;
  padding: 0 8px 0 10px;
  border-bottom: 1px solid var(--sp-border);
  background: var(--sp-chrome);
  cursor: grab;
  touch-action: none;
  flex: none;
}

.sp-head:active {
  cursor: grabbing;
}

.sp-head-left {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.sp-grip {
  color: var(--sp-muted);
  font-size: 12px;
  letter-spacing: -1px;
  opacity: 0.75;
}

.sp-title {
  font-weight: 600;
  font-size: 13px;
  white-space: nowrap;
}

.sp-context-tag {
  padding: 1px 6px;
  border-radius: 6px;
  background: var(--sp-accent-soft);
  color: var(--sp-accent);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  max-width: 110px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sp-saved-tag {
  color: var(--sp-muted);
  font-size: 11px;
  white-space: nowrap;
}

.sp-head-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: none;
}

.sp-head-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 24px;
  min-width: 24px;
  padding: 0 5px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--sp-muted);
  font-size: 11px;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}

.sp-head-btn:hover {
  background: var(--sp-accent-soft);
  color: var(--sp-text);
}

.sp-head-btn--close:hover {
  background: var(--sp-danger-soft);
  color: var(--sp-danger);
}

.sp-paper-btn {
  padding: 0 7px;
  border-color: var(--sp-border);
  color: var(--sp-text);
  font-weight: 500;
}

/* ---- 工具栏 ---- */
.sp-toolbar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 6px 8px;
  border-bottom: 1px solid var(--sp-border);
  background: var(--sp-chrome-2);
  flex: none;
}

.sp-bar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
}

.sp-bar-row--style {
  justify-content: flex-start;
  gap: 8px;
}

.sp-tool-group,
.sp-action-group {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.sp-tool-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--sp-text);
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}

.sp-tool-btn:hover:not(:disabled) {
  background: var(--sp-accent-soft);
  color: var(--sp-accent);
}

.sp-tool-btn.is-active {
  background: var(--sp-accent-soft);
  border-color: var(--sp-accent);
  color: var(--sp-accent);
}

.sp-tool-btn--danger:hover:not(:disabled) {
  background: var(--sp-danger-soft);
  color: var(--sp-danger);
}

.sp-tool-btn:disabled {
  opacity: 0.34;
  cursor: not-allowed;
}

/* ---- 颜色选择 ---- */
.sp-colors {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: opacity 160ms ease;
}

.sp-colors.is-dimmed {
  opacity: 0.5;
}

.sp-swatch {
  position: relative;
  width: 18px;
  height: 18px;
  padding: 0;
  border-radius: 999px;
  border: 1.5px solid var(--sp-border-strong);
  background: var(--swatch, #18181b);
  cursor: pointer;
  flex: none;
  transition: transform 130ms ease, box-shadow 130ms ease;
}

.sp-swatch:hover {
  transform: scale(1.12);
}

.sp-swatch.is-auto {
  background: linear-gradient(135deg, #18181b 50%, #f4f4f5 50%);
}

.sp-swatch.is-selected {
  box-shadow: 0 0 0 2px var(--sp-chrome), 0 0 0 3.5px var(--sp-accent);
  transform: scale(1.06);
}

.sp-swatch--custom {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(
    --swatch,
    conic-gradient(#ef4444, #f59e0b, #10b981, #3b82f6, #a855f7, #ef4444)
  );
  overflow: hidden;
}

.sp-color-input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
  border: 0;
  padding: 0;
}

.sp-divider {
  width: 1px;
  height: 16px;
  background: var(--sp-border);
  flex: none;
}

/* ---- 粗细选择 ---- */
.sp-widths {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 1;
  min-width: 120px;
}

.sp-width-dot-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--sp-text);
  cursor: pointer;
  padding: 0;
}

.sp-width-dot-btn:hover {
  background: var(--sp-accent-soft);
}

.sp-width-dot-btn.is-active {
  background: var(--sp-accent-soft);
  border-color: var(--sp-accent);
  color: var(--sp-accent);
}

.sp-width-dot {
  display: block;
  border-radius: 999px;
  background: currentColor;
}

.sp-width-slider {
  width: 66px;
  max-width: 90px;
  flex: 1;
  accent-color: var(--sp-accent);
  cursor: pointer;
  height: 4px;
}

.sp-width-value {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--sp-muted);
  min-width: 28px;
  text-align: right;
}

/* ---- 纸底与画布 ---- */
.sp-stage {
  position: relative;
  flex: 1;
  min-height: 140px;
  background-color: var(--sp-paper);
  overflow: hidden;
}

.sp-stage.paper--grid {
  background-image:
    linear-gradient(to right, var(--sp-grid-line) 1px, transparent 1px),
    linear-gradient(to bottom, var(--sp-grid-line) 1px, transparent 1px);
  background-size: 20px 20px;
}

.sp-stage.paper--dot {
  background-image: radial-gradient(circle, var(--sp-dot-color) 1.1px, transparent 1.1px);
  background-size: 18px 18px;
}

.sp-stage.cursor--pen,
.sp-stage.cursor--line,
.sp-stage.cursor--arrow,
.sp-stage.cursor--rect,
.sp-stage.cursor--ellipse {
  cursor: crosshair;
}

.sp-stage.cursor--eraser {
  cursor: none;
}

.sp-canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
}

.sp-eraser-cursor {
  position: absolute;
  top: 0;
  left: 0;
  border-radius: 999px;
  border: 1.5px solid var(--sp-accent);
  background: var(--sp-accent-soft);
  pointer-events: none;
  z-index: 2;
}

.sp-empty-hint {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 10px;
  font-size: 11px;
  color: var(--sp-muted);
  opacity: 0.72;
  pointer-events: none;
  text-align: center;
}

/* ---- 8 方向缩放热区 ---- */
.sp-resize {
  position: absolute;
  z-index: 4;
  touch-action: none;
}

.sp-resize--n {
  top: 0;
  left: 10px;
  right: 10px;
  height: 5px;
  cursor: ns-resize;
}

.sp-resize--s {
  bottom: 0;
  left: 10px;
  right: 10px;
  height: 6px;
  cursor: ns-resize;
}

.sp-resize--e {
  top: 10px;
  bottom: 10px;
  right: 0;
  width: 6px;
  cursor: ew-resize;
}

.sp-resize--w {
  top: 10px;
  bottom: 10px;
  left: 0;
  width: 6px;
  cursor: ew-resize;
}

.sp-resize--ne {
  top: 0;
  right: 0;
  width: 12px;
  height: 12px;
  cursor: nesw-resize;
}

.sp-resize--nw {
  top: 0;
  left: 0;
  width: 12px;
  height: 12px;
  cursor: nwse-resize;
}

.sp-resize--se {
  bottom: 0;
  right: 0;
  width: 16px;
  height: 16px;
  cursor: nwse-resize;
}

.sp-resize--sw {
  bottom: 0;
  left: 0;
  width: 14px;
  height: 14px;
  cursor: nesw-resize;
}

.sp-corner-grip {
  position: absolute;
  right: 4px;
  bottom: 4px;
  width: 10px;
  height: 10px;
  pointer-events: none;
  z-index: 3;
  opacity: 0.48;
  background:
    linear-gradient(135deg, transparent 45%, var(--sp-muted) 45%, var(--sp-muted) 58%, transparent 58%),
    linear-gradient(135deg, transparent 72%, var(--sp-muted) 72%, var(--sp-muted) 85%, transparent 85%);
}

@media (max-width: 680px) {
  .sp-saved-tag {
    display: none;
  }

  .sp-width-slider {
    width: 48px;
  }

  .sp-empty-hint {
    font-size: 10.5px;
  }
}
</style>
