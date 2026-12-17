<!-- src/views/AI/QuestionImport.vue -->
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  AI_IMPORT_MAX_QUESTION_PRESETS,
  AI_QUESTION_TYPE_OPTIONS,
  cancelQuestionImportJob,
  commitAiImportedQuestions,
  createQuestionImportJob,
  decodeDraftAnswer,
  encodeDraftAnswer,
  fetchAiImportSubjects,
  streamQuestionImportJob,
  validateAiImportFile,
  type CommitQuestionsResponse,
  type ExtractedQuestion,
  type ExtractQuestionsResponse,
  type ImportJobDoneEvent,
  type ImportJobStatus,
  type PersonalSubjectOption,
} from '../../api/aiQuestionImport'
import { fetchModelCatalog, type ChatModel } from '../../api/chat'
import { formatStudyAnswer } from '../../api/practice/study'
import {
  shareActionButtonLabel,
  type ShareStatus,
  type ShareStatusResult,
} from '../../api/practice/shareReview'
import OjAiImportPanel from '../../components/AI/OjAiImportPanel.vue'
import SpecularButton from '../../components/button/SpecularButton.vue'
import ShareSubmitModal from '../../components/practice/ShareSubmitModal.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import { useSubjects } from '../../composables/useSubjects'
import { useTheme } from '../../composables/useTheme'

interface DraftQuestionItem {
  uid: number
  selected: boolean
  editing: boolean
  data: ExtractedQuestion
  answerDraft: string
  tagsDraft: string
}

const route = useRoute()
const router = useRouter()
const theme = useTheme()
const { reload: reloadPracticeSubjects, store: practiceStore } = useSubjects()

const importMode = ref<'bank' | 'oj'>(route.query.mode === 'oj' ? 'oj' : 'bank')
watch(
  () => route.query.mode,
  next => {
    if (next === 'oj' || next === 'bank') {
      importMode.value = next
    }
  },
)

// ---- 模型与个人科目列表 ----
const models = ref<ChatModel[]>([])
const selectedModel = ref('')
const subjects = ref<PersonalSubjectOption[]>([])
const mcpChannel = ref<'mcp' | 'http-fallback' | 'unknown'>('unknown')
const mcpToolBanner = ref<string | null>(null)
const subjectsLoading = ref(false)

// ---- 上传与提取配置 ----
const fileInputRef = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
const pickedFile = ref<File | null>(null)
/** 0 = 全部提取（适合大文档），-1 = 自定义题数，其余为预设上限 */
const maxQuestions = ref(0)
const customMaxQuestions = ref(150)
const instruction = ref('')
const autoCommitAfterExtract = ref(false)

// ---- 目标个人科目配置 ----
const targetMode = ref<'new' | 'existing'>('new')
const selectedSubjectId = ref<number | null>(null)
const newSubjectName = ref('')

// ---- 过程状态与结果 ----
interface LiveJobProgress {
  jobId: string
  status: ImportJobStatus
  totalChunks: number
  completedChunks: number
  failedChunks: number
  extractedCount: number
  dedupedCount: number
  savedCount: number
  elapsedSec: number
  stopping: boolean
  autoCommit: boolean
  subjectName: string | null
  batchId: number | null
}

const extracting = ref(false)
const committing = ref(false)
const errorMsg = ref<string | null>(null)
const extractResult = ref<ExtractQuestionsResponse | null>(null)
const draftItems = ref<DraftQuestionItem[]>([])
const commitResult = ref<CommitQuestionsResponse | null>(null)
const commitShareOpen = ref(false)
const commitShareStatus = ref<ShareStatus>('PRIVATE')
const commitShareNotice = ref<string | null>(null)
const jobProgress = ref<LiveJobProgress | null>(null)

// ---- 大列表筛选与分页预览 ----
const PAGE_SIZE = 20
const filterType = ref(0)
const filterKeyword = ref('')
const currentPage = ref(1)

let activeAbort: AbortController | null = null
let elapsedTimer: ReturnType<typeof setInterval> | null = null
let nextUid = 1

const primaryBtn = computed(() =>
  theme.value === 'dark'
    ? { tint: '#818cf8', textColor: '#09090b', lineColor: '#c7d2fe', baseColor: '#818cf8' }
    : { tint: '#4f46e5', textColor: '#ffffff', lineColor: '#818cf8', baseColor: '#4f46e5' },
)

const commitBtn = computed(() =>
  theme.value === 'dark'
    ? { tint: '#34d399', textColor: '#052e16', lineColor: '#6ee7b7', baseColor: '#34d399' }
    : { tint: '#059669', textColor: '#ffffff', lineColor: '#34d399', baseColor: '#059669' },
)

const selectedDrafts = computed(() => draftItems.value.filter(i => i.selected))
const allSelected = computed(
  () => draftItems.value.length > 0 && selectedDrafts.value.length === draftItems.value.length,
)

const effectiveMaxQuestions = computed(() => {
  if (maxQuestions.value === -1) {
    const raw = Math.floor(Number(customMaxQuestions.value) || 100)
    return Math.min(2000, Math.max(1, raw))
  }
  return maxQuestions.value
})

const progressPercent = computed(() => {
  const p = jobProgress.value
  if (!p || p.totalChunks <= 0) return 0
  if (p.status === 'COMPLETED' || p.status === 'PARTIAL') return 100
  return Math.min(99, Math.round((p.completedChunks / p.totalChunks) * 100))
})

const filteredDrafts = computed(() => {
  const kw = filterKeyword.value.trim().toLowerCase()
  return draftItems.value.filter(item => {
    if (filterType.value > 0 && item.data.type !== filterType.value) return false
    if (!kw) return true
    return (
      item.data.title.toLowerCase().includes(kw) ||
      item.data.analysis.toLowerCase().includes(kw) ||
      item.data.tags.some(t => t.toLowerCase().includes(kw))
    )
  })
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredDrafts.value.length / PAGE_SIZE)))

const pagedDrafts = computed(() => {
  const page = Math.min(currentPage.value, totalPages.value)
  const start = (page - 1) * PAGE_SIZE
  return filteredDrafts.value.slice(start, start + PAGE_SIZE).map((item, offset) => ({
    item,
    displayNo: start + offset + 1,
  }))
})

watch([filterType, filterKeyword], () => {
  currentPage.value = 1
})

watch(totalPages, pages => {
  if (currentPage.value > pages) currentPage.value = pages
})

function jobStatusText(status: ImportJobStatus, stopping: boolean): string {
  if (stopping && status === 'RUNNING') return '正在停止（保留已完成分片）…'
  if (status === 'RUNNING') return '多片并发识别中'
  if (status === 'COMPLETED') return '全部分片已完成'
  if (status === 'PARTIAL') return '部分分片完成（其余已降级跳过）'
  if (status === 'CANCELLED') return '已停止（已完成分片已保留）'
  return '识别中断'
}

function stopElapsedTimer(): void {
  if (elapsedTimer != null) {
    clearInterval(elapsedTimer)
    elapsedTimer = null
  }
}

onUnmounted(() => {
  stopElapsedTimer()
  activeAbort?.abort()
  activeAbort = null
})

function typeLabel(type: number): string {
  return AI_QUESTION_TYPE_OPTIONS.find(t => t.value === type)?.label ?? '未知'
}

