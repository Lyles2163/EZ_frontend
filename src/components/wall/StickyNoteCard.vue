<!-- src/components/wall/StickyNoteCard.vue -->
<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  formatWallTimestamp,
  getStickyPalette,
  type WallNoteVO,
} from '../../api/messageWall'
import AuthAvatar from '../community/AuthAvatar.vue'

const props = defineProps<{
  note: WallNoteVO
  zoom: number
  highlighted: boolean
  matched: boolean
  isAdmin: boolean
}>()

const emit = defineEmits<{
  openReplies: [note: WallNoteVO]
  toggleLike: [noteId: number]
  openReport: [note: WallNoteVO]
  toggleFeatured: [note: WallNoteVO]
  deleteNote: [note: WallNoteVO]
  moved: [noteId: number, posX: number, posY: number]
}>()

const palette = computed(() => getStickyPalette(props.note.color, props.note.cardStyle))
const isMilestone = computed(() => props.note.cardStyle === 'MILESTONE')
const isFeatured = computed(() => props.note.featured)

// 本人或管理员拖动便签微调位置（世界坐标增量 = 屏幕位移 / zoom）
const dragging = ref(false)
const dragDx = ref(0)
const dragDy = ref(0)
let startClientX = 0
let startClientY = 0
let movedEnough = false

function onPointerDown(ev: PointerEvent) {
  if (!props.note.canMove || ev.button !== 0) return
  const target = ev.target as HTMLElement | null
  if (target?.closest('button, a, input, textarea')) return

  ev.stopPropagation()
  startClientX = ev.clientX
  startClientY = ev.clientY
  dragDx.value = 0
  dragDy.value = 0
  movedEnough = false

  const el = ev.currentTarget as HTMLElement
  el.setPointerCapture(ev.pointerId)

  const onMove = (mEv: PointerEvent) => {
    const dx = mEv.clientX - startClientX
    const dy = mEv.clientY - startClientY
    if (!movedEnough && Math.hypot(dx, dy) > 5) {
      movedEnough = true
      dragging.value = true
    }
    if (movedEnough) {
      dragDx.value = dx / props.zoom
      dragDy.value = dy / props.zoom
    }
  }

  const onUp = (uEv: PointerEvent) => {
    el.removeEventListener('pointermove', onMove)
    el.removeEventListener('pointerup', onUp)
    el.removeEventListener('pointercancel', onUp)
    if (el.hasPointerCapture(uEv.pointerId)) {
      el.releasePointerCapture(uEv.pointerId)
    }
    if (movedEnough) {
      const nextX = Math.round(props.note.posX + dragDx.value)
      const nextY = Math.round(props.note.posY + dragDy.value)
      dragging.value = false
      dragDx.value = 0
      dragDy.value = 0
      emit('moved', props.note.id, nextX, nextY)
    } else {
      dragging.value = false
    }
  }

  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', onUp)
  el.addEventListener('pointercancel', onUp)
}

const cardStyleObj = computed(() => {
  const x = props.note.posX + dragDx.value
  const y = props.note.posY + dragDy.value
  const rot = dragging.value ? 0 : props.note.rotation
  return {
    left: `${x}px`,
    top: `${y}px`,
    backgroundColor: palette.value.paper,
    borderColor: palette.value.border,
    '--note-fold': palette.value.fold,
    '--note-rot': `${rot}deg`,
  } as Record<string, string>
})
</script>

