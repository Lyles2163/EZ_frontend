import { describe, expect, it } from 'vitest'
import { createScratchpadHistory } from '../history'
import type { ScratchpadItem } from '../types'

const lineItem = (n: number): ScratchpadItem => ({
  kind: 'line',
  color: '#2563eb',
  width: 3,
  start: { x: n, y: 0 },
  end: { x: n + 10, y: 10 },
})

describe('scratchpad history engine', () => {
  it('commits items, supports undo and redo, and clears redo stack on new commit', () => {
    const h = createScratchpadHistory()
    expect(h.items).toEqual([])
    expect(h.canUndo).toBe(false)
    expect(h.canRedo).toBe(false)
    expect(h.isEmpty).toBe(true)

    h.commit(lineItem(1))
    h.commit(lineItem(2))
    expect(h.items).toHaveLength(2)
    expect(h.canUndo).toBe(true)
    expect(h.canRedo).toBe(false)

    expect(h.undo()).toBe(true)
    expect(h.items).toEqual([lineItem(1)])
    expect(h.canRedo).toBe(true)

    expect(h.redo()).toBe(true)
    expect(h.items).toEqual([lineItem(1), lineItem(2)])
    expect(h.canRedo).toBe(false)

    h.undo()
    h.commit(lineItem(3))
    expect(h.items).toEqual([lineItem(1), lineItem(3)])
    expect(h.canRedo).toBe(false)
  })

  it('makes clear undoable and no-ops when already empty', () => {
    const h = createScratchpadHistory([lineItem(1), lineItem(2)])
    expect(h.clear()).toBe(true)
    expect(h.items).toEqual([])
    expect(h.canUndo).toBe(true)

    // Clearing again when already empty does not add a redundant undo entry
    expect(h.clear()).toBe(false)

    expect(h.undo()).toBe(true)
    expect(h.items).toEqual([lineItem(1), lineItem(2)])
  })

  it('enforces maxSteps limit on undo history', () => {
    const h = createScratchpadHistory([], 3)
    h.commit(lineItem(1))
    h.commit(lineItem(2))
    h.commit(lineItem(3))
    h.commit(lineItem(4))

    expect(h.undo()).toBe(true)
    expect(h.undo()).toBe(true)
    expect(h.undo()).toBe(true)
    expect(h.undo()).toBe(false)
    expect(h.items).toEqual([lineItem(1)])
  })

  it('resets items and clears undo/redo stacks when switching drafts', () => {
    const h = createScratchpadHistory([lineItem(1)])
    h.commit(lineItem(2))
    h.commit(lineItem(3))
    h.undo()
    expect(h.canUndo).toBe(true)
    expect(h.canRedo).toBe(true)

    h.reset([lineItem(9)])
    expect(h.items).toEqual([lineItem(9)])
    expect(h.canUndo).toBe(false)
    expect(h.canRedo).toBe(false)
  })
})