function difficultyLabel(d: number): string {
  if (d === 1) return '简单'
  if (d === 3) return '困难'
  return '中等'
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

async function loadInitialMeta(): Promise<void> {
  subjectsLoading.value = true
  try {
    const [catalog, subResp] = await Promise.allSettled([
      fetchModelCatalog(),
      fetchAiImportSubjects(),
    ])
    if (catalog.status === 'fulfilled') {
      models.value = catalog.value.models
      if (!selectedModel.value) {
        selectedModel.value = catalog.value.defaultModel || catalog.value.models[0]?.key || ''
      }
    }
    if (subResp.status === 'fulfilled') {
      subjects.value = subResp.value.subjects
      mcpChannel.value = subResp.value.via === 'mcp' ? 'mcp' : 'http-fallback'
      mcpToolBanner.value = subResp.value.mcpToolName
      if (subjects.value.length > 0 && selectedSubjectId.value === null) {
        selectedSubjectId.value = subjects.value[0]!.id
      }
    }
  } finally {
    subjectsLoading.value = false
  }
}

onMounted(() => {
  void loadInitialMeta()
})

function acceptFile(file: File | null): void {
  errorMsg.value = null
  if (!file) return
  const err = validateAiImportFile(file)
  if (err) {
    errorMsg.value = err
    return
  }
  pickedFile.value = file
  commitResult.value = null
  if (!newSubjectName.value.trim()) {
    const dot = file.name.lastIndexOf('.')
    newSubjectName.value = (dot > 0 ? file.name.slice(0, dot) : file.name).slice(0, 48)
  }
}

function onFileChange(e: Event): void {
  const input = e.target as HTMLInputElement
  acceptFile(input.files?.[0] ?? null)
  input.value = ''
}

function onDrop(e: DragEvent): void {
  dragging.value = false
  acceptFile(e.dataTransfer?.files?.[0] ?? null)
}

function clearFile(): void {
  pickedFile.value = null
  errorMsg.value = null
}

function toDraftItems(questions: ExtractedQuestion[]): DraftQuestionItem[] {
  return questions.map(q => ({
    uid: nextUid++,
    selected: true,
    editing: false,
    data: {
      ...q,
      options: q.options.map(o => ({ ...o })),
      tags: [...q.tags],
    },
    answerDraft: decodeDraftAnswer(q.type, q.answerJson),
    tagsDraft: q.tags.join(', '),
  }))
}

function syncDraftEdits(item: DraftQuestionItem): void {
  item.data.answerJson = encodeDraftAnswer(item.data.type, item.answerDraft)
  item.data.tags = item.tagsDraft
    .split(/[,，、]/)
    .map(s => s.trim())
    .filter(Boolean)
    .slice(0, 6)
}

function onDraftTypeChange(item: DraftQuestionItem): void {
  if (item.data.type === 1 || item.data.type === 2) {
    if (item.data.options.length < 2) {
      item.data.options = [
        { optionKey: 'A', content: '选项 A' },
        { optionKey: 'B', content: '选项 B' },
        { optionKey: 'C', content: '选项 C' },
        { optionKey: 'D', content: '选项 D' },
      ]
    }
    item.answerDraft = item.data.type === 1 ? 'A' : 'A,B'
  } else if (item.data.type === 3) {
    item.data.options = []
    item.answerDraft = 'true'
  } else {
    item.data.options = []
    if (!item.answerDraft.trim()) item.answerDraft = ''
  }
  syncDraftEdits(item)
}

function addOption(item: DraftQuestionItem): void {
  const nextCode = 65 + item.data.options.length
  if (nextCode > 72) return
  item.data.options.push({ optionKey: String.fromCharCode(nextCode), content: '' })
}

function removeOption(item: DraftQuestionItem, index: number): void {
  if (item.data.options.length <= 2) return
  item.data.options.splice(index, 1)
  item.data.options.forEach((opt, i) => {
    opt.optionKey = String.fromCharCode(65 + i)
  })
}

function toggleAll(checked: boolean): void {
  draftItems.value.forEach(item => {
    item.selected = checked
  })
}

function removeDraft(uid: number): void {
  draftItems.value = draftItems.value.filter(i => i.uid !== uid)
}

async function runExtract(): Promise<void> {
  if (!pickedFile.value || extracting.value) return
  if (autoCommitAfterExtract.value && targetMode.value === 'existing' && selectedSubjectId.value === null) {
    errorMsg.value = '请先选择一个已有个人科目，或切换为新建个人科目'
    return
  }

  errorMsg.value = null
  commitResult.value = null
  extractResult.value = null
  draftItems.value = []
  filterType.value = 0
  filterKeyword.value = ''
  currentPage.value = 1
  extracting.value = true

  const startedAt = Date.now()
  stopElapsedTimer()
  activeAbort?.abort()
  activeAbort = new AbortController()

  try {
    const created = await createQuestionImportJob({
      file: pickedFile.value,
      modelKey: selectedModel.value || undefined,
      maxQuestions: effectiveMaxQuestions.value,
      instruction: instruction.value.trim() || undefined,
      autoCommit: autoCommitAfterExtract.value,
      subjectId: autoCommitAfterExtract.value && targetMode.value === 'existing'
        ? selectedSubjectId.value
        : null,
      newSubjectName: autoCommitAfterExtract.value && targetMode.value === 'new'
        ? (newSubjectName.value.trim() || undefined)
        : undefined,
    })

    jobProgress.value = {
      jobId: created.jobId,
      status: 'RUNNING',
      totalChunks: created.totalChunks,
      completedChunks: 0,
      failedChunks: 0,
      extractedCount: 0,
      dedupedCount: 0,
      savedCount: 0,
      elapsedSec: 0,
      stopping: false,
      autoCommit: created.autoCommit,
      subjectName: null,
      batchId: null,
    }

    extractResult.value = {
      fileName: created.fileName,
      fileType: created.fileType,
      extractedChars: created.originalChars,
      truncated: created.truncated,
      modelUsed: created.modelUsed,
      suggestedSubjectName: newSubjectName.value.trim() || created.fileName.replace(/\.[^.]+$/, ''),
      questions: [],
      warnings: [],
    }

    elapsedTimer = setInterval(() => {
      if (jobProgress.value && jobProgress.value.status === 'RUNNING') {
        jobProgress.value.elapsedSec = Math.floor((Date.now() - startedAt) / 1000)
      }
    }, 1000)

    let streamError: string | null = null
    let finishedEvent: ImportJobDoneEvent | null = null

    await streamQuestionImportJob(
      created.jobId,
      {
        onSnapshot(snap) {
          if (!jobProgress.value) return
          jobProgress.value.status = snap.status
          jobProgress.value.completedChunks = snap.completedChunks
          jobProgress.value.failedChunks = snap.failedChunks
          jobProgress.value.extractedCount = snap.extractedCount
          jobProgress.value.dedupedCount = snap.dedupedCount
          jobProgress.value.savedCount = snap.savedCount
          jobProgress.value.subjectName = snap.subjectName
          jobProgress.value.batchId = snap.batchId
          if (snap.questions.length > draftItems.value.length) {
            draftItems.value = toDraftItems(snap.questions)
          }
          if (snap.suggestedSubjectName && !newSubjectName.value.trim()) {
            newSubjectName.value = snap.suggestedSubjectName
          }
        },
        onChunkDone(e) {
          if (jobProgress.value) {
            jobProgress.value.completedChunks = e.completedChunks
            jobProgress.value.failedChunks = e.failedChunks
            jobProgress.value.extractedCount = e.extractedCount
            jobProgress.value.dedupedCount = e.dedupedCount
            jobProgress.value.savedCount = e.savedCount
            if (e.subjectName) jobProgress.value.subjectName = e.subjectName
            if (e.batchId != null) jobProgress.value.batchId = e.batchId
          }
          if (e.newQuestions?.length) {
            draftItems.value.push(...toDraftItems(e.newQuestions))
          }
          if (e.suggestedSubjectName?.trim() && !newSubjectName.value.trim()) {
            newSubjectName.value = e.suggestedSubjectName.trim()
          }
          if (e.warning && extractResult.value) {
            extractResult.value.warnings.push(e.warning)
          }
          if (e.via) {
            mcpChannel.value = e.via === 'mcp' ? 'mcp' : 'http-fallback'
            mcpToolBanner.value = e.mcpToolName
          }
        },
        onChunkFailed(e) {
          if (jobProgress.value) {
            jobProgress.value.completedChunks = e.completedChunks
            jobProgress.value.failedChunks = e.failedChunks
          }
          if (extractResult.value) {
            extractResult.value.warnings.push(`分片 ${e.chunkIndex}/${e.totalChunks} 失败：${e.error}`)
          }
        },
        onDone(e) {
          finishedEvent = e
          if (jobProgress.value) {
            jobProgress.value.status = e.status
            jobProgress.value.completedChunks = e.completedChunks
            jobProgress.value.failedChunks = e.failedChunks
            jobProgress.value.extractedCount = e.totalExtracted
            jobProgress.value.dedupedCount = e.dedupedCount
            jobProgress.value.savedCount = e.totalSaved
            jobProgress.value.elapsedSec = Math.max(1, Math.floor((Date.now() - startedAt) / 1000))
            jobProgress.value.stopping = false
            jobProgress.value.subjectName = e.subjectName
            jobProgress.value.batchId = e.batchId
          }
          if (extractResult.value) {
            extractResult.value.extractedChars = e.extractedChars
            extractResult.value.truncated = e.truncated
            extractResult.value.suggestedSubjectName = e.suggestedSubjectName
            extractResult.value.warnings = e.warnings ?? []
          }
          if (e.suggestedSubjectName?.trim() && !newSubjectName.value.trim()) {
            newSubjectName.value = e.suggestedSubjectName.trim()
          }
          if (e.via) {
            mcpChannel.value = e.via === 'mcp' ? 'mcp' : 'http-fallback'
            mcpToolBanner.value = e.mcpToolName
          }
        },
        onError(msg) {
          streamError = msg
        },
      },
      activeAbort.signal,
    )

    if (streamError) {
      if (jobProgress.value) jobProgress.value.status = 'FAILED'
      errorMsg.value = streamError
      return
    }

    if (finishedEvent) {
      const doneEv: ImportJobDoneEvent = finishedEvent
      if (doneEv.totalSaved > 0 && doneEv.subjectId != null) {
        commitResult.value = {
          via: doneEv.via || 'mcp',
          mcpToolName: doneEv.mcpToolName,
          batchId: doneEv.batchId,
          subjectId: doneEv.subjectId,
          subjectName: doneEv.subjectName || doneEv.suggestedSubjectName,
          totalRequested: doneEv.totalExtracted,
          savedCount: doneEv.totalSaved,
          failedCount: Math.max(0, doneEv.totalExtracted - doneEv.totalSaved),
          questionIds: [],
          errors: doneEv.warnings ?? [],
        }
        commitShareStatus.value = 'PRIVATE'
        commitShareNotice.value = null
        await Promise.allSettled([loadInitialMeta(), reloadPracticeSubjects()])
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return
    }
    errorMsg.value = err instanceof Error ? err.message : '文档识别失败，请稍后重试'
    if (jobProgress.value && jobProgress.value.status === 'RUNNING') {
      jobProgress.value.status = 'FAILED'
    }
  } finally {
    stopElapsedTimer()
    extracting.value = false
    activeAbort = null
  }
}

async function stopExtract(): Promise<void> {
  const p = jobProgress.value
  if (!p || p.status !== 'RUNNING' || p.stopping) return
  p.stopping = true
  try {
    await cancelQuestionImportJob(p.jobId)
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '发送停止指令失败'
    activeAbort?.abort()
  }
}

async function runCommit(): Promise<void> {
  if (committing.value) return
  const chosen = selectedDrafts.value
  if (!chosen.length) {
    errorMsg.value = '请至少勾选 1 道题目再写入个人题库'
    return
  }
  if (targetMode.value === 'existing' && selectedSubjectId.value === null) {
    errorMsg.value = '请选择一个已有个人科目，或切换为新建个人科目'
    return
  }
  if (targetMode.value === 'new' && !newSubjectName.value.trim()) {
    errorMsg.value = '请填写要新建的个人科目名称'
    return
  }

  errorMsg.value = null
  committing.value = true
  try {
    const questions = chosen.map(item => {
      syncDraftEdits(item)
      return item.data
    })
    const resp = await commitAiImportedQuestions({
      subjectId: targetMode.value === 'existing' ? selectedSubjectId.value : null,
      newSubjectName: targetMode.value === 'new' ? newSubjectName.value.trim() : undefined,
      sourceFileName: extractResult.value?.fileName ?? pickedFile.value?.name ?? 'AI导入.json',
      questions,
    })
    commitResult.value = resp
    commitShareStatus.value = 'PRIVATE'
    commitShareNotice.value = null
    mcpChannel.value = resp.via === 'mcp' ? 'mcp' : 'http-fallback'
    mcpToolBanner.value = resp.mcpToolName
    // 同步刷新前端刷题科目缓存，确保跳转刷题/背题时立即可见
    await Promise.allSettled([loadInitialMeta(), reloadPracticeSubjects()])
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '写入个人题库失败，请稍后重试'
  } finally {
    committing.value = false
  }
}

function goPractice(mode: 'seq' | 'memorize'): void {
  if (!commitResult.value) return
  practiceStore.setSubject(commitResult.value.subjectId)
  void router.push({
    name: 'practice-drill',
    query: mode === 'memorize'
      ? { subjectId: String(commitResult.value.subjectId), mode: 'memorize' }
      : { subjectId: String(commitResult.value.subjectId) },
  })
}

function goManage(): void {
  void router.push({ name: 'practice-manage', query: { tab: 'collections' } })
}

function openCommitShareModal(): void {
  if (!commitResult.value) return
  commitShareOpen.value = true
}

function onCommitShareUpdated(res: ShareStatusResult): void {
  commitShareStatus.value = res.shareStatus
  commitShareNotice.value = res.shareStatus === 'PENDING'
    ? '已提交管理员审核，审核通过后该个人题库将自动上传至全站公共题库'
    : '个人题库的公共共享状态已更新'
  void reloadPracticeSubjects()
}
</script>

<template>
  <section class="qi-page">
    <!-- 顶部标题与 MCP 状态横栏 -->
    <header class="qi-hero">
      <div class="qi-hero-copy">
        <div class="qi-eyebrow">AI QUESTION BANK · PRACTICE MCP PIPELINE</div>
        <h1 class="qi-title">
          <ShinyText
            text="AI 文档智能建库"
            :color="theme === 'dark' ? '#f8fafc' : '#0f172a'"
            :shine-color="theme === 'dark' ? '#818cf8' : '#4f46e5'"
            :speed="3.8"
            :spread="115"
          />
        </h1>
        <p class="qi-sub">
          上传学习笔记、试卷或讲义文档，由 AI 自动结构化为五类标准题型，审核微调后通过
          <b>刷题模块 MCP 工具</b> 一键写入你的个人数据库题库。
        </p>
      </div>

      <div class="mcp-status-card" :class="`mcp-status-card--${mcpChannel}`">
        <span class="mcp-dot" />
        <div class="mcp-meta">
          <div class="mcp-label">
            <template v-if="mcpChannel === 'mcp'">Practice MCP 已连接</template>
            <template v-else-if="mcpChannel === 'http-fallback'">刷题直连通道就绪</template>
            <template v-else>正在检测 MCP 通道…</template>
          </div>
          <div class="mcp-desc">
            <template v-if="mcpChannel === 'mcp'">
              工具：<code>{{ mcpToolBanner || 'importPersonalQuestions' }}</code>
            </template>
            <template v-else-if="mcpChannel === 'http-fallback'">
              自动兼容模式 · 已有 {{ subjects.length }} 个个人科目
            </template>
            <template v-else>等待刷题服务响应</template>
          </div>
        </div>
        <button
          type="button"
          class="mcp-refresh"
          :disabled="subjectsLoading"
          title="重新检测 MCP 连接并刷新个人科目"
          @click="loadInitialMeta"
        >
          ↻
        </button>
      </div>
    </header>

    <div class="mode-switch" role="tablist" aria-label="选择 AI 建库类型">
      <button
        type="button"
        role="tab"
        :aria-selected="importMode === 'bank'"
        class="mode-pill"
        :class="{ 'mode-pill--on': importMode === 'bank' }"
        @click="importMode = 'bank'"
      >
        普通题库导入（单选 / 多选 / 判断 / 填空 / 简答）
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="importMode === 'oj'"
        class="mode-pill"
        :class="{ 'mode-pill--on': importMode === 'oj' }"
        @click="importMode = 'oj'"
      >
        编程题 OJ 导入（题面 + 示例/隐藏测试用例）
      </button>
    </div>

    <OjAiImportPanel
      v-if="importMode === 'oj'"
      :models="models"
      :default-model-key="selectedModel"
    />

    <template v-else>
    <div v-if="errorMsg" class="qi-alert" role="alert">
      <span>{{ errorMsg }}</span>
      <button type="button" class="alert-close" @click="errorMsg = null">✕</button>
    </div>

    <!-- ============ 阶段一：文档上传与模型配置 ============ -->
    <section class="qi-card upload-section">
      <div class="section-head">
        <div class="step-badge">01</div>
        <div>
          <h2 class="section-title">上传学习文件并配置 AI 提取参数</h2>
          <p class="section-hint">支持 .pdf / .docx / .doc / .md / .txt / .csv / .json（最大 15MB），既可提取已有试题，也可从笔记自动命题。</p>
        </div>
      </div>

      <div class="upload-grid">
        <!-- 拖拽上传区 -->
        <div
          class="dropzone"
          :class="{ 'dropzone--drag': dragging, 'dropzone--filled': Boolean(pickedFile) }"
          @dragover.prevent="dragging = true"
          @dragleave.prevent="dragging = false"
          @drop.prevent="onDrop"
          @click="fileInputRef?.click()"
        >
          <input
            ref="fileInputRef"
            type="file"
            class="sr-only"
            accept=".pdf,.docx,.doc,.md,.markdown,.txt,.csv,.json"
            @change="onFileChange"
          />

          <template v-if="!pickedFile">
            <div class="drop-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
            </div>
            <p class="drop-title">点击选择或拖拽文件到这里</p>
            <p class="drop-formats">PDF · Word (.docx/.doc) · Markdown · TXT · CSV · JSON</p>
          </template>

          <template v-else>
            <div class="picked-file">
              <div class="picked-badge">{{ pickedFile.name.split('.').pop()?.toUpperCase() || 'FILE' }}</div>
              <div class="picked-info">
                <div class="picked-name">{{ pickedFile.name }}</div>
                <div class="picked-size">{{ formatSize(pickedFile.size) }} · 点击可重新选择</div>
              </div>
              <button type="button" class="picked-clear" @click.stop="clearFile">移除</button>
            </div>
          </template>
        </div>

        <!-- 参数表单 -->
        <div class="config-panel">
          <div class="field-row">
            <label class="field">
              <span class="field-label">识别模型</span>
              <select v-model="selectedModel" class="field-control">
                <option value="">默认推荐模型</option>
                <option v-for="m in models" :key="m.key" :value="m.key">
                  {{ m.name }}{{ m.tag ? ` · ${m.tag}` : '' }}
                </option>
              </select>
            </label>

            <label class="field field--qty">
              <span class="field-label">题量上限</span>
              <select v-model.number="maxQuestions" class="field-control">
                <option v-for="opt in AI_IMPORT_MAX_QUESTION_PRESETS" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </option>
                <option :value="-1">自定义题数…</option>
              </select>
            </label>

            <label v-if="maxQuestions === -1" class="field field--custom">
              <span class="field-label">自定义（1~2000）</span>
              <input
                v-model.number="customMaxQuestions"
                type="number"
                min="1"
                max="2000"
                class="field-control"
              />
            </label>
          </div>

          <label class="field">
            <span class="field-label">AI 提取/命题偏好（可选）</span>
            <input
              v-model="instruction"
              type="text"
              class="field-control"
              placeholder="例如：优先单选与判断，重点覆盖核心概念和易错点，解析尽量简洁"
            />
          </label>

          <label class="auto-commit-toggle">
            <input v-model="autoCommitAfterExtract" type="checkbox" />
            <span>边提取边自动调用刷题 MCP 工具分批入库（中途停止也能保留已完成分片）</span>
          </label>

          <div v-if="autoCommitAfterExtract" class="pre-target-box">
            <div class="target-tabs">
              <button
                type="button"
                class="target-tab"
                :class="{ 'target-tab--on': targetMode === 'new' }"
                @click="targetMode = 'new'"
              >
                自动/新建科目
              </button>
              <button
                type="button"
                class="target-tab"
                :class="{ 'target-tab--on': targetMode === 'existing' }"
                :disabled="!subjects.length"
                @click="targetMode = 'existing'"
              >
                写入已有科目 ({{ subjects.length }})
              </button>
            </div>
            <input
              v-if="targetMode === 'new'"
              v-model="newSubjectName"
              type="text"
              class="field-control"
              placeholder="留空则由 AI 根据文档自动命名个人科目"
              maxlength="64"
            />
            <select
              v-else
              v-model.number="selectedSubjectId"
              class="field-control"
            >
              <option v-for="s in subjects" :key="s.id" :value="s.id">
                {{ s.name }}（现有 {{ s.questionCount }} 题）
              </option>
            </select>
          </div>

          <div class="extract-actions">
            <SpecularButton
              size="md"
              :radius="999"
              :tint="primaryBtn.tint"
              :tint-opacity="1"
              :blur="0"
              :text-color="primaryBtn.textColor"
              :line-color="primaryBtn.lineColor"
              :base-color="primaryBtn.baseColor"
              :intensity="0.88"
              :shine-size="14"
              :shine-fade="40"
              :thickness="1"
              :speed="0.35"
              follow-mouse
              :proximity="180"
              :auto-animate="false"
              :disabled="!pickedFile || extracting"
              @click="runExtract"
            >
              {{ extracting ? 'AI 正在分片解析文档…' : '✦ 开始 AI 智能分片识别' }}
            </SpecularButton>

            <button
              v-if="extracting && jobProgress"
              type="button"
              class="stop-btn"
              :disabled="jobProgress.stopping"
              @click="stopExtract"
            >
              {{ jobProgress.stopping ? '正在停止…' : '■ 停止提取' }}
            </button>

            <span v-if="extracting && !jobProgress" class="extract-tip">
              正在读取文档并切分语义片段…
            </span>
          </div>
        </div>
      </div>

      <!-- 实时分片进度面板 -->
      <div v-if="jobProgress" class="job-progress-card" :class="`job-progress--${jobProgress.status.toLowerCase()}`">
        <div class="jp-head">
          <div class="jp-title">
            <span class="jp-dot" :class="{ 'jp-dot--pulse': jobProgress.status === 'RUNNING' }" />
            <strong>{{ jobStatusText(jobProgress.status, jobProgress.stopping) }}</strong>
            <span class="jp-pct">{{ progressPercent }}%</span>
          </div>
          <span class="jp-time">已耗时 {{ jobProgress.elapsedSec }}s</span>
        </div>

        <div class="jp-track">
          <div class="jp-bar" :style="{ width: `${progressPercent}%` }" />
        </div>

        <div class="jp-stats">
          <span>分片进度 <b>{{ jobProgress.completedChunks }} / {{ jobProgress.totalChunks }}</b></span>
          <span>已提取 <b>{{ jobProgress.extractedCount }}</b> 题</span>
          <span v-if="jobProgress.dedupedCount > 0">已去重 <b>{{ jobProgress.dedupedCount }}</b> 题</span>
          <span v-if="jobProgress.autoCommit || jobProgress.savedCount > 0" class="jp-saved">
            已安全入库 <b>{{ jobProgress.savedCount }}</b> 题
            <template v-if="jobProgress.subjectName">（「{{ jobProgress.subjectName }}」）</template>
          </span>
          <span v-if="jobProgress.failedChunks > 0" class="jp-warn">
            失败分片 <b>{{ jobProgress.failedChunks }}</b>
          </span>
        </div>
      </div>
    </section>

    <!-- ============ 阶段三：MCP 入库成功回执（置顶展示更清晰） ============ -->
    <section v-if="commitResult" class="qi-card receipt-card">
      <div class="receipt-top">
        <div class="receipt-icon">✓</div>
        <div class="receipt-main">
          <div class="receipt-badges">
            <span class="via-pill" :class="`via-pill--${commitResult.via === 'mcp' ? 'mcp' : 'http'}`">
              {{ commitResult.via === 'mcp' ? '⚡ 通过刷题 MCP 工具入库' : 'HTTP 兼容接口入库' }}
            </span>
            <code v-if="commitResult.mcpToolName" class="tool-code">{{ commitResult.mcpToolName }}</code>
            <span v-if="commitResult.batchId" class="batch-tag">批次 #{{ commitResult.batchId }}</span>
          </div>
          <h3>
            成功写入 {{ commitResult.savedCount }} 道题目到个人科目「{{ commitResult.subjectName }}」
          </h3>
          <p v-if="commitResult.failedCount > 0" class="receipt-warn">
            有 {{ commitResult.failedCount }} 道题未通过校验被跳过：{{ commitResult.errors.slice(0, 2).join('；') }}
          </p>
        </div>
      </div>

      <div class="receipt-actions">
        <button type="button" class="cta-btn cta-btn--accent" @click="goPractice('memorize')">
          ✦ 立即背题翻卡
        </button>
        <button type="button" class="cta-btn" @click="goPractice('seq')">
          开始顺序刷题 →
        </button>
        <button type="button" class="cta-btn cta-btn--share" @click="openCommitShareModal">
          ↑ {{ shareActionButtonLabel(commitShareStatus) }}
        </button>
        <button type="button" class="cta-btn cta-btn--ghost" @click="goManage">
          前往我的题库管理
        </button>
      </div>
      <p v-if="commitShareNotice" class="receipt-share-notice">{{ commitShareNotice }}</p>
    </section>

    <!-- ============ 阶段二：预览、编辑与 MCP 落库 ============ -->
    <section v-if="extractResult" class="qi-card preview-section">
      <div class="preview-header">
        <div class="section-head">
          <div class="step-badge">02</div>
          <div>
            <h2 class="section-title">
              识别到 {{ draftItems.length }} 道规范题目
              <span class="file-chip">{{ extractResult.fileName }}</span>
            </h2>
            <p class="section-hint">
              已提取 {{ extractResult.extractedChars }} 字符
              <template v-if="extractResult.truncated">（超长部分已按行截断）</template>
              · 模型：{{ extractResult.modelUsed }}
            </p>
          </div>
        </div>

        <div class="commit-bar">
          <div class="target-tabs">
            <button
              type="button"
              class="target-tab"
              :class="{ 'target-tab--on': targetMode === 'new' }"
              @click="targetMode = 'new'"
            >
              新建个人科目
            </button>
            <button
              type="button"
              class="target-tab"
              :class="{ 'target-tab--on': targetMode === 'existing' }"
              :disabled="!subjects.length"
              @click="targetMode = 'existing'"
            >
              写入已有科目 ({{ subjects.length }})
            </button>
          </div>

          <input
            v-if="targetMode === 'new'"
            v-model="newSubjectName"
            type="text"
            class="field-control target-input"
            placeholder="输入新建个人科目名称"
            maxlength="64"
          />
          <select
            v-else
            v-model.number="selectedSubjectId"
            class="field-control target-input"
          >
            <option v-for="s in subjects" :key="s.id" :value="s.id">
              {{ s.name }}（现有 {{ s.questionCount }} 题）
            </option>
          </select>

          <SpecularButton
            size="md"
            :radius="999"
            :tint="commitBtn.tint"
            :tint-opacity="1"
            :blur="0"
            :text-color="commitBtn.textColor"
            :line-color="commitBtn.lineColor"
            :base-color="commitBtn.baseColor"
            :intensity="0.88"
            :shine-size="14"
            :shine-fade="40"
            :thickness="1"
            :speed="0.35"
            follow-mouse
            :proximity="180"
            :auto-animate="false"
            :disabled="committing || !selectedDrafts.length"
            @click="runCommit"
          >
            {{ committing ? '正在通过 MCP 入库…' : `⚡ MCP 写入个人题库 (${selectedDrafts.length})` }}
          </SpecularButton>
        </div>
      </div>

      <div v-if="extractResult.warnings.length" class="warn-strip">
        <strong>规范化提示：</strong>{{ extractResult.warnings.join('；') }}
      </div>

      <!-- 批量勾选 + 大列表筛选栏 -->
      <div class="select-bar">
        <label class="select-all">
          <input
            type="checkbox"
            :checked="allSelected"
            @change="toggleAll(($event.target as HTMLInputElement).checked)"
          />
          <span>全选（已选 {{ selectedDrafts.length }} / {{ draftItems.length }} 题）</span>
        </label>

        <div class="filter-bar">
          <select v-model.number="filterType" class="filter-select">
            <option :value="0">全部题型</option>
            <option v-for="t in AI_QUESTION_TYPE_OPTIONS" :key="t.value" :value="t.value">
              {{ t.label }}
            </option>
          </select>
          <input
            v-model="filterKeyword"
            type="search"
            class="filter-input"
            placeholder="搜索题干 / 知识点…"
          />
        </div>
      </div>

      <!-- 题目卡片列表（自动分页，避免大题库渲染卡顿） -->
      <div class="q-list">
        <article
          v-for="{ item, displayNo } in pagedDrafts"
          :key="item.uid"
          class="q-item"
          :class="{ 'q-item--unchecked': !item.selected }"
        >
          <div class="q-item-top">
            <label class="q-check">
              <input v-model="item.selected" type="checkbox" />
              <span class="q-num">#{{ String(displayNo).padStart(2, '0') }}</span>
            </label>

            <span class="q-badge">{{ typeLabel(item.data.type) }}</span>
            <span class="q-diff" :class="`q-diff--${item.data.difficulty}`">
              {{ difficultyLabel(item.data.difficulty) }}
            </span>
            <span v-for="t in item.data.tags" :key="t" class="q-tag">{{ t }}</span>

            <div class="q-item-ops">
              <button
                type="button"
                class="mini-btn"
                @click="item.editing ? (syncDraftEdits(item), item.editing = false) : (item.editing = true)"
              >
                {{ item.editing ? '完成编辑' : '编辑' }}
              </button>
              <button type="button" class="mini-btn mini-btn--danger" @click="removeDraft(item.uid)">
                删除
              </button>
            </div>
          </div>

          <!-- 展示态 -->
          <template v-if="!item.editing">
            <p class="q-stem">{{ item.data.title }}</p>

            <div v-if="item.data.options.length" class="q-opts">
              <div
                v-for="opt in item.data.options"
                :key="opt.optionKey"
                class="q-opt"
                :class="{
                  'q-opt--correct': formatStudyAnswer(item.data).correctKeys.includes(opt.optionKey.toUpperCase()),
                }"
              >
                <span class="q-opt-k">{{ opt.optionKey }}</span>
                <span>{{ opt.content }}</span>
              </div>
            </div>

            <div class="q-meta-footer">
              <div class="q-ans">
                <span class="meta-k">答案</span>
                <strong>{{ formatStudyAnswer(item.data).headline }}</strong>
                <span v-if="item.data.type === 5" class="essay-ans">
                  {{ formatStudyAnswer(item.data).details[0] }}
                </span>
              </div>
              <div v-if="item.data.analysis" class="q-ana">
                <span class="meta-k">解析</span>
                <span>{{ item.data.analysis }}</span>
              </div>
            </div>
          </template>

          <!-- 行内编辑态 -->
          <div v-else class="q-editor">
            <div class="editor-row">
              <label class="field field--narrow">
                <span class="field-label">题型</span>
                <select
                  v-model.number="item.data.type"
                  class="field-control"
                  @change="onDraftTypeChange(item)"
                >
                  <option v-for="t in AI_QUESTION_TYPE_OPTIONS" :key="t.value" :value="t.value">
                    {{ t.label }}
                  </option>
                </select>
              </label>

              <label class="field field--narrow">
                <span class="field-label">难度</span>
                <select v-model.number="item.data.difficulty" class="field-control">
                  <option :value="1">简单</option>
                  <option :value="2">中等</option>
                  <option :value="3">困难</option>
                </select>
              </label>

              <label class="field">
                <span class="field-label">标签（逗号分隔）</span>
                <input v-model="item.tagsDraft" type="text" class="field-control" @blur="syncDraftEdits(item)" />
              </label>
            </div>

            <label class="field">
              <span class="field-label">题干</span>
              <textarea v-model="item.data.title" rows="3" class="field-control" />
            </label>

            <div v-if="item.data.type === 1 || item.data.type === 2" class="editor-opts">
              <div class="editor-opts-head">
                <span class="field-label">选项</span>
                <button type="button" class="mini-btn" @click="addOption(item)">+ 添加选项</button>
              </div>
              <div v-for="(opt, oi) in item.data.options" :key="opt.optionKey" class="editor-opt-row">
                <span class="q-opt-k">{{ opt.optionKey }}</span>
                <input v-model="opt.content" type="text" class="field-control" />
                <button
                  v-if="item.data.options.length > 2"
                  type="button"
                  class="mini-btn mini-btn--danger"
                  @click="removeOption(item, oi)"
                >
                  ✕
                </button>
              </div>
            </div>

            <label class="field">
              <span class="field-label">
                正确答案
                <small>
                  ({{
                    item.data.type === 1 ? '单选填字母如 A' :
                    item.data.type === 2 ? '多选填字母如 A,C' :
                    item.data.type === 3 ? '判断填 true 或 false' :
                    item.data.type === 4 ? '多个空用 | 分隔' : '填写参考答案文本'
                  }})
                </small>
              </span>
              <input v-model="item.answerDraft" type="text" class="field-control" @blur="syncDraftEdits(item)" />
            </label>

            <label class="field">
              <span class="field-label">题目解析</span>
              <textarea v-model="item.data.analysis" rows="2" class="field-control" />
            </label>
          </div>
        </article>
      </div>

      <div v-if="totalPages > 1" class="pager-bar">
        <button
          type="button"
          class="mini-btn"
          :disabled="currentPage <= 1"
          @click="currentPage--"
        >
          ← 上一页
        </button>
        <span class="pager-info">
          第 {{ currentPage }} / {{ totalPages }} 页（当前筛选共 {{ filteredDrafts.length }} 题，每页 {{ PAGE_SIZE }} 题）
        </span>
        <button
          type="button"
          class="mini-btn"
          :disabled="currentPage >= totalPages"
          @click="currentPage++"
        >
          下一页 →
        </button>
      </div>
    </section>
    </template>

    <ShareSubmitModal
      :open="commitShareOpen"
      resource-type="SUBJECT"
      :resource-id="commitResult?.subjectId ?? null"
      :resource-title="commitResult?.subjectName ?? ''"
      :share-status="commitShareStatus"
      @close="commitShareOpen = false"
      @updated="onCommitShareUpdated"
    />
  </section>
</template>

<style scoped>
.qi-page {
  width: 100%;
  max-width: 1240px;
  margin: 0 auto;
  padding: 6px 24px 48px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  box-sizing: border-box;
}

/* ============ 顶部横栏 ============ */
.mode-switch {
  display: inline-flex;
  align-self: flex-start;
  flex-wrap: wrap;
  gap: 6px;
  padding: 5px;
  border-radius: 999px;
  border: 1px solid var(--divider, rgba(148, 163, 184, 0.24));
  background: var(--glass-bg, rgba(15, 23, 42, 0.55));
}

.mode-pill {
  height: 34px;
  padding: 0 16px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
  transition: all 150ms ease;
}

.mode-pill--on {
  background: #34d399;
  color: #052e16;
}

.qi-hero {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px 24px;
}

.qi-hero-copy {
  flex: 1 1 260px;
  min-width: 0;
}

.qi-eyebrow {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: var(--ai-accent);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  margin-bottom: 6px;
}

.qi-title {
  margin: 0;
  font-size: 28px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.qi-sub {
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.65;
  color: var(--text-muted);
  max-width: 660px;
}

.qi-sub b {
  color: var(--text);
}

.mcp-status-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-radius: 16px;
  border: 1px solid var(--border);
  background: var(--ai-surface);
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}

.mcp-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #94a3b8;
  flex: none;
}

