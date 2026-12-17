<!-- src/views/MessageWall/Index.vue -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  screenToWorld,
  WALL_MAX_ZOOM,
  WALL_MIN_ZOOM,
  type CreateWallNoteReq,
  type WallNoteVO,
} from '../../api/messageWall'
import StickyNoteCard from '../../components/wall/StickyNoteCard.vue'
import WallComposeModal from '../../components/wall/WallComposeModal.vue'
import WallReplyModal from '../../components/wall/WallReplyModal.vue'
import WallReportModal from '../../components/wall/WallReportModal.vue'
import { useMessageWall } from '../../composables/useMessageWall'
import { useTheme } from '../../composables/useTheme'
import { useAuthStore } from '../../stores/auth'

const wall = useMessageWall()
const theme = useTheme()
const auth = useAuthStore()

// 画布平移拖拽状态
const panning = ref(false)
let panStartX = 0
let panStartY = 0
let panOriginCamX = 0
let panOriginCamY = 0
let panPointerId: number | null = null

// 弹窗状态
const composeOpen = ref(false)
const composeTargetPos = ref<{ x: number; y: number } | null>(null)
const composeSubmitting = ref(false)
const activeReplyNoteId = ref<number | null>(null)
const reportTargetNote = ref<WallNoteVO | null>(null)

const activeReplyNote = computed(
  () => wall.notes.value.find(n => n.id === activeReplyNoteId.value) ?? null,
)

const matchedIdSet = computed(() => new Set(wall.matchedNotes.value.map(n => n.id)))

const zoomPercent = computed(() => Math.round(wall.zoom.value * 100))

// 同步平移与缩放的无限 50px 网格纸背景
const gridStyle = computed(() => {
  const step = Math.max(16, 50 * wall.zoom.value)
  const ox = wall.viewportW.value / 2 + wall.camX.value
  const oy = wall.viewportH.value / 2 + wall.camY.value
  return {
    backgroundSize: `${step}px ${step}px`,
    backgroundPosition: `${ox}px ${oy}px`,
  }
})

// 无限世界容器变换矩阵
const worldTransformStyle = computed(() => {
  const tx = wall.viewportW.value / 2 + wall.camX.value
  const ty = wall.viewportH.value / 2 + wall.camY.value
  return {
    transform: `translate3d(${tx}px, ${ty}px, 0) scale(${wall.zoom.value})`,
  }
})

function updateViewportSize() {
  wall.viewportW.value = window.innerWidth
  wall.viewportH.value = window.innerHeight
}

function onKeyDown(ev: KeyboardEvent) {
  if (ev.key === 'Escape') {
    composeOpen.value = false
    activeReplyNoteId.value = null
    reportTargetNote.value = null
  }
}

onMounted(() => {
  updateViewportSize()
  window.addEventListener('resize', updateViewportSize)
  window.addEventListener('keydown', onKeyDown)
  void wall.loadNotes()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateViewportSize)
  window.removeEventListener('keydown', onKeyDown)
})

function onCanvasPointerDown(ev: PointerEvent) {
  if (ev.button !== 0) return
  const target = ev.target as HTMLElement | null
  if (target?.closest('.sticky-note, .wall-dock, .wall-hint-pill, .wall-zoom-pill, .wall-toast')) {
    return
  }
  wall.isCameraAnimating.value = false
  panning.value = true
  panPointerId = ev.pointerId
  panStartX = ev.clientX
  panStartY = ev.clientY
  panOriginCamX = wall.camX.value
  panOriginCamY = wall.camY.value
  ;(ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId)
}

function onCanvasPointerMove(ev: PointerEvent) {
  if (!panning.value || ev.pointerId !== panPointerId) return
  wall.camX.value = panOriginCamX + (ev.clientX - panStartX)
  wall.camY.value = panOriginCamY + (ev.clientY - panStartY)
}

function onCanvasPointerUp(ev: PointerEvent) {
  if (!panning.value || ev.pointerId !== panPointerId) return
  panning.value = false
  panPointerId = null
  const el = ev.currentTarget as HTMLElement
  if (el.hasPointerCapture(ev.pointerId)) {
    el.releasePointerCapture(ev.pointerId)
  }
}

function onCanvasWheel(ev: WheelEvent) {
  const target = ev.target as HTMLElement | null
  if (target?.closest('.wall-dock')) return
  ev.preventDefault()
  const factor = ev.deltaY < 0 ? 1.1 : 0.91
  wall.zoomAtClientPoint(ev.clientX, ev.clientY, factor)
}

