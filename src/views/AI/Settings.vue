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
import SpecularButton from '../../components/button/SpecularButton.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import BorderGlow from '../../components/vuebits/BorderGlow.vue'
import ProviderCard from '../../components/AI/ProviderCard.vue'
import ProviderForm from '../../components/AI/ProviderForm.vue'
import type { ProviderModel } from '../../api/provider'
import { usePetSize } from '../../composables/usePetSize'
import { useProviders, type ModelDraft, type ProviderDraft } from '../../composables/useProviders'
import { useMinimalMode } from '../../composables/useMinimalMode'
import { useTheme } from '../../composables/useTheme'

const theme = useTheme()
const { isMinimalActive } = useMinimalMode()
const { petSize, petHidden, options: petSizeOptions, setPetSize, togglePetHidden } = usePetSize()
const store = useProviders()
const { providers, loading, saving, error, notice, testingId, probes } = store

const creating = ref(false)
const editingId = ref<number | null>(null)

const editingProvider = computed(
  () => providers.value.find(p => p.id === editingId.value) ?? null
)

const panelGlow = computed(() =>
  theme.value === 'dark'
    ? { bg: '#0c101d', glowColor: '235 84 70', colors: ['#818cf8', '#38bdf8', '#c084fc'] }
    : { bg: '#ffffff', glowColor: '238 74 56', colors: ['#4f46e5', '#0284c7', '#7c3aed'] }
)

const titleShine = computed(() =>
  theme.value === 'dark'
    ? { color: '#e2e8f0', shineColor: '#818cf8' }
    : { color: '#0f172a', shineColor: '#4f46e5' }
)

const addBtnStyle = computed(() =>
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
    <div class="container">
      <!-- ============ 顶部 Hero ============ -->
      <BorderGlow
        :background-color="panelGlow.bg"
        :glow-color="panelGlow.glowColor"
        :colors="panelGlow.colors"
        :border-radius="22"
        :glow-radius="34"
        :glow-intensity="theme === 'dark' ? 0.82 : 0.56"
        :fill-opacity="theme === 'dark' ? 0.28 : 0.16"
        class-name="section-shell"
      >
        <header class="page-head">
          <div class="head-copy">
            <span class="eyebrow">SYSTEM &amp; PROVIDERS</span>
            <h2 class="page-title">
              <span v-if="isMinimalActive">模型与设置</span>
              <ShinyText
                v-else
                text="Settings"
                :color="titleShine.color"
                :shine-color="titleShine.shineColor"
                :speed="3.4"
                :spread="112"
              />
            </h2>
            <p class="page-desc">AI 模块外观、自定义 API 服务商与会话偏好设置。</p>
          </div>

          <div class="head-pills">
            <span class="summary-pill">
              <span class="pill-dot" aria-hidden="true" />
              {{ providers.length }} 个服务商
            </span>
            <span class="summary-pill">{{ store.modelCount.value }} 个自定义模型</span>
            <span class="summary-pill">{{ theme === 'dark' ? '暗色主题' : '亮色主题' }}</span>
          </div>
        </header>
      </BorderGlow>

      <!-- ============ 外观 ============ -->
      <BorderGlow
        :background-color="panelGlow.bg"
        :glow-color="panelGlow.glowColor"
        :colors="panelGlow.colors"
        :border-radius="20"
        :glow-radius="28"
        :glow-intensity="theme === 'dark' ? 0.72 : 0.48"
        :fill-opacity="theme === 'dark' ? 0.22 : 0.14"
        class-name="section-shell"
      >
        <div class="group">
          <span class="section-eyebrow">APPEARANCE</span>
          <p class="group-title">外观</p>
          <div class="row">
            <div class="row-text">
              <p class="row-name">当前主题</p>
              <p class="row-desc">在顶部导航栏切换亮色 / 暗色模式。</p>
            </div>
            <span class="badge">{{ theme === 'dark' ? '暗色' : '亮色' }}</span>
          </div>

          <div class="row">
            <div class="row-text">
              <p class="row-name">桌宠大小</p>
              <p class="row-desc">实时调节桌面萌宠的显示尺寸（小 / 中 / 大），也可直接右键桌宠切换。</p>
            </div>
            <div class="pet-size-seg" role="radiogroup" aria-label="桌宠大小">
              <button
                v-for="opt in petSizeOptions"
                :key="opt.key"
                type="button"
                role="radio"
                class="pet-size-btn"
                :class="{ 'is-active': petSize === opt.key }"
                :aria-checked="petSize === opt.key"
                @click="setPetSize(opt.key)"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>

          <div class="row">
            <div class="row-text">
              <p class="row-name">隐藏桌宠</p>
              <p class="row-desc">隐藏后桌宠会收入星海精灵球，精灵球可自由拖动，双击或右键点击「显示桌宠」即可释放。</p>
            </div>
            <button
              type="button"
              class="ghost"
              :aria-pressed="petHidden"
              @click="togglePetHidden"
            >
              {{ petHidden ? '显示桌宠' : '隐藏桌宠' }}
            </button>
          </div>
        </div>
      </BorderGlow>

      <!-- ============ 自定义 API 服务商 ============ -->
      <BorderGlow
        :background-color="panelGlow.bg"
        :glow-color="panelGlow.glowColor"
        :colors="panelGlow.colors"
        :border-radius="20"
        :glow-radius="32"
        :glow-intensity="theme === 'dark' ? 0.78 : 0.52"
        :fill-opacity="theme === 'dark' ? 0.24 : 0.15"
        class-name="section-shell"
      >
        <div class="group">
          <div class="group-head">
            <div>
              <span class="section-eyebrow">OPENAI-COMPATIBLE GATEWAY</span>
              <p class="group-title">自定义 API 服务商</p>
            </div>
            <div class="group-actions">
              <span v-if="providers.length" class="group-stat">
                {{ providers.length }} 个服务商 · {{ store.modelCount.value }} 个模型
              </span>
              <button type="button" class="ghost" :disabled="loading" @click="store.reload()">
                {{ loading ? '加载中…' : '刷新' }}
              </button>
              <SpecularButton
                size="sm"
                :radius="999"
                :tint="addBtnStyle.tint"
                :tint-opacity="addBtnStyle.tintOpacity"
                :blur="addBtnStyle.blur"
                :text-color="addBtnStyle.textColor"
                :line-color="addBtnStyle.lineColor"
                :base-color="addBtnStyle.baseColor"
                :intensity="1.05"
                :shine-size="14"
                :shine-fade="40"
                :thickness="1.1"
                :speed="0.38"
                follow-mouse
                :proximity="220"
                :auto-animate="false"
                :disabled="creating || saving"
                @click="startCreate"
              >
                + 添加服务商
              </SpecularButton>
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
                  providerName: editingProvider?.providerName ?? provider.providerName,
                  baseUrl: editingProvider?.baseUrl ?? provider.baseUrl,
                  maskedKey: editingProvider?.maskedKey ?? provider.maskedKey,
                  serviceTypes: editingProvider?.serviceTypes ?? provider.serviceTypes,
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
      </BorderGlow>

      <!-- ============ 会话 ============ -->
      <BorderGlow
        :background-color="panelGlow.bg"
        :glow-color="panelGlow.glowColor"
        :colors="panelGlow.colors"
        :border-radius="20"
        :glow-radius="28"
        :glow-intensity="theme === 'dark' ? 0.7 : 0.46"
        :fill-opacity="theme === 'dark' ? 0.2 : 0.12"
        class-name="section-shell"
      >
        <div class="group">
          <span class="section-eyebrow">CONVERSATION PREFERENCES</span>
          <p class="group-title">会话</p>
          <div class="row">
            <div class="row-text">
              <p class="row-name">模型偏好</p>
              <p class="row-desc">默认回答风格与推理深度，开发中。</p>
            </div>
            <span class="badge badge--muted">开发中</span>
          </div>
          <div class="row">
            <div class="row-text">
              <p class="row-name">历史记录</p>
              <p class="row-desc">登录后可保存会话记录，开发中。</p>
            </div>
            <span class="badge badge--muted">开发中</span>
          </div>
        </div>
      </BorderGlow>
    </div>
  </section>
</template>

<style scoped>
.page {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 28px 44px;
  scrollbar-width: thin;
}

.container {
  max-width: 960px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.section-shell {
  width: 100%;
}

.section-shell :deep(.border-glow-inner) {
  overflow: visible;
}

.page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding: 20px 24px;
}

.head-copy {
  min-width: 0;
}

.eyebrow,
.section-eyebrow {
  display: block;
  margin-bottom: 4px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
  color: var(--ai-accent);
}

.page-title {
  margin: 0 0 6px;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.15;
}

.page-desc {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
}

.head-pills {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.summary-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--ai-surface-2, var(--sb-bg));
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.pill-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ai-accent);
}

