<!-- src/components/practice/manage/OjManageTab.vue -->
<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { errorText } from '../../../api/practice/errors'
import { OJ_DIFFICULTY_TEXT } from '../../../api/practice/oj'
import {
  ALLOWED_OJ_IMPORT_EXTENSIONS,
  createMyOjProblem,
  deleteMyOjProblem,
  downloadOjImportTemplate,
  fetchMyOjProblemDetail,
  fetchMyOjProblems,
  updateMyOjProblem,
  uploadOjImportFile,
  validateOjImportFile,
  type MyOjProblemDetail,
  type MyOjProblemItem,
  type OjImportResult,
  type SaveOjProblemPayload,
} from '../../../api/practice/ojManage'
import {
  shareActionButtonLabel,
  shareStatusTone,
  type ShareStatusResult,
} from '../../../api/practice/shareReview'
import { formatDateTime } from '../../../utils/datetime'
import EmptyState from '../EmptyState.vue'
import ErrorBar from '../ErrorBar.vue'
import ShareStatusBadge from '../ShareStatusBadge.vue'
import ShareSubmitModal from '../ShareSubmitModal.vue'
import OjProblemEditorModal from './OjProblemEditorModal.vue'

const router = useRouter()

const loading = ref(false)
const error = ref<string | null>(null)
const notice = ref<string | null>(null)

const items = ref<MyOjProblemItem[]>([])
const filter = reactive({
  difficulty: null as number | null,
  status: null as number | null,
  shareStatus: null as string | null,
  keyword: '',
  pageNum: 1,
  pageSize: 12,
})
const page = reactive({ total: 0, pages: 0 })

// ---- 文件模板批量导入 ----
const pickedFile = ref<File | null>(null)
const pickError = ref<string | null>(null)
const uploading = ref(false)
const downloadingFmt = ref<string | null>(null)
const showGuide = ref(false)
const lastImport = ref<OjImportResult | null>(null)

// ---- 编程题新建/编辑弹窗 ----
const editorOpen = ref(false)
const editingDetail = ref<MyOjProblemDetail | null>(null)
const saving = ref(false)

// ---- 共享审核弹窗 ----
const shareModalOpen = ref(false)
const shareTarget = ref<MyOjProblemItem | null>(null)
const shareDisabledReason = computed<string | null>(() => {
  const item = shareTarget.value
  if (!item) return null
  if (item.status !== 1) return '该编程题当前已下架，请先编辑启用后再上传至公共 OJ 题库'
  if (item.testcaseCount <= 0) return '该编程题尚未配置测试用例，请先添加至少 1 条用例后再上传至公共 OJ 题库'
  return null
})

const acceptAttr = ALLOWED_OJ_IMPORT_EXTENSIONS.map(ext => `.${ext}`).join(',')

async function loadProblems(): Promise<void> {
  loading.value = true
  try {
    const res = await fetchMyOjProblems({
      difficulty: filter.difficulty,
      status: filter.status,
      shareStatus: filter.shareStatus,
      keyword: filter.keyword.trim() || undefined,
      pageNum: filter.pageNum,
      pageSize: filter.pageSize,
    })
    items.value = res.list
    page.total = res.total
    page.pages = res.pages
  } catch (err) {
    error.value = errorText(err) ?? '加载我的编程题失败'
  } finally {
    loading.value = false
  }
}

function applyFilter(): void {
  filter.pageNum = 1
  void loadProblems()
}

function goPage(delta: number): void {
  const next = filter.pageNum + delta
  if (next < 1 || next > Math.max(1, page.pages)) return
  filter.pageNum = next
  void loadProblems()
}

function onFilePick(e: Event): void {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  pickedFile.value = file
  pickError.value = file ? validateOjImportFile(file) : null
  input.value = ''
}

function clearPickedFile(): void {
  pickedFile.value = null
  pickError.value = null
}

async function onDownloadTpl(fmt: 'json' | 'md'): Promise<void> {
  downloadingFmt.value = fmt
  error.value = null
  try {
    await downloadOjImportTemplate(fmt)
  } catch (err) {
    error.value = errorText(err) ?? '下载编程题模板失败'
  } finally {
    downloadingFmt.value = null
  }
}