function onCanvasDoubleClick(ev: MouseEvent) {
  const target = ev.target as HTMLElement | null
  if (target?.closest('.sticky-note, .wall-dock, .wall-hint-pill, .wall-zoom-pill')) return
  const worldPos = screenToWorld(
    ev.clientX,
    ev.clientY,
    wall.viewportW.value,
    wall.viewportH.value,
    wall.camX.value,
    wall.camY.value,
    wall.zoom.value,
  )
  composeTargetPos.value = worldPos
  composeOpen.value = true
}

function openComposeAtCenter() {
  composeTargetPos.value = null
  composeOpen.value = true
}

async function handleCreateNote(payload: CreateWallNoteReq) {
  composeSubmitting.value = true
  try {
    await wall.postNote(payload)
    composeOpen.value = false
  } catch (err) {
    wall.errorMessage.value = err instanceof Error ? err.message : '发布便签失败'
  } finally {
    composeSubmitting.value = false
  }
}

async function handleDeleteNote(note: WallNoteVO) {
  if (!window.confirm('确认撕下并删除这张便签吗？')) return
  try {
    await wall.removeNote(note.id)
    if (activeReplyNoteId.value === note.id) activeReplyNoteId.value = null
  } catch (err) {
    wall.errorMessage.value = err instanceof Error ? err.message : '删除便签失败'
  }
}

async function handleToggleFeatured(note: WallNoteVO) {
  try {
    await wall.toggleFeatured(note.id, !note.featured)
  } catch (err) {
    wall.errorMessage.value = err instanceof Error ? err.message : '切换精选失败'
  }
}

async function handleSubmitReport(noteId: number, reason: string) {
  try {
    await wall.submitReport(noteId, reason)
    reportTargetNote.value = null
  } catch (err) {
    wall.errorMessage.value = err instanceof Error ? err.message : '提交举报失败'
  }
}

const featuredLabel = computed(() => {
  const total = wall.featuredNotes.value.length
  if (total === 0) return '暂无精选'
  const current = (wall.featuredCursor.value % total) + 1
  return `查看精选 (${current}/${total})`
})
</script>

