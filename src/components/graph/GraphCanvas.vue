<!-- src/components/graph/GraphCanvas.vue -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  computeHorizontalTreeLayout,
  initForceBodies,
  nodeRadius,
  statusMeta,
  stepForceSimulation,
  type ForceBody,
  type GraphEdgeVO,
  type GraphNodeStatus,
  type GraphNodeVO,
  type GraphViewMode,
} from '../../api/graph'

const props = defineProps<{
  nodes: GraphNodeVO[]
  edges: GraphEdgeVO[]
  rootTitle: string
  mode: Extract<GraphViewMode, 'tree' | 'force'>
  selectedNodeId: number | null
  hiddenStatuses: Set<GraphNodeStatus>
  matchedNodeIds: Set<number>
  newlyUnlockedIds: number[]
  theme: 'light' | 'dark'
}>()

const emit = defineEmits<{
  selectNode: [nodeId: number]
}>()

const containerRef = ref<HTMLElement | null>(null)
const viewW = ref(960)
const viewH = ref(640)

const camX = ref(0)
const camY = ref(0)
const zoom = ref(1)
const animatingCam = ref(false)
const hoveredNodeId = ref<number | null>(null)

// 画布拖拽平移
const panning = ref(false)
let panStartX = 0
let panStartY = 0
let panOriginX = 0
let panOriginY = 0
let panPointerId: number | null = null

// 力引导物理状态
const forcePositions = ref<Map<number, { x: number; y: number }>>(new Map())
let forceBodies: Map<number, ForceBody> = new Map()
let forceAlpha = 1
let forceRaf = 0
let draggedForceId: number | null = null

const treeLayout = computed(() => computeHorizontalTreeLayout(props.nodes, props.edges))

function stopForceLoop() {
  if (forceRaf) {
    cancelAnimationFrame(forceRaf)
    forceRaf = 0
  }
}

function syncForceMap() {
  const next = new Map<number, { x: number; y: number }>()
  for (const [id, b] of forceBodies.entries()) {
    next.set(id, { x: b.x, y: b.y })
  }
  forcePositions.value = next
}

function startForceLoop(reinit = false) {
  stopForceLoop()
  if (reinit || forceBodies.size !== props.nodes.length) {
    forceBodies = initForceBodies(props.nodes)
  }
  forceAlpha = 1
  // 先预热 28 步，避免开屏节点重叠闪烁
  for (let i = 0; i < 28; i++) {
    stepForceSimulation(forceBodies, props.edges, forceAlpha)
    forceAlpha = Math.max(0.18, forceAlpha * 0.97)
  }
  syncForceMap()

  const tick = () => {
    if (props.mode !== 'force') return
    const energy = stepForceSimulation(forceBodies, props.edges, forceAlpha)
    forceAlpha = Math.max(0.06, forceAlpha * 0.985)
    syncForceMap()
    if (energy > 0.08 || draggedForceId !== null) {
      forceRaf = requestAnimationFrame(tick)
    } else {
      forceRaf = 0
    }
  }
  forceRaf = requestAnimationFrame(tick)
}

function getNodePos(id: number): { x: number; y: number } {
  if (props.mode === 'force') {
    return forcePositions.value.get(id) ?? { x: 0, y: 0 }
  }
  const p = treeLayout.value.positions.get(id)
  return p ? { x: p.x, y: p.y } : { x: 0, y: 0 }
}

function fitToView(smooth = true) {
  const w = Math.max(320, viewW.value)
  const h = Math.max(320, viewH.value)
  let minX = -200
  let maxX = 200
  let minY = -150
  let maxY = 150

  if (props.mode === 'tree') {
    const b = treeLayout.value.bounds
    minX = b.minX
    maxX = b.maxX
    minY = b.minY
    maxY = b.maxY
  } else if (forcePositions.value.size > 0) {
    minX = Infinity
    maxX = -Infinity
    minY = Infinity
    maxY = -Infinity
    for (const p of forcePositions.value.values()) {
      minX = Math.min(minX, p.x - 110)
      maxX = Math.max(maxX, p.x + 110)
      minY = Math.min(minY, p.y - 70)
      maxY = Math.max(maxY, p.y + 70)
    }
  }

  // 左侧预留浮动控制卡视觉呼吸空间
  const leftReserve = w > 980 ? 270 : 24
  const usableW = Math.max(260, w - leftReserve - 48)
  const usableH = Math.max(240, h - 120)
  const contentW = Math.max(220, maxX - minX)
  const contentH = Math.max(180, maxY - minY)

  const targetZoom = Math.max(0.45, Math.min(1.25, Math.min(usableW / contentW, usableH / contentH)))
  const centerWorldX = (minX + maxX) / 2
  const centerWorldY = (minY + maxY) / 2

  animatingCam.value = smooth
  zoom.value = Math.round(targetZoom * 100) / 100
  camX.value = leftReserve / 2 - centerWorldX * zoom.value
  camY.value = -centerWorldY * zoom.value
  if (smooth) {
    setTimeout(() => {
      animatingCam.value = false
    }, 380)
  }
}

