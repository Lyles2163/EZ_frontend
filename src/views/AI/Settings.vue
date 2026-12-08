<script setup lang="ts">
/**
 * AI 设置页。除了原有的外观/会话，主要落「自定义 API 服务商」：
 * 用户自己填 baseUrl + key + 模型，接入后这些模型会直接出现在对话页的模型选择器里
 * （后端 catalog 会把个人模型的 key 拼成 u:{providerId}:{modelId} 追加到目录末尾）。
 *
 * 状态全在 useProviders 里，本页只负责编排：新增表单与卡片是互斥的两块，
 * 同一时刻只允许编辑一个服务商，避免两张表单同时提交打到同一个接口。
 */
import { computed, onMounted, ref } from 'vue'
import ProviderCard from '../../components/AI/ProviderCard.vue'
import ProviderForm from '../../components/AI/ProviderForm.vue'
import type { ProviderModel } from '../../api/provider'
import { useProviders, type ModelDraft, type ProviderDraft } from '../../composables/useProviders'
import { useTheme } from '../../composables/useTheme'

const theme = useTheme()
const store = useProviders()
const { providers, loading, saving, error, notice, testingId, probes } = store

const creating = ref(false)
const editingId = ref<number | null>(null)

const editingProvider = computed(
  () => providers.value.find(p => p.id === editingId.value) ?? null
)

onMounted(() => {
  void store.reload()
})

function startCreate(): void {
  store.dismiss()
  editingId.value = null
  creating.value = true
}

function cancelForm(): void {
  creating.value = false
  editingId.value = null
}

async function submitCreate(draft: ProviderDraft): Promise<void> {
  // 成功才收起表单：失败时错误条在顶部，用户填的内容还在
  if (await store.create(draft)) creating.value = false
}

function startEdit(providerId: number): void {
  store.dismiss()
  creating.value = false
  editingId.value = providerId
}

async function submitEdit(draft: ProviderDraft): Promise<void> {
  const id = editingId.value
  if (id === null) return
  if (await store.update(id, draft)) editingId.value = null
}

async function removeProvider(id: number, name: string): Promise<void> {
  const ok = window.confirm(
    `删除服务商「${name}」？\n\n它下面的模型会一起从对话的模型选择器里下线，已保存的对话记录不受影响。`
  )
  if (ok) await store.remove(id)
}

/** modelId 为 null 表示新增；返回值决定卡片是否收起行内编辑器 */
function saveModel(
  providerId: number,
  modelId: number | null,
  draft: ModelDraft
): Promise<boolean> {
  return modelId === null
    ? store.addModel(providerId, draft)
    : store.editModel(providerId, modelId, draft)
}

function removeModel(providerId: number, model: ProviderModel): Promise<boolean> {
  return store.removeModel(providerId, model)
}
</script>