.group {
  padding: 18px 22px 20px;
}

.group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.group-title {
  margin: 0 0 12px;
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}

.group-head .group-title {
  margin: 0;
}

.group-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.group-stat {
  margin-right: 4px;
  font-size: 12px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.group-desc {
  margin: 0 0 14px;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--text-muted);
}

.row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 16px;
  padding: 13px 16px;
  border: 1px solid var(--border);
  border-radius: 13px;
  background: var(--ai-surface-2, var(--main-bg));
}

.row + .row {
  margin-top: 8px;
}

.row-text {
  flex: 1 1 200px;
  min-width: 0;
}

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
  border: 1px solid color-mix(in srgb, var(--ai-accent) 36%, transparent);
  background: var(--ai-accent-soft);
  color: var(--ai-accent);
  font-size: 12px;
  font-weight: 600;
}

.badge--muted {
  border-color: var(--border);
  background: var(--main-bg);
  color: var(--text-muted);
  font-weight: 500;
}

.pet-size-seg {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--main-bg);
}

.pet-size-btn {
  appearance: none;
  min-width: 40px;
  height: 28px;
  padding: 0 12px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease,
    transform 0.16s ease;
}

.pet-size-btn:hover {
  color: var(--text);
}

.pet-size-btn.is-active {
  background: var(--ai-accent-soft);
  border-color: color-mix(in srgb, var(--ai-accent) 44%, transparent);
  color: var(--ai-accent);
}

.pet-size-btn:active {
  transform: scale(0.96);
}

.alert {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 0 12px;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: 12px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text);
}

.alert.error {
  border-color: rgba(239, 68, 68, 0.3);
  background: var(--p-error-bg);
  color: var(--p-error-fg);
}

.alert.ok {
  border-color: rgba(16, 185, 129, 0.3);
  background: rgba(16, 185, 129, 0.12);
}

.alert span {
  flex: 1;
  min-width: 0;
}

.alert-x {
  flex: none;
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: inherit;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.alert-x:hover {
  background: var(--sb-hover);
}

.provider-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 12px;
}

.empty {
  margin: 12px 0 0;
  padding: 22px 16px;
  border: 1px dashed var(--border);
  border-radius: 14px;
  background: var(--ai-surface-2, transparent);
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--text-muted);
  text-align: center;
}

.ghost {
  padding: 6px 14px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--ai-surface-2, transparent);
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

.ghost:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@media (max-width: 767px) {
  .page {
    padding: 10px 14px 32px;
  }

  .page-head,
  .group {
    padding: 16px;
  }
}
</style>