function focusNode(nodeId: number) {
  const pos = getNodePos(nodeId)
  const targetZoom = Math.max(zoom.value, 1.05)
  animatingCam.value = true
  zoom.value = targetZoom
  const leftReserve = viewW.value > 980 ? 110 : 0
  camX.value = leftReserve - pos.x * targetZoom
  camY.value = -pos.y * targetZoom
  setTimeout(() => {
    animatingCam.value = false
  }, 400)
}

function zoomStep(delta: number) {
  const next = Math.max(0.35, Math.min(2.2, Math.round((zoom.value + delta) * 100) / 100))
  if (next === zoom.value) return
  const ratio = next / zoom.value
  animatingCam.value = true
  camX.value *= ratio
  camY.value *= ratio
  zoom.value = next
  setTimeout(() => {
    animatingCam.value = false
  }, 240)
}

defineExpose({ fitToView, focusNode })

function measure() {
  if (!containerRef.value) return
  const rect = containerRef.value.getBoundingClientRect()
  viewW.value = rect.width || 960
  viewH.value = rect.height || 640
}

let resizeObs: ResizeObserver | null = null

onMounted(() => {
  measure()
  if (containerRef.value && typeof ResizeObserver !== 'undefined') {
    resizeObs = new ResizeObserver(measure)
    resizeObs.observe(containerRef.value)
  }
  if (props.mode === 'force') startForceLoop(true)
  setTimeout(() => fitToView(false), 30)
})

onBeforeUnmount(() => {
  stopForceLoop()
  resizeObs?.disconnect()
})

watch(
  () => [props.nodes, props.mode] as const,
  ([, mode]) => {
    if (mode === 'force') {
      startForceLoop(true)
    } else {
      stopForceLoop()
    }
    setTimeout(() => fitToView(true), 20)
  },
)

// 当前高亮聚焦的关联集合（选中或悬停节点）
const focusId = computed(() => hoveredNodeId.value ?? props.selectedNodeId)

const connectedNodeSet = computed<Set<number>>(() => {
  const fid = focusId.value
  if (fid == null) return new Set()
  const set = new Set<number>([fid])
  for (const e of props.edges) {
    if (e.fromNodeId === fid) set.add(e.toNodeId)
    if (e.toNodeId === fid) set.add(e.fromNodeId)
  }
  return set
})

const newlyUnlockedSet = computed(() => new Set(props.newlyUnlockedIds))

function treeBezierPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.max(48, Math.abs(x2 - x1) * 0.5)
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
}

function forceLineEndpoints(fromId: number, toId: number, toImp: string) {
  const a = getNodePos(fromId)
  const b = getNodePos(toId)
  const dx = b.x - a.x
  const dy = b.y - a.y
  const dist = Math.hypot(dx, dy) || 1
  const padEnd = nodeRadius(toImp) + 7
  const ex = b.x - (dx / dist) * padEnd
  const ey = b.y - (dy / dist) * padEnd
  return { x1: a.x, y1: a.y, x2: ex, y2: ey }
}

const nodeById = computed(() => new Map(props.nodes.map(n => [n.id, n])))

// 画布指针平移与滚轮缩放
function onSvgPointerDown(ev: PointerEvent) {
  if (ev.button !== 0) return
  const target = ev.target as HTMLElement | null
  if (target?.closest('[data-node-hit="1"], .canvas-mini-bar')) return
  animatingCam.value = false
  panning.value = true
  panPointerId = ev.pointerId
  panStartX = ev.clientX
  panStartY = ev.clientY
  panOriginX = camX.value
  panOriginY = camY.value
  ;(ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId)
}