<template>
  <section class="page">
    <header class="page-head">
      <h2 class="page-title">Settings</h2>
      <p class="page-desc">AI 模块相关设置。</p>
    </header>

    <div class="group">
      <p class="group-title">外观</p>
      <div class="row">
        <div class="row-text">
          <p class="row-name">当前主题</p>
          <p class="row-desc">在顶部导航栏切换亮色 / 暗色模式。</p>
        </div>
        <span class="badge">{{ theme === 'dark' ? '暗色' : '亮色' }}</span>
      </div>
    </div>

    <div class="group">
      <div class="group-head">
        <p class="group-title">自定义 API 服务商</p>
        <div class="group-actions">
          <span v-if="providers.length" class="group-stat">
            {{ providers.length }} 个服务商 · {{ store.modelCount.value }} 个模型
          </span>
          <button type="button" class="ghost" :disabled="loading" @click="store.reload()">
            {{ loading ? '加载中…' : '刷新' }}
          </button>
          <button
              type="button"
              class="ghost"
              :disabled="creating || saving"
              @click="startCreate"
          >
            添加服务商
          </button>
        </div>
      </div>

      <p class="group-desc">
        接入任意 OpenAI 兼容端点后，按它的能力挂上「聊天 / 生图 / RAG」：聊天模型出现在对话页的选择器里，
        生图模型出现在 Images 页的选择器里。调用走你自己的 key，密钥在服务端加密保存、接口只回脱敏值。
      </p>

      <p v-if="error" class="alert error" role="alert">
        <span>{{ error }}</span>
        <button type="button" class="alert-x" aria-label="关闭提示" @click="store.dismiss()">×</button>
      </p>
      <p v-else-if="notice" class="alert ok">
        <span>{{ notice }}</span>
        <button type="button" class="alert-x" aria-label="关闭提示" @click="store.dismiss()">×</button>
      </p>

      <ProviderForm
          v-if="creating"
          mode="create"
          with-models
          :saving="saving"
          @submit="submitCreate"
          @cancel="cancelForm"
      />

      <div class="provider-list">
        <template v-for="provider in providers" :key="provider.id">
          <ProviderForm
              v-if="editingId === provider.id"
              mode="edit"
              :with-models="false"
              :saving="saving"
              :initial="{
                providerName: provider.providerName,
                baseUrl: provider.baseUrl,
                maskedKey: provider.maskedKey,
                serviceTypes: provider.serviceTypes,
              }"
              @submit="submitEdit"
              @cancel="cancelForm"
          />
          <ProviderCard
              v-else
              :provider="provider"
              :probe="probes[provider.id]"
              :testing="testingId === provider.id"
              :saving="saving"
              :on-edit="() => startEdit(provider.id)"
              :on-remove="() => removeProvider(provider.id, provider.providerName)"
              :on-test="() => store.test(provider.id)"
              :on-save-model="(modelId, draft) => saveModel(provider.id, modelId, draft)"
              :on-delete-model="model => removeModel(provider.id, model)"
          />
        </template>
      </div>

      <p v-if="!loading && providers.length === 0 && !creating" class="empty">
        还没有接入任何服务商。添加一个后即可在对话里使用自己的模型；不添加也能用内置模型。
      </p>
    </div>

    <div class="group">
      <p class="group-title">会话</p>
      <div class="row">
        <div class="row-text">
          <p class="row-name">模型偏好</p>
          <p class="row-desc">默认回答风格与推理深度，开发中。</p>
        </div>
      </div>
      <div class="row">
        <div class="row-text">
          <p class="row-name">历史记录</p>
          <p class="row-desc">登录后可保存会话记录，开发中。</p>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.page {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 24px 32px 40px;
}
.page-head {
  max-width: 900px;
  margin: 0 auto 24px;
}
.page-title {
  margin: 0 0 6px;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--text);
}
.page-desc {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
}

.group {
  max-width: 900px;
  margin: 0 auto 22px;
}
.group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}
.group-title {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}
.group-head .group-title {
  margin: 0;
}
.group-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}
.group-stat {
  margin-right: 4px;
  font-size: 12px;
  color: var(--text-muted);
}
.group-desc {
  margin: 0 0 10px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted);
}

.row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 14px 16px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--sb-bg);
}
.row + .row { margin-top: 8px; }
.row-text { flex: 1; min-width: 0; }
.row-name {
  margin: 0 0 3px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}
.row-desc {
  margin: 0;
  font-size: 12px;
  color: var(--text-muted);
}

.badge {
  flex-shrink: 0;
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--sb-active);
  color: var(--text);
  font-size: 12px;
}

.alert {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 0 10px;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text);
}
.alert.error { background: color-mix(in srgb, #e5484d 12%, transparent); }
.alert.ok { background: color-mix(in srgb, #30a46c 12%, transparent); }
.alert span { flex: 1; min-width: 0; }
.alert-x {
  flex: none;
  width: 22px;
  height: 22px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}
.alert-x:hover { background: var(--sb-hover); }

.provider-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.empty {
  margin: 0;
  padding: 16px;
  border: 1px dashed var(--border);
  border-radius: 12px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted);
  text-align: center;
}

.ghost {
  padding: 5px 12px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: background 0.15s ease;
}
.ghost:hover:not(:disabled) { background: var(--sb-hover); }
.ghost:disabled { opacity: 0.45; cursor: not-allowed; }

@media (max-width: 767px) {
  .page { padding: 18px 14px 32px; }
}
</style>
