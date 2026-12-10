// src/api/graph.ts
import { request } from './request'

export type GraphNodeStatus = 'LOCKED' | 'AVAILABLE' | 'LEARNING' | 'QUIZ_PENDING' | 'MASTERED'
export type GraphImportance = 'CORE' | 'IMPORTANT' | 'NORMAL'
export type GraphRelationType = 'PREREQUISITE' | 'RELATED'
export type GraphViewMode = 'tree' | 'force' | 'list'

export interface QuizQuestionVO {
  index: number
  stem: string
  options: string[]
  answer: string | null
  explanation: string | null
}

export interface CourseSummaryVO {
  id: number
  courseKey: string
  title: string
  subtitle: string | null
  accentColor: string
  subjectHint: string | null
  chapterCount: number
  totalNodes: number
  masteredNodes: number
}

export interface ChapterSummaryVO {
  chapterNo: number
  title: string
  description: string | null
  nodeCount: number
  edgeCount: number
  masteredCount: number
}

export interface GraphNodeVO {
  id: number
  chapterNo: number
  nodeKey: string
  title: string
  summary: string
  nodeType: string
  importance: GraphImportance
  difficulty: number
  status: GraphNodeStatus
  formulas: string[]
  pitfalls: string[]
  quizQuestions: QuizQuestionVO[]
  quizBestScore: number
  quizAttempts: number
  personalNote: string
  prereqIds: number[]
  nextIds: number[]
  starter: boolean
  custom: boolean
  masteredAt: number | null
}

export interface GraphEdgeVO {
  id: number
  fromNodeId: number
  toNodeId: number
  relationType: GraphRelationType
  label: string | null
}

export interface StatusCountsVO {
  locked: number
  available: number
  learning: number
  quizPending: number
  mastered: number
}

export interface CourseGraphVO {
  course: CourseSummaryVO
  chapters: ChapterSummaryVO[]
  activeChapterNo: number
  activeChapterTitle: string
  nodeCount: number
  edgeCount: number
  statusCounts: StatusCountsVO
  starterNodeIds: number[]
  nodes: GraphNodeVO[]
  edges: GraphEdgeVO[]
}

export interface StatusUpdateVO {
  nodeId: number
  status: GraphNodeStatus
  newlyUnlockedNodeIds: number[]
}

export interface QuizResultItemVO {
  index: number
  userAnswer: string
  correctAnswer: string
  correct: boolean
  explanation: string | null
}

export interface QuizSubmitVO {
  nodeId: number
  totalQuestions: number
  correctCount: number
  score: number
  passed: boolean
  newStatus: GraphNodeStatus
  newlyUnlockedNodeIds: number[]
  items: QuizResultItemVO[]
}

export interface CreateGraphNodeReq {
  chapterNo: number
  title: string
  summary?: string
  nodeType?: string
  importance?: GraphImportance
  difficulty?: number
  formulas?: string[]
  pitfalls?: string[]
  prereqNodeIds?: number[]
}

// ==================== REST 接口 ====================

const BASE = '/practice/graph'

export function fetchGraphCourses(): Promise<CourseSummaryVO[]> {
  return request<CourseSummaryVO[]>(`${BASE}/courses`)
}

export function fetchCourseGraph(
  courseKey: string,
  chapterNo?: number | null,
): Promise<CourseGraphVO> {
  const qs = chapterNo != null ? `?chapterNo=${chapterNo}` : ''
  return request<CourseGraphVO>(`${BASE}/courses/${encodeURIComponent(courseKey)}${qs}`)
}

export function updateGraphNodeStatus(
  nodeId: number,
  status: 'LEARNING' | 'QUIZ_PENDING' | 'MASTERED' | 'RESET',
): Promise<StatusUpdateVO> {
  return request<StatusUpdateVO>(`${BASE}/nodes/${nodeId}/status`, {
    method: 'PUT',
    body: { status },
  })
}

export function saveGraphNodeNote(nodeId: number, personalNote: string): Promise<string> {
  return request<string>(`${BASE}/nodes/${nodeId}/note`, {
    method: 'PUT',
    body: { personalNote },
  })
}

export function submitGraphNodeQuiz(
  nodeId: number,
  answers: Array<{ index: number; answer: string }>,
): Promise<QuizSubmitVO> {
  return request<QuizSubmitVO>(`${BASE}/nodes/${nodeId}/quiz`, {
    method: 'POST',
    body: { answers },
  })
}

export function createCustomGraphNode(
  courseKey: string,
  req: CreateGraphNodeReq,
): Promise<GraphNodeVO> {
  return request<GraphNodeVO>(`${BASE}/courses/${encodeURIComponent(courseKey)}/nodes`, {
    method: 'POST',
    body: req,
  })
}

// ==================== 5 状态视觉元数据（与 ExamCraft 视觉对齐） ====================

export interface StatusMeta {
  key: GraphNodeStatus
  label: string
  color: string
  glow: string
  softBg: string
}

