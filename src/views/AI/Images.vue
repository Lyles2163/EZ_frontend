<script setup lang="ts">
/**
 * 生图页：会话记录 / 表单 / 结果 三栏。
 *
 * 数据来源是 AIModule 的 /ai/imagegen/*（模型来自用户自己的服务商，图存 MinIO），
 * 没有任务队列，因此这页只有「提交中」一个瞬态：提交期间结果区铺 n 个占位帧，
 * 请求返回后整批图一起显影。
 */
import { computed, onMounted, ref } from 'vue'
import JellyRadio, { type JellyRadioItem } from '../../components/JellyRadio.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import BorderGlow from '../../components/vuebits/BorderGlow.vue'
import GenerateForm from '../../components/AI/images/GenerateForm.vue'
import RecordList from '../../components/AI/images/RecordList.vue'
import ResultGallery from '../../components/AI/images/ResultGallery.vue'
import { useImageStudio } from '../../composables/useImageStudio'
import { useTheme } from '../../composables/useTheme'
import { requestTurnstileToken } from '../../composables/useTurnstileModal'

const studio = useImageStudio()
const theme = useTheme()

type Tab = 'records' | 'generate' | 'results'
const tab = ref<Tab>('generate')

const narrowTabs: JellyRadioItem[] = [
  { value: 'records', label: '记录' },
  { value: 'generate', label: '生成' },
  { value: 'results', label: '结果' },
]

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

const radioPalette = computed(() =>
  theme.value === 'dark'
    ? { chip: 'rgba(255, 255, 255, 0.05)', active: '#818cf8', text: '#94a3b8', activeText: '#09090b' }
    : { chip: 'rgba(15, 23, 42, 0.05)', active: '#4f46e5', text: '#64748b', activeText: '#ffffff' }
)

onMounted(() => {
  void studio.reloadModels()
})

const onTabChange = (val: string) => {
  if (val === 'records' || val === 'generate' || val === 'results') {
    tab.value = val
  }
}

const onCreate = () => {
  studio.resetForm()
  tab.value = 'generate'
}

const onSelect = (id: string) => {
  studio.selectRecord(id)
  tab.value = 'results'
}

const onGenerate = async () => {
  if (studio.generating.value) return
  if (!studio.form.modelKey || !studio.form.prompt.trim()) {
    await studio.generate()
    return
  }
  const cfToken = await requestTurnstileToken({
    action: 'ai-image',
    title: '灵感画室安全验证',
    subtitle: '完成人机验证后弹窗将自动关闭并开始生图',
  })
  if (!cfToken) return
  await studio.generate(cfToken)
  // 失败也切过去：错误文案与重试按钮都在结果区
  tab.value = 'results'
}
</script>