.mcp-status-card--mcp .mcp-dot {
  background: #34d399;
  box-shadow: 0 0 0 4px rgba(52, 211, 153, 0.2);
}

.mcp-status-card--http-fallback .mcp-dot {
  background: #38bdf8;
  box-shadow: 0 0 0 4px rgba(56, 189, 248, 0.2);
}

.mcp-meta {
  flex: 1;
  min-width: 0;
}

.mcp-label {
  font-size: 13px;
  font-weight: 750;
  color: var(--text);
}

.mcp-desc {
  font-size: 11.5px;
  color: var(--text-muted);
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mcp-desc code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--ai-accent);
}

.mcp-refresh {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--ai-surface-2);
  color: var(--text-muted);
  cursor: pointer;
}

.mcp-refresh:hover {
  color: var(--text);
  border-color: var(--border-strong);
}

.qi-alert {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-radius: 14px;
  background: var(--p-error-bg);
  color: var(--p-error-fg);
  border: 1px solid color-mix(in srgb, var(--p-error-fg) 30%, transparent);
  font-size: 13.5px;
  font-weight: 600;
}

.alert-close {
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 14px;
}

/* ============ 通用卡片容器 ============ */
.qi-card {
  padding: 24px 26px;
  border-radius: 22px;
  border: 1px solid var(--border);
  background: var(--ai-surface);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.08);
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.section-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.step-badge {
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: 10px;
  background: var(--ai-accent-soft);
  color: var(--ai-accent);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12.5px;
  font-weight: 800;
  display: grid;
  place-items: center;
}

