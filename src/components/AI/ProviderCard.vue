<script setup lang="ts">
/**
 * 单个服务商卡片：连接信息 + 模型清单 + 行内增改。
 *
 * 卡片自己不持有列表数据，改动一律回调父组件的回调函数并等返回值：
 * 只有 true 才收起行内编辑器 —— 保存失败时用户仍停在刚填的内容上，
 * 而不是被清空后从顶部错误条里猜自己刚才改的是哪一行。
 */
import { computed, ref } from 'vue'
import {
  MODEL_TYPE_LABELS,
  SERVICE_TYPE_LABELS,
  modelTypesFor,
  type Provider,
  type ProviderModel,
  type ProviderProbe,
  type ServiceType,
} from '../../api/provider'
import type { ModelDraft } from '../../composables/useProviders'

const props = defineProps<{
  provider: Provider
  probe?: ProviderProbe
  testing: boolean
  saving: boolean
  onEdit: () => void
  onRemove: () => void
  onTest: () => void
  /** modelId 为 null 表示新增 */
  onSaveModel: (modelId: number | null, draft: ModelDraft) => Promise<boolean>
  onDeleteModel: (model: ProviderModel) => Promise<boolean>
}>()

/** 'new' = 底部新增行，number = 正在改哪一行，null = 都不在编辑 */
const editing = ref<'new' | number | null>(null)
const modelKey = ref('')
const displayName = ref('')
const thinking = ref(false)
const modelType = ref<ModelDraft['modelType']>('CHAT')

const PROTOCOL_LABEL: Record<string, string> = {
  OPENAI_COMPAT: 'OpenAI 兼容',
}

const protocolLabel = (protocol: string): string => PROTOCOL_LABEL[protocol] ?? protocol

/** 卡片上的能力标签；空数组是历史数据（能力拆分前接入的），按聊天算 */
const capabilities = computed<ServiceType[]>(() =>
  props.provider.serviceTypes.length > 0 ? props.provider.serviceTypes : ['CHAT']
)

/** 行内编辑器里可选的模型类型：与后端同一条约束，只能选已声明能力下的类型 */
const allowedTypes = computed(() => modelTypesFor(capabilities.value))

function startAdd(): void {
  editing.value = 'new'
  modelKey.value = ''
  displayName.value = ''
  modelType.value = allowedTypes.value[0] ?? 'CHAT'
  thinking.value = false
}

function startEdit(model: ProviderModel): void {
  editing.value = model.id
  modelKey.value = model.modelKey
  displayName.value = model.displayName
  modelType.value = model.modelType
  thinking.value = model.supportsThinking
}

function cancel(): void {
  editing.value = null
}

async function save(): Promise<void> {
  const target = editing.value
  if (target === null) return
  const draft: ModelDraft = {
    modelKey: modelKey.value,
    displayName: displayName.value,
    modelType: modelType.value,
    supportsThinking: modelType.value === 'CHAT' ? thinking.value : false,
  }
  const ok = await props.onSaveModel(target === 'new' ? null : target, draft)
  if (ok) editing.value = null
}

async function drop(model: ProviderModel): Promise<void> {
  // 软删后模型会立即从对话页的模型选择器里消失，问一句再删
  const ok = window.confirm(
    `删除模型「${model.displayName}」？\n\n删除后它不再出现在对话的模型选择器里，已发出的对话不受影响。`
  )
  if (ok) await props.onDeleteModel(model)
}
</script>