<template>
  <div class="studio-wrap">
    <!-- 顶部工作室状态带 -->
    <header class="studio-bar">
      <div class="bar-left">
        <span class="bar-eyebrow">IMAGE ATELIER</span>
        <h1 class="bar-title">
          <ShinyText
            text="灵感画室"
            :color="titleShine.color"
            :shine-color="titleShine.shineColor"
            :speed="3.5"
            :spread="112"
          />
        </h1>
      </div>

      <div class="bar-meta">
        <span class="meta-chip">
          <span class="meta-dot" aria-hidden="true" />
          {{ studio.models.value.length }} 个生图模型
        </span>
        <span class="meta-chip">本次会话 {{ studio.records.value.length }} 组</span>
      </div>
    </header>

    <p v-if="studio.error.value" class="banner" role="alert">
      <span class="banner-text">{{ studio.error.value }}</span>
      <button class="banner-x" type="button" aria-label="关闭提示" @click="studio.dismiss()">×</button>
    </p>

    <nav class="tabs" aria-label="画室视图切换">
      <JellyRadio
        :items="narrowTabs"
        :value="tab"
        aria-label="切换画室面板"
        size="sm"
        :gap="6"
        :radius="999"
        :chip-color="radioPalette.chip"
        :active-color="radioPalette.active"
        :text-color="radioPalette.text"
        :active-text-color="radioPalette.activeText"
        :swell="0.08"
        :barge="3"
        :jelly="0.85"
        @change="onTabChange"
      />
    </nav>

    <div class="studio">
      <div class="pane" :class="{ 'pane-on': tab === 'records' }">
        <BorderGlow
          :background-color="panelGlow.bg"
          :glow-color="panelGlow.glowColor"
          :colors="panelGlow.colors"
          :border-radius="20"
          :glow-radius="30"
          :glow-intensity="theme === 'dark' ? 0.72 : 0.48"
          :fill-opacity="theme === 'dark' ? 0.22 : 0.14"
          class-name="studio-panel"
        >
          <RecordList
            :records="studio.records.value"
            :active-id="studio.activeId.value"
            :checked-ids="studio.checkedIds.value"
            :all-checked="studio.allChecked.value"
            @create="onCreate"
            @select="onSelect"
            @toggle="studio.toggleChecked"
            @toggle-all="studio.toggleCheckedAll"
            @remove="studio.removeChecked"
          />
        </BorderGlow>
      </div>

      <div class="pane" :class="{ 'pane-on': tab === 'generate' }">
        <BorderGlow
          :background-color="panelGlow.bg"
          :glow-color="panelGlow.glowColor"
          :colors="panelGlow.colors"
          :border-radius="20"
          :glow-radius="30"
          :glow-intensity="theme === 'dark' ? 0.78 : 0.52"
          :fill-opacity="theme === 'dark' ? 0.24 : 0.16"
          class-name="studio-panel"
        >
          <GenerateForm
            v-model="studio.form"
            :models="studio.models.value"
            :loading-models="studio.loadingModels.value"
            :submitting="studio.generating.value"
            @submit="onGenerate"
          />
        </BorderGlow>
      </div>

      <div class="pane" :class="{ 'pane-on': tab === 'results' }">
        <BorderGlow
          :background-color="panelGlow.bg"
          :glow-color="panelGlow.glowColor"
          :colors="panelGlow.colors"
          :border-radius="20"
          :glow-radius="32"
          :glow-intensity="theme === 'dark' ? 0.8 : 0.54"
          :fill-opacity="theme === 'dark' ? 0.26 : 0.16"
          class-name="studio-panel"
        >
          <ResultGallery
            :record="studio.activeRecord.value"
            :pending-count="studio.generating.value ? studio.form.count : 0"
            :pending-size="studio.form.size"
            :failed-reason="studio.generating.value ? null : studio.generationError.value"
            :on-retry="onGenerate"
          />
        </BorderGlow>
      </div>
    </div>
  </div>
</template>

<style scoped>
.studio-wrap {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 6px 20px 18px;
  gap: 12px;
  box-sizing: border-box;
}

.studio-bar {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 2px 4px;
}

.bar-left {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.bar-eyebrow {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.16em;
  color: var(--ai-accent);
}

.bar-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.bar-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.meta-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 11px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--sb-bg);
  backdrop-filter: blur(12px);
  font-size: 11.5px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.meta-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ai-accent);
}

.banner {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
  padding: 9px 14px;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, #e5484d 30%, transparent);
  background: var(--p-error-bg);
  color: var(--p-error-fg);
  font-size: 12.5px;
}

.banner-text {
  flex: 1;
  min-width: 0;
  line-height: 1.5;
}

.banner-x {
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

.banner-x:hover {
  background: var(--sb-hover);
}

.tabs {
  display: none;
}

.studio {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 288px 368px minmax(0, 1fr);
  gap: 14px;
}

.pane {
  min-width: 0;
  min-height: 0;
  display: flex;
}

.studio-panel {
  flex: 1;
  min-width: 0;
  min-height: 0;
  height: 100%;
  grid-template-rows: minmax(0, 1fr);
}

.studio-panel :deep(.border-glow-inner) {
  min-height: 0;
  height: 100%;
  overflow: hidden;
}

/* 中屏：压缩记录栏与表单栏 */
@media (max-width: 1279px) {
  .studio {
    grid-template-columns: 248px 330px minmax(0, 1fr);
    gap: 12px;
  }
}

/* 窄屏：三栏退化为标签页 */
@media (max-width: 1099px) {
  .studio-wrap {
    padding: 6px 14px 14px;
  }

  .tabs {
    display: flex;
    align-items: center;
    padding: 2px 2px 4px;
  }

  .studio {
    grid-template-columns: 1fr;
  }

  .pane {
    display: none;
  }

  .pane.pane-on {
    display: flex;
  }
}
</style>