<template>
  <article
    class="sticky-note"
    :class="{
      'is-featured': isFeatured,
      'is-milestone': isMilestone,
      'is-movable': note.canMove,
      'is-dragging': dragging,
      'is-highlighted': highlighted,
      'is-matched': matched && !highlighted,
    }"
    :style="cardStyleObj"
    @pointerdown="onPointerDown"
    @dblclick.stop
  >
    <!-- 右上角纸张折角三角 -->
    <span class="sticky-fold" aria-hidden="true" />

    <!-- 卡片头部：头像 + 昵称 + 精选/纪念标签 + 管理小按钮 -->
    <header class="sticky-head">
      <div class="sticky-author">
        <AuthAvatar :src="note.authorAvatarUrl" :name="note.authorName" :size="22" />
        <span class="sticky-name" :title="note.authorName">{{ note.authorName }}</span>
        <span v-if="isMilestone" class="sticky-badge sticky-badge--milestone">✨ 纪念</span>
        <span v-else-if="isFeatured" class="sticky-badge sticky-badge--featured">★ 精选</span>
      </div>

      <div class="sticky-admin-ops">
        <button
          v-if="isAdmin"
          type="button"
          class="mini-icon-btn"
          :class="{ active: isFeatured }"
          :title="isFeatured ? '取消精选' : '设为精选'"
          @click.stop="emit('toggleFeatured', note)"
        >
          ★
        </button>
        <button
          v-if="note.canDelete"
          type="button"
          class="mini-icon-btn mini-icon-btn--del"
          title="撕下删除"
          @click.stop="emit('deleteNote', note)"
        >
          ×
        </button>
      </div>
    </header>

    <!-- 便签正文 -->
    <div class="sticky-body" @click.stop="emit('openReplies', note)">
      <p class="sticky-text">{{ note.content }}</p>
    </div>

    <!-- 纪念卡片装饰水印：摊开的书本与微光蜡烛 -->
    <svg
      v-if="isMilestone"
      class="milestone-art"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M12 44c6-3 14-3 20 1 6-4 14-4 20-1V24c-6-3-14-3-20 1-6-4-14-4-20-1v20Z"
        stroke="rgba(180, 83, 9, 0.34)"
        stroke-width="2"
        stroke-linejoin="round"
      />
      <path d="M32 25v20" stroke="rgba(180, 83, 9, 0.34)" stroke-width="2" />
      <rect x="29" y="14" width="6" height="9" rx="1.5" fill="rgba(245, 158, 11, 0.32)" />
      <path d="M32 6c2 2.6 2.5 4.4 0 6.5-2.5-2.1-2-3.9 0-6.5Z" fill="rgba(245, 158, 11, 0.6)" />
    </svg>

    <!-- 底部栏：时间 + 回复 / 点赞 / 举报 -->
    <footer class="sticky-foot">
      <time class="sticky-time">{{ formatWallTimestamp(note.createdAt) }}</time>

      <div class="sticky-actions">
        <button
          type="button"
          class="foot-btn"
          title="查看与回复"
          @click.stop="emit('openReplies', note)"
        >
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9">
            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
          </svg>
          <span v-if="note.replyCount > 0">{{ note.replyCount }}</span>
        </button>

        <button
          type="button"
          class="foot-btn"
          :class="{ 'is-liked': note.likedByMe }"
          :title="note.likedByMe ? '取消点赞' : '点赞支持'"
          @click.stop="emit('toggleLike', note.id)"
        >
          <svg
            viewBox="0 0 24 24"
            width="14"
            height="14"
            :fill="note.likedByMe ? 'currentColor' : 'none'"
            stroke="currentColor"
            stroke-width="1.9"
          >
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
          <span v-if="note.likeCount > 0">{{ note.likeCount }}</span>
        </button>

        <button
          type="button"
          class="foot-btn"
          :class="{ 'is-reported': note.reportedByMe }"
          :title="note.reportedByMe ? '已举报' : '举报不当内容'"
          @click.stop="emit('openReport', note)"
        >
          <svg viewBox="0 0 24 24" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="1.9">
            <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
            <line x1="4" y1="22" x2="4" y2="15" />
          </svg>
        </button>
      </div>
    </footer>
  </article>
</template>

<style scoped>
.sticky-note {
  position: absolute;
  width: 224px;
  min-height: 158px;
  padding: 13px 14px 11px;
  border-radius: 3px 0 3px 3px;
  border: 1px solid rgba(0, 0, 0, 0.08);
  color: #27221d;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow:
    0 6px 18px rgba(0, 0, 0, 0.14),
    0 2px 5px rgba(0, 0, 0, 0.08);
  transform: translate(-50%, -50%) rotate(var(--note-rot, 0deg));
  transition: transform 0.22s cubic-bezier(0.2, 0.9, 0.25, 1), box-shadow 0.22s ease;
  user-select: none;
  will-change: transform;
}

.sticky-note.is-movable {
  cursor: grab;
}

.sticky-note.is-dragging {
  cursor: grabbing;
  z-index: 60;
  transition: none;
  box-shadow: 0 20px 44px rgba(0, 0, 0, 0.28);
  transform: translate(-50%, -50%) scale(1.04);
}

