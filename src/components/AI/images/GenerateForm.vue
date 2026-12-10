<script setup lang="ts">
/**
 * 生图表单：提示词 + 模型 + 尺寸 + 数量。
 *
 * 与第一版相比砍掉了三块，因为后端第一版没有对应能力：
 * 参考图（无图生图 / edits）、质量档（协议里没有这个参数）、16 倍数对齐（上游按像素取值）。
 * 尺寸也从比例改成了像素值：服务端只放行 256²/512²/1024²/1024×1792/1792×1024 五档。
 */
import { computed } from 'vue'
import SpecularButton from '../../button/SpecularButton.vue'
import { useTheme } from '../../../composables/useTheme'
import {
  MAX_IMAGES_PER_REQUEST,
  MAX_PROMPT_CHARS,
  SIZE_OPTIONS,
  type ImageModelOption,
  type ImageSize,
} from '../../../api/image'
import type { GenerateFormState } from '../../../composables/useImageStudio'

const form = defineModel<GenerateFormState>({ required: true })

const props = defineProps<{
  models: ImageModelOption[]
  loadingModels: boolean
  /** 一次提交要跑十几秒到一分钟，期间必须锁住表单 */
  submitting: boolean
}>()

const emit = defineEmits<{
  (e: 'submit'): void
}>()

const theme = useTheme()

const ICONS: Record<string, string> = {
  spark: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
}

const promptLength = computed(() => form.value.prompt.trim().length)
const overLimit = computed(() => promptLength.value > MAX_PROMPT_CHARS)

const canSubmit = computed(
  () =>
    !props.submitting &&
    props.models.length > 0 &&
    !!form.value.modelKey &&
    promptLength.value > 0 &&
    !overLimit.value
)

const bump = (delta: number) => {
  const next = form.value.count + delta
  form.value.count = Math.min(MAX_IMAGES_PER_REQUEST, Math.max(1, next))
}

/** 模型可用性只看开关态：真正能不能跑通要等一次生成才知道 */
const selected = computed(
  () => props.models.find(item => item.key === form.value.modelKey) ?? null
)

const ratioGlyph = (size: ImageSize): { width: string; height: string } => {
  if (size === '1024x1792') return { width: '9px', height: '14px' }
  if (size === '1792x1024') return { width: '14px', height: '9px' }
  if (size === '512x512') return { width: '11px', height: '11px' }
  if (size === '256x256') return { width: '9px', height: '9px' }
  return { width: '12px', height: '12px' }
}

const generateBtnStyle = computed(() =>
  theme.value === 'dark'
    ? {
        tint: '#6366f1',
        tintOpacity: 0.42,
        blur: 14,
        textColor: '#ffffff',
        lineColor: '#c7d2fe',
        baseColor: '#4f46e5',
      }
    : {
        tint: '#18181b',
        tintOpacity: 0.94,
        blur: 12,
        textColor: '#ffffff',
        lineColor: '#818cf8',
        baseColor: '#3f3f46',
      }
)
</script>

<template>
  <section class="col">
    <div class="col-head">
      <span class="col-eyebrow">PARAMETERS</span>
      <h2 class="col-title">生成配置</h2>
    </div>

    <!-- ===================== 提示词 ===================== -->
    <div class="block">
      <div class="block-head">
        <h3 class="block-title">提示词</h3>
        <span class="counter" :data-over="overLimit ? '' : undefined">
          {{ promptLength }} / {{ MAX_PROMPT_CHARS }}
        </span>
      </div>
      <textarea
        v-model="form.prompt"
        class="prompt"
        rows="7"
        :maxlength="MAX_PROMPT_CHARS"
        :disabled="props.submitting"
        placeholder="描述画面主体、风格、构图、光线和用途，例如：一只橘猫坐在窗台上，晨光，浅景深，写实摄影"
      />
    </div>

    <!-- ===================== 模型 ===================== -->
    <div class="block">
      <div class="block-head">
        <h3 class="block-title sub">模型</h3>
        <RouterLink class="link" to="/ai/settings">管理生图模型 →</RouterLink>
      </div>

      <p v-if="props.loadingModels" class="hint">加载模型目录…</p>
      <p v-else-if="props.models.length === 0" class="hint hint-empty">
        还没有可用的生图模型。去
        <RouterLink class="link inline" to="/ai/settings">设置页</RouterLink>
        给某个服务商勾上「生图」能力，再添加一个模型类型为「生图」的模型。
      </p>
      <template v-else>
        <label class="select">
          <select v-model="form.modelKey" :disabled="props.submitting">
            <option v-for="item in props.models" :key="item.key" :value="item.key">
              {{ item.name }} · {{ item.tag }}
            </option>
          </select>
          <span class="select-icon" v-html="ICONS.chevron" />
        </label>
        <p v-if="selected" class="model-meta">
          选择器 <code>{{ selected.key }}</code>
        </p>
      </template>
    </div>

    <!-- ===================== 尺寸 ===================== -->
    <div class="block">
      <h3 class="block-title sub">尺寸</h3>
      <div class="pills">
        <button
          v-for="item in SIZE_OPTIONS"
          :key="item.value"
          type="button"
          class="pill"
          :data-on="form.size === item.value ? '' : undefined"
          :disabled="props.submitting"
          :title="item.hint"
          @click="form.size = item.value"
        >
          <span class="pill-frame" :style="ratioGlyph(item.value)" aria-hidden="true" />
          <span>{{ item.label }}</span>
        </button>
      </div>
      <p class="hint">服务端只放行这五档像素尺寸，传别的会被直接拒绝。</p>
    </div>

    <!-- ===================== 数量 ===================== -->
    <div class="block">
      <div class="block-head">
        <h3 class="block-title sub">数量</h3>
        <div class="stepper">
          <button type="button" class="step" :disabled="props.submitting || form.count <= 1" @click="bump(-1)">−</button>
          <span class="count">{{ form.count }}</span>
          <button
            type="button"
            class="step"
            :disabled="props.submitting || form.count >= MAX_IMAGES_PER_REQUEST"
            @click="bump(1)"
          >+</button>
        </div>
      </div>
      <p class="hint">一次最多 {{ MAX_IMAGES_PER_REQUEST }} 张，上游按张计费。</p>
    </div>

    <div class="footer">
      <SpecularButton
        size="md"
        :radius="999"
        :tint="generateBtnStyle.tint"
        :tint-opacity="generateBtnStyle.tintOpacity"
        :blur="generateBtnStyle.blur"
        :text-color="generateBtnStyle.textColor"
        :line-color="generateBtnStyle.lineColor"
        :base-color="generateBtnStyle.baseColor"
        :intensity="1.1"
        :shine-size="14"
        :shine-fade="42"
        :thickness="1.15"
        :speed="0.4"
        follow-mouse
        :proximity="240"
        :auto-animate="false"
        :disabled="!canSubmit"
        class="generate-specular"
        @click="emit('submit')"
      >
        <span class="generate-inner">
          <span class="i" v-html="ICONS.spark" />
          <span>{{ props.submitting ? '生成中…（约 10–60 秒）' : '开始生成' }}</span>
        </span>
      </SpecularButton>
    </div>
  </section>