export const GRAPH_STATUS_LIST: StatusMeta[] = [
  {
    key: 'LOCKED',
    label: '未解锁',
    color: '#9ca3af',
    glow: 'rgba(156, 163, 175, 0.2)',
    softBg: 'rgba(156, 163, 175, 0.16)',
  },
  {
    key: 'AVAILABLE',
    label: '可学习',
    color: '#f59e0b',
    glow: 'rgba(245, 158, 11, 0.42)',
    softBg: 'rgba(245, 158, 11, 0.16)',
  },
  {
    key: 'LEARNING',
    label: '学习中',
    color: '#a855f7',
    glow: 'rgba(168, 85, 247, 0.48)',
    softBg: 'rgba(168, 85, 247, 0.16)',
  },
  {
    key: 'QUIZ_PENDING',
    label: '待测验',
    color: '#3b82f6',
    glow: 'rgba(59, 130, 246, 0.45)',
    softBg: 'rgba(59, 130, 246, 0.16)',
  },
  {
    key: 'MASTERED',
    label: '已掌握',
    color: '#22c55e',
    glow: 'rgba(34, 197, 94, 0.5)',
    softBg: 'rgba(34, 197, 94, 0.16)',
  },
]

const STATUS_MAP = new Map<GraphNodeStatus, StatusMeta>(
  GRAPH_STATUS_LIST.map(s => [s.key, s]),
)

export function statusMeta(status: GraphNodeStatus): StatusMeta {
  return STATUS_MAP.get(status) ?? GRAPH_STATUS_LIST[1]!
}

export function importanceLabel(imp: string): string {
  switch (imp) {
    case 'CORE': return '核心'
    case 'IMPORTANT': return '重要'
    default: return '一般'
  }
}

export function nodeRadius(imp: string): number {
  switch (imp) {
    case 'CORE': return 13
    case 'IMPORTANT': return 10
    default: return 7.5
  }
}

// ==================== 纯算法 1：左→右 水平分层树状图布局（DAG Barycenter） ====================

export interface PositionedNode {
  id: number
  x: number
  y: number
  depth: number
  radius: number
}

export interface TreeLayoutResult {
  rootX: number
  rootY: number
  positions: Map<number, PositionedNode>
  /** 从章节根节点连向起点节点的虚拟引导线 */
  rootChildIds: number[]
  bounds: { minX: number; maxX: number; minY: number; maxY: number }
}

export function computeHorizontalTreeLayout(
  nodes: GraphNodeVO[],
  edges: GraphEdgeVO[],
): TreeLayoutResult {
  const positions = new Map<number, PositionedNode>()
  if (nodes.length === 0) {
    return {
      rootX: 0,
      rootY: 0,
      positions,
      rootChildIds: [],
      bounds: { minX: -200, maxX: 200, minY: -150, maxY: 150 },
    }
  }

  const nodeIds = new Set(nodes.map(n => n.id))
  const parents = new Map<number, number[]>()
  const children = new Map<number, number[]>()
  for (const n of nodes) {
    parents.set(n.id, [])
    children.set(n.id, [])
  }

  for (const e of edges) {
    if (e.relationType !== 'PREREQUISITE') continue
    if (!nodeIds.has(e.fromNodeId) || !nodeIds.has(e.toNodeId)) continue
    parents.get(e.toNodeId)!.push(e.fromNodeId)
    children.get(e.fromNodeId)!.push(e.toNodeId)
  }

  // Kahn 拓扑最长路径深度（有环容错）
  const indeg = new Map<number, number>()
  const depthMap = new Map<number, number>()
  const queue: number[] = []
  const rootChildIds: number[] = []

  for (const n of nodes) {
    const deg = parents.get(n.id)!.length
    indeg.set(n.id, deg)
    depthMap.set(n.id, 1)
    if (deg === 0) {
      queue.push(n.id)
      rootChildIds.push(n.id)
    }
  }

  let head = 0
  while (head < queue.length) {
    const cur = queue[head++]!
    const d = depthMap.get(cur) ?? 1
    for (const nxt of children.get(cur) ?? []) {
      depthMap.set(nxt, Math.max(depthMap.get(nxt) ?? 1, d + 1))
      const rem = (indeg.get(nxt) ?? 1) - 1
      indeg.set(nxt, rem)
      if (rem === 0) queue.push(nxt)
    }
  }

  // 按层分桶
  const layers = new Map<number, GraphNodeVO[]>()
  let maxDepth = 1
  for (const n of nodes) {
    const d = depthMap.get(n.id) ?? 1
    maxDepth = Math.max(maxDepth, d)
    if (!layers.has(d)) layers.set(d, [])
    layers.get(d)!.push(n)
  }

  const COL_GAP = 228
  const ROW_GAP = 72
  const rootX = -210

  // 逐层按父节点平均 Y（重心法）排序以减少连线交叉
  const yIndex = new Map<number, number>()
  for (let d = 1; d <= maxDepth; d++) {
    const col = layers.get(d) ?? []
    if (d > 1) {
      col.sort((a, b) => {
        const pa = parents.get(a.id) ?? []
        const pb = parents.get(b.id) ?? []
        const avgA = pa.length > 0
          ? pa.reduce((s, pid) => s + (yIndex.get(pid) ?? 0), 0) / pa.length
          : 0
        const avgB = pb.length > 0
          ? pb.reduce((s, pid) => s + (yIndex.get(pid) ?? 0), 0) / pb.length
          : 0
        if (Math.abs(avgA - avgB) > 0.01) return avgA - avgB
        return a.id - b.id
      })
    }
    const totalH = (col.length - 1) * ROW_GAP
    const startY = -totalH / 2
    col.forEach((n, idx) => {
      const x = (d - 1) * COL_GAP
      const y = startY + idx * ROW_GAP
      yIndex.set(n.id, y)
      positions.set(n.id, {
        id: n.id,
        x,
        y,
        depth: d,
        radius: nodeRadius(n.importance),
      })
    })
  }

  let minX = rootX - 80
  let maxX = 100
  let minY = -120
  let maxY = 120
  for (const p of positions.values()) {
    minX = Math.min(minX, p.x - 90)
    maxX = Math.max(maxX, p.x + 170)
    minY = Math.min(minY, p.y - 60)
    maxY = Math.max(maxY, p.y + 60)
  }

  return {
    rootX,
    rootY: 0,
    positions,
    rootChildIds,
    bounds: { minX, maxX, minY, maxY },
  }
}