async function onUploadTemplate(): Promise<void> {
  if (!pickedFile.value || pickError.value || uploading.value) return
  uploading.value = true
  error.value = null
  notice.value = null
  try {
    const res = await uploadOjImportFile(pickedFile.value)
    lastImport.value = res
    pickedFile.value = null
    notice.value = `成功导入 ${res.importedCount} 道编程题到我的题库（默认私有，试跑验证后可申请全站共享）`
    filter.pageNum = 1
    await loadProblems()
  } catch (err) {
    error.value = errorText(err) ?? '编程题模板导入失败'
  } finally {
    uploading.value = false
  }
}

function openCreate(): void {
  editingDetail.value = null
  editorOpen.value = true
}

async function openEdit(item: MyOjProblemItem): Promise<void> {
  error.value = null
  try {
    editingDetail.value = await fetchMyOjProblemDetail(item.id)
    editorOpen.value = true
  } catch (err) {
    error.value = errorText(err) ?? '加载编程题详情失败'
  }
}

async function onSaveProblem(id: number | null, payload: SaveOjProblemPayload): Promise<void> {
  saving.value = true
  error.value = null
  notice.value = null
  try {
    if (id == null) {
      await createMyOjProblem(payload)
      notice.value = '编程题已创建（默认仅自己可见，可先去沙箱试跑后再申请共享）'
    } else {
      const updated = await updateMyOjProblem(id, payload)
      notice.value = updated.shareReset
        ? '编程题已更新；因内容变更，共享状态已退回「仅自己可见」，如需共享请重新申请审核'
        : '编程题已更新'
    }
    editorOpen.value = false
    await loadProblems()
  } catch (err) {
    error.value = errorText(err) ?? '保存编程题失败'
  } finally {
    saving.value = false
  }
}

async function onDeleteProblem(item: MyOjProblemItem): Promise<void> {
  if (!window.confirm(`确认删除编程题《${item.title}》及其全部测试用例吗？`)) return
  error.value = null
  notice.value = null
  try {
    await deleteMyOjProblem(item.id)
    notice.value = '编程题已删除'
    await loadProblems()
  } catch (err) {
    error.value = errorText(err) ?? '删除编程题失败'
  }
}

function openShareModal(item: MyOjProblemItem): void {
  shareTarget.value = item
  shareModalOpen.value = true
}

function onShareUpdated(res: ShareStatusResult): void {
  if (shareTarget.value && shareTarget.value.id === res.resourceId) {
    shareTarget.value = {
      ...shareTarget.value,
      shareStatus: res.shareStatus,
      submitNote: res.submitNote,
      reviewNote: res.reviewNote,
      submittedAt: res.submittedAt,
      reviewedAt: res.reviewedAt,
    }
  }
  notice.value = res.shareStatus === 'PENDING'
    ? '已提交管理员审核，通过后将自动共享至全站 OJ 题库'
    : '共享状态已更新'
  void loadProblems()
}

function openSandbox(id: number): void {
  void router.push({ name: 'practice-oj-problem', params: { id: String(id) } })
}

function goAiOjImport(): void {
  void router.push({ name: 'ai-question-import', query: { mode: 'oj' } })
}

onMounted(() => {
  void loadProblems()
})

defineExpose({ totalCount: () => page.total, reload: loadProblems })
</script>

