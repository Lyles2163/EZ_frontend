<script setup lang="ts">
/**
 * 结果区：每张图都套在 RefineFrame 里，生成中的占位态与出图后的"显影"用的是同一套动效。
 *
 * 为什么 RefineFrame 正好合适：后端是一次性返回成图的，没有中间过程可播，
 * 但这个组件自己会在图片 load 后从马赛克逐级解析到清晰（status=complete 时 TARGET=1，
 * 内部 p 从 0 走到 1），于是"出图瞬间"就有了渐显；生成期间则用同一组件的
 * 无图占位（背景 + 扫光 + 状态胶囊）顶着，视觉上是连续的一段，不是白屏跳变。
 */
import { computed, onMounted, onUnmounted, ref } from 'vue'
import RefineFrame from '../RefineFrame.vue'
import { downloadImage, type GeneratedImage, type GenerationRecord, type ImageSize } from '../../../api/image'
import { aspectRatioOf, formatBytes, formatDateTime, recordSizeLabel } from './format'

interface Props {
  record: GenerationRecord | null
  /** >0 表示正在生成：按这个数量铺占位帧 */
  pendingCount: number
  pendingSize: ImageSize | ''
  /** 整次请求失败的文案（后端一次同步跑完，没有部分成功） */
  failedReason: string | null
  onRetry: () => void
}

const props = defineProps<Props>()

const preview = ref<string | null>(null)

const FRAME_LABELS = {
  queued: '排队中',
  generating: '生成中',
  refining: '显影中',
  complete: '已完成',
  error: '生成失败',
}

const pendingFrames = computed(() => Array.from({ length: props.pendingCount }, (_, i) => i))
/** 占位用当前选中尺寸，出图后跟随记录里的尺寸 */
const ratio = computed(() =>
  aspectRatioOf(props.pendingCount > 0 ? props.pendingSize : props.record?.size ?? '')
)

const totalBytes = computed(
  () => props.record?.images.reduce((sum, image) => sum + image.bytes, 0) ?? 0
)

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') preview.value = null
}

const save = (image: GeneratedImage) => {
  void downloadImage(image)
}

const saveAll = () => {
  props.record?.images.forEach(image => void downloadImage(image))
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <section class="col">
    <div v-if="props.record && props.pendingCount === 0" class="head">
      <div class="head-text">
        <span class="head-eyebrow">GALLERY OUTPUT</span>
        <p class="head-prompt">{{ props.record.prompt }}</p>
        <p class="head-meta">
          {{ props.record.modelName }} · {{ recordSizeLabel(props.record) }} ·
          {{ props.record.latencyMs }}ms · {{ formatBytes(totalBytes) }} ·
          {{ formatDateTime(props.record.createdAt) }}
        </p>
      </div>
      <button type="button" class="ghost" :disabled="props.record.images.length === 0" @click="saveAll">
        全部下载
      </button>
    </div>

    <!-- ===================== 生成中：占位帧 ===================== -->
    <div v-if="props.pendingCount > 0" class="grid">
      <figure v-for="i in pendingFrames" :key="i" class="cell">
        <RefineFrame
          status="generating"
          :aspect-ratio="ratio"
          :width="2000"
          :radius="16"
          :stage-duration="260"
          :labels="FRAME_LABELS"
        >
          <span class="skeleton" />
        </RefineFrame>
      </figure>
    </div>

    <!-- ===================== 失败 ===================== -->
    <div v-else-if="props.failedReason" class="fail">
      <RefineFrame
        status="error"
        :aspect-ratio="ratio"
        :width="520"
        :radius="16"
        :show-status="false"
        :labels="FRAME_LABELS"
        @retry="props.onRetry"
      >
        <span class="skeleton skeleton-fail" />
      </RefineFrame>
      <p class="fail-text">{{ props.failedReason }}</p>
      <button type="button" class="ghost" @click="props.onRetry">重试</button>
    </div>

    <!-- ===================== 空 ===================== -->
    <div v-else-if="!props.record || props.record.images.length === 0" class="empty">
      <div class="empty-halo" aria-hidden="true" />
      <span class="empty-icon">
        <svg
          viewBox="0 0 24 24"
          width="36"
          height="36"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <rect x="3" y="3" width="18" height="18" rx="2.5" />
          <circle cx="9" cy="9" r="1.8" />
          <path d="m21 15-3.6-3.6a2 2 0 0 0-2.8 0L6 21" />
          <path d="M17 3.5v3M15.5 5h3" />
        </svg>
      </span>
      <p class="empty-text">画布已就绪，等待灵感显影</p>
      <p class="empty-hint">在左侧填写提示词并选择模型与尺寸即可生成；成图保存在你配置的 MinIO 对象存储中。</p>
    </div>

    <!-- ===================== 成图 ===================== -->
    <div v-else class="grid">
      <figure v-for="image in props.record.images" :key="image.id" class="cell">
        <RefineFrame
          status="complete"
          :aspect-ratio="ratio"
          :width="2000"
          :radius="16"
          :stage-duration="320"
          :hide-after="1000"
          :labels="FRAME_LABELS"
        >
          <button class="shot" type="button" @click="preview = image.url">
            <img :src="image.url" :alt="image.objectKey" />
          </button>
        </RefineFrame>

        <figcaption class="cap">
          <span class="cap-meta">{{ formatBytes(image.bytes) }} · {{ image.contentType }}</span>
          <button class="cap-btn" type="button" @click="save(image)">下载</button>
        </figcaption>
      </figure>
    </div>

    <div
      v-if="preview"
      class="mask"
      role="dialog"
      aria-label="图片预览"
      @click="preview = null"
    >
      <button type="button" class="mask-close" aria-label="关闭预览" @click="preview = null">×</button>
      <img class="full" :src="preview" alt="" @click.stop />
    </div>
  </section>
</template>

<style scoped>
.col {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 20px 22px;
  background: transparent;
  scrollbar-width: thin;
}

.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 16px;
}