// ==================== 纯算法 2：力引导物理模拟引擎（Force-Directed） ====================

export interface ForceBody {
  id: number
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  pinned?: boolean
}

export function initForceBodies(nodes: GraphNodeVO[]): Map<number, ForceBody> {
  const map = new Map<number, ForceBody>()
  const total = Math.max(1, nodes.length)
  nodes.forEach((n, i) => {
    const angle = (i / total) * Math.PI * 2
    const r = 110 + (i % 4) * 58
    map.set(n.id, {
      id: n.id,
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      vx: 0,
      vy: 0,
      radius: nodeRadius(n.importance),
    })
  })
  return map
}

export function stepForceSimulation(
  bodies: Map<number, ForceBody>,
  edges: GraphEdgeVO[],
  alpha = 0.85,
): number {
  const list = Array.from(bodies.values())
  const n = list.length
  if (n <= 1) return 0

  const REPULSION = 13500
  const GRAVITY = 0.016
  const DAMPING = 0.78

  // 1. 节点间库仑斥力
  for (let i = 0; i < n; i++) {
    const a = list[i]!
    for (let j = i + 1; j < n; j++) {
      const b = list[j]!
      const dx = b.x - a.x
      const dy = b.y - a.y
      const distSq = dx * dx + dy * dy + 40
      const dist = Math.sqrt(distSq)
      const force = (REPULSION / distSq) * alpha
      const fx = (dx / dist) * force
      const fy = (dy / dist) * force
      if (!a.pinned) {
        a.vx -= fx
        a.vy -= fy
      }
      if (!b.pinned) {
        b.vx += fx
        b.vy += fy
      }
    }
  }

  // 2. 关系边胡克弹簧引力
  for (const e of edges) {
    const a = bodies.get(e.fromNodeId)
    const b = bodies.get(e.toNodeId)
    if (!a || !b) continue
    const dx = b.x - a.x
    const dy = b.y - a.y
    const dist = Math.sqrt(dx * dx + dy * dy) || 1
    const rest = e.relationType === 'PREREQUISITE' ? 145 : 210
    const k = e.relationType === 'PREREQUISITE' ? 0.045 : 0.02
    const disp = (dist - rest) * k * alpha
    const fx = (dx / dist) * disp
    const fy = (dy / dist) * disp
    if (!a.pinned) {
      a.vx += fx
      a.vy += fy
    }
    if (!b.pinned) {
      b.vx -= fx
      b.vy -= fy
    }
  }

  // 3. 向心引力 + 速度积分
  let totalEnergy = 0
  for (const b of list) {
    if (b.pinned) {
      b.vx = 0
      b.vy = 0
      continue
    }
    b.vx = (b.vx - b.x * GRAVITY * alpha) * DAMPING
    b.vy = (b.vy - b.y * GRAVITY * alpha) * DAMPING
    const speed = Math.hypot(b.vx, b.vy)
    if (speed > 26) {
      b.vx = (b.vx / speed) * 26
      b.vy = (b.vy / speed) * 26
    }
    b.x += b.vx
    b.y += b.vy
    totalEnergy += speed
  }
  return totalEnergy / n
}

// ==================== 纯算法 3：从前置起点到当前节点的学习路径推导 ====================

export function buildLearningPath(targetId: number, nodes: GraphNodeVO[]): GraphNodeVO[] {
  const byId = new Map<number, GraphNodeVO>(nodes.map(n => [n.id, n]))
  const target = byId.get(targetId)
  if (!target) return []

  const visited = new Set<number>()
  const order: GraphNodeVO[] = []

  function dfs(id: number) {
    if (visited.has(id)) return
    visited.add(id)
    const node = byId.get(id)
    if (!node) return
    for (const pid of node.prereqIds) {
      if (byId.has(pid)) dfs(pid)
    }
    order.push(node)
  }

  dfs(targetId)
  return order
}
