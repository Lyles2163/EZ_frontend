<!-- src/components/wall/WallReplyModal.vue -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  createWallReply,
  deleteWallReply,
  fetchWallReplies,
  formatWallTimestamp,
  getStickyPalette,
  type WallNoteVO,
  type WallReplyVO,
} from '../../api/messageWall'
import AuthAvatar from '../community/AuthAvatar.vue'

const props = defineProps<{
  note: WallNoteVO | null
}>()

const emit = defineEmits<{
  close: []
  toggleLike: [noteId: number]
  replyCountDelta: [noteId: number, delta: number]
}>()

const loading = ref(false)
const submitting = ref(false)
const error = ref<string | null>(null)
const replies = ref<WallReplyVO[]>([])
const draft = ref('')
const replyTo = ref<{ id: number; authorName: string } | null>(null)

const palette = computed(() =>
  props.note ? getStickyPalette(props.note.color, props.note.cardStyle) : null,
)

async function load(noteId: number) {
  loading.value = true
  error.value = null
  try {
    replies.value = await fetchWallReplies(noteId)
  } catch (err) {
    error.value = err instanceof Error ? err.message : '加载回复失败'
  } finally {
    loading.value = false
  }
}

watch(
  () => props.note?.id,
  id => {
    draft.value = ''
    replyTo.value = null
    replies.value = []
    if (id != null) void load(id)
  },
  { immediate: true },
)

async function handleSend() {
  if (!props.note || !draft.value.trim() || submitting.value) return
  submitting.value = true
  error.value = null
  try {
    const created = await createWallReply(
      props.note.id,
      draft.value.trim(),
      replyTo.value?.id ?? null,
    )
    replies.value = [...replies.value, created]
    draft.value = ''
    replyTo.value = null
    emit('replyCountDelta', props.note.id, 1)
  } catch (err) {
    error.value = err instanceof Error ? err.message : '发送回复失败'
  } finally {
    submitting.value = false
  }
}