.section-title {
  margin: 0;
  font-size: 17px;
  font-weight: 750;
  color: var(--text);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.section-hint {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-muted);
}

/* ============ 上传与参数配置 ============ */
.upload-grid {
  display: grid;
  grid-template-columns: minmax(min(260px, 100%), 1fr) minmax(min(300px, 100%), 1.25fr);
  gap: 20px;
  align-items: stretch;
}

.dropzone {
  border: 1.5px dashed var(--border-strong);
  border-radius: 18px;
  background: var(--ai-surface-2);
  padding: 28px 22px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  cursor: pointer;
  transition: all 160ms ease;
  min-height: 196px;
}

.dropzone:hover,
.dropzone--drag {
  border-color: var(--ai-accent);
  background: var(--ai-accent-soft);
}

.dropzone--filled {
  border-style: solid;
  border-color: color-mix(in srgb, var(--ai-accent) 45%, var(--border));
}

.drop-icon {
  width: 52px;
  height: 52px;
  border-radius: 16px;
  background: var(--ai-surface);
  border: 1px solid var(--border);
  color: var(--ai-accent);
  display: grid;
  place-items: center;
  margin-bottom: 12px;
}

.drop-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--text);
}

.drop-formats {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--text-muted);
}

.picked-file {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 14px;
  text-align: left;
  padding: 12px 14px;
  border-radius: 14px;
  background: var(--ai-surface);
  border: 1px solid var(--border);
}

