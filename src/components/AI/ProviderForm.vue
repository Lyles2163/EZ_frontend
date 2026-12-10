<script setup lang="ts">
/**
 * 服务商的新增 / 编辑表单。两种模式共用一个组件，差别只有三处：
 * 新增态要提交模型（后端 create 要求至少一个），编辑态不收模型（update 接口没有这个字段），
 * 以及编辑态的 API Key 可以留空表示沿用旧密文。
 *
 * 本版新增「服务能力」多选：后端拿它决定这个服务商的模型能进聊天目录还是生图目录。
 * 模型类型与能力联动——取消勾选某项能力时，挂在这项能力下的模型类型会被就地改成
 * 第一个仍可用的类型，否则用户会攒出一份提交必被后端拒的草稿。
 *
 * 校验不在这里做：规则和错误文案都在 useProviders 里，页面顶部的错误条是唯一出口，
 * 组件内再散一份就会出现「表单说没问题、提交后被后端拒」的双重口径。
 */
import { computed, reactive } from 'vue'
import {
  MODEL_TYPE_LABELS,
  SERVICE_TYPES,
  SERVICE_TYPE_LABELS,
  modelTypesFor,
  type ServiceType,
} from '../../api/provider'
import { emptyModelDraft, type ProviderDraft } from '../../composables/useProviders'

const props = defineProps<{
  mode: 'create' | 'edit'
  withModels: boolean
  saving: boolean
  /** 编辑态的既有值；新增态不传 */
  initial?: {
    providerName: string
    baseUrl: string
    maskedKey?: string
    serviceTypes?: ServiceType[]
  }
}>()

const emit = defineEmits<{
  (e: 'submit', draft: ProviderDraft): void
  (e: 'cancel'): void
}>()

const CAPABILITY_HINTS: Record<ServiceType, string> = {
  CHAT: '对话与多轮聊天，会出现在对话页的模型选择器里',
  IMAGE: '文生图，会出现在 Images 页的模型选择器里',
  RAG: '知识库检索，需要文本嵌入与重排模型',
}

const draft = reactive<ProviderDraft>({
  providerName: props.initial?.providerName ?? '',
  baseUrl: props.initial?.baseUrl ?? '',
  apiKey: '',
  serviceTypes: [...(props.initial?.serviceTypes ?? ['CHAT'])],
  models: props.withModels ? [emptyModelDraft('CHAT')] : [],
})

const allowedTypes = computed(() => modelTypesFor(draft.serviceTypes))

function toggleService(type: ServiceType): void {
  const at = draft.serviceTypes.indexOf(type)
  if (at === -1) draft.serviceTypes.push(type)
  else draft.serviceTypes.splice(at, 1)

  // 能力收窄后，孤立模型类型的草稿行就地纠正，避免提交时才发现
  const allowed = modelTypesFor(draft.serviceTypes)
  for (const model of draft.models) {
    if (!allowed.includes(model.modelType) && allowed.length > 0) {
      model.modelType = allowed[0]
      if (model.modelType !== 'CHAT') model.supportsThinking = false
    }
  }
}

function addModelRow(): void {
  draft.models.push(emptyModelDraft(allowedTypes.value[0] ?? 'CHAT'))
}

function removeModelRow(index: number): void {
  draft.models.splice(index, 1)
}

function onModelTypeChange(model: ProviderDraft['models'][number]): void {
  // 「支持思考」只对聊天模型有意义，换成别的类型就别留一个骗人的勾
  if (model.modelType !== 'CHAT') model.supportsThinking = false
}

function submit(): void {
  // 传副本：父组件如果异步保存失败，用户还在原地改，不能让它拿着同一个引用
  emit('submit', {
    providerName: draft.providerName,
    baseUrl: draft.baseUrl,
    apiKey: draft.apiKey,
    serviceTypes: [...draft.serviceTypes],
    models: draft.models.map(m => ({ ...m })),
  })
}
</script>