<template>
  <article class="card">
    <header class="card-head">
      <div class="titles">
        <span class="name">{{ props.provider.providerName }}</span>
        <span class="tag">{{ protocolLabel(props.provider.protocol) }}</span>
        <span
          v-for="type in capabilities"
          :key="type"
          class="tag cap"
          :data-type="type"
        >{{ SERVICE_TYPE_LABELS[type] }}</span>
        <span v-if="!props.provider.configured" class="tag warn">密钥缺失</span>
      </div>
      <div class="card-actions">
        <button type="button" class="ghost" :disabled="props.testing || props.saving" @click="props.onTest">
          {{ props.testing ? '测试中…' : '测试连接' }}
        </button>
        <button type="button" class="ghost" :disabled="props.saving" @click="props.onEdit">编辑</button>
        <button type="button" class="ghost danger" :disabled="props.saving" @click="props.onRemove">
          删除
        </button>
      </div>
    </header>

    <dl class="meta">
      <div class="meta-item">
        <dt>Base URL</dt>
        <dd class="mono">{{ props.provider.baseUrl }}</dd>
      </div>
      <div class="meta-item">
        <dt>API Key</dt>
        <dd class="mono">{{ props.provider.configured ? props.provider.maskedKey : '未配置' }}</dd>
      </div>
    </dl>

    <p v-if="props.probe" class="probe" :data-ok="props.probe.ok ? '' : undefined">
      <span class="probe-title">{{ props.probe.ok ? '连接成功' : '连接失败' }}</span>
      <span class="probe-meta">{{ props.probe.latencyMs }}ms</span>
      <span v-if="props.probe.message && !props.probe.ok" class="probe-detail">
        {{ props.probe.message }}
      </span>
    </p>

    <div class="models">
      <div class="models-head">
        <p class="models-title">
          模型
          <span class="count">{{ props.provider.models.length }}</span>
        </p>
        <button
          type="button"
          class="ghost"
          :disabled="props.saving || editing !== null"
          @click="startAdd"
        >
          + 添加模型
        </button>
      </div>

      <p v-if="props.provider.models.length === 0 && editing !== 'new'" class="models-empty">
        还没有模型。「测试连接」与对话里的模型选择器都要先有至少一个模型。
      </p>

      <ul v-else class="model-list">
        <template v-for="model in props.provider.models" :key="model.id">
          <li v-if="editing === model.id" class="model-row editing">
            <input
              v-model="modelKey"
              class="input mono"
              type="text"
              maxlength="128"
              placeholder="模型标识，例如 deepseek-chat"
              :disabled="props.saving"
            />
            <input
              v-model="displayName"
              class="input"
              type="text"
              maxlength="120"
              placeholder="显示名"
              :disabled="props.saving"
            />
            <select
              v-model="modelType"
              class="input select-inline"
              :disabled="props.saving || allowedTypes.length <= 1"
              @change="modelType !== 'CHAT' && (thinking = false)"
            >
              <option v-for="type in allowedTypes" :key="type" :value="type">
                {{ MODEL_TYPE_LABELS[type] }}
              </option>
            </select>
            <label v-if="modelType === 'CHAT'" class="check">
              <input v-model="thinking" type="checkbox" :disabled="props.saving" />
              <span>支持思考</span>
            </label>
            <div class="row-actions">
              <button type="button" class="ghost" :disabled="props.saving" @click="cancel">取消</button>
              <button type="button" class="primary" :disabled="props.saving" @click="save">保存</button>
            </div>
          </li>
          <li v-else class="model-row">
            <span class="model-name">{{ model.displayName }}</span>
            <span class="model-key mono">{{ model.modelKey }}</span>
            <span class="tag type">{{ MODEL_TYPE_LABELS[model.modelType] }}</span>
            <span v-if="model.supportsThinking" class="tag tag-think">思考</span>
            <div class="row-actions">
              <button
                type="button"
                class="ghost"
                :disabled="props.saving || editing !== null"
                @click="startEdit(model)"
              >
                编辑
              </button>
              <button
                type="button"
                class="ghost danger"
                :disabled="props.saving || editing !== null"
                @click="drop(model)"
              >
                删除
              </button>
            </div>
          </li>
        </template>

        <li v-if="editing === 'new'" class="model-row editing">
          <input
            v-model="modelKey"
            class="input mono"
            type="text"
            maxlength="128"
            placeholder="模型标识，例如 dall-e-3"
            :disabled="props.saving"
          />
          <input
            v-model="displayName"
            class="input"
            type="text"
            maxlength="120"
            placeholder="显示名"
            :disabled="props.saving"
          />
          <select
            v-model="modelType"
            class="input select-inline"
            :disabled="props.saving || allowedTypes.length <= 1"
            @change="modelType !== 'CHAT' && (thinking = false)"
          >
            <option v-for="type in allowedTypes" :key="type" :value="type">
              {{ MODEL_TYPE_LABELS[type] }}
            </option>
          </select>
          <label v-if="modelType === 'CHAT'" class="check">
            <input v-model="thinking" type="checkbox" :disabled="props.saving" />
            <span>支持思考</span>
          </label>
          <div class="row-actions">
            <button type="button" class="ghost" :disabled="props.saving" @click="cancel">取消</button>
            <button type="button" class="primary" :disabled="props.saving" @click="save">添加</button>
          </div>
        </li>
      </ul>
    </div>
  </article>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: 13px;
  padding: 16px 18px;
  border: 1px solid var(--border);
  border-radius: 15px;
  background: var(--ai-surface-2, var(--main-bg));
  transition: border-color 0.16s ease;
}

.card:hover {
  border-color: var(--border-strong, var(--border));
}