.picked-badge {
  flex: none;
  padding: 8px 11px;
  border-radius: 11px;
  background: var(--ai-accent-soft);
  color: var(--ai-accent);
  font-size: 11.5px;
  font-weight: 800;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.picked-info {
  flex: 1;
  min-width: 0;
}

.picked-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.picked-size {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 2px;
}

.picked-clear {
  flex: none;
  padding: 6px 11px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.picked-clear:hover {
  color: var(--p-error-fg);
  border-color: var(--p-error-fg);
}

.config-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
  justify-content: space-between;
}

.field-row {
  display: flex;
  gap: 12px;
}

.field {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field--narrow {
  flex: 0 0 148px;
}

.field--qty {
  flex: 0 0 218px;
}

.field--custom {
  flex: 0 0 132px;
}

.pre-target-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: 14px;
  background: var(--ai-surface-2);
  border: 1px solid var(--border);
}

.stop-btn {
  padding: 9px 16px;
  border-radius: 999px;
  border: 1px solid rgba(248, 113, 113, 0.45);
  background: rgba(239, 68, 68, 0.14);
  color: #f87171;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: background 150ms ease, opacity 150ms ease;
}

.stop-btn:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.24);
}

.stop-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.job-progress-card {
  margin-top: 16px;
  padding: 14px 16px;
  border-radius: 16px;
  background: var(--ai-surface-2);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.job-progress--completed {
  border-color: rgba(52, 211, 153, 0.45);
}

.job-progress--partial,
.job-progress--cancelled {
  border-color: rgba(251, 191, 36, 0.45);
}

.job-progress--failed {
  border-color: rgba(248, 113, 113, 0.48);
}

.jp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.jp-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  color: var(--text);
}

