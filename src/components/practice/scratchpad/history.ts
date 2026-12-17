// src/components/practice/scratchpad/history.ts

import type { ScratchpadItem } from './types'

export const DEFAULT_MAX_HISTORY_STEPS = 50

export interface ScratchpadHistory {
  readonly items: ScratchpadItem[]
  readonly canUndo: boolean
  readonly canRedo: boolean
  readonly isEmpty: boolean
  commit(item: ScratchpadItem): void
  undo(): boolean
  redo(): boolean
  clear(): boolean
  reset(nextItems: readonly ScratchpadItem[]): void
}

export function createScratchpadHistory(
  initialItems: readonly ScratchpadItem[] = [],
  maxSteps: number = DEFAULT_MAX_HISTORY_STEPS,
): ScratchpadHistory {
  const limit = Number.isFinite(maxSteps) && maxSteps > 0 ? Math.floor(maxSteps) : DEFAULT_MAX_HISTORY_STEPS
  let current: ScratchpadItem[] = [...initialItems]
  let undoStack: ScratchpadItem[][] = []
  let redoStack: ScratchpadItem[][] = []

  function pushUndo(snapshot: ScratchpadItem[]): void {
    undoStack.push(snapshot)
    if (undoStack.length > limit) {
      undoStack = undoStack.slice(undoStack.length - limit)
    }
  }

  return {
    get items(): ScratchpadItem[] {
      return [...current]
    },
    get canUndo(): boolean {
      return undoStack.length > 0
    },
    get canRedo(): boolean {
      return redoStack.length > 0
    },
    get isEmpty(): boolean {
      return current.length === 0
    },
    commit(item: ScratchpadItem): void {
      pushUndo(current)
      current = [...current, item]
      redoStack = []
    },
    undo(): boolean {
      const prev = undoStack.pop()
      if (!prev) return false
      redoStack.push(current)
      current = prev
      return true
    },
    redo(): boolean {
      const next = redoStack.pop()
      if (!next) return false
      pushUndo(current)
      current = next
      return true
    },
    clear(): boolean {
      if (current.length === 0) return false
      pushUndo(current)
      current = []
      redoStack = []
      return true
    },
    reset(nextItems: readonly ScratchpadItem[]): void {
      current = [...nextItems]
      undoStack = []
      redoStack = []
    },
  }
}