<template>
  <div class="oj-manage">
    <ErrorBar v-if="error" :message="error" @dismiss="error = null" />
    <div v-if="notice" class="notice-bar">
      <span>{{ notice }}</span>
      <button type="button" class="notice-close" @click="notice = null">✕</button>
    </div>

    <!-- 卡片 1：批量模板导入 & AI 导题入口 -->
    <section class="card glass-lite">
      <div class="card-head">
        <div>
          <h2 class="card-title">导入编程题（OJ）</h2>
          <p class="card-sub">
            支持上传标准 <strong>.json / .md</strong> 模板文件（≤ 5MB，单次 ≤ 50 题），或使用 AI 智能文档识别自动提取题面与示例/隐藏测试用例。
          </p>
        </div>
        <div class="head-acts">
          <button type="button" class="ai-btn" @click="goAiOjImport">✦ AI 智能文档导编程题</button>
          <button type="button" class="ghost" @click="showGuide = !showGuide">
            {{ showGuide ? '收起格式说明' : '查看格式说明' }}
          </button>
        </div>
      </div>

      <div class="tpl-bar">
        <span class="tpl-label">下载编程题标准模板：</span>
        <button type="button" class="chip" :disabled="downloadingFmt !== null" @click="onDownloadTpl('json')">
          {{ downloadingFmt === 'json' ? '下载中…' : 'JSON 模板 (.json)' }}
        </button>
        <button type="button" class="chip" :disabled="downloadingFmt !== null" @click="onDownloadTpl('md')">
          {{ downloadingFmt === 'md' ? '下载中…' : 'Markdown 模板 (.md)' }}
        </button>
      </div>

      <pre v-if="showGuide" class="guide-box">## 题目：A+B Problem
难度：简单
时间限制：2000ms
内存限制：256MB

### 题目描述
读入两个整数 a 和 b，输出它们的和。

### 示例用例
输入：
```text
1 2
```
输出：
```text
3
```

