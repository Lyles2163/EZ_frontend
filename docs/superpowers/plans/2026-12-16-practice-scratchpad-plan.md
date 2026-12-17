# Practice Scratchpad Implementation Plan

> **For agentic workers:** Execute task-by-task with strict TDD (write failing test -> verify failure -> implement minimal code -> verify pass) and verify with type-check, test suite, and build.

**Goal:** Add a draggable, resizable, collapsible floating scratchpad window with pen, eraser, basic shapes (line, arrow, rectangle, ellipse), color & width controls, paper styles, undo/redo, and frontend-only per-question `localStorage` caching to both `Drill.vue` and `OjProblem.vue`.

**Architecture:** Vector command model + HiDPI transparent HTML5 2D Canvas rendered over CSS paper/grid backgrounds. Pure logic split across `types.ts`, `geometry.ts`, `storage.ts`, `history.ts`, and `renderer.ts` under `src/components/practice/scratchpad/`, orchestrated by reusable `<ScratchpadWindow>` teleported to `body` at `z-index: 145`.

**Tech Stack:** Vue 3 (`<script setup lang="ts">`), TypeScript, HTML5 Canvas 2D, Vitest (Node environment), Vite.

---

### Task 1: Types & Geometry Pure Module (TDD)

**Files:**
- Create: `src/components/practice/scratchpad/types.ts`
- Create: `src/components/practice/scratchpad/__tests__/geometry.spec.ts`
- Create: `src/components/practice/scratchpad/geometry.ts`

**Steps:**
1. Create `types.ts` with all strict domain types and preset constants (`SCRATCHPAD_COLORS`, `PEN_WIDTH_PRESETS`, `ERASER_WIDTH_PRESETS`, `WindowRect`, `ResizeEdge`, `ScratchpadItem`, `ScratchpadPrefs`, `PaperStyle`, `ScratchpadTool`).
2. Write failing Vitest tests in `geometry.spec.ts` covering:
   - `computeDefaultWindowRect` (desktop & compact/mobile viewports)
   - `clampWindowRect` (out-of-bounds drag, oversized rect, tiny viewport)
   - `resizeWindowRect` (all 8 edges `n/s/e/w/ne/nw/se/sw`, min size enforcement without anchor drift)
   - `shouldAppendPoint` (distance threshold decimation)
   - `constrainShapeEnd` (`Shift` square rect, circle ellipse, 45° snapped line/arrow, passthrough when `!shiftKey`)
   - `normalizeBox` & `computeArrowHead`
   - `resolveStrokeColor` (`'auto'` light/dark + explicit hex)
   - `isTextEditingTarget` (inputs, textareas, contenteditable, `.cm-editor`)
3. Run `npx vitest run src/components/practice/scratchpad/__tests__/geometry.spec.ts` and confirm RED.
4. Implement `geometry.ts`.
5. Run Vitest and confirm GREEN.

### Task 2: Frontend-Only Local Storage & LRU Cache (TDD)

**Files:**
- Create: `src/components/practice/scratchpad/__tests__/storage.spec.ts`
- Create: `src/components/practice/scratchpad/storage.ts`

**Steps:**
1. Write failing Vitest tests in `storage.spec.ts` using an in-memory `StorageLike` fake covering:
   - Read/write per-question drafts & `hasStoredDraft(key)`
   - Saving empty items deletes the draft entry
   - LRU eviction capped at `MAX_STORED_DRAFTS = 30` (preserving recently touched drafts)
   - Per-draft item capping (`MAX_ITEMS_PER_DRAFT = 500`)
   - `QuotaExceededError` fallback (drops oldest half and retries once; never throws)
   - Corrupt JSON / invalid payload sanitization
   - Preferences read/write with safe fallback defaults & clamping
2. Run Vitest and confirm RED.
3. Implement `storage.ts`.
4. Run Vitest and confirm GREEN.

### Task 3: Undo/Redo History Engine (TDD)

**Files:**
- Create: `src/components/practice/scratchpad/__tests__/history.spec.ts`
- Create: `src/components/practice/scratchpad/history.ts`

