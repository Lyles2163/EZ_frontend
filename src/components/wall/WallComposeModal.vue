<!-- src/components/wall/WallComposeModal.vue -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  getStickyPalette,
  WALL_COLOR_PALETTES,
  type CreateWallNoteReq,
  type WallCardStyle,
  type WallNoteColor,
} from '../../api/messageWall'

const props = defineProps<{
  open: boolean
  targetPos: { x: number; y: number } | null
  isAdmin: boolean
  submitting: boolean
  authorPreviewName: string
}>()

const emit = defineEmits<{
  close: []
  submit: [payload: CreateWallNoteReq]
}>()

const content = ref('')
const color = ref<WallNoteColor>('yellow')
const anonymous = ref(false)
const anonymousName = ref('')
const cardStyle = ref<WallCardStyle>('NORMAL')
const localError = ref<string | null>(null)

const previewPalette = computed(() => getStickyPalette(color.value, cardStyle.value))

watch(
  () => props.open,
  open => {
    if (!open) return
    content.value = ''
    color.value = 'yellow'
    anonymous.value = false
    anonymousName.value = ''
    cardStyle.value = 'NORMAL'
    localError.value = null
  },
)

function handleSubmit() {
  localError.value = null
  const text = content.value.trim()
  if (!text) {
    localError.value = '写一句想留在墙上的话吧'
    return
  }
  emit('submit', {
    content: text,
    color: color.value,
    posX: props.targetPos ? Math.round(props.targetPos.x) : null,
    posY: props.targetPos ? Math.round(props.targetPos.y) : null,
    anonymous: anonymous.value,
    anonymousName: anonymous.value ? anonymousName.value.trim() || undefined : undefined,
    cardStyle: props.isAdmin ? cardStyle.value : 'NORMAL',
  })
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="wall-mask" @click.self="emit('close')">
      <div class="wall-dialog" role="dialog" aria-modal="true">
        <header class="wall-dialog__head">
          <div>
            <span class="wall-eyebrow">NEW STICKY NOTE</span>
            <h3 class="wall-dialog__title">贴一张便签到留言墙</h3>
          </div>
          <button type="button" class="wall-close" aria-label="关闭" @click="emit('close')">×</button>
        </header>

        <form class="wall-dialog__body" @submit.prevent="handleSubmit">
          <!-- 实时便签预览 -->
          <div
            class="preview-paper"
            :style="{
              backgroundColor: previewPalette.paper,
              borderColor: previewPalette.border,
              '--fold-c': previewPalette.fold,
            }"
          >
            <div class="preview-head">
              <span class="preview-author">
                {{ anonymous ? (anonymousName.trim() || '匿名学友') : authorPreviewName }}
              </span>
              <span v-if="cardStyle === 'FEATURED'" class="preview-badge">★ 精选</span>
              <span v-else-if="cardStyle === 'MILESTONE'" class="preview-badge">✨ 纪念</span>
            </div>
            <textarea
              v-model="content"
              class="preview-textarea"
              rows="5"
              maxlength="600"
              placeholder="写下你的上岸目标、刷题感悟、备考许愿，或给熬夜刷题的同学留一句鼓励..."
              autofocus
            />
            <div class="preview-foot">
              <span>{{ targetPos ? `落点坐标 (${targetPos.x}, ${targetPos.y})` : '自动在中心附近避让落点' }}</span>
              <span>{{ content.length }} / 600</span>
            </div>
          </div>

          <!-- 选纸色 -->
          <div class="option-row">
            <span class="option-label">便签纸色</span>
            <div class="swatch-list">
              <button
                v-for="p in WALL_COLOR_PALETTES"
                :key="p.value"
                type="button"
                class="swatch-btn"
                :class="{ active: color === p.value && cardStyle !== 'MILESTONE' }"
                :title="p.label"
                @click="
                  color = p.value;
                  if (cardStyle === 'MILESTONE') cardStyle = 'NORMAL'
                "
              >
                <span class="swatch-dot" :style="{ background: p.swatch }" />
                <span>{{ p.label }}</span>
              </button>
            </div>
          </div>

          <!-- 匿名开关 -->
          <div class="anon-box">
            <label class="anon-check">
              <input v-model="anonymous" type="checkbox" />
              <span>匿名贴签（隐藏头像与实名，仍可随时拖动或删除自己的便签）</span>
            </label>
            <input
              v-if="anonymous"
              v-model="anonymousName"
              class="wall-input"
              maxlength="24"
              placeholder="自定义匿名代号（可选，默认：匿名学友）"
            />
          </div>

          <!-- 管理员可选特殊卡面 -->
          <div v-if="isAdmin" class="option-row">
            <span class="option-label">管理员样式</span>
            <div class="style-pills">
              <button
                type="button"
                class="style-pill"
                :class="{ active: cardStyle === 'NORMAL' }"
                @click="cardStyle = 'NORMAL'"
              >
                普通便签
              </button>
              <button
                type="button"
                class="style-pill"
                :class="{ active: cardStyle === 'FEATURED' }"
                @click="cardStyle = 'FEATURED'"
              >
                ★ 精选金边
              </button>
              <button
                type="button"
                class="style-pill"
                :class="{ active: cardStyle === 'MILESTONE' }"
                @click="cardStyle = 'MILESTONE'"
              >
                ✨ 纪念羊皮纸
              </button>
            </div>
          </div>

          <p v-if="localError" class="wall-err">{{ localError }}</p>

          <footer class="wall-dialog__foot">
            <button type="button" class="w-btn w-btn--ghost" @click="emit('close')">取消</button>
            <button type="submit" class="w-btn w-btn--primary" :disabled="submitting">
              {{ submitting ? '正在贴墙...' : '贴上留言墙 ✨' }}
            </button>
          </footer>
        </form>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.wall-mask {
  position: fixed;
  inset: 0;
  z-index: 1300;
  background: rgba(6, 7, 14, 0.66);
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  padding: 20px;
}