function onSvgPointerMove(ev: PointerEvent) {
  if (draggedForceId !== null && containerRef.value) {
    const rect = containerRef.value.getBoundingClientRect()
    const wx = (ev.clientX - rect.left - viewW.value / 2 - camX.value) / zoom.value
    const wy = (ev.clientY - rect.top - viewH.value / 2 - camY.value) / zoom.value
    const body = forceBodies.get(draggedForceId)
    if (body) {
      body.x = wx
      body.y = wy
      forceAlpha = Math.max(forceAlpha, 0.35)
      syncForceMap()
    }
    return
  }
  if (!panning.value || ev.pointerId !== panPointerId) return
  camX.value = panOriginX + (ev.clientX - panStartX)
  camY.value = panOriginY + (ev.clientY - panStartY)
}

function onSvgPointerUp(ev: PointerEvent) {
  if (draggedForceId !== null) {
    const body = forceBodies.get(draggedForceId)
    if (body) body.pinned = false
    draggedForceId = null
  }
  if (panning.value && ev.pointerId === panPointerId) {
    panning.value = false
    panPointerId = null
    const el = ev.currentTarget as HTMLElement
    if (el.hasPointerCapture(ev.pointerId)) el.releasePointerCapture(ev.pointerId)
  }
}

function onNodePointerDown(ev: PointerEvent, nodeId: number) {
  if (props.mode !== 'force' || ev.button !== 0) return
  ev.stopPropagation()
  draggedForceId = nodeId
  const body = forceBodies.get(nodeId)
  if (body) {
    body.pinned = true
    forceAlpha = Math.max(forceAlpha, 0.45)
    if (!forceRaf) startForceLoop(false)
  }
}

function onWheel(ev: WheelEvent) {
  if (!containerRef.value) return
  ev.preventDefault()
  const rect = containerRef.value.getBoundingClientRect()
  const mx = ev.clientX - rect.left - viewW.value / 2
  const my = ev.clientY - rect.top - viewH.value / 2
  const prev = zoom.value
  const factor = ev.deltaY < 0 ? 1.1 : 0.91
  const next = Math.max(0.35, Math.min(2.2, Math.round(prev * factor * 100) / 100))
  if (next === prev) return
  animatingCam.value = false
  const ratio = next / prev
  camX.value = mx - (mx - camX.value) * ratio
  camY.value = my - (my - camY.value) * ratio
  zoom.value = next
}

function isNodeDimmed(n: GraphNodeVO): boolean {
  if (props.hiddenStatuses.has(n.status)) return true
  if (props.matchedNodeIds.size > 0 && !props.matchedNodeIds.has(n.id)) return true
  if (focusId.value != null && !connectedNodeSet.value.has(n.id)) return true
  return false
}

function isEdgeHighlighted(e: GraphEdgeVO): boolean {
  const fid = focusId.value
  if (fid == null) return false
  return e.fromNodeId === fid || e.toNodeId === fid
}

const gTransform = computed(() => {
  const tx = viewW.value / 2 + camX.value
  const ty = viewH.value / 2 + camY.value
  return `translate(${tx}, ${ty}) scale(${zoom.value})`
})
</script>

