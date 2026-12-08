<script setup lang="ts">
/**
 * 生图表单：提示词 + 模型 + 尺寸 + 数量。
 *
 * 与第一版相比砍掉了三块，因为后端第一版没有对应能力：
 * 参考图（无图生图 / edits）、质量档（协议里没有这个参数）、16 倍数对齐（上游按像素取值）。
 * 尺寸也从比例改成了像素值：服务端只放行 256²/512²/1024²/1024×1792/1792×1024 五档。
 */
import { computed } from 'vue'
import {
  MAX_IMAGES_PER_REQUEST,
  MAX_PROMPT_CHARS,
  SIZE_OPTIONS,
  type ImageModelOption,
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

const ICONS: Record<string, string> = {
  spark: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/></svg>',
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
</script>

<template>
  <section class="col">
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
          rows="8"
          :maxlength="MAX_PROMPT_CHARS"
          :disabled="props.submitting"
          placeholder="描述画面主体、风格、构图、光线和用途，例如：一只橘猫坐在窗台上，晨光，浅景深，写实摄影"
      />
    </div>

    <!-- ===================== 模型 ===================== -->
    <div class="block">
      <div class="block-head">
        <h3 class="block-title sub">模型</h3>
        <RouterLink class="link" to="/ai/settings">管理生图模型</RouterLink>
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
            class="pill"
            :data-on="form.size === item.value ? '' : undefined"
            :disabled="props.submitting"
            :title="item.hint"
            @click="form.size = item.value"
        >
          {{ item.label }}
        </button>
      </div>
      <p class="hint">服务端只放行这五档像素尺寸，传别的会被直接拒绝。</p>
    </div>

    <!-- ===================== 数量 ===================== -->
    <div class="block">
      <div class="block-head">
        <h3 class="block-title sub">数量</h3>
        <div class="stepper">
          <button class="step" :disabled="props.submitting || form.count <= 1" @click="bump(-1)">−</button>
          <span class="count">{{ form.count }}</span>
          <button
              class="step"
              :disabled="props.submitting || form.count >= MAX_IMAGES_PER_REQUEST"
              @click="bump(1)"
          >+</button>
        </div>
      </div>
      <p class="hint">一次最多 {{ MAX_IMAGES_PER_REQUEST }} 张，上游按张计费。</p>
    </div>

    <div class="footer">
      <button class="generate" :disabled="!canSubmit" @click="emit('submit')">
        <span class="i" v-html="ICONS.spark" />
        {{ props.submitting ? '生成中…（约 10–60 秒）' : '开始生成' }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.col {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 18px 0;
  border-right: 1px solid var(--border);
  background: var(--main-bg);
}

.block { flex-shrink: 0; }
.block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}
.block-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}
.block-title.sub { font-size: 13px; }

.counter {
  font-size: 11px;
  color: var(--text-muted);
}
.counter[data-over] { color: #dc2626; }
.dark .counter[data-over] { color: #fca5a5; }

.link {
  font-size: 12px;
  color: var(--text-muted);
  text-decoration: none;
  border-bottom: 1px dashed var(--border);
}
.link:hover { color: var(--text); }
.link.inline { display: inline; }

.i { display: inline-grid; place-items: center; }
.i :deep(svg) { display: block; }

.prompt {
  width: 100%;
  padding: 12px 14px;
  border: 1px solid var(--glass-border-strong, var(--border));
  border-radius: 12px;
  background: var(--main-bg);
  color: var(--text);
  font: inherit;
  font-size: 14px;
  line-height: 1.6;
  resize: vertical;
  outline: none;
  transition: border-color 0.15s ease;
}
.prompt:focus { border-color: var(--text); }
.prompt:disabled { opacity: 0.6; }
.prompt::placeholder { color: var(--text-muted); }

.hint {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted);
}
.hint-empty {
  padding: 12px 14px;
  border: 1px dashed var(--border);
  border-radius: 12px;
}
.model-meta {
  margin: 8px 0 0;
  font-size: 11px;
  color: var(--text-muted);
}
.model-meta code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--sb-active);
}

.select {
  position: relative;
  display: inline-flex;
  align-items: center;
}
.select select {
  appearance: none;
  max-width: 100%;
  padding: 8px 34px 8px 16px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--main-bg);
  color: var(--text);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  outline: none;
}
.select select:focus { border-color: var(--text); }
.select select:disabled { opacity: 0.6; cursor: not-allowed; }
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
  gap: 8px;
}
.pill {
  min-width: 64px;
  padding: 8px 14px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.pill:hover:not(:disabled) { background: var(--sb-hover); }
.pill:disabled { opacity: 0.5; cursor: not-allowed; }
.pill[data-on] {
  border-color: var(--text);
  background: var(--main-bg);
  font-weight: 600;
}

.stepper {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}
.step {
  width: 26px;
  height: 26px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: transparent;
  color: var(--text);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
}
.step:hover:not(:disabled) { background: var(--sb-hover); }
.step:disabled { opacity: 0.4; cursor: not-allowed; }
.count {
  min-width: 16px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
  text-align: center;
}

.footer {
  position: sticky;
  bottom: 0;
  padding: 14px 0 18px;
  margin-top: auto;
  background: var(--main-bg);
}
.generate {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  padding: 11px 16px;
  border: 0;
  border-radius: 999px;
  background: var(--text);
  color: var(--main-bg);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.15s ease;
}
.generate:hover:not(:disabled) { opacity: 0.86; }
.generate:disabled { opacity: 0.4; cursor: not-allowed; }
.generate .i :deep(svg) { stroke: currentColor; }
</style>
