import { describe, expect, it } from 'vitest'
import {
  DRAFTS_STORAGE_KEY,
  MAX_ITEMS_PER_DRAFT,
  MAX_STORED_DRAFTS,
  PREFS_STORAGE_KEY,
  hasStoredDraft,
  loadScratchpadDraft,
  loadScratchpadPrefs,
  saveScratchpadDraft,
  saveScratchpadPrefs,
  type StorageLike,
} from '../storage'
import {
  AUTO_INK_COLOR,
  DEFAULT_ERASER_WIDTH,
  DEFAULT_PEN_WIDTH,
  type ScratchpadItem,
} from '../types'

function createMemoryStorage(options?: { failFirstSetItem?: boolean }): StorageLike & {
  store: Map<string, string>
  setAttempts: number
} {
  const store = new Map<string, string>()
  let failedOnce = false
  const api = {
    store,
    setAttempts: 0,
    getItem(key: string): string | null {
      return store.has(key) ? store.get(key)! : null
    },
    setItem(key: string, value: string): void {
      api.setAttempts += 1
      if (options?.failFirstSetItem && !failedOnce) {
        failedOnce = true
        const err = new Error('QuotaExceededError')
        err.name = 'QuotaExceededError'
        throw err
      }
      store.set(key, value)
    },
    removeItem(key: string): void {
      store.delete(key)
    },
  }
  return api
}

const sampleRect: ScratchpadItem = {
  kind: 'rect',
  color: '#2563eb',
  width: 3,
  start: { x: 10, y: 20 },
  end: { x: 120, y: 90 },
}

const samplePen: ScratchpadItem = {
  kind: 'pen',
  color: AUTO_INK_COLOR,
  width: 4,
  points: [
    { x: 1, y: 2 },
    { x: 12, y: 18 },
  ],
}

describe('scratchpad local storage', () => {
  it('saves, reads, isolates drafts by key, and removes entry when cleared', () => {
    const storage = createMemoryStorage()

    expect(hasStoredDraft('drill:q:101', storage)).toBe(false)
    expect(loadScratchpadDraft('drill:q:101', storage)).toEqual([])

    saveScratchpadDraft('drill:q:101', [sampleRect], storage, 1000)
    saveScratchpadDraft('oj:7', [samplePen], storage, 2000)

    expect(hasStoredDraft('drill:q:101', storage)).toBe(true)
    expect(hasStoredDraft('oj:7', storage)).toBe(true)
    expect(loadScratchpadDraft('drill:q:101', storage)).toEqual([sampleRect])
    expect(loadScratchpadDraft('oj:7', storage)).toEqual([samplePen])

    // Saving empty items cleans up that draft key without affecting others
    saveScratchpadDraft('drill:q:101', [], storage, 3000)
    expect(hasStoredDraft('drill:q:101', storage)).toBe(false)
    expect(loadScratchpadDraft('drill:q:101', storage)).toEqual([])
    expect(loadScratchpadDraft('oj:7', storage)).toEqual([samplePen])
  })

  it('evicts oldest drafts beyond MAX_STORED_DRAFTS (LRU) and caps items per draft', () => {
    const storage = createMemoryStorage()

    for (let i = 1; i <= MAX_STORED_DRAFTS + 5; i += 1) {
      saveScratchpadDraft(`drill:q:${i}`, [sampleRect], storage, i * 100)
    }

    // Oldest 5 should be evicted, newest MAX_STORED_DRAFTS retained
    expect(hasStoredDraft('drill:q:1', storage)).toBe(false)
    expect(hasStoredDraft('drill:q:5', storage)).toBe(false)
    expect(hasStoredDraft('drill:q:6', storage)).toBe(true)
    expect(hasStoredDraft(`drill:q:${MAX_STORED_DRAFTS + 5}`, storage)).toBe(true)

    const oversized: ScratchpadItem[] = Array.from({ length: MAX_ITEMS_PER_DRAFT + 40 }, (_, idx) => ({
      kind: 'line',
      color: '#ef4444',
      width: 2,
      start: { x: idx, y: 0 },
      end: { x: idx + 10, y: 10 },
    }))
    saveScratchpadDraft('oj:big', oversized, storage, 99999)
    const loaded = loadScratchpadDraft('oj:big', storage)
    expect(loaded).toHaveLength(MAX_ITEMS_PER_DRAFT)
    expect(loaded[0]).toEqual(oversized[40])
  })

  it('recovers gracefully from QuotaExceededError by pruning oldest half and retrying once', () => {
    const storage = createMemoryStorage()
    for (let i = 1; i <= 6; i += 1) {
      saveScratchpadDraft(`drill:q:${i}`, [sampleRect], storage, i * 100)
    }

    const quotaStorage = createMemoryStorage({ failFirstSetItem: true })
    quotaStorage.store.set(DRAFTS_STORAGE_KEY, storage.store.get(DRAFTS_STORAGE_KEY)!)

    expect(() => saveScratchpadDraft('drill:q:7', [samplePen], quotaStorage, 700)).not.toThrow()
    expect(quotaStorage.setAttempts).toBe(2)
    expect(hasStoredDraft('drill:q:7', quotaStorage)).toBe(true)
    expect(hasStoredDraft('drill:q:1', quotaStorage)).toBe(false)
  })

  it('sanitizes corrupt JSON and invalid item entries without throwing', () => {
    const storage = createMemoryStorage()
    storage.store.set(DRAFTS_STORAGE_KEY, '{broken json')
    expect(loadScratchpadDraft('drill:q:1', storage)).toEqual([])

    storage.store.set(
      DRAFTS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        drafts: {
          'drill:q:2': {
            updatedAt: 500,
            items: [
              sampleRect,
              { kind: 'unknown', foo: 'bar' },
              { kind: 'pen', color: '#000', width: 2, points: [] },
              { kind: 'eraser', width: 12, points: [{ x: 1, y: 1 }] },
            ],
          },
        },
      }),
    )

    const loaded = loadScratchpadDraft('drill:q:2', storage)
    expect(loaded).toHaveLength(2)
    expect(loaded[0]).toEqual(sampleRect)
    expect(loaded[1]).toEqual({ kind: 'eraser', width: 12, points: [{ x: 1, y: 1 }] })
  })

  it('persists and clamps user preferences safely', () => {
    const storage = createMemoryStorage()
    expect(loadScratchpadPrefs(storage)).toEqual({
      tool: 'pen',
      color: AUTO_INK_COLOR,
      penWidth: DEFAULT_PEN_WIDTH,
      eraserWidth: DEFAULT_ERASER_WIDTH,
      paperStyle: 'grid',
      rect: null,
      minimized: false,
    })

    saveScratchpadPrefs(
      {
        tool: 'rect',
        color: '#ef4444',
        penWidth: 99,
        eraserWidth: 2,
        paperStyle: 'dot',
        rect: { x: 120, y: 80, width: 500, height: 360 },
        minimized: true,
      },
      storage,
    )

    const restored = loadScratchpadPrefs(storage)
    expect(restored).toEqual({
      tool: 'rect',
      color: '#ef4444',
      penWidth: 20,
      eraserWidth: 8,
      paperStyle: 'dot',
      rect: { x: 120, y: 80, width: 500, height: 360 },
      minimized: true,
    })

    storage.store.set(PREFS_STORAGE_KEY, 'not-json')
    expect(loadScratchpadPrefs(storage).tool).toBe('pen')
  })
})