<template>
  <div
    ref="containerRef"
    class="kg-canvas-wrap"
    :class="[theme === 'dark' ? 'is-dark' : 'is-light', { 'is-panning': panning }]"
    @pointerdown="onSvgPointerDown"
    @pointermove="onSvgPointerMove"
    @pointerup="onSvgPointerUp"
    @pointercancel="onSvgPointerUp"
    @wheel.prevent="onWheel"
  >
    <svg class="kg-svg" :width="viewW" :height="viewH">
      <defs>
        <marker
          id="kg-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" :fill="theme === 'dark' ? 'rgba(255,255,255,0.34)' : 'rgba(39,34,29,0.28)'" />
        </marker>
        <marker
          id="kg-arrow-active"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6.5"
          markerHeight="6.5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#f59e0b" />
        </marker>
        <filter id="kg-glow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="4.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <g class="kg-world" :class="{ 'is-animating': animatingCam }" :transform="gTransform">
        <!-- 树状图模式：从左侧虚拟章节根节点平滑发散至起点节点（对齐 ExamCraft） -->
        <template v-if="mode === 'tree'">
          <path
            v-for="childId in treeLayout.rootChildIds"
            :key="'root-' + childId"
            :d="treeBezierPath(treeLayout.rootX, treeLayout.rootY, getNodePos(childId).x, getNodePos(childId).y)"
            class="kg-edge kg-edge--root"
          />

          <g class="kg-root-node">
            <circle
              :cx="treeLayout.rootX"
              :cy="treeLayout.rootY"
              r="7.5"
              fill="#f59e0b"
            />
            <text
              :x="treeLayout.rootX - 14"
              :y="treeLayout.rootY + 4"
              text-anchor="end"
              class="kg-root-label"
            >
              {{ rootTitle }}
            </text>
          </g>
        </template>

        <!-- 知识点关系边 -->
        <g class="kg-edges">
          <template v-if="mode === 'tree'">
            <path
              v-for="e in edges"
              :key="e.id"
              :d="treeBezierPath(getNodePos(e.fromNodeId).x, getNodePos(e.fromNodeId).y, getNodePos(e.toNodeId).x, getNodePos(e.toNodeId).y)"
              class="kg-edge"
              :class="{
                'is-related': e.relationType === 'RELATED',
                'is-active': isEdgeHighlighted(e),
                'is-dim': focusId != null && !isEdgeHighlighted(e),
              }"
            />
          </template>
          <template v-else>
            <line
              v-for="e in edges"
              :key="e.id"
              v-bind="forceLineEndpoints(e.fromNodeId, e.toNodeId, nodeById.get(e.toNodeId)?.importance ?? 'IMPORTANT')"
              class="kg-edge"
              :class="{
                'is-related': e.relationType === 'RELATED',
                'is-active': isEdgeHighlighted(e),
                'is-dim': focusId != null && !isEdgeHighlighted(e),
              }"
              :marker-end="isEdgeHighlighted(e) ? 'url(#kg-arrow-active)' : 'url(#kg-arrow)'"
            />
          </template>
        </g>

        <!-- 圆形知识点节点 -->
        <g class="kg-nodes">
          <g
            v-for="n in nodes"
            :key="n.id"
            data-node-hit="1"
            class="kg-node"
            :class="{
              'is-selected': selectedNodeId === n.id,
              'is-dim': isNodeDimmed(n),
              'is-newly-unlocked': newlyUnlockedSet.has(n.id),
            }"
            :transform="`translate(${getNodePos(n.id).x}, ${getNodePos(n.id).y})`"
            @mouseenter="hoveredNodeId = n.id"
            @mouseleave="hoveredNodeId = null"
            @pointerdown="e => onNodePointerDown(e, n.id)"
            @click.stop="emit('selectNode', n.id)"
          >
            <!-- 选中态或新解锁态外圈光环 -->
            <circle
              v-if="selectedNodeId === n.id"
              :r="nodeRadius(n.importance) + 6"
              class="kg-select-ring"
            />
            <circle
              v-if="newlyUnlockedSet.has(n.id)"
              :r="nodeRadius(n.importance) + 9"
              class="kg-unlock-ring"
            />

            <!-- 节点实心圆：半径代表重要程度，颜色代表 5 状态 -->
            <circle
              :r="nodeRadius(n.importance)"
              :fill="statusMeta(n.status).color"
              :filter="n.status === 'LEARNING' || n.status === 'MASTERED' || n.status === 'QUIZ_PENDING' ? 'url(#kg-glow)' : undefined"
              class="kg-circle"
            />

            <!-- 已掌握微勾标 -->
            <path
              v-if="n.status === 'MASTERED'"
              d="M -3.5 0.2 L -1 2.8 L 4 -2.6"
              fill="none"
              stroke="#ffffff"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
            />

            <!-- 节点名称标注 -->
            <text
              :x="mode === 'tree' ? nodeRadius(n.importance) + 8 : 0"
              :y="mode === 'tree' ? 4 : nodeRadius(n.importance) + 15"
              :text-anchor="mode === 'tree' ? 'start' : 'middle'"
              class="kg-label"
              :class="{ 'is-strong': n.importance === 'CORE' || selectedNodeId === n.id }"
            >
              {{ n.title }}
            </text>
          </g>
        </g>
      </g>
    </svg>

    <!-- 右下角精简缩放与适配控制条 -->
    <div class="canvas-mini-bar">
      <button type="button" class="mini-btn" title="缩小" @click="zoomStep(-0.15)">−</button>
      <span class="mini-pct">{{ Math.round(zoom * 100) }}%</span>
      <button type="button" class="mini-btn" title="放大" @click="zoomStep(0.15)">+</button>
      <button type="button" class="mini-btn mini-btn--fit" title="居中适配画布" @click="fitToView(true)">
        适应
      </button>
      <button
        v-if="mode === 'force'"
        type="button"
        class="mini-btn mini-btn--fit"
        title="重新物理散布"
        @click="startForceLoop(true)"
      >
        重排
      </button>
    </div>
  </div>