.head-text {
  min-width: 0;
}

.head-eyebrow {
  display: block;
  margin-bottom: 4px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: var(--ai-accent);
}

.head-prompt {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
  word-break: break-word;
}

.head-meta {
  margin: 0;
  font-size: 11.5px;
  color: var(--text-muted);
}

.empty {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  min-height: 320px;
  padding: 28px;
  border: 1px dashed var(--border);
  border-radius: 16px;
  background: radial-gradient(
    ellipse 70% 55% at 50% 42%,
    color-mix(in srgb, var(--ai-accent) 9%, transparent),
    transparent 70%
  );
  color: var(--text-muted);
  text-align: center;
  overflow: hidden;
}

.empty-halo {
  position: absolute;
  width: 180px;
  height: 180px;
  border-radius: 50%;
  background: radial-gradient(circle, color-mix(in srgb, var(--ai-accent-2, #38bdf8) 14%, transparent), transparent 70%);
  filter: blur(22px);
  pointer-events: none;
}

.empty-icon {
  position: relative;
  width: 68px;
  height: 68px;
  border-radius: 18px;
  display: grid;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--ai-accent) 30%, var(--border));
  background: var(--ai-surface-2, var(--sb-bg));
  color: var(--ai-accent);
}

.empty-text {
  position: relative;
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}

.empty-hint {
  position: relative;
  margin: 0;
  max-width: 380px;
  font-size: 12.5px;
  line-height: 1.6;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
  gap: 16px;
}

.cell {
  margin: 0;
}

/* 占位与失败态的底色：RefineFrame 自带扫光，这里只提供一块渐变的"毛坯" */
.skeleton {
  display: block;
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, #1e2340 0%, #101325 55%, #1d2642 100%);
}

.skeleton-fail {
  background: linear-gradient(135deg, #3a1f28 0%, #161320 60%, #301c28 100%);
}

.fail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 28px 0;
}

.fail-text {
  margin: 0;
  max-width: 560px;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--p-error-fg, #dc2626);
  text-align: center;
  word-break: break-word;
}

/* 点击热区铺满 RefineFrame 的插槽，图片由组件裁切成 object-cover */
.shot {
  display: block;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: zoom-in;
}

.shot img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cap {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 2px 0;
}

.cap-meta {
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cap-btn {
  flex: none;
  padding: 3px 11px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--ai-surface-2, transparent);
  color: var(--text);
  font: inherit;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.cap-btn:hover {
  background: var(--sb-hover);
  border-color: var(--border-strong, var(--border));
}

.ghost {
  flex: none;
  padding: 6px 14px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--ai-surface-2, transparent);
  color: var(--text);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.ghost:hover:not(:disabled) {
  background: var(--sb-hover);
  border-color: var(--border-strong, var(--border));
}

.ghost:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.mask {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: grid;
  place-items: center;
  padding: 40px;
  background: rgba(6, 8, 17, 0.82);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  cursor: zoom-out;
}

.mask-close {
  position: fixed;
  top: 24px;
  right: 28px;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(15, 23, 42, 0.65);
  color: #f8fafc;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
}

.mask-close:hover {
  background: rgba(255, 255, 255, 0.16);
}

.full {
  max-width: min(1100px, 100%);
  max-height: 100%;
  border-radius: 14px;
  box-shadow: 0 28px 70px rgba(0, 0, 0, 0.55);
  cursor: default;
}
</style>