<template>
  <form class="form" @submit.prevent="submit">
    <div class="form-head">
      <p class="form-title">{{ props.mode === 'create' ? '接入新的 API 服务商' : '编辑服务商' }}</p>
      <p class="form-note">
        只支持 OpenAI 兼容协议（聊天走 <code>/chat/completions</code>，生图走 <code>/images/generations</code>）。
        Base URL 填到域名即可，服务端会自动补 <code>/v1</code>；默认要求 https，本机自建网关需服务端开启
        <code>chat.provider.allow-http</code>。
      </p>
    </div>

    <div class="grid">
      <label class="field">
        <span class="label">服务商名称</span>
        <input
          v-model="draft.providerName"
          class="input"
          type="text"
          maxlength="80"
          placeholder="例如 DeepSeek / 自建网关"
          :disabled="saving"
        />
      </label>

      <label class="field">
        <span class="label">Base URL</span>
        <input
          v-model="draft.baseUrl"
          class="input mono"
          type="url"
          maxlength="500"
          placeholder="https://api.deepseek.com"
          autocomplete="off"
          :disabled="saving"
        />
      </label>
    </div>

    <!-- ===================== 服务能力 ===================== -->
    <div class="field">
      <span class="label">
        服务能力
        <span class="label-hint">决定它的模型会出现在哪个选择器里，至少勾一项</span>
      </span>
      <div class="caps">
        <button
          v-for="type in SERVICE_TYPES"
          :key="type"
          type="button"
          class="cap"
          :data-on="draft.serviceTypes.includes(type) ? '' : undefined"
          :disabled="saving"
          @click="toggleService(type)"
        >
          <span class="cap-name">{{ SERVICE_TYPE_LABELS[type] }}</span>
          <span class="cap-hint">{{ CAPABILITY_HINTS[type] }}</span>
        </button>
      </div>
      <p v-if="draft.serviceTypes.length === 0" class="warn">
        一项都没勾，提交会被拒；聊天、生图各勾一项即可。
      </p>
    </div>

    <label class="field">
      <span class="label">
        API Key
        <span v-if="props.mode === 'edit'" class="label-hint">留空则沿用已保存的密钥</span>
      </span>
      <input
        v-model="draft.apiKey"
        class="input mono"
        type="password"
        maxlength="4096"
        :placeholder="props.initial?.maskedKey ? `当前：${props.initial.maskedKey}` : 'sk-...'"
        autocomplete="new-password"
        :disabled="saving"
      />
    </label>

    <div v-if="props.withModels" class="models">
      <div class="models-head">
        <span class="label">
          模型
          <span class="label-hint">类型受上面的能力限制</span>
        </span>
        <button
          type="button"
          class="ghost"
          :disabled="saving || allowedTypes.length === 0"
          @click="addModelRow"
        >
          + 再添一个
        </button>
      </div>

      <div v-for="(model, index) in draft.models" :key="index" class="model-row">
        <input
          v-model="model.modelKey"
          class="input mono"
          type="text"
          maxlength="128"
          placeholder="模型标识，例如 deepseek-chat / dall-e-3"
          :disabled="saving"
        />
        <input
          v-model="model.displayName"
          class="input"
          type="text"
          maxlength="120"
          placeholder="显示名，例如 DeepSeek Chat"
          :disabled="saving"
        />
        <select
          v-model="model.modelType"
          class="input select-inline"
          :disabled="saving || allowedTypes.length <= 1"
          @change="onModelTypeChange(model)"
        >
          <option v-for="type in allowedTypes" :key="type" :value="type">
            {{ MODEL_TYPE_LABELS[type] }}
          </option>
        </select>
        <label v-if="model.modelType === 'CHAT'" class="check">
          <input v-model="model.supportsThinking" type="checkbox" :disabled="saving" />
          <span>支持思考</span>
        </label>
        <button
          type="button"
          class="icon-x"
          aria-label="移除这个模型"
          :disabled="saving || draft.models.length <= 1"
          @click="removeModelRow(index)"
        >
          ×
        </button>
      </div>
    </div>

    <div class="actions">
      <button type="button" class="ghost" :disabled="saving" @click="emit('cancel')">取消</button>
      <button type="submit" class="primary" :disabled="saving">
        {{ saving ? '保存中…' : props.mode === 'create' ? '保存并接入' : '保存修改' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: 15px;
  padding: 18px 20px;
  border: 1px solid color-mix(in srgb, var(--ai-accent) 36%, var(--border));
  border-radius: 15px;
  background: var(--ai-surface-2, var(--main-bg));
}

.form-title {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}

.form-note {
  margin: 0;
  font-size: 12px;
  line-height: 1.65;
  color: var(--text-muted);
}

.form-note code {
  padding: 1px 5px;
  border-radius: 5px;
  border: 1px solid var(--border);
  background: var(--main-bg);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.label {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}

.label-hint {
  font-weight: 400;
}

.input {
  width: 100%;
  padding: 9px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--main-bg);
  color: var(--text);
  font: inherit;
  font-size: 13px;
  outline: none;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.input:focus {
  border-color: var(--ai-accent);
  box-shadow: 0 0 0 3px var(--ai-accent-soft);
}

.input:disabled { opacity: 0.6; }
.input::placeholder { color: var(--text-muted); }

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}

.select-inline {
  padding: 9px 8px;
  font-size: 12px;
}

.caps {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.cap {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1 1 180px;
  padding: 10px 13px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--main-bg);
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.cap:hover:not(:disabled) {
  background: var(--sb-hover);
  border-color: var(--border-strong, var(--border));
}

.cap:disabled { opacity: 0.6; cursor: not-allowed; }

.cap[data-on] {
  border-color: color-mix(in srgb, var(--ai-accent) 55%, transparent);
  background: var(--ai-accent-soft);
}

.cap-name {
  font-size: 13px;
  font-weight: 600;
}

.cap[data-on] .cap-name::before {
  content: '✓ ';
  color: var(--ai-accent);
}

.cap-hint {
  font-size: 11px;
  line-height: 1.45;
  color: var(--text-muted);
}

.warn {
  margin: 0;
  font-size: 12px;
  color: #b45309;
}

.dark .warn { color: #fbbf24; }

.models {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.models-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.model-row {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 0.6fr) auto auto;
  align-items: center;
  gap: 8px;
}

.check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-muted);
  white-space: nowrap;
  cursor: pointer;
}

.check input { accent-color: var(--ai-accent, var(--text)); }

.icon-x {
  width: 30px;
  height: 30px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--main-bg);
  color: var(--text);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.icon-x:hover:not(:disabled) { background: var(--sb-hover); }
.icon-x:disabled { opacity: 0.35; cursor: not-allowed; }

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 4px;
}

.ghost {
  padding: 6px 14px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--main-bg);
  color: var(--text);
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.ghost:hover:not(:disabled) {
  background: var(--sb-hover);
  border-color: var(--border-strong, var(--border));
}

.ghost:disabled { opacity: 0.45; cursor: not-allowed; }

.primary {
  padding: 7px 18px;
  border: 0;
  border-radius: 999px;
  background: var(--ai-accent, var(--text));
  color: #ffffff;
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.15s ease;
}

.primary:hover:not(:disabled) { opacity: 0.88; }
.primary:disabled { opacity: 0.45; cursor: not-allowed; }

@media (max-width: 720px) {
  .model-row {
    grid-template-columns: 1fr;
  }

  .icon-x {
    justify-self: end;
  }
}
</style>