.sticky-note:hover {
  z-index: 40;
  transform: translate(-50%, -50%) rotate(0deg) scale(1.03);
  box-shadow:
    0 16px 34px rgba(0, 0, 0, 0.2),
    0 4px 10px rgba(0, 0, 0, 0.1);
}

.sticky-note.is-featured {
  width: 242px;
  box-shadow:
    0 0 0 2px rgba(245, 158, 11, 0.65),
    0 0 28px rgba(245, 158, 11, 0.34),
    0 12px 26px rgba(0, 0, 0, 0.18);
}

.sticky-note.is-milestone {
  width: 248px;
}

.sticky-note.is-highlighted {
  z-index: 55;
  animation: note-pulse 1.1s ease-in-out 2;
  box-shadow:
    0 0 0 3px #f59e0b,
    0 0 34px rgba(245, 158, 11, 0.55),
    0 16px 36px rgba(0, 0, 0, 0.26);
}

.sticky-note.is-matched {
  box-shadow:
    0 0 0 2px rgba(245, 158, 11, 0.5),
    0 8px 22px rgba(0, 0, 0, 0.16);
}

/* 右上角折纸效果 */
.sticky-fold {
  position: absolute;
  top: -1px;
  right: -1px;
  width: 0;
  height: 0;
  border-style: solid;
  border-width: 0 20px 20px 0;
  border-color: transparent var(--wall-bg-cut, #f7f4ee) transparent transparent;
  pointer-events: none;
}

.sticky-fold::after {
  content: '';
  position: absolute;
  top: 0;
  right: -20px;
  width: 0;
  height: 0;
  border-style: solid;
  border-width: 20px 0 0 20px;
  border-color: transparent transparent transparent var(--note-fold, rgba(0, 0, 0, 0.18));
  opacity: 0.72;
}

.sticky-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding-right: 14px;
}

.sticky-author {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.sticky-author :deep(.cm-avatar) {
  background: rgba(0, 0, 0, 0.12);
  border-color: rgba(0, 0, 0, 0.08);
  color: #27221d;
}

.sticky-name {
  font-size: 12px;
  font-weight: 700;
  color: rgba(39, 34, 29, 0.78);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 105px;
}

.sticky-badge {
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 800;
  flex: none;
}

.sticky-badge--featured {
  background: #f59e0b;
  color: #fffbeb;
}

.sticky-badge--milestone {
  background: rgba(180, 83, 9, 0.16);
  color: #92400e;
  border: 1px solid rgba(180, 83, 9, 0.3);
}

.sticky-admin-ops {
  display: flex;
  align-items: center;
  gap: 3px;
  opacity: 0;
  transition: opacity 0.16s ease;
}

.sticky-note:hover .sticky-admin-ops {
  opacity: 1;
}

.mini-icon-btn {
  width: 20px;
  height: 20px;
  border: 0;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.08);
  color: rgba(39, 34, 29, 0.72);
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
}

.mini-icon-btn.active {
  background: #f59e0b;
  color: #fff;
}

.mini-icon-btn--del:hover {
  background: #ef4444;
  color: #fff;
}

.sticky-body {
  flex: 1;
  cursor: pointer;
}

.sticky-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.62;
  color: #231f1b;
  white-space: pre-wrap;
  word-break: break-word;
}

.milestone-art {
  position: absolute;
  right: 8px;
  bottom: 34px;
  width: 44px;
  height: 44px;
  pointer-events: none;
}

.sticky-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(0, 0, 0, 0.1);
}

.sticky-time {
  font-size: 11px;
  color: rgba(39, 34, 29, 0.56);
}

.sticky-actions {
  display: flex;
  align-items: center;
  gap: 7px;
}

.foot-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 4px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: rgba(39, 34, 29, 0.62);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.15s ease, color 0.15s ease;
}

.foot-btn:hover {
  color: #181410;
  transform: scale(1.12);
}

.foot-btn.is-liked {
  color: #e11d48;
}

.foot-btn.is-reported {
  color: #d97706;
}

@keyframes note-pulse {
  0%, 100% {
    transform: translate(-50%, -50%) rotate(var(--note-rot, 0deg)) scale(1);
  }
  50% {
    transform: translate(-50%, -50%) rotate(0deg) scale(1.07);
  }
}
</style>