</template>

<style scoped>
.col {
  display: flex;
  flex-direction: column;
  flex: 1;
  gap: 16px;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 16px 20px 0;
  background: transparent;
  scrollbar-width: thin;
}

.col-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border);
}

.col-eyebrow {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: var(--ai-accent);
}

.col-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}

.block {
  flex-shrink: 0;
}

.block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}

.block-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text);
}

.block-title.sub {
  font-size: 13px;
}

.counter {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--ai-surface-2, var(--sb-hover));
  border: 1px solid var(--border);
  font-size: 10.5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--text-muted);
}

.counter[data-over] {
  color: #dc2626;
  border-color: rgba(220, 38, 38, 0.35);
}

.dark .counter[data-over] {
  color: #fca5a5;
}

.link {
  font-size: 12px;
  color: var(--ai-accent);
  text-decoration: none;
  border-bottom: 1px dashed color-mix(in srgb, var(--ai-accent) 45%, transparent);
}

.link:hover {
  opacity: 0.8;
}

.link.inline {
  display: inline;
}

.i {
  display: inline-grid;
  place-items: center;
}

.i :deep(svg) {
  display: block;
}

.prompt {
  width: 100%;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 13px;
  background: var(--ai-surface-2, var(--main-bg));
  color: var(--text);
  font: inherit;
  font-size: 13.5px;
  line-height: 1.65;
  resize: vertical;
  outline: none;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.prompt:focus {
  border-color: var(--ai-accent);
  box-shadow: 0 0 0 3px var(--ai-accent-soft);
}

.prompt:disabled {
  opacity: 0.6;
}

.prompt::placeholder {
  color: var(--text-muted);
}

.hint {
  margin: 8px 0 0;
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--text-muted);
}

.hint-empty {
  padding: 12px 14px;
  border: 1px dashed var(--border);
  border-radius: 12px;
  background: var(--ai-surface-2, transparent);
}

.model-meta {
  margin: 8px 0 0;
  font-size: 11px;
  color: var(--text-muted);
}

.model-meta code {
  padding: 2px 6px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--ai-surface-2, var(--sb-active));
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.select {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
}

.select select {
  appearance: none;
  width: 100%;
  padding: 9px 36px 9px 14px;
  border: 1px solid var(--border);
  border-radius: 11px;
  background: var(--ai-surface-2, var(--main-bg));
  color: var(--text);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  outline: none;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.select select:focus {
  border-color: var(--ai-accent);
  box-shadow: 0 0 0 3px var(--ai-accent-soft);
}

.select select:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.select-icon {
  position: absolute;
  right: 12px;
  display: inline-grid;
  place-items: center;
  color: var(--text-muted);
  pointer-events: none;
}

.pills {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 8px;
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--ai-surface-2, transparent);
  color: var(--text-muted);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.pill:hover:not(:disabled) {
  background: var(--sb-hover);
  color: var(--text);
}

.pill:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.pill[data-on] {
  border-color: color-mix(in srgb, var(--ai-accent) 55%, transparent);
  background: var(--ai-accent-soft);
  color: var(--text);
  font-weight: 600;
}

.pill-frame {
  display: inline-block;
  border: 1.5px solid currentColor;
  border-radius: 2px;
  opacity: 0.72;
}

.pill[data-on] .pill-frame {
  border-color: var(--ai-accent);
  opacity: 1;
}

.stepper {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 3px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--ai-surface-2, transparent);
}

.step {
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--text);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.step:hover:not(:disabled) {
  background: var(--sb-hover);
}

.step:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.count {
  min-width: 22px;
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--text);
  text-align: center;
}

.footer {
  position: sticky;
  bottom: 0;
  padding: 14px 0 20px;
  margin-top: auto;
  background: linear-gradient(180deg, transparent 0%, var(--ai-surface, var(--main-bg)) 24%);
}

.generate-specular {
  width: 100%;
}

.generate-inner {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 13.5px;
  font-weight: 600;
}
</style>