.jp-dot {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  background: var(--ai-accent);
}

.jp-dot--pulse {
  box-shadow: 0 0 0 4px var(--ai-accent-soft);
  animation: jpPulse 1.4s ease-in-out infinite;
}

@keyframes jpPulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.85); }
}

.jp-pct {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 800;
  background: var(--ai-accent-soft);
  color: var(--ai-accent);
}

.jp-time {
  font-size: 12px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.jp-track {
  width: 100%;
  height: 8px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.18);
  overflow: hidden;
}

.jp-bar {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--ai-accent), #34d399);
  transition: width 260ms ease;
}

.jp-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  font-size: 12.5px;
  color: var(--text-muted);
}

.jp-stats b {
  color: var(--text);
}

.jp-saved b {
  color: #34d399;
}

.jp-warn b {
  color: #f87171;
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.filter-select,
.filter-input {
  padding: 6px 10px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--ai-surface-2);
  color: var(--text);
  font: inherit;
  font-size: 12.5px;
  outline: none;
}

.filter-input {
  width: min(190px, 100%);
  flex: 1 1 140px;
  min-width: 0;
}

.pager-bar {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.pager-info {
  font-size: 12.5px;
  color: var(--text-muted);
}

.field-label {
  font-size: 12.5px;
  font-weight: 650;
  color: var(--text-muted);
}

.field-label small {
  font-weight: 500;
  opacity: 0.85;
}

.field-control {
  width: 100%;
  padding: 10px 13px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--ai-surface-2);
  color: var(--text);
  font: inherit;
  font-size: 13.5px;
  outline: none;
  box-sizing: border-box;
  transition: border-color 150ms ease, box-shadow 150ms ease;
}