<template>
  <div
    class="wall-stage"
    :class="[theme === 'dark' ? 'is-dark' : 'is-light', { 'is-panning': panning }]"
    :style="gridStyle"
    @pointerdown="onCanvasPointerDown"
    @pointermove="onCanvasPointerMove"
    @pointerup="onCanvasPointerUp"
    @pointercancel="onCanvasPointerUp"
    @wheel.prevent="onCanvasWheel"
    @dblclick="onCanvasDoubleClick"
  >
    <!-- 顶部浮窗提示（错误 / 通知 / 后端重启引导） -->
    <div v-if="wall.errorMessage.value" class="wall-toast wall-toast--err">
      <span>{{ wall.errorMessage.value }}</span>
      <button type="button" @click="wall.errorMessage.value = null">×</button>
    </div>

    <div v-else-if="wall.serviceHint.value" class="wall-toast wall-toast--warn">
      <span>⚠️ {{ wall.serviceHint.value }}</span>
      <button type="button" class="toast-retry" @click="wall.loadNotes">重试</button>
    </div>

    <div v-else-if="wall.noticeMessage.value" class="wall-toast wall-toast--ok">
      <span>{{ wall.noticeMessage.value }}</span>
    </div>

    <!-- 无限画布世界层 -->
    <div
      class="wall-world"
      :class="{ 'is-animating': wall.isCameraAnimating.value }"
      :style="worldTransformStyle"
    >
      <!-- 世界原点极淡十字标尺 -->
      <div class="origin-marker" aria-hidden="true" />

      <StickyNoteCard
        v-for="note in wall.visibleNotes.value"
        :key="note.id"
        :note="note"
        :zoom="wall.zoom.value"
        :highlighted="wall.highlightedNoteId.value === note.id"
        :matched="matchedIdSet.has(note.id)"
        :is-admin="wall.isAdmin.value"
        @open-replies="n => (activeReplyNoteId = n.id)"
        @toggle-like="wall.toggleLike"
        @open-report="n => (reportTargetNote = n)"
        @toggle-featured="handleToggleFeatured"
        @delete-note="handleDeleteNote"
        @moved="wall.repositionNote"
      />
    </div>

    <!-- 首次加载态 -->
    <div v-if="wall.loading.value && wall.notes.value.length === 0" class="wall-loading-pill">
      正在展开无限留言墙...
    </div>

    <!-- 左下角操作提示胶囊 -->
    <div class="wall-hint-pill">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
        <rect x="6" y="3" width="12" height="18" rx="6" />
        <line x1="12" y1="7" x2="12" y2="11" />
      </svg>
      <span>拖拽移动 | 滚轮缩放 | 双击贴便签</span>
      <span class="hint-sep">·</span>
      <span class="hint-count">{{ wall.notes.value.length }} 张便签</span>
    </div>

    <!-- 底部居中悬浮交互坞（空间搜索 + 回到中心 + 精选轮巡 + 添加便签） -->
    <div class="wall-dock">
      <div class="search-pill">
        <svg class="search-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          :value="wall.searchQuery.value"
          class="search-input"
          type="text"
          placeholder="搜索便签内容或作者..."
          @input="e => wall.onSearchInput((e.target as HTMLInputElement).value)"
          @keydown.enter.prevent="wall.nextMatch()"
        />
        <template v-if="wall.searchQuery.value.trim()">
          <span class="match-counter">
            {{
              wall.matchedNotes.value.length > 0
                ? `${wall.activeMatchIndex.value + 1}/${wall.matchedNotes.value.length}`
                : '0/0'
            }}
          </span>
          <button
            v-if="wall.matchedNotes.value.length > 1"
            type="button"
            class="search-nav-btn"
            title="上一个匹配"
            @click="wall.prevMatch()"
          >
            ‹
          </button>
          <button
            v-if="wall.matchedNotes.value.length > 1"
            type="button"
            class="search-nav-btn"
            title="下一个匹配"
            @click="wall.nextMatch()"
          >
            ›
          </button>
          <button
            type="button"
            class="search-nav-btn"
            title="清空搜索"
            @click="wall.clearSearch()"
          >
            ×
          </button>
        </template>
      </div>

      <!-- 回到中心 -->
      <button
        type="button"
        class="dock-circle"
        title="回到中心"
        aria-label="回到中心"
        @click="wall.centerOrigin()"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9">
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        </svg>
      </button>

      <!-- 查看精选（循环平滑飞跃每张精选卡） -->
      <button
        type="button"
        class="dock-circle dock-circle--star"
        :title="featuredLabel"
        :aria-label="featuredLabel"
        @click="wall.cycleFeatured()"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
        <span v-if="wall.featuredNotes.value.length > 0" class="star-count">
          {{ wall.featuredNotes.value.length }}
        </span>
      </button>

      <!-- 贴一张新便签 -->
      <button
        type="button"
        class="dock-plus"
        title="贴一张新便签"
        aria-label="贴一张新便签"
        @click="openComposeAtCenter"
      >
        +
      </button>
    </div>

    <!-- 右下角缩放控制胶囊 -->
    <div class="wall-zoom-pill">
      <button
        type="button"
        class="zoom-btn"
        :disabled="wall.zoom.value <= WALL_MIN_ZOOM"
        title="缩小"
        @click="wall.zoomByStep(-0.15)"
      >
        −
      </button>
      <span class="zoom-readout">{{ zoomPercent }}%</span>
      <button
        type="button"
        class="zoom-btn"
        :disabled="wall.zoom.value >= WALL_MAX_ZOOM"
        title="放大"
        @click="wall.zoomByStep(0.15)"
      >
        +
      </button>
      <button
        type="button"
        class="zoom-btn zoom-reset"
        title="重置视图 (100%)"
        @click="wall.resetView()"
      >
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="15 3 21 3 21 9" />
          <polyline points="9 21 3 21 3 15" />
          <line x1="21" y1="3" x2="14" y2="10" />
          <line x1="3" y1="21" x2="10" y2="14" />
        </svg>
      </button>
    </div>

    <!-- 贴便签弹窗 -->
    <WallComposeModal
      :open="composeOpen"
      :target-pos="composeTargetPos"
      :is-admin="wall.isAdmin.value"
      :submitting="composeSubmitting"
      :author-preview-name="auth.userName || '我'"
      @close="composeOpen = false"
      @submit="handleCreateNote"
    />

    <!-- 回复弹窗 -->
    <WallReplyModal
      :note="activeReplyNote"
      @close="activeReplyNoteId = null"
      @toggle-like="wall.toggleLike"
      @reply-count-delta="wall.adjustReplyCount"
    />

    <!-- 举报弹窗 -->
    <WallReportModal
      :note="reportTargetNote"
      @close="reportTargetNote = null"
      @submit="handleSubmitReport"
    />
  </div>