</template>

<style scoped>
.kg-canvas-wrap {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  cursor: grab;
  user-select: none;
  touch-action: none;
}

.kg-canvas-wrap.is-panning {
  cursor: grabbing;
}

/* 忠实还原 ExamCraft：极简柔和米白纸底 / 深炭夜幕底（无嘈杂背景干扰） */
.kg-canvas-wrap.is-light {
  background: #efebe5;
  --edge-color: rgba(45, 40, 35, 0.22);
  --edge-related: rgba(139, 92, 246, 0.35);
  --label-color: #27221d;
  --select-ring: #18181b;
  --bar-bg: rgba(255, 255, 255, 0.88);
  --bar-border: rgba(15, 23, 42, 0.1);
  --bar-fg: #1f2937;
}

.kg-canvas-wrap.is-dark {
  background: #121318;
  --edge-color: rgba(255, 255, 255, 0.16);
  --edge-related: rgba(168, 85, 247, 0.36);
  --label-color: rgba(244, 244, 245, 0.9);
  --select-ring: #f8fafc;
  --bar-bg: rgba(24, 26, 36, 0.86);
  --bar-border: rgba(255, 255, 255, 0.12);
  --bar-fg: #e5e7eb;
}

.kg-svg {
  display: block;
}

.kg-world.is-animating {
  transition: transform 0.38s cubic-bezier(0.22, 1, 0.36, 1);
}

.kg-edge {
  fill: none;
  stroke: var(--edge-color);
  stroke-width: 1.4;
  transition: stroke 0.2s ease, opacity 0.2s ease, stroke-width 0.2s ease;
}

.kg-edge--root {
  stroke-dasharray: 2 0;
  opacity: 0.72;
}

.kg-edge.is-related {
  stroke: var(--edge-related);
  stroke-dasharray: 5 4;
}

.kg-edge.is-active {
  stroke: #f59e0b;
  stroke-width: 2.3;
  opacity: 1;
}

.kg-edge.is-dim {
  opacity: 0.16;
}

.kg-root-label {
  font-size: 13px;
  font-weight: 700;
  fill: var(--label-color);
}

.kg-node {
  cursor: pointer;
  transition: opacity 0.2s ease;
}

.kg-node.is-dim {
  opacity: 0.2;
}

.kg-circle {
  transition: transform 0.18s ease;
}

.kg-node:hover .kg-circle {
  transform: scale(1.16);
}

.kg-select-ring {
  fill: none;
  stroke: var(--select-ring);
  stroke-width: 2;
  opacity: 0.85;
}

.kg-unlock-ring {
  fill: none;
  stroke: #22c55e;
  stroke-width: 2;
  opacity: 0.85;
  animation: kg-ring-pulse 1.4s ease-out infinite;
}

.kg-label {
  font-size: 12px;
  font-weight: 500;
  fill: var(--label-color);
  pointer-events: none;
}

.kg-label.is-strong {
  font-weight: 700;
}

.canvas-mini-bar {
  position: absolute;
  right: 18px;
  bottom: 18px;
  z-index: 25;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 36px;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--bar-bg);
  border: 1px solid var(--bar-border);
  color: var(--bar-fg);
  backdrop-filter: blur(14px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
}

.mini-btn {
  min-width: 26px;
  height: 26px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font-size: 15px;
  cursor: pointer;
  display: grid;
  place-items: center;
}

.mini-btn:hover {
  background: rgba(245, 158, 11, 0.16);
}

.mini-btn--fit {
  padding: 0 9px;
  font-size: 12px;
  font-weight: 600;
}

.mini-pct {
  min-width: 40px;
  text-align: center;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

@keyframes kg-ring-pulse {
  0% { opacity: 0.9; transform: scale(0.95); }
  100% { opacity: 0; transform: scale(1.45); }
}
</style>