.field-control:focus {
  border-color: var(--ai-accent);
  box-shadow: 0 0 0 3px var(--ai-accent-soft);
}

.auto-commit-toggle {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 13px;
  color: var(--text-muted);
  cursor: pointer;
}

.auto-commit-toggle input {
  width: 16px;
  height: 16px;
  accent-color: var(--ai-accent);
}

.extract-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.extract-tip {
  font-size: 12.5px;
  color: var(--ai-accent);
}

/* ============ 入库回执卡 ============ */
.receipt-card {
  border-color: rgba(52, 211, 153, 0.42);
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.11), var(--ai-surface) 58%);
}

.receipt-top {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.receipt-icon {
  flex: none;
  width: 42px;
  height: 42px;
  border-radius: 13px;
  background: #10b981;
  color: #052e16;
  font-size: 20px;
  font-weight: 900;
  display: grid;
  place-items: center;
}

.receipt-main h3 {
  margin: 6px 0 0;
  font-size: 18px;
  color: var(--text);
}

.receipt-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.via-pill {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 800;
}

.via-pill--mcp {
  background: rgba(16, 185, 129, 0.2);
  color: #34d399;
}

.via-pill--http {
  background: rgba(56, 189, 248, 0.18);
  color: #38bdf8;
}

.tool-code,
.batch-tag {
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 7px;
  background: var(--ai-surface-2);
  border: 1px solid var(--border);
  color: var(--text-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.receipt-warn {
  margin: 6px 0 0;
  font-size: 13px;
  color: #f59e0b;
}

.receipt-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.cta-btn {
  height: 38px;
  padding: 0 18px;
  border-radius: 999px;
  border: 1px solid var(--border-strong);
  background: var(--ai-surface);
  color: var(--text);
  font: inherit;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
  transition: all 150ms ease;
}

.cta-btn:hover {
  border-color: var(--ai-accent);
  transform: translateY(-1px);
}

.cta-btn--accent {
  background: #34d399;
  border-color: #34d399;
  color: #052e16;
}

.cta-btn--share {
  border-color: rgba(56, 189, 248, 0.48);
  background: rgba(56, 189, 248, 0.16);
  color: #0284c7;
}

:global([data-theme='dark']) .cta-btn--share {
  color: #38bdf8;
}

.receipt-share-notice {
  margin: 0;
  font-size: 12.5px;
  color: #10b981;
}

.cta-btn--ghost {
  background: transparent;
  color: var(--text-muted);
}

/* ============ 预览与审核区 ============ */
.preview-header {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.file-chip {
  font-size: 12px;
  font-weight: 600;
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--ai-surface-2);
  border: 1px solid var(--border);
  color: var(--text-muted);
}

.commit-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 14px 16px;
  border-radius: 16px;
  background: var(--ai-surface-2);
  border: 1px solid var(--border);
}

.target-tabs {
  display: inline-flex;
  padding: 3px;
  border-radius: 999px;
  background: var(--ai-surface);
  border: 1px solid var(--border);
  gap: 3px;
}

.target-tab {
  height: 30px;
  padding: 0 13px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
}

.target-tab--on {
  background: var(--ai-accent);
  color: #ffffff;
}

.target-tab:disabled {
  opacity: 0.45;
  cursor: default;
}

.target-input {
  flex: 1 1 180px;
  min-width: 0;
  background: var(--ai-surface);
}

.warn-strip {
  padding: 10px 14px;
  border-radius: 12px;
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.3);
  color: #f59e0b;
  font-size: 12.5px;
}

.select-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border);
}