**Steps:**
1. Write failing Vitest tests in `history.spec.ts` covering:
   - `commit`, `undo`, `redo`, and redo-stack clearing on new commit
   - `clear()` pushes previous state onto undo stack (making clear undoable) and no-ops when already empty
   - `maxSteps` cap (default 50)
   - `reset(nextItems)` replaces items and clears undo/redo stacks on question switch
2. Run Vitest and confirm RED.
3. Implement `history.ts`.
4. Run Vitest and confirm GREEN.

### Task 4: Canvas 2D Vector Renderer (TDD)

**Files:**
- Create: `src/components/practice/scratchpad/__tests__/renderer.spec.ts`
- Create: `src/components/practice/scratchpad/renderer.ts`

**Steps:**
1. Write failing Vitest tests in `renderer.spec.ts` with a lightweight spy `CanvasContext2DLike` covering:
   - HiDPI transform & full clear before render
   - Pen single-point dot & multi-point smooth curve with resolved theme ink color
   - Eraser scoped `destination-out` composite mode restored afterwards
   - Line, Arrow (shaft + wing tips), Rectangle (`strokeRect`), and Ellipse (`ellipse`)
   - Live `draftItem` rendered on top of committed `items`
2. Run Vitest and confirm RED.
3. Implement `renderer.ts`.
4. Run Vitest and confirm GREEN.

### Task 5: Floating `ScratchpadWindow.vue` Component

**Files:**
- Create: `src/components/practice/ScratchpadWindow.vue`

**Steps:**
1. Build `<ScratchpadWindow>` with `<Teleport to="body">` (`z-index: 145`), glassmorphism / minimal / calm-focus theme variants (`is-dark`, `is-light`, `is-calm`, `is-minimal`).
2. Wire draggable header + 8 resize edges + collapsible draggable pill (drag threshold 4px to avoid click-vs-drag conflict) + `ResizeObserver` + viewport resize re-clamping.
3. Build ergonomic compact toolbar:
   - 6 tool buttons (`pen`, `eraser`, `line`, `arrow`, `rect`, `ellipse`) with crisp inline SVGs & tooltips
   - Color palette (`auto` ink + 5 presets + native color input)
   - Width presets (4 scaled dots + range slider, independent for pen/shapes vs eraser)
   - Paper pattern toggle (`grid` / `dot` / `blank`)
   - Undo, Redo, Clear (undoable)
4. Wire Pointer Events on `<canvas>` with `setPointerCapture`, `touch-action: none`, `Shift` shape constraints, live preview via `requestAnimationFrame`, and automatic local persistence on `draftKey` change & stroke commit.
5. Wire safe keyboard shortcuts (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`, `Ctrl/Cmd+Y`, `Escape`) ignoring text/CodeMirror inputs.

### Task 6: Integrate into `Drill.vue` and `OjProblem.vue`

**Files:**
- Modify: `src/views/Practice/Drill.vue`
- Modify: `src/views/Practice/OjProblem.vue`

**Steps:**
1. In `Drill.vue`:
   - Add `scratchpadOpen`, `scratchpadDraftKey`, `scratchpadContextLabel`, `scratchpadHasDraft` (synced with `hasStoredDraft`).
   - Add `草稿纸` button in desktop/tablet `.bar-right` (standard, calm, and minimal modes) and mobile `.m-bar-icons`, with active state and draft-exists dot indicator.
   - Update `onDrillKeydown` `hasModalOpen` to include `scratchpadOpen.value`.
   - Mount `<ScratchpadWindow>` passing `:calm="isCalmMode"` and `:minimal="isMinimalActive && !isCalmMode"`.
2. In `OjProblem.vue`:
   - Add `scratchpadOpen`, `scratchpadDraftKey`, `scratchpadContextLabel`, `scratchpadHasDraft`.
   - Add `草稿纸` toggle button in `.oj-head__meta` with active state and draft-exists dot indicator.
   - Mount `<ScratchpadWindow>` passing `:minimal="isMinimalActive"`.

### Task 7: Verification & Quality Gate

**Steps:**
1. Run `npm run type-check` and confirm exit 0.
2. Run `npm test` (`test:node` + `test:vitest`) and confirm all tests pass.
3. Run `npm run build-only` and confirm production bundle builds cleanly.
4. Review `git status` and `git diff` on touched files to ensure zero unintended edits or backend touches.