async function handleDeleteReply(replyId: number) {
  if (!props.note) return
  try {
    await deleteWallReply(replyId)
    replies.value = replies.value.filter(r => r.id !== replyId)
    emit('replyCountDelta', props.note.id, -1)
  } catch (err) {
    error.value = err instanceof Error ? err.message : '删除回复失败'
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="note" class="rep-mask" @click.self="emit('close')">
      <div class="rep-dialog" role="dialog" aria-modal="true">
        <header class="rep-head">
          <div class="rep-title-wrap">
            <h3 class="rep-title">回复 ({{ replies.length }})</h3>
            <button
              type="button"
              class="rep-like-pill"
              :class="{ liked: note.likedByMe }"
              @click="emit('toggleLike', note.id)"
            >
              <span>{{ note.likedByMe ? '♥' : '♡' }}</span>
              <span>{{ note.likeCount }}</span>
            </button>
          </div>
          <button type="button" class="rep-close" aria-label="关闭" @click="emit('close')">×</button>
        </header>

        <div class="rep-scroll">
          <!-- 原便签引用卡片 -->
          <div
            v-if="palette"
            class="quote-note"
            :style="{ backgroundColor: palette.paper, borderColor: palette.border }"
          >
            <div class="quote-head">
              <AuthAvatar :src="note.authorAvatarUrl" :name="note.authorName" :size="24" />
              <strong>{{ note.authorName }}</strong>
              <span class="quote-time">{{ formatWallTimestamp(note.createdAt) }}</span>
            </div>
            <p class="quote-body">{{ note.content }}</p>
          </div>

          <p v-if="error" class="rep-err">{{ error }}</p>
          <div v-if="loading" class="rep-empty">正在加载回复...</div>
          <div v-else-if="replies.length === 0" class="rep-empty">
            还没有回复，来写下第一条暖心回应吧 ✨
          </div>

          <div v-else class="rep-list">
            <article v-for="r in replies" :key="r.id" class="rep-item">
              <AuthAvatar :src="r.authorAvatarUrl" :name="r.authorName" :size="30" />
              <div class="rep-item__main">
                <div class="rep-item__top">
                  <div class="rep-author-row">
                    <strong>{{ r.authorName }}</strong>
                    <template v-if="r.replyToUserName">
                      <span class="rep-arrow">回复</span>
                      <strong>{{ r.replyToUserName }}</strong>
                    </template>
                    <span class="rep-time">{{ formatWallTimestamp(r.createdAt) }}</span>
                  </div>
                  <div class="rep-item__ops">
                    <button
                      type="button"
                      class="rep-op"
                      @click="replyTo = { id: r.id, authorName: r.authorName }"
                    >
                      回复
                    </button>
                    <button
                      v-if="r.canDelete"
                      type="button"
                      class="rep-op rep-op--del"
                      @click="handleDeleteReply(r.id)"
                    >
                      删除
                    </button>
                  </div>
                </div>
                <p class="rep-content">{{ r.content }}</p>
              </div>
            </article>
          </div>
        </div>

        <form class="rep-form" @submit.prevent="handleSend">
          <div v-if="replyTo" class="rep-target-bar">
            <span>正在回复 <strong>{{ replyTo.authorName }}</strong></span>
            <button type="button" class="rep-cancel-reply" @click="replyTo = null">取消</button>
          </div>
          <div class="rep-input-row">
            <input
              v-model="draft"
              class="rep-input"
              maxlength="500"
              :placeholder="replyTo ? `回复 ${replyTo.authorName}...` : '写一句暖心回复...'"
            />
            <button
              type="submit"
              class="rep-send"
              :disabled="submitting || !draft.trim()"
            >
              {{ submitting ? '发送中' : '发送回复' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.rep-mask {
  position: fixed;
  inset: 0;
  z-index: 1320;
  background: rgba(6, 7, 14, 0.68);
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  padding: 20px;
}

.rep-dialog {
  width: min(540px, 100%);
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  border-radius: 22px;
  background: var(--bg-elevated, #151621);
  border: 1px solid var(--glass-border-strong, rgba(255, 255, 255, 0.14));
  box-shadow: 0 28px 80px rgba(0, 0, 0, 0.48);
  color: var(--text-primary);
  overflow: hidden;
}

.rep-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid var(--glass-border, rgba(255, 255, 255, 0.08));
}

.rep-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
}

.rep-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
}

.rep-like-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid var(--glass-border-strong, rgba(255, 255, 255, 0.16));
  background: transparent;
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.rep-like-pill.liked {
  border-color: rgba(244, 63, 94, 0.5);
  background: rgba(244, 63, 94, 0.14);
  color: #f43f5e;
}

.rep-close {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  border: 1px solid var(--glass-border, rgba(255, 255, 255, 0.12));
  background: transparent;
  color: var(--text-secondary);
  font-size: 19px;
  cursor: pointer;
}

.rep-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.quote-note {
  padding: 14px 16px;
  border-radius: 10px;
  border: 1px solid rgba(0, 0, 0, 0.08);
  color: #231f1b;
}

.quote-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 13px;
}

.quote-time {
  margin-left: auto;
  font-size: 11.5px;
  color: rgba(35, 31, 27, 0.58);
}

.quote-body {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.62;
  white-space: pre-wrap;
}

.rep-err {
  margin: 0;
  font-size: 13px;
  color: #f43f5e;
}

.rep-empty {
  padding: 26px 12px;
  text-align: center;
  font-size: 13px;
  color: var(--text-muted);
}

.rep-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.rep-item {
  display: flex;
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--glass-border, rgba(255, 255, 255, 0.06));
}

.rep-item:last-child {
  border-bottom: 0;
}

.rep-item__main {
  flex: 1;
  min-width: 0;
}

.rep-item__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
}

.rep-author-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 13px;
}

.rep-arrow,
.rep-time {
  font-size: 11.5px;
  color: var(--text-muted);
}

.rep-item__ops {
  display: flex;
  gap: 8px;
}

.rep-op {
  border: 0;
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  cursor: pointer;
}

.rep-op:hover {
  color: #f59e0b;
}

.rep-op--del:hover {
  color: #f43f5e;
}

.rep-content {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--text-primary);
  white-space: pre-wrap;
}

.rep-form {
  padding: 12px 20px 16px;
  border-top: 1px solid var(--glass-border, rgba(255, 255, 255, 0.08));
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rep-target-bar {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-secondary);
}

.rep-cancel-reply {
  border: 0;
  background: transparent;
  color: #f59e0b;
  font-size: 12px;
  cursor: pointer;
}

.rep-input-row {
  display: flex;
  gap: 8px;
}

.rep-input {
  flex: 1;
  min-width: 0;
  padding: 9px 13px;
  border-radius: 11px;
  border: 1px solid var(--glass-border-strong, rgba(255, 255, 255, 0.16));
  background: transparent;
  color: var(--text-primary);
  font-size: 13.5px;
  outline: none;
}

.rep-input:focus {
  border-color: #f59e0b;
}

.rep-send {
  padding: 9px 16px;
  border-radius: 11px;
  border: 0;
  background: linear-gradient(135deg, #f59e0b, #ea580c);
  color: #0b0a0e;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.rep-send:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
