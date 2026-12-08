<script setup lang="ts">
/**
 * 生图页：会话记录 / 表单 / 结果 三栏。
 *
 * 数据来源是 AIModule 的 /ai/imagegen/*（模型来自用户自己的服务商，图存 MinIO），
 * 没有任务队列，因此这页只有「提交中」一个瞬态：提交期间结果区铺 n 个占位帧，
 * 请求返回后整批图一起显影。
 */
import { onMounted, ref } from 'vue'
import GenerateForm from '../../components/AI/images/GenerateForm.vue'
import RecordList from '../../components/AI/images/RecordList.vue'
import ResultGallery from '../../components/AI/images/ResultGallery.vue'
import { useImageStudio } from '../../composables/useImageStudio'

const studio = useImageStudio()

type Tab = 'records' | 'generate' | 'results'
const tab = ref<Tab>('generate')

const narrowTabs: { key: Tab; label: string }[] = [
  { key: 'records', label: '记录' },
  { key: 'generate', label: '生成' },
  { key: 'results', label: '结果' }
]

onMounted(() => {
  void studio.reloadModels()
})

const onCreate = () => {
  studio.resetForm()
  tab.value = 'generate'
}

const onSelect = (id: string) => {
  studio.selectRecord(id)
  tab.value = 'results'
}

const onGenerate = async () => {
  await studio.generate()
  // 失败也切过去：错误文案与重试按钮都在结果区
  tab.value = 'results'
}
</script>

<template>
  <div class="studio-wrap">
    <p v-if="studio.error.value" class="banner">
      <span class="banner-text">{{ studio.error.value }}</span>
      <button class="banner-x" type="button" aria-label="关闭提示" @click="studio.dismiss()">×</button>
    </p>

    <nav class="tabs">
      <button
          v-for="item in narrowTabs"
          :key="item.key"
          class="tab"
          :data-on="tab === item.key ? '' : undefined"
          @click="tab = item.key"
      >
        {{ item.label }}
      </button>
    </nav>

    <div class="studio">
      <div class="pane" :class="{ 'pane-on': tab === 'records' }">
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
      </div>

      <div class="pane" :class="{ 'pane-on': tab === 'generate' }">
        <GenerateForm
            v-model="studio.form"
            :models="studio.models.value"
            :loading-models="studio.loadingModels.value"
            :submitting="studio.generating.value"
            @submit="onGenerate"
        />
      </div>

      <div class="pane" :class="{ 'pane-on': tab === 'results' }">
        <ResultGallery
            :record="studio.activeRecord.value"
            :pending-count="studio.generating.value ? studio.form.count : 0"
            :pending-size="studio.form.size"
            :failed-reason="studio.generating.value ? null : studio.generationError.value"
            :on-retry="onGenerate"
        />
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
}

.banner {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
  padding: 8px 20px;
  background: rgba(239, 68, 68, 0.12);
  color: #dc2626;
  font-size: 12px;
}
.dark .banner { color: #fca5a5; }
.banner-text {
  flex: 1;
  min-width: 0;
  line-height: 1.5;
}
.banner-x {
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
.banner-x:hover { background: rgba(0, 0, 0, 0.06); }

.tabs { display: none; }

.studio {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 300px 380px minmax(0, 1fr);
}
.pane { min-width: 0; display: flex; }
.pane > * { flex: 1; min-width: 0; }

/* 中屏：压缩记录栏与表单栏 */
@media (max-width: 1279px) {
  .studio { grid-template-columns: 248px 336px minmax(0, 1fr); }
}

/* 窄屏：三栏退化为标签页 */
@media (max-width: 1099px) {
  .tabs {
    display: flex;
    gap: 6px;
    padding: 10px 16px;
    border-bottom: 1px solid var(--border);
  }
  .tab {
    padding: 5px 14px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }
  .tab[data-on] {
    border-color: var(--text);
    background: var(--text);
    color: var(--main-bg);
    font-weight: 600;
  }

  .studio { grid-template-columns: 1fr; }
  .pane { display: none; }
  .pane.pane-on { display: flex; }

  /* 单栏时去掉分栏边框 */
  .pane :deep(.col) { border-right: 0; }
}
</style>