</template>

<style scoped>
.wall-stage {
  position: fixed;
  inset: 0;
  z-index: 10;
  overflow: hidden;
  touch-action: none;
  cursor: grab;
  user-select: none;
}

.wall-stage.is-panning {
  cursor: grabbing;
}

/* 亮色：温暖米白方格纸（参考 ExamCraft） */
.wall-stage.is-light {
  --wall-bg-cut: #f7f4ee;
  background-color: #f7f4ee;
  background-image:
    linear-gradient(to right, rgba(39, 34, 29, 0.06) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(39, 34, 29, 0.06) 1px, transparent 1px);
  --dock-bg: rgba(255, 255, 255, 0.9);
  --dock-border: rgba(15, 23, 42, 0.1);
  --dock-shadow: 0 10px 30px rgba(15, 23, 42, 0.12);
  --dock-fg: #1f2937;
  --dock-muted: #6b7280;
  --plus-bg: #18181b;
  --plus-fg: #ffffff;
}

/* 暗色：深邃松炭格纹纸 + 柔光胶囊 + 翡翠/琥珀强调 */
.wall-stage.is-dark {
  --wall-bg-cut: #111318;
  background-color: #111318;
  background-image:
    linear-gradient(to right, rgba(255, 255, 255, 0.045) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(255, 255, 255, 0.045) 1px, transparent 1px);
  --dock-bg: rgba(24, 27, 36, 0.86);
  --dock-border: rgba(255, 255, 255, 0.12);
  --dock-shadow: 0 12px 34px rgba(0, 0, 0, 0.48);
  --dock-fg: #f3f4f6;
  --dock-muted: #9ca3af;
  --plus-bg: #10b981;
  --plus-fg: #052e16;
}

.wall-world {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  transform-origin: 0 0;
  will-change: transform;
}

.wall-world.is-animating {
  transition: transform 0.44s cubic-bezier(0.22, 1, 0.36, 1);
}

.origin-marker {
  position: absolute;
  left: -12px;
  top: -12px;
  width: 24px;
  height: 24px;
  pointer-events: none;
  opacity: 0.25;
}

.origin-marker::before,
.origin-marker::after {
  content: '';
  position: absolute;
  background: var(--dock-muted);
}

.origin-marker::before {
  left: 11px;
  top: 0;
  width: 2px;
  height: 24px;
}

.origin-marker::after {
  left: 0;
  top: 11px;
  width: 24px;
  height: 2px;
}

/* 顶部提示条（位于悬浮 Header 下方） */
.wall-toast {
  position: fixed;
  top: 98px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 90;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 9px 16px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  backdrop-filter: blur(14px);
  box-shadow: var(--dock-shadow);
}

.wall-toast--ok {
  background: rgba(16, 185, 129, 0.92);
  color: #052e16;
}

.wall-toast--warn {
  background: rgba(245, 158, 11, 0.94);
  color: #1c1002;
}

.wall-toast--err {
  background: rgba(225, 29, 72, 0.94);
  color: #fff;
}