.wall-dialog {
  width: min(520px, 100%);
  border-radius: 22px;
  background: var(--bg-elevated, #151621);
  border: 1px solid var(--glass-border-strong, rgba(255, 255, 255, 0.14));
  box-shadow: 0 28px 80px rgba(0, 0, 0, 0.45);
  color: var(--text-primary);
  overflow: hidden;
}

.wall-dialog__head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 18px 22px 12px;
  border-bottom: 1px solid var(--glass-border, rgba(255, 255, 255, 0.08));
}

.wall-eyebrow {
  display: block;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #f59e0b;
  margin-bottom: 3px;
}

.wall-dialog__title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}

.wall-close {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  border: 1px solid var(--glass-border, rgba(255, 255, 255, 0.12));
  background: transparent;
  color: var(--text-secondary);
  font-size: 19px;
  cursor: pointer;
}

.wall-dialog__body {
  padding: 18px 22px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.preview-paper {
  position: relative;
  border-radius: 6px;
  border: 1px solid rgba(0, 0, 0, 0.1);
  padding: 14px 16px 10px;
  color: #231f1b;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.14);
  transition: background-color 0.2s ease;
}

.preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.preview-author {
  font-size: 12.5px;
  font-weight: 700;
  color: rgba(35, 31, 27, 0.72);
}

.preview-badge {
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  background: #f59e0b;
  color: #fffbeb;
}

.preview-textarea {
  width: 100%;
  box-sizing: border-box;
  border: 0;
  background: transparent;
  color: #1f1b17;
  font-size: 15px;
  line-height: 1.65;
  resize: none;
  outline: none;
  font-family: inherit;
}

.preview-textarea::placeholder {
  color: rgba(35, 31, 27, 0.45);
}

.preview-foot {
  display: flex;
  justify-content: space-between;
  padding-top: 8px;
  border-top: 1px solid rgba(0, 0, 0, 0.1);
  font-size: 11.5px;
  color: rgba(35, 31, 27, 0.56);
}

.option-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.option-label {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-secondary);
}

.swatch-list,
.style-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.swatch-btn,
.style-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--glass-border-strong, rgba(255, 255, 255, 0.14));
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.swatch-btn.active,
.style-pill.active {
  border-color: #f59e0b;
  background: rgba(245, 158, 11, 0.15);
  color: var(--text-primary);
}

.swatch-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1px solid rgba(0, 0, 0, 0.15);
}

.anon-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.anon-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--text-secondary);
  cursor: pointer;
}

.wall-input {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid var(--glass-border-strong, rgba(255, 255, 255, 0.14));
  background: transparent;
  color: var(--text-primary);
  font-size: 13px;
  outline: none;
}

.wall-input:focus {
  border-color: #f59e0b;
}

.wall-err {
  margin: 0;
  font-size: 12.5px;
  color: #f43f5e;
}

.wall-dialog__foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 4px;
}

.w-btn {
  padding: 8px 18px;
  border-radius: 11px;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
  border: 1px solid transparent;
}

.w-btn--ghost {
  background: transparent;
  border-color: var(--glass-border-strong, rgba(255, 255, 255, 0.16));
  color: var(--text-secondary);
}

.w-btn--primary {
  background: linear-gradient(135deg, #f59e0b, #ea580c);
  color: #0b0a0e;
}

.w-btn--primary:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