.select-all {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text);
  cursor: pointer;
}

.select-all input {
  width: 16px;
  height: 16px;
  accent-color: var(--ai-accent);
}

.select-hint {
  font-size: 12px;
  color: var(--text-muted);
}

.q-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.q-item {
  padding: 18px 20px;
  border-radius: 16px;
  border: 1px solid var(--border);
  background: var(--ai-surface-2);
  display: flex;
  flex-direction: column;
  gap: 12px;
  transition: opacity 150ms ease, border-color 150ms ease;
}

.q-item--unchecked {
  opacity: 0.55;
}

.q-item-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.q-check {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
}

.q-check input {
  width: 16px;
  height: 16px;
  accent-color: var(--ai-accent);
}

.q-num {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
  font-weight: 800;
  color: var(--text);
}

.q-badge {
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--ai-accent-soft);
  color: var(--ai-accent);
  font-size: 12px;
  font-weight: 700;
}

.q-diff {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
}

.q-diff--1 { background: rgba(34, 197, 94, 0.14); color: #22c55e; }
.q-diff--2 { background: rgba(245, 158, 11, 0.14); color: #f59e0b; }
.q-diff--3 { background: rgba(239, 68, 68, 0.14); color: #ef4444; }

.q-tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--ai-surface);
  border: 1px solid var(--border);
  font-size: 11.5px;
  color: var(--text-muted);
}

.q-item-ops {
  margin-left: auto;
  display: flex;
  gap: 6px;
}

.mini-btn {
  height: 28px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--ai-surface);
  color: var(--text-muted);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.mini-btn:hover {
  color: var(--text);
  border-color: var(--border-strong);
}

.mini-btn--danger:hover {
  color: var(--p-error-fg);
  border-color: var(--p-error-fg);
}

.q-stem {
  margin: 0;
  font-size: 15.5px;
  font-weight: 600;
  line-height: 1.72;
  color: var(--text);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.q-opts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr));
  gap: 8px;
}

.q-opt {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 9px 12px;
  border-radius: 11px;
  border: 1px solid var(--border);
  background: var(--ai-surface);
  font-size: 13.5px;
  color: var(--text);
  min-width: 0;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.q-opt--correct {
  border-color: rgba(52, 211, 153, 0.55);
  background: rgba(16, 185, 129, 0.1);
}

.q-opt-k {
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  display: grid;
  place-items: center;
  font-size: 11.5px;
  font-weight: 800;
  background: var(--ai-surface-2);
  border: 1px solid var(--border-strong);
}

.q-opt--correct .q-opt-k {
  background: #34d399;
  border-color: #34d399;
  color: #052e16;
}

.q-meta-footer {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
  font-size: 13.5px;
}

.q-ans,
.q-ana {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
  line-height: 1.65;
  color: var(--text-muted);
  word-break: break-word;
  overflow-wrap: anywhere;
}

.q-ans strong {
  color: #34d399;
  font-weight: 800;
}

.essay-ans {
  color: var(--text);
  white-space: pre-wrap;
}

.meta-k {
  flex: none;
  font-size: 11.5px;
  font-weight: 700;
  padding: 1px 7px;
  border-radius: 6px;
  background: var(--ai-surface);
  border: 1px solid var(--border);
  color: var(--text-muted);
}

/* ============ 行内编辑器 ============ */
.q-editor {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: 14px;
  background: var(--ai-surface);
  border: 1px solid var(--border);
}

.editor-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.editor-opts {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.editor-opts-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.editor-opt-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.editor-opt-row .field-control {
  flex: 1 1 160px;
  min-width: 0;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
}

@media (max-width: 960px) {
  .qi-page {
    padding: 6px 14px 36px;
  }
  .qi-card {
    padding: 16px;
    border-radius: 16px;
  }
  .q-item {
    padding: 14px;
  }
  .mcp-status-card {
    width: 100%;
  }
  .upload-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .field-row {
    flex-direction: column;
  }
  .field--narrow,
  .field--qty,
  .field--custom {
    flex: 1 1 auto;
  }
  .target-tabs {
    flex-wrap: wrap;
    max-width: 100%;
  }
  .receipt-top {
    flex-wrap: wrap;
  }
}
</style>