.wall-toast button {
  border: 0;
  background: rgba(0, 0, 0, 0.14);
  color: inherit;
  border-radius: 999px;
  padding: 2px 9px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.wall-loading-pill {
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 70;
  padding: 12px 22px;
  border-radius: 999px;
  background: var(--dock-bg);
  border: 1px solid var(--dock-border);
  color: var(--dock-fg);
  font-size: 14px;
  font-weight: 600;
  backdrop-filter: blur(16px);
  box-shadow: var(--dock-shadow);
}

/* 左下角提示胶囊 */
.wall-hint-pill {
  position: fixed;
  left: 22px;
  bottom: 22px;
  z-index: 80;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 9px 14px;
  border-radius: 999px;
  background: var(--dock-bg);
  border: 1px solid var(--dock-border);
  color: var(--dock-muted);
  font-size: 12px;
  font-weight: 500;
  backdrop-filter: blur(16px);
  box-shadow: var(--dock-shadow);
  cursor: default;
}

.hint-sep {
  opacity: 0.45;
}

.hint-count {
  font-weight: 700;
  color: var(--dock-fg);
}

/* 底部中央控制坞 */
.wall-dock {
  position: fixed;
  left: 50%;
  bottom: 20px;
  transform: translateX(-50%);
  z-index: 85;
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: default;
}

.search-pill {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 44px;
  padding: 0 14px;
  border-radius: 999px;
  background: var(--dock-bg);
  border: 1px solid var(--dock-border);
  box-shadow: var(--dock-shadow);
  backdrop-filter: blur(16px);
  min-width: 240px;
}

.search-icon {
  color: var(--dock-muted);
  flex: none;
}

.search-input {
  width: 165px;
  border: 0;
  background: transparent;
  color: var(--dock-fg);
  font-size: 13.5px;
  outline: none;
}

.search-input::placeholder {
  color: var(--dock-muted);
}

.match-counter {
  font-size: 12px;
  font-weight: 700;
  color: #f59e0b;
  font-variant-numeric: tabular-nums;
}

.search-nav-btn {
  width: 22px;
  height: 22px;
  border: 0;
  border-radius: 50%;
  background: rgba(245, 158, 11, 0.14);
  color: var(--dock-fg);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
}

.search-nav-btn:hover {
  background: rgba(245, 158, 11, 0.28);
}

.dock-circle {
  position: relative;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 1px solid var(--dock-border);
  background: var(--dock-bg);
  color: var(--dock-fg);
  display: grid;
  place-items: center;
  backdrop-filter: blur(16px);
  box-shadow: var(--dock-shadow);
  cursor: pointer;
  transition: transform 0.16s ease, border-color 0.16s ease;
}

.dock-circle:hover {
  transform: translateY(-2px);
  border-color: rgba(245, 158, 11, 0.55);
}

.dock-circle--star {
  color: #f59e0b;
}

.star-count {
  position: absolute;
  top: -3px;
  right: -3px;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 999px;
  background: #f59e0b;
  color: #fffbeb;
  font-size: 10px;
  font-weight: 800;
  display: grid;
  place-items: center;
}

.dock-plus {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  border: 0;
  background: var(--plus-bg);
  color: var(--plus-fg);
  font-size: 28px;
  font-weight: 400;
  line-height: 1;
  display: grid;
  place-items: center;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.28);
  cursor: pointer;
  transition: transform 0.18s cubic-bezier(0.2, 0.9, 0.25, 1);
}

.dock-plus:hover {
  transform: scale(1.08);
}

/* 右下角缩放胶囊 */
.wall-zoom-pill {
  position: fixed;
  right: 22px;
  bottom: 22px;
  z-index: 80;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding: 0 10px;
  border-radius: 999px;
  background: var(--dock-bg);
  border: 1px solid var(--dock-border);
  color: var(--dock-fg);
  backdrop-filter: blur(16px);
  box-shadow: var(--dock-shadow);
  cursor: default;
}

.zoom-btn {
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--dock-fg);
  font-size: 16px;
  display: grid;
  place-items: center;
  cursor: pointer;
}

.zoom-btn:hover:not(:disabled) {
  background: rgba(245, 158, 11, 0.16);
}

.zoom-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.zoom-readout {
  min-width: 44px;
  text-align: center;
  font-size: 12.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.zoom-reset {
  margin-left: 2px;
  color: var(--dock-muted);
}

@media (max-width: 900px) {
  .wall-hint-pill {
    display: none;
  }
  .wall-zoom-pill {
    right: 12px;
    bottom: 78px;
  }
  .search-pill {
    min-width: 170px;
  }
  .search-input {
    width: 115px;
  }
}

@media (max-width: 640px) {
  .wall-dock {
    width: calc(100vw - 20px);
    max-width: 440px;
    bottom: 14px;
    gap: 6px;
  }
  .search-pill {
    flex: 1 1 auto;
    min-width: 0;
    height: 40px;
    padding: 0 10px;
    gap: 5px;
  }
  .search-input {
    width: 0;
    flex: 1 1 40px;
    min-width: 0;
    font-size: 13px;
  }
  .dock-circle {
    width: 38px;
    height: 38px;
    flex: none;
  }
  .dock-plus {
    width: 44px;
    height: 44px;
    font-size: 24px;
    flex: none;
  }
  .wall-zoom-pill {
    right: 10px;
    bottom: 66px;
    height: 36px;
    padding: 0 8px;
  }
  .wall-toast {
    max-width: calc(100vw - 24px);
    padding: 8px 12px;
    font-size: 12.5px;
  }
}
</style>