### 隐藏用例
输入：
```text
-5 5
```
输出：
```text
0
```</pre>

      <div class="upload-row">
        <label class="pick-btn">
          <input type="file" :accept="acceptAttr" hidden @change="onFilePick" />
          {{ pickedFile ? '重新选择文件' : '选择 .json / .md 文件' }}
        </label>
        <span v-if="pickedFile" class="file-meta">
          {{ pickedFile.name }}
          <button type="button" class="link-del" @click="clearPickedFile">清除</button>
        </span>
        <span v-else class="muted">导入后默认「仅自己可见」，试跑通过后可随时提交共享审核</span>

        <button
          type="button"
          class="primary upload-submit"
          :disabled="!pickedFile || Boolean(pickError) || uploading"
          @click="onUploadTemplate"
        >
          {{ uploading ? '正在解析并写入…' : '上传并导入我的编程题' }}
        </button>
      </div>
      <p v-if="pickError" class="inline-err">{{ pickError }}</p>

      <div v-if="lastImport" class="import-receipt">
        <span>
          上次导入《{{ lastImport.fileName }}》：共识别 {{ lastImport.totalParsed }} 题 ·
          <strong>成功入库 {{ lastImport.importedCount }} 题</strong>
          <template v-if="lastImport.skippedCount > 0"> · 跳过 {{ lastImport.skippedCount }} 题</template>
        </span>
        <ul v-if="lastImport.warnings.length" class="warn-list">
          <li v-for="(w, i) in lastImport.warnings" :key="i">{{ w }}</li>
        </ul>
      </div>
    </section>

    <!-- 卡片 2：我的编程题筛选与列表 -->
    <div class="toolbar glass-lite">
      <select v-model="filter.difficulty" class="ctrl" @change="applyFilter">
        <option :value="null">全部难度</option>
        <option :value="1">简单</option>
        <option :value="2">中等</option>
        <option :value="3">困难</option>
      </select>

      <select v-model="filter.shareStatus" class="ctrl" @change="applyFilter">
        <option :value="null">全部共享状态</option>
        <option value="PRIVATE">仅自己可见</option>
        <option value="PENDING">共享审核中</option>
        <option value="APPROVED">全站已共享</option>
        <option value="REJECTED">审核未通过</option>
      </select>

      <select v-model="filter.status" class="ctrl" @change="applyFilter">
        <option :value="null">全部启停状态</option>
        <option :value="1">启用</option>
        <option :value="0">下架</option>
      </select>

      <input
        v-model="filter.keyword"
        class="ctrl search"
        type="search"
        placeholder="搜索编程题标题或描述…"
        @keyup.enter="applyFilter"
      />
      <button type="button" class="ghost" @click="applyFilter">查询</button>
      <button type="button" class="primary" @click="openCreate">+ 手动新建编程题</button>
    </div>

    <EmptyState
      v-if="!loading && items.length === 0"
      title="还没有导入个人编程题"
      hint="你可以上传 .json/.md 模板文件、点击「手动新建编程题」，或使用「AI 智能文档导编程题」一键生成题目和测试用例。"
    />

    <ul v-else class="oj-cards">
      <li v-for="item in items" :key="item.id" class="oj-card glass-lite">
        <div class="oj-card-top">
          <div class="oj-card-title-row">
            <span class="oj-code">{{ `OJ-${String(item.id).padStart(3, '0')}` }}</span>
            <strong class="oj-name">{{ item.title }}</strong>
            <span class="tag">{{ OJ_DIFFICULTY_TEXT[item.difficulty] ?? '简单' }}</span>
            <span class="tag" :class="item.status === 1 ? 'tag--ok' : 'tag--off'">
              {{ item.status === 1 ? '启用' : '下架' }}
            </span>
            <ShareStatusBadge :status="item.shareStatus" compact />
          </div>

          <div class="row-acts">
            <button
              v-if="item.status === 1 && item.testcaseCount > 0"
              type="button"
              class="ghost"
              @click="openSandbox(item.id)"
            >
              沙箱试跑
            </button>
            <button
              type="button"
              class="share-btn"
              :class="`is-${shareStatusTone(item.shareStatus)}`"
              @click="openShareModal(item)"
            >
              {{ shareActionButtonLabel(item.shareStatus, '公共 OJ') }}
            </button>
            <button type="button" class="ghost" @click="openEdit(item)">编辑</button>
            <button type="button" class="danger" @click="onDeleteProblem(item)">删除</button>
          </div>
        </div>

        <p class="oj-brief">{{ item.descriptionBrief || '暂无描述' }}</p>

        <div class="oj-meta">
          <span>时空限制：{{ item.timeLimitMs }}ms / {{ item.memoryLimitMb }}MB</span>
          <span>测试用例：共 {{ item.testcaseCount }} 条（示例 {{ item.sampleCount }} · 隐藏 {{ Math.max(0, item.testcaseCount - item.sampleCount) }}）</span>
          <span>提交 / 通过：{{ item.submitCount }} / {{ item.acceptedCount }}</span>
          <span v-if="item.updateTime">更新于 {{ formatDateTime(item.updateTime) }}</span>
        </div>

        <p v-if="item.shareStatus === 'REJECTED' && item.reviewNote" class="reject-note">
          <strong>审核意见：</strong>{{ item.reviewNote }}
        </p>
      </li>
    </ul>

    <footer v-if="page.total > 0" class="pager">
      <button type="button" class="ghost" :disabled="filter.pageNum <= 1" @click="goPage(-1)">上一页</button>
      <span class="page-no">第 {{ filter.pageNum }} / {{ Math.max(1, page.pages) }} 页（共 {{ page.total }} 题）</span>
      <button type="button" class="ghost" :disabled="filter.pageNum >= page.pages" @click="goPage(1)">下一页</button>
    </footer>

    <OjProblemEditorModal
      :open="editorOpen"
      :initial="editingDetail"
      :saving="saving"
      @close="editorOpen = false"
      @save="onSaveProblem"
    />

    <ShareSubmitModal
      :open="shareModalOpen"
      resource-type="OJ_PROBLEM"
      :resource-id="shareTarget?.id ?? null"
      :resource-title="shareTarget?.title ?? ''"
      :share-status="shareTarget?.shareStatus"
      :review-note="shareTarget?.reviewNote"
      :submit-note="shareTarget?.submitNote"
      :disabled-submit-reason="shareDisabledReason"
      @close="shareModalOpen = false"
      @updated="onShareUpdated"
    />
  </div>
</template>

<style scoped>
.oj-manage {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.notice-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px solid var(--p-correct);
  color: var(--p-correct);
  background: var(--glass-bg);
  font-size: 13px;
}

.notice-close {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.card,
.toolbar,
.oj-card {
  padding: 16px;
  border: 1px solid var(--divider);
  border-radius: 14px;
}

.card {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.card-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 700;
}

.card-sub {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--text-muted);
}

