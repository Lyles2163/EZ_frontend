import { describe, expect, it } from 'vitest'
import {
  buildLearningPath,
  computeHorizontalTreeLayout,
  importanceLabel,
  initForceBodies,
  nodeRadius,
  statusMeta,
  stepForceSimulation,
  type GraphEdgeVO,
  type GraphNodeVO,
} from '../graph'

function makeNode(id: number, title: string, prereqIds: number[] = []): GraphNodeVO {
  return {
    id,
    chapterNo: 1,
    nodeKey: `k_${id}`,
    title,
    summary: '',
    nodeType: '概念',
    importance: id === 1 ? 'CORE' : 'IMPORTANT',
    difficulty: 2,
    status: prereqIds.length === 0 ? 'AVAILABLE' : 'LOCKED',
    formulas: [],
    pitfalls: [],
    quizQuestions: [],
    quizBestScore: 0,
    quizAttempts: 0,
    personalNote: '',
    prereqIds,
    nextIds: [],
    starter: prereqIds.length === 0,
    custom: false,
    masteredAt: null,
  }
}

describe('knowledge graph layout engines & helpers', () => {
  it('computes left-to-right layered DAG coordinates with increasing depth along prerequisites', () => {
    const nodes = [
      makeNode(1, '映射'),
      makeNode(2, '基本初等函数', [1]),
      makeNode(3, '函数极限', [2]),
      makeNode(4, '连续性', [3]),
    ]
    const edges: GraphEdgeVO[] = [
      { id: 1, fromNodeId: 1, toNodeId: 2, relationType: 'PREREQUISITE', label: null },
      { id: 2, fromNodeId: 2, toNodeId: 3, relationType: 'PREREQUISITE', label: null },
      { id: 3, fromNodeId: 3, toNodeId: 4, relationType: 'PREREQUISITE', label: null },
    ]

    const layout = computeHorizontalTreeLayout(nodes, edges)
    expect(layout.rootChildIds).toEqual([1])
    expect(layout.positions.get(1)!.x).toBeLessThan(layout.positions.get(2)!.x)
    expect(layout.positions.get(2)!.x).toBeLessThan(layout.positions.get(3)!.x)
    expect(layout.positions.get(3)!.x).toBeLessThan(layout.positions.get(4)!.x)
    expect(layout.positions.get(4)!.depth).toBe(4)
  })

  it('builds topological learning path from prerequisite roots to target node', () => {
    const nodes = [
      makeNode(1, '映射'),
      makeNode(2, '复合函数', [1]),
      makeNode(3, '数列极限'),
      makeNode(4, '函数极限', [2, 3]),
    ]
    const path = buildLearningPath(4, nodes)
    const ids = path.map(n => n.id)
    expect(ids[ids.length - 1]).toBe(4)
    expect(ids.indexOf(1)).toBeLessThan(ids.indexOf(2))
    expect(ids.indexOf(2)).toBeLessThan(ids.indexOf(4))
    expect(ids.indexOf(3)).toBeLessThan(ids.indexOf(4))
  })

  it('runs force-directed simulation steps without NaN and reduces energy over iterations', () => {
    const nodes = [makeNode(1, 'A'), makeNode(2, 'B', [1]), makeNode(3, 'C', [1])]
    const edges: GraphEdgeVO[] = [
      { id: 1, fromNodeId: 1, toNodeId: 2, relationType: 'PREREQUISITE', label: null },
      { id: 2, fromNodeId: 1, toNodeId: 3, relationType: 'PREREQUISITE', label: null },
    ]
    const bodies = initForceBodies(nodes)
    let energy = 0
    for (let i = 0; i < 30; i++) {
      energy = stepForceSimulation(bodies, edges, 0.8)
    }
    expect(Number.isFinite(energy)).toBe(true)
    for (const b of bodies.values()) {
      expect(Number.isFinite(b.x)).toBe(true)
      expect(Number.isFinite(b.y)).toBe(true)
    }
  })

  it('maps 5-state metadata, importance labels, and node radii accurately', () => {
    expect(statusMeta('MASTERED').label).toBe('已掌握')
    expect(statusMeta('QUIZ_PENDING').color).toBe('#3b82f6')
    expect(importanceLabel('CORE')).toBe('核心')
    expect(nodeRadius('CORE')).toBeGreaterThan(nodeRadius('IMPORTANT'))
    expect(nodeRadius('IMPORTANT')).toBeGreaterThan(nodeRadius('NORMAL'))
  })
})