.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.titles {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex-wrap: wrap;
}

.name {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tag {
  flex: none;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--main-bg);
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 500;
}

.tag.warn {
  color: #b45309;
  border-color: rgba(245, 158, 11, 0.35);
  background: rgba(245, 158, 11, 0.14);
}

.dark .tag.warn {
  color: #fbbf24;
}

.tag.tag-think {
  border-color: color-mix(in srgb, var(--ai-accent) 36%, transparent);
  background: var(--ai-accent-soft);
  color: var(--ai-accent);
}

/* 能力标签：聊天/生图/RAG 用三种颜色区分，扫一眼就知道这个服务商能干嘛 */
.tag.cap[data-type='CHAT'] {
  color: #2563eb;
  border-color: rgba(59, 130, 246, 0.28);
  background: rgba(59, 130, 246, 0.14);
}

.tag.cap[data-type='IMAGE'] {
  color: #7c3aed;
  border-color: rgba(139, 92, 246, 0.28);
  background: rgba(139, 92, 246, 0.16);
}

.tag.cap[data-type='RAG'] {
  color: #0f766e;
  border-color: rgba(13, 148, 136, 0.28);
  background: rgba(13, 148, 136, 0.16);
}

.dark .tag.cap[data-type='CHAT'] { color: #93c5fd; }
.dark .tag.cap[data-type='IMAGE'] { color: #c4b5fd; }
.dark .tag.cap[data-type='RAG'] { color: #5eead4; }

.tag.type {
  color: var(--text-muted);
  background: var(--sb-hover);
}

.card-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.meta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 8px 20px;
  margin: 0;
  padding: 10px 12px;
  border-radius: 11px;
  border: 1px solid var(--border);
  background: var(--main-bg);
}

.meta-item {
  display: flex;
  gap: 8px;
  min-width: 0;
  font-size: 12px;
}

.meta dt {
  flex: none;
  color: var(--text-muted);
}

.meta dd {
  margin: 0;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text);
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}

.probe {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  margin: 0;
  padding: 9px 12px;
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 11px;
  font-size: 12px;
  color: var(--text);
  background: var(--p-error-bg);
}

.probe[data-ok] {
  border-color: rgba(16, 185, 129, 0.3);
  background: rgba(16, 185, 129, 0.12);
}

.probe-title { font-weight: 600; }
.probe-meta { color: var(--text-muted); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.probe-detail {
  flex-basis: 100%;
  line-height: 1.5;
  word-break: break-word;
  color: var(--text-muted);
}

.models {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
}

.models-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.models-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}

.count {
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--main-bg);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.models-empty {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted);
}

.model-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.model-row {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr) auto auto auto;
  align-items: center;
  gap: 8px;
  padding: 8px 11px;
  border: 1px solid var(--border);
  border-radius: 11px;
  background: var(--main-bg);
  font-size: 13px;
}

.model-row.editing {
  border-color: var(--ai-accent);
  background: var(--ai-accent-soft);
}

.model-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
  color: var(--text);
}

.model-key {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-muted);
}

.row-actions {
  display: flex;
  gap: 6px;
  justify-content: flex-end;
}

.input {
  width: 100%;
  padding: 7px 10px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--ai-surface, var(--main-bg));
  color: var(--text);
  font: inherit;
  font-size: 12px;
  outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.input:focus {
  border-color: var(--ai-accent);
  box-shadow: 0 0 0 3px var(--ai-accent-soft);
}

.input:disabled { opacity: 0.6; }
.input::placeholder { color: var(--text-muted); }
.select-inline { padding: 7px 6px; font-size: 12px; }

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

.ghost {
  padding: 5px 11px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--main-bg);
  color: var(--text);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.ghost:hover:not(:disabled) {
  background: var(--sb-hover);
  border-color: var(--border-strong, var(--border));
}

.ghost:disabled { opacity: 0.45; cursor: not-allowed; }

.ghost.danger:hover:not(:disabled) {
  border-color: rgba(239, 68, 68, 0.35);
  background: rgba(239, 68, 68, 0.12);
  color: #ef4444;
}

.primary {
  padding: 5px 14px;
  border: 0;
  border-radius: 999px;
  background: var(--ai-accent, var(--text));
  color: #ffffff;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.15s ease;
}

.primary:hover:not(:disabled) { opacity: 0.88; }
.primary:disabled { opacity: 0.45; cursor: not-allowed; }

@media (max-width: 720px) {
  .model-row,
  .model-row.editing {
    grid-template-columns: 1fr;
  }

  .row-actions {
    justify-content: flex-start;
  }
}
</style>