.head-acts {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.ai-btn {
  padding: 7px 14px;
  border-radius: 9px;
  border: 1px solid rgba(167, 139, 250, 0.48);
  background: rgba(167, 139, 250, 0.16);
  color: #c4b5fd;
  font: inherit;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.tpl-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.tpl-label,
.muted {
  font-size: 12px;
  color: var(--text-muted);
}

.chip {
  padding: 5px 12px;
  border: 1px solid var(--divider);
  border-radius: 999px;
  background: var(--p-idle);
  color: var(--text-secondary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.guide-box {
  margin: 0;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--divider);
  background: var(--p-surface-2);
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.5;
  overflow-x: auto;
  white-space: pre-wrap;
}

.upload-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.pick-btn {
  display: inline-flex;
  align-items: center;
  padding: 8px 14px;
  border-radius: 9px;
  border: 1px dashed var(--p-border-strong);
  background: var(--p-surface-2);
  color: var(--text-primary);
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
}

.file-meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.link-del {
  border: 0;
  background: transparent;
  color: var(--p-wrong);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.upload-submit {
  margin-left: auto;
}

.inline-err {
  margin: 0;
  font-size: 12.5px;
  color: var(--p-wrong);
}

.import-receipt {
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--p-border-strong);
  background: var(--p-surface-2);
  font-size: 12.5px;
  color: var(--text-secondary);
}

.warn-list {
  margin: 6px 0 0;
  padding-left: 18px;
  color: var(--p-pending);
  font-size: 12px;
}

.toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px;
}

.ctrl {
  padding: 7px 10px;
  border: 1px solid var(--divider);
  border-radius: 8px;
  background: var(--p-idle);
  color: var(--text-primary);
  font: inherit;
  font-size: 13px;
}

.search {
  flex: 1;
  min-width: 180px;
}

.oj-cards {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.oj-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.oj-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.oj-card-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.oj-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-muted);
}

.oj-name {
  font-size: 15px;
  color: var(--text-primary);
}

.tag {
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  font-size: 11.5px;
  color: var(--text-secondary);
}

.tag--ok {
  color: var(--p-correct);
}

.tag--off {
  color: var(--text-muted);
}

.row-acts {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.oj-brief {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-secondary);
}

.oj-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  font-size: 12px;
  color: var(--text-muted);
}

.reject-note {
  margin: 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: rgba(248, 113, 113, 0.12);
  border: 1px solid rgba(248, 113, 113, 0.34);
  color: var(--p-wrong);
  font-size: 12px;
}

.ghost,
.primary,
.danger,
.share-btn {
  padding: 7px 12px;
  border-radius: 8px;
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.ghost {
  border: 1px solid var(--divider);
  background: var(--p-idle);
  color: var(--text-secondary);
}

.primary {
  border: 1px solid var(--p-accent);
  background: var(--p-accent);
  color: #052e16;
}

.share-btn {
  border: 1px solid rgba(2, 132, 199, 0.4);
  background: rgba(2, 132, 199, 0.12);
  color: #0284c7;
}

:global(.practice-shell.dark) .share-btn {
  border-color: rgba(56, 189, 248, 0.45);
  background: rgba(56, 189, 248, 0.14);
  color: #38bdf8;
}

.share-btn.is-pending {
  color: var(--p-pending);
  background: rgba(251, 191, 36, 0.14);
  border-color: rgba(251, 191, 36, 0.38);
}

.share-btn.is-correct {
  color: var(--p-correct);
  background: rgba(52, 211, 153, 0.14);
  border-color: rgba(52, 211, 153, 0.38);
}

.share-btn.is-wrong {
  color: var(--p-wrong);
  background: rgba(248, 113, 113, 0.14);
  border-color: rgba(248, 113, 113, 0.4);
}

.danger {
  border: 1px solid rgba(248, 113, 113, 0.42);
  background: rgba(248, 113, 113, 0.12);
  color: var(--p-wrong);
}

.primary:disabled,
.ghost:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.page-no {
  font-size: 12.5px;
  color: var(--text-muted);
}
</style>
