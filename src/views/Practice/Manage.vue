<!-- src/views/Practice/Manage.vue -->
<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import JellyRadio, { type JellyRadioItem } from '../../components/JellyRadio.vue'
import EmptyState from '../../components/practice/EmptyState.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import ShareStatusBadge from '../../components/practice/ShareStatusBadge.vue'
import ShareSubmitModal from '../../components/practice/ShareSubmitModal.vue'
import SubjectDeleteModal, { type DeleteSubjectCandidate } from '../../components/practice/SubjectDeleteModal.vue'
import ImportPanel from '../../components/practice/manage/ImportPanel.vue'
import OjManageTab from '../../components/practice/manage/OjManageTab.vue'
import PaperPackModal from '../../components/practice/manage/PaperPackModal.vue'
import QuestionEditorModal from '../../components/practice/manage/QuestionEditorModal.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import BorderGlow from '../../components/vuebits/BorderGlow.vue'
import { useTheme } from '../../composables/useTheme'
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  formatAnswerSummary,
  type MyPaper,
  type MyQuestion,
  type MySubject,
  type PaperPackPayload,
  type QuestionSavePayload,
  type UploadImportPayload,
} from '../../api/practice/manage'
import { usePracticeManage } from '../../composables/usePracticeManage'
import { useSubjects } from '../../composables/useSubjects'
import { usePracticeStore } from '../../stores/practice'
import {
  shareActionButtonLabel,
  shareStatusTone,
  type ShareStatusResult,
} from '../../api/practice/shareReview'
import { errorText } from '../../api/practice/errors'
import { deleteSubject, formatDeleteSummaryMessage } from '../../api/practice/subject'
import { formatDateTime } from '../../utils/datetime'

type TabKey = 'import' | 'questions' | 'oj' | 'batches' | 'collections'

const route = useRoute()
const router = useRouter()
const theme = useTheme()
const practiceStore = usePracticeStore()
const { reload: reloadPublicSubjects } = useSubjects()
const m = usePracticeManage()

function resolveTabFromQuery(raw: unknown): TabKey {
  if (raw === 'questions' || raw === 'oj' || raw === 'batches' || raw === 'collections') {
    return raw
  }
  return 'import'
}

const activeTab = ref<TabKey>(resolveTabFromQuery(route.query.tab))

watch(
  () => route.query.tab,
  next => {
    if (next) activeTab.value = resolveTabFromQuery(next)
  },
)

watch(
  () => route.query.shareSubjectId,
  next => {
    const shareId = Number(Array.isArray(next) ? next[0] : next)
    if (Number.isInteger(shareId) && shareId > 0) {
      void openSubjectShareById(shareId)
    }
  },
)

const tabItems = computed<JellyRadioItem[]>(() => [
  { value: 'import', label: '上传导入' },
  { value: 'questions', label: `题目管理 (${m.questionPage.total})` },
  { value: 'oj', label: '编程题 OJ' },
  { value: 'batches', label: `导入记录 (${m.batchPage.total})` },
  { value: 'collections', label: `科目与套卷 (${m.subjects.value.length}/${m.paperPage.total})` },
])

const headGlow = computed(() =>
  theme.value === 'dark'
    ? { bg: '#0d101c', glowColor: '266 84 68', colors: ['#a78bfa', '#38bdf8', '#34d399'] }
    : { bg: '#ffffff', glowColor: '266 72 52', colors: ['#7c3aed', '#0284c7', '#10b981'] },
)

const radioPalette = computed(() =>
  theme.value === 'dark'
    ? { chip: 'rgba(255, 255, 255, 0.05)', active: '#a78bfa', text: '#a1a1aa', activeText: '#09090b' }
    : { chip: 'rgba(24, 24, 27, 0.06)', active: '#7c3aed', text: '#52525b', activeText: '#ffffff' },
)

function onTabChange(val: string): void {
  if (val === 'import' || val === 'questions' || val === 'oj' || val === 'batches' || val === 'collections') {
    activeTab.value = val
  }
}

// ---- 个人科目共享审核弹窗 ----
const shareSubjectModalOpen = ref(false)
const shareSubjectTarget = ref<MySubject | null>(null)

const selectedQuestionSubject = computed<MySubject | null>(() => {
  const sid = m.questionFilter.subjectId
  if (sid == null) return null
  return m.subjects.value.find(s => s.id === sid) ?? null
})

const shareSubjectDisabledReason = computed<string | null>(() => {
  const s = shareSubjectTarget.value
  if (!s) return null
  if (s.status !== 1) return '该个人科目当前处于停用状态，请先在「科目与套卷」中启用后再上传至公共题库'
  if (s.questionCount <= 0) return '该个人科目下暂无题目，请先导入或新增至少 1 道启用题目后再上传至公共题库'
  return null
})

function findSubjectById(subjectId: number | null | undefined): MySubject | null {
  if (subjectId == null) return null
  return m.subjects.value.find(s => s.id === subjectId) ?? null
}

function openSubjectShareModal(s: MySubject): void {
  shareSubjectTarget.value = s
  shareSubjectModalOpen.value = true
}

async function openSubjectShareById(subjectId: number): Promise<void> {
  let target = findSubjectById(subjectId)
  if (!target) {
    await m.loadSubjects()
    target = findSubjectById(subjectId)
  }
  if (!target) {
    m.error.value = '未找到对应的个人科目，可能已被删除'
    return
  }
  openSubjectShareModal(target)
}

function openQuickShareEntry(): void {
  if (m.subjects.value.length === 1) {
    openSubjectShareModal(m.subjects.value[0]!)
    return
  }
  activeTab.value = 'collections'
}

function onSubjectShareUpdated(res: ShareStatusResult): void {
  if (shareSubjectTarget.value && shareSubjectTarget.value.id === res.resourceId) {
    shareSubjectTarget.value = {
      ...shareSubjectTarget.value,
      shareStatus: res.shareStatus,
      submitNote: res.submitNote,
      reviewNote: res.reviewNote,
      submittedAt: res.submittedAt,
      reviewedAt: res.reviewedAt,
    }
  }
  m.notice.value = res.shareStatus === 'PENDING'
    ? '已提交管理员审核，审核通过后该科目将自动上传至全站公共题库'
    : '个人科目共享状态已更新'
  void Promise.all([m.loadSubjects(), reloadPublicSubjects()])
}

// ---- 题目编辑与打包弹窗 ----
const editorOpen = ref(false)
const editingQuestion = ref<MyQuestion | null>(null)
const packOpen = ref(false)

// ---- 个人科目表单与安全删除弹窗 ----
const subjectModalOpen = ref(false)
const editingSubject = ref<MySubject | null>(null)
const subjectForm = reactive({ name: '', description: '', status: 1 })
const deleteSubjectModalOpen = ref(false)
const deleteSubjectTarget = ref<DeleteSubjectCandidate | null>(null)
const deleteSubjectBusy = ref(false)
const deleteSubjectError = ref<string | null>(null)

// ---- 个人套卷编辑弹窗 ----
const paperModalOpen = ref(false)
const editingPaper = ref<MyPaper | null>(null)
const paperForm = reactive({
  title: '',
  durationMinutes: 60,
  description: '',
  status: 1,
})

const selectedQuestions = computed(() => {
  const idSet = new Set(m.selectedQuestionIds.value)
  return m.questions.value.filter(q => idSet.has(q.questionId))
})

const allCurrentSelected = computed(() =>
  m.questions.value.length > 0
  && m.questions.value.every(q => m.selectedQuestionIds.value.includes(q.questionId)),
)

onMounted(async () => {
  await m.refreshAll()
  const rawShareId = route.query.shareSubjectId
  const shareId = Number(Array.isArray(rawShareId) ? rawShareId[0] : rawShareId)
  if (Number.isInteger(shareId) && shareId > 0) {
    await openSubjectShareById(shareId)
  }
})

function goDrillSubject(subjectId: number): void {
  practiceStore.setSubject(subjectId)
  void router.push({ name: 'practice-drill' })
}

async function onUpload(payload: UploadImportPayload): Promise<void> {
  await m.handleUpload(payload)
}

function viewBatchQuestions(batchId: number, subjectId: number): void {
  m.questionFilter.subjectId = subjectId
  m.questionFilter.batchId = batchId
  m.questionFilter.pageNum = 1
  activeTab.value = 'questions'
  void m.loadQuestions()
}

function viewPapersBySubject(subjectId: number): void {
  m.paperFilter.subjectId = subjectId
  m.paperFilter.pageNum = 1
  activeTab.value = 'collections'
  void m.loadPapers()
}

// ---- 题目筛选与选择 ----
function applyQuestionFilter(): void {
  m.questionFilter.pageNum = 1
  void m.loadQuestions()
}

function clearBatchFilter(): void {
  m.questionFilter.batchId = null
  applyQuestionFilter()
}

function goQuestionPage(delta: number): void {
  const next = m.questionFilter.pageNum + delta
  if (next < 1 || next > Math.max(1, m.questionPage.pages)) return
  m.questionFilter.pageNum = next
  void m.loadQuestions()
}

function toggleSelectAll(): void {
  if (allCurrentSelected.value) {
    m.selectedQuestionIds.value = []
  } else {
    m.selectedQuestionIds.value = m.questions.value.map(q => q.questionId)
  }
}

function toggleSelectOne(id: number): void {
  if (m.selectedQuestionIds.value.includes(id)) {
    m.selectedQuestionIds.value = m.selectedQuestionIds.value.filter(v => v !== id)
  } else {
    m.selectedQuestionIds.value = [...m.selectedQuestionIds.value, id]
  }
}

function openCreateQuestion(): void {
  if (m.subjects.value.length === 0) {
    m.error.value = '请先创建一个个人科目，或直接上传文档自动建科'
    return
  }
  editingQuestion.value = null
  editorOpen.value = true
}

function openEditQuestion(q: MyQuestion): void {
  editingQuestion.value = q
  editorOpen.value = true
}

async function onSaveQuestion(id: number | null, payload: QuestionSavePayload): Promise<void> {
  const ok = await m.saveQuestion(id, payload)
  if (ok) editorOpen.value = false
}

async function onToggleQuestionStatus(q: MyQuestion): Promise<void> {
  await m.saveQuestion(q.questionId, {
    subjectId: q.subjectId,
    type: q.type,
    title: q.title,
    options: q.options.map(o => ({ optionKey: o.optionKey, content: o.content })),
    answerJson: q.answerJson,
    analysis: q.analysis,
    difficulty: q.difficulty,
    tags: q.tags,
    status: q.status === 1 ? 0 : 1,
  })
}

async function onDeleteOneQuestion(q: MyQuestion): Promise<void> {
  if (!window.confirm(`确认删除题目「${q.title.slice(0, 28)}」吗？`)) return
  await m.removeQuestion(q.questionId)
}

async function onBatchDelete(): Promise<void> {
  if (m.selectedQuestionIds.value.length === 0) return
  if (!window.confirm(`确认批量删除已勾选的 ${m.selectedQuestionIds.value.length} 道题目吗？`)) return
  await m.removeSelectedQuestions()
}

async function onConfirmPack(payload: PaperPackPayload): Promise<void> {
  const ok = await m.createPaperFromSelection(payload)
  if (ok) {
    packOpen.value = false
    activeTab.value = 'collections'
  }
}

// ---- 导入批次 ----
function goBatchPage(delta: number): void {
  const next = m.batchFilter.pageNum + delta
  if (next < 1 || next > Math.max(1, m.batchPage.pages)) return
  m.batchFilter.pageNum = next
  void m.loadBatches()
}

async function onDeleteBatch(batchId: number, deleteQuestions: boolean): Promise<void> {
  const msg = deleteQuestions
    ? '确认撤回本次导入？将同时删除本次导入生成的全部题目及关联套卷！'
    : '确认仅删除此条上传记录？（已导入的题目会保留在题库中）'
  if (!window.confirm(msg)) return
  await m.removeBatch(batchId, deleteQuestions)
}

// ---- 个人科目 ----
function openCreateSubject(): void {
  editingSubject.value = null
  subjectForm.name = ''
  subjectForm.description = ''
  subjectForm.status = 1
  subjectModalOpen.value = true
}

function openEditSubject(s: MySubject): void {
  editingSubject.value = s
  subjectForm.name = s.name
  subjectForm.description = s.description
  subjectForm.status = s.status
  subjectModalOpen.value = true
}

async function onSaveSubject(): Promise<void> {
  const ok = await m.saveSubject(editingSubject.value?.id ?? null, {
    name: subjectForm.name.trim(),
    description: subjectForm.description.trim(),
    status: subjectForm.status,
  })
  if (ok) subjectModalOpen.value = false
}

function onDeleteSubject(s: MySubject): void {
  deleteSubjectTarget.value = {
    id: s.id,
    name: s.name,
    scope: s.shareStatus === 'APPROVED' ? 'SHARED' : 'PERSONAL',
    shared: s.shareStatus === 'APPROVED',
    questionCount: s.questionCount,
    paperCount: s.paperCount,
  }
  deleteSubjectError.value = null
  deleteSubjectModalOpen.value = true
}

function closeDeleteSubjectModal(): void {
  if (deleteSubjectBusy.value) return
  deleteSubjectModalOpen.value = false
  deleteSubjectError.value = null
}

async function confirmDeleteSubjectModal(): Promise<void> {
  if (!deleteSubjectTarget.value || deleteSubjectBusy.value) return
  deleteSubjectBusy.value = true
  deleteSubjectError.value = null
  try {
    const id = deleteSubjectTarget.value.id
    const res = await deleteSubject(id, true)
    deleteSubjectModalOpen.value = false
    deleteSubjectTarget.value = null
    m.notice.value = formatDeleteSummaryMessage(res)
    if (m.questionFilter.subjectId === id) m.questionFilter.subjectId = null
    if (m.batchFilter.subjectId === id) m.batchFilter.subjectId = null
    if (m.paperFilter.subjectId === id) m.paperFilter.subjectId = null
    await Promise.all([m.refreshAll(), reloadPublicSubjects()])
  } catch (err) {
    deleteSubjectError.value = errorText(err) ?? '删除题库失败'
  } finally {
    deleteSubjectBusy.value = false
  }
}

// ---- 个人套卷 ----
function goPaperPage(delta: number): void {
  const next = m.paperFilter.pageNum + delta
  if (next < 1 || next > Math.max(1, m.paperPage.pages)) return
  m.paperFilter.pageNum = next
  void m.loadPapers()
}

function openEditPaper(p: MyPaper): void {
  editingPaper.value = p
  paperForm.title = p.title
  paperForm.durationMinutes = p.durationMinutes
  paperForm.description = p.description
  paperForm.status = p.status
  paperModalOpen.value = true
}

async function onSavePaper(): Promise<void> {
  if (!editingPaper.value) return
  const ok = await m.editPaper(editingPaper.value.paperId, {
    title: paperForm.title.trim(),
    durationMinutes: paperForm.durationMinutes,
    description: paperForm.description.trim(),
    status: paperForm.status,
  })
  if (ok) paperModalOpen.value = false
}

async function onDeletePaper(p: MyPaper): Promise<void> {
  if (!window.confirm(`确认删除套卷《${p.title}》吗？（套卷引用的题目仍保留在题库中）`)) return
  await m.removePaper(p.paperId)
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}
</script>

<template>
  <section class="manage">
    <BorderGlow
      :background-color="headGlow.bg"
      :glow-color="headGlow.glowColor"
      :colors="headGlow.colors"
      :border-radius="22"
      :glow-radius="34"
      :glow-intensity="theme === 'dark' ? 0.85 : 0.58"
      :fill-opacity="theme === 'dark' ? 0.28 : 0.18"
      class-name="head-shell"
    >
      <header class="head">
        <div>
          <div class="eyebrow">PERSONAL QUESTION BANK</div>
          <h1 class="title">
            <ShinyText
              text="我的题库管理"
              :color="theme === 'dark' ? '#e4e4e7' : '#18181b'"
              :shine-color="theme === 'dark' ? '#c084fc' : '#7c3aed'"
              :speed="3.4"
              :spread="110"
            />
          </h1>
          <p class="sub">上传 md / txt / word 文档生成个人题目与套卷，并统一管理你的私有题库数据</p>
        </div>
        <JellyRadio
          :items="tabItems"
          :value="activeTab"
          aria-label="题库管理分组"
          size="sm"
          :gap="6"
          :radius="999"
          :chip-color="radioPalette.chip"
          :active-color="radioPalette.active"
          :text-color="radioPalette.text"
          :active-text-color="radioPalette.activeText"
          :swell="0.06"
          :barge="3"
          :jelly="0.8"
          @change="onTabChange"
        />
      </header>
    </BorderGlow>

    <ErrorBar v-if="m.error.value" :message="m.error.value" @dismiss="m.error.value = null" />
    <div v-if="m.notice.value" class="notice-bar">
      <span>{{ m.notice.value }}</span>
      <button class="notice-close" type="button" @click="m.notice.value = null">✕</button>
    </div>

    <!-- Tab 1: 文档上传导入 -->
    <div v-if="activeTab === 'import'" class="panel">
      <ImportPanel
        :subjects="m.subjects.value"
        :uploading="m.uploading.value"
        :last-import="m.lastImport.value"
        @upload="onUpload"
        @go-drill="goDrillSubject"
        @view-batch-questions="viewBatchQuestions"
        @view-papers="viewPapersBySubject"
        @share-subject="openSubjectShareById"
      />

      <section v-if="m.subjects.value.length > 0" class="quick-share-card glass-lite">
        <div class="sec-head">
          <div>
            <h2 class="sec-title">我的个人题库 · 上传至公共题库</h2>
            <p class="muted">将已整理好的个人科目提交管理员审核，审核通过后即公开至全站公共题库供大家练习</p>
          </div>
          <button class="ghost" type="button" @click="activeTab = 'collections'">
            管理全部科目 →
          </button>
        </div>

        <ul class="quick-share-list">
          <li v-for="s in m.subjects.value" :key="s.id" class="quick-share-row">
            <div class="quick-share-info">
              <strong class="quick-share-name">{{ s.name }}</strong>
              <span class="tag">{{ s.questionCount }} 题</span>
              <ShareStatusBadge :status="s.shareStatus" compact />
              <span v-if="s.status !== 1" class="tag tag--off">已停用</span>
            </div>
            <div class="row-acts">
              <button
                v-if="s.status === 1 && s.questionCount > 0"
                class="ghost"
                type="button"
                @click="goDrillSubject(s.id)"
              >去刷题</button>
              <button
                class="share-act-btn"
                :class="`is-${shareStatusTone(s.shareStatus)}`"
                type="button"
                @click="openSubjectShareModal(s)"
              >
                {{ shareActionButtonLabel(s.shareStatus) }}
              </button>
              <button class="danger" type="button" @click="onDeleteSubject(s)">删除</button>
            </div>
          </li>
        </ul>
      </section>
    </div>

    <!-- Tab 2: 个人题目管理 -->
    <div v-else-if="activeTab === 'questions'" class="panel">
      <div class="toolbar glass-lite">
        <select v-model="m.questionFilter.subjectId" class="ctrl" @change="applyQuestionFilter">
          <option :value="null">全部个人科目</option>
          <option v-for="s in m.subjects.value" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>

        <select v-model="m.questionFilter.type" class="ctrl" @change="applyQuestionFilter">
          <option :value="null">全部题型</option>
          <option v-for="(label, k) in QUESTION_TYPE_LABELS" :key="k" :value="Number(k)">{{ label }}</option>
        </select>

        <select v-model="m.questionFilter.difficulty" class="ctrl" @change="applyQuestionFilter">
          <option :value="null">全部难度</option>
          <option v-for="(label, k) in DIFFICULTY_LABELS" :key="k" :value="Number(k)">{{ label }}</option>
        </select>

        <select v-model="m.questionFilter.status" class="ctrl" @change="applyQuestionFilter">
          <option :value="null">全部状态</option>
          <option :value="1">启用</option>
          <option :value="0">停用</option>
        </select>

        <input
          v-model="m.questionFilter.keyword"
          class="ctrl search"
          type="search"
          placeholder="搜索题干或解析关键字…"
          @keyup.enter="applyQuestionFilter"
        />
        <button class="ghost" type="button" @click="applyQuestionFilter">查询</button>
        <button class="primary" type="button" @click="openCreateQuestion">+ 手动新增题目</button>
      </div>

      <div v-if="selectedQuestionSubject" class="subject-share-bar glass-lite">
        <div class="subject-share-meta">
          <span>当前科目：<strong>{{ selectedQuestionSubject.name }}</strong></span>
          <span class="tag">{{ selectedQuestionSubject.questionCount }} 题</span>
          <ShareStatusBadge :status="selectedQuestionSubject.shareStatus" compact />
        </div>
        <div class="row-acts">
          <button
            class="share-act-btn"
            :class="`is-${shareStatusTone(selectedQuestionSubject.shareStatus)}`"
            type="button"
            @click="openSubjectShareModal(selectedQuestionSubject)"
          >
            ↑ {{ shareActionButtonLabel(selectedQuestionSubject.shareStatus) }}
          </button>
          <button class="danger" type="button" @click="onDeleteSubject(selectedQuestionSubject)">
            删除该题库
          </button>
        </div>
      </div>

      <div v-else-if="m.subjects.value.length > 0" class="subject-share-bar glass-lite">
        <span class="muted">
          想把个人题库上传到公共题库？可在上方选择具体科目后直接提交，或一键进入科目上传列表。
        </span>
        <button class="share-act-btn" type="button" @click="openQuickShareEntry">
          ↑ {{ m.subjects.value.length === 1 ? shareActionButtonLabel(m.subjects.value[0]?.shareStatus) : '上传个人题库至公共题库' }}
        </button>
      </div>

      <div v-if="m.questionFilter.batchId !== null" class="batch-pill">
        <span>当前仅展示导入批次 #{{ m.questionFilter.batchId }} 的题目</span>
        <button class="link-btn" type="button" @click="clearBatchFilter">清除批次筛选</button>
      </div>

      <div v-if="m.questions.value.length > 0" class="select-bar">
        <label class="check-row">
          <input type="checkbox" :checked="allCurrentSelected" @change="toggleSelectAll" />
          <span>全选本页（已选 {{ m.selectedQuestionIds.value.length }} 题）</span>
        </label>
        <div class="select-acts">
          <button
            class="primary"
            type="button"
            :disabled="m.selectedQuestionIds.value.length === 0"
            @click="packOpen = true"
          >一键打包选中题为套卷</button>
          <button
            class="danger"
            type="button"
            :disabled="m.selectedQuestionIds.value.length === 0"
            @click="onBatchDelete"
          >批量删除</button>
        </div>
      </div>

      <EmptyState
        v-if="!m.questionsLoading.value && m.questions.value.length === 0"
        title="还没有个人题目"
        hint="你可以切换到「上传导入」批量导入 md/txt/word 题库，或点击上方「手动新增题目」。"
      />

      <ul v-else class="q-cards">
        <li v-for="q in m.questions.value" :key="q.questionId" class="q-card glass-lite">
          <div class="q-top">
            <label class="check-row">
              <input
                type="checkbox"
                :checked="m.selectedQuestionIds.value.includes(q.questionId)"
                @change="toggleSelectOne(q.questionId)"
              />
              <span class="tag">{{ q.subjectName }}</span>
              <span class="tag">{{ q.typeName }}</span>
              <span class="tag">{{ DIFFICULTY_LABELS[q.difficulty] ?? '中等' }}</span>
              <span class="tag" :class="q.status === 1 ? 'tag--ok' : 'tag--off'">
                {{ q.status === 1 ? '启用' : '停用' }}
              </span>
            </label>
            <div class="row-acts">
              <button class="ghost" type="button" @click="openEditQuestion(q)">编辑</button>
              <button class="ghost" type="button" @click="onToggleQuestionStatus(q)">
                {{ q.status === 1 ? '停用' : '启用' }}
              </button>
              <button class="danger" type="button" @click="onDeleteOneQuestion(q)">删除</button>
            </div>
          </div>

          <p class="q-title">{{ q.title }}</p>

          <ul v-if="q.options.length > 0" class="opt-preview">
            <li v-for="opt in q.options" :key="opt.optionKey" :class="{ 'opt--ok': opt.correct }">
              <strong>{{ opt.optionKey }}.</strong> {{ opt.content }}
            </li>
          </ul>

          <div class="q-meta">
            <span><strong>答案：</strong>{{ formatAnswerSummary(q.type, q.answerJson) }}</span>
            <span v-if="q.analysis"><strong>解析：</strong>{{ q.analysis }}</span>
            <span v-if="q.tags.length > 0"><strong>标签：</strong>{{ q.tags.join(' / ') }}</span>
          </div>
        </li>
      </ul>

      <footer v-if="m.questionPage.total > 0" class="pager">
        <button class="ghost" type="button" :disabled="m.questionFilter.pageNum <= 1" @click="goQuestionPage(-1)">
          上一页
        </button>
        <span class="page-no">
          第 {{ m.questionFilter.pageNum }} / {{ Math.max(1, m.questionPage.pages) }} 页（共 {{ m.questionPage.total }} 题）
        </span>
        <button
          class="ghost"
          type="button"
          :disabled="m.questionFilter.pageNum >= m.questionPage.pages"
          @click="goQuestionPage(1)"
        >下一页</button>
      </footer>
    </div>

    <!-- Tab 2.5: 编程题 OJ 导入与管理 -->
    <OjManageTab v-else-if="activeTab === 'oj'" />

    <!-- Tab 3: 导入记录 -->
    <div v-else-if="activeTab === 'batches'" class="panel">
      <div class="toolbar glass-lite">
        <select
          v-model="m.batchFilter.subjectId"
          class="ctrl"
          @change="() => { m.batchFilter.pageNum = 1; void m.loadBatches() }"
        >
          <option :value="null">全部个人科目</option>
          <option v-for="s in m.subjects.value" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
        <button class="ghost" type="button" @click="m.loadBatches">刷新</button>
      </div>

      <EmptyState
        v-if="!m.batchesLoading.value && m.batches.value.length === 0"
        title="还没有文档上传记录"
        hint="上传 md / txt / word 题库后，每次导入的详情与警告都会保留在这里，支持按批查看或整批撤回。"
      />

      <ul v-else class="batch-list">
        <li v-for="b in m.batches.value" :key="b.id" class="batch-row glass-lite">
          <div class="batch-main">
            <p class="batch-line1">
              <span class="tag">{{ b.fileType.toUpperCase() }}</span>
              <strong>{{ b.fileName }}</strong>
              <span class="muted">({{ formatSize(b.fileSize) }})</span>
              <span class="tag">{{ b.subjectName }}</span>
              <span v-if="b.paperTitle" class="tag tag--ok">套卷：{{ b.paperTitle }}</span>
            </p>
            <p class="batch-line2">
              识别 {{ b.totalParsed }} 块 · 成功入库 <strong>{{ b.importedCount }}</strong> 题
              <span v-if="b.skippedCount > 0"> · 跳过 {{ b.skippedCount }} 块</span>
              · {{ formatDateTime(b.createdAt) }}
            </p>
            <ul v-if="b.warnings.length > 0" class="batch-warns">
              <li v-for="(w, i) in b.warnings" :key="i">{{ w }}</li>
            </ul>
          </div>
          <div class="row-acts">
            <button
              v-if="findSubjectById(b.subjectId)"
              class="share-act-btn"
              :class="`is-${shareStatusTone(findSubjectById(b.subjectId)?.shareStatus)}`"
              type="button"
              @click="openSubjectShareById(b.subjectId)"
            >
              {{ shareActionButtonLabel(findSubjectById(b.subjectId)?.shareStatus) }}
            </button>
            <button class="ghost" type="button" @click="viewBatchQuestions(b.id, b.subjectId)">
              查看本批题目
            </button>
            <button class="danger" type="button" @click="onDeleteBatch(b.id, true)">
              撤回并删题
            </button>
            <button class="ghost" type="button" @click="onDeleteBatch(b.id, false)">
              仅删记录
            </button>
          </div>
        </li>
      </ul>

      <footer v-if="m.batchPage.total > 0" class="pager">
        <button class="ghost" type="button" :disabled="m.batchFilter.pageNum <= 1" @click="goBatchPage(-1)">
          上一页
        </button>
        <span class="page-no">{{ m.batchFilter.pageNum }} / {{ Math.max(1, m.batchPage.pages) }}</span>
        <button
          class="ghost"
          type="button"
          :disabled="m.batchFilter.pageNum >= m.batchPage.pages"
          @click="goBatchPage(1)"
        >下一页</button>
      </footer>
    </div>

    <!-- Tab 4: 我的科目与套卷 -->
    <div v-else class="panel">
      <section class="sub-section">
        <div class="sec-head">
          <h2 class="sec-title">我的个人科目</h2>
          <div class="row-acts">
            <button class="danger" type="button" @click="router.push({ name: 'practice-delete' })">
              批量删除题库 →
            </button>
            <button class="primary" type="button" @click="openCreateSubject">+ 新建个人科目</button>
          </div>
        </div>

        <EmptyState
          v-if="!m.subjectsLoading.value && m.subjects.value.length === 0"
          title="还没有个人科目"
          hint="可以点击右上角手动创建，也可以在「上传导入」时自动根据文档名建科。"
        />

        <div v-else class="card-grid">
          <article v-for="s in m.subjects.value" :key="s.id" class="entity-card glass-lite">
            <div class="q-top">
              <strong>{{ s.name }}</strong>
              <div class="row-acts">
                <ShareStatusBadge :status="s.shareStatus" compact />
                <span class="tag" :class="s.status === 1 ? 'tag--ok' : 'tag--off'">
                  {{ s.status === 1 ? '启用' : '停用' }}
                </span>
              </div>
            </div>
            <p class="muted desc">{{ s.description || '暂无描述' }}</p>
            <p class="muted stats">题目 {{ s.questionCount }} 道 · 套卷 {{ s.paperCount }} 份</p>
            <p v-if="s.shareStatus === 'REJECTED' && s.reviewNote" class="share-reject-tip">
              审核意见：{{ s.reviewNote }}
            </p>
            <div class="row-acts">
              <button v-if="s.status === 1 && s.questionCount > 0" class="primary" type="button" @click="goDrillSubject(s.id)">
                去刷题
              </button>
              <button
                class="share-act-btn"
                :class="`is-${shareStatusTone(s.shareStatus)}`"
                type="button"
                @click="openSubjectShareModal(s)"
              >
                {{ shareActionButtonLabel(s.shareStatus) }}
              </button>
              <button class="ghost" type="button" @click="openEditSubject(s)">编辑</button>
              <button class="danger" type="button" @click="onDeleteSubject(s)">删除</button>
            </div>
          </article>
        </div>
      </section>

      <section class="sub-section">
        <div class="sec-head">
          <h2 class="sec-title">我的个人套卷</h2>
          <select
            v-model="m.paperFilter.subjectId"
            class="ctrl"
            @change="() => { m.paperFilter.pageNum = 1; void m.loadPapers() }"
          >
            <option :value="null">全部个人科目</option>
            <option v-for="s in m.subjects.value" :key="s.id" :value="s.id">{{ s.name }}</option>
          </select>
        </div>

        <EmptyState
          v-if="!m.papersLoading.value && m.papers.value.length === 0"
          title="还没有个人套卷"
          hint="在上传文档时勾选「同步打包生成套卷」，或在「题目管理」中勾选题目后点击「一键打包选中题为套卷」。"
        />

        <div v-else class="card-grid">
          <article v-for="p in m.papers.value" :key="p.paperId" class="entity-card glass-lite">
            <div class="q-top">
              <strong>{{ p.title }}</strong>
              <span class="tag" :class="p.status === 1 ? 'tag--ok' : 'tag--off'">
                {{ p.status === 1 ? '启用' : '停用' }}
              </span>
            </div>
            <div class="badge-row">
              <span class="tag">{{ p.subjectName }}</span>
              <span v-for="b in p.badges" :key="b" class="tag">{{ b }}</span>
            </div>
            <p class="muted stats">共 {{ p.questionCount }} 题 · 总分 {{ p.totalScore }} 分</p>
            <p v-if="p.description" class="muted desc">{{ p.description }}</p>
            <div class="row-acts">
              <button class="ghost" type="button" @click="openEditPaper(p)">编辑</button>
              <button class="danger" type="button" @click="onDeletePaper(p)">删除</button>
            </div>
          </article>
        </div>

        <footer v-if="m.paperPage.total > 0" class="pager">
          <button class="ghost" type="button" :disabled="m.paperFilter.pageNum <= 1" @click="goPaperPage(-1)">
            上一页
          </button>
          <span class="page-no">{{ m.paperFilter.pageNum }} / {{ Math.max(1, m.paperPage.pages) }}</span>
          <button
            class="ghost"
            type="button"
            :disabled="m.paperFilter.pageNum >= m.paperPage.pages"
            @click="goPaperPage(1)"
          >下一页</button>
        </footer>
      </section>
    </div>

    <!-- 题目新增/编辑弹窗 -->
    <QuestionEditorModal
      :open="editorOpen"
      :subjects="m.subjects.value"
      :initial="editingQuestion"
      :default-subject-id="m.questionFilter.subjectId"
      @close="editorOpen = false"
      @save="onSaveQuestion"
    />

    <!-- 勾选打包套卷弹窗 -->
    <PaperPackModal
      :open="packOpen"
      :selected-questions="selectedQuestions"
      @close="packOpen = false"
      @confirm="onConfirmPack"
    />

    <!-- 个人科目共享审核弹窗 -->
    <ShareSubmitModal
      :open="shareSubjectModalOpen"
      resource-type="SUBJECT"
      :resource-id="shareSubjectTarget?.id ?? null"
      :resource-title="shareSubjectTarget?.name ?? ''"
      :share-status="shareSubjectTarget?.shareStatus"
      :review-note="shareSubjectTarget?.reviewNote"
      :submit-note="shareSubjectTarget?.submitNote"
      :disabled-submit-reason="shareSubjectDisabledReason"
      @close="shareSubjectModalOpen = false"
      @updated="onSubjectShareUpdated"
    />

    <!-- 题库永久删除确认弹窗 -->
    <SubjectDeleteModal
      :open="deleteSubjectModalOpen"
      :targets="deleteSubjectTarget ? [deleteSubjectTarget] : []"
      :busy="deleteSubjectBusy"
      :error="deleteSubjectError"
      @close="closeDeleteSubjectModal"
      @confirm="confirmDeleteSubjectModal"
    />

    <!-- 个人科目新建/编辑弹窗 -->
    <div v-if="subjectModalOpen" class="backdrop" @click.self="subjectModalOpen = false">
      <div class="modal glass-lite" role="dialog" aria-modal="true">
        <header class="modal-head">
          <h3>{{ editingSubject ? '编辑个人科目' : '新建个人科目' }}</h3>
          <button class="close-btn" type="button" @click="subjectModalOpen = false">✕</button>
        </header>
        <div class="modal-body">
          <label class="field">
            <span>科目名称</span>
            <input v-model="subjectForm.name" class="ctrl" type="text" maxlength="64" placeholder="如：Java 面试突击" />
          </label>
          <label class="field">
            <span>科目描述（可选）</span>
            <textarea v-model="subjectForm.description" class="ctrl" rows="2" maxlength="255" />
          </label>
          <label v-if="editingSubject" class="field">
            <span>状态</span>
            <select v-model.number="subjectForm.status" class="ctrl">
              <option :value="1">启用（显示在科目总览和侧栏）</option>
              <option :value="0">停用（隐藏）</option>
            </select>
          </label>
        </div>
        <footer class="modal-foot">
          <button class="ghost" type="button" @click="subjectModalOpen = false">取消</button>
          <button class="primary" type="button" :disabled="!subjectForm.name.trim()" @click="onSaveSubject">
            保存
          </button>
        </footer>
      </div>
    </div>

    <!-- 个人套卷编辑弹窗 -->
    <div v-if="paperModalOpen" class="backdrop" @click.self="paperModalOpen = false">
      <div class="modal glass-lite" role="dialog" aria-modal="true">
        <header class="modal-head">
          <h3>编辑个人套卷</h3>
          <button class="close-btn" type="button" @click="paperModalOpen = false">✕</button>
        </header>
        <div class="modal-body">
          <label class="field">
            <span>套卷标题</span>
            <input v-model="paperForm.title" class="ctrl" type="text" maxlength="200" />
          </label>
          <label class="field">
            <span>考试时长（分钟）</span>
            <input v-model.number="paperForm.durationMinutes" class="ctrl" type="number" min="1" max="600" />
          </label>
          <label class="field">
            <span>状态</span>
            <select v-model.number="paperForm.status" class="ctrl">
              <option :value="1">启用</option>
              <option :value="0">停用</option>
            </select>
          </label>
          <label class="field">
            <span>套卷说明</span>
            <textarea v-model="paperForm.description" class="ctrl" rows="2" maxlength="500" />
          </label>
        </div>
        <footer class="modal-foot">
          <button class="ghost" type="button" @click="paperModalOpen = false">取消</button>
          <button class="primary" type="button" :disabled="!paperForm.title.trim()" @click="onSavePaper">
            保存
          </button>
        </footer>
      </div>
    </div>
  </section>
</template>

<style scoped>
.manage {
  max-width: 1180px;
  width: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-bottom: 24px;
}
.head-shell { width: 100%; display: block; }
.head {
  padding: 22px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}
.eyebrow {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #a78bfa;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  margin-bottom: 5px;
}
.title { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.02em; }
.sub { margin: 5px 0 0; font-size: 12.5px; color: var(--text-muted); }
.notice-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 10px 14px; border-radius: 10px; border: 1px solid var(--p-correct);
  color: var(--p-correct); background: var(--glass-bg); font-size: 13px;
}
.notice-close { border: 0; background: transparent; color: inherit; cursor: pointer; }
.panel { display: flex; flex-direction: column; gap: 12px; }
.toolbar {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  padding: 12px; border: 1px solid var(--divider); border-radius: 12px;
}
.ctrl {
  padding: 7px 10px; border: 1px solid var(--divider); border-radius: 8px;
  background: var(--p-idle); color: var(--text-primary); font: inherit; font-size: 13px;
}
.search { flex: 1; min-width: 180px; }
.batch-pill {
  display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 9px;
  background: var(--glass-bg); font-size: 12px; color: var(--text-secondary);
}
.link-btn { border: 0; background: transparent; color: var(--primary-500); font: inherit; cursor: pointer; }
.share-act-btn {
  padding: 6px 11px; border-radius: 8px; font: inherit; font-size: 12.5px; font-weight: 650; cursor: pointer;
  border: 1px solid rgba(2, 132, 199, 0.4); background: rgba(2, 132, 199, 0.12); color: #0284c7;
  transition: background-color 150ms ease, border-color 150ms ease;
}
:global(.practice-shell.dark) .share-act-btn {
  border-color: rgba(56, 189, 248, 0.45); background: rgba(56, 189, 248, 0.14); color: #38bdf8;
}
.share-act-btn:hover { background: rgba(56, 189, 248, 0.22); }
.share-act-btn.is-pending {
  color: var(--p-pending); background: rgba(251, 191, 36, 0.14); border-color: rgba(251, 191, 36, 0.38);
}
.share-act-btn.is-correct {
  color: var(--p-correct); background: rgba(52, 211, 153, 0.14); border-color: rgba(52, 211, 153, 0.38);
}
.share-act-btn.is-wrong {
  color: var(--p-wrong); background: rgba(248, 113, 113, 0.14); border-color: rgba(248, 113, 113, 0.4);
}
.quick-share-card {
  padding: 16px; border: 1px solid var(--divider); border-radius: 12px;
  display: flex; flex-direction: column; gap: 12px;
}
.quick-share-list {
  margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px;
}
.quick-share-row {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 10px 12px; border-radius: 10px; border: 1px solid var(--p-border); background: var(--p-surface-2);
}
.quick-share-info {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0;
}
.quick-share-name { font-size: 13.5px; color: var(--text-primary); }
.subject-share-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 10px 14px; border: 1px solid var(--divider); border-radius: 12px;
}
.subject-share-meta {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; color: var(--text-secondary);
}
.share-reject-tip {
  margin: 0; padding: 6px 9px; border-radius: 8px; font-size: 12px;
  color: var(--p-wrong); background: rgba(248, 113, 113, 0.12); border: 1px solid rgba(248, 113, 113, 0.34);
}
.select-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 4px 2px;
}
.check-row { display: inline-flex; align-items: center; gap: 7px; flex-wrap: wrap; cursor: pointer; }
.select-acts, .row-acts { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.q-cards, .batch-list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 10px; }
.q-card, .batch-row {
  padding: 14px; border: 1px solid var(--divider); border-radius: 12px;
  display: flex; flex-direction: column; gap: 8px;
}
.batch-row { flex-direction: row; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; }
.batch-main { flex: 1 1 220px; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.batch-line1 { margin: 0; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 13px; }
.batch-line2 { margin: 0; font-size: 12px; color: var(--text-muted); }
.batch-warns { margin: 4px 0 0; padding-left: 18px; font-size: 12px; color: var(--p-pending); }
.q-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.tag {
  padding: 2px 7px; border-radius: 6px; background: var(--glass-bg);
  font-size: 11px; color: var(--text-secondary);
}
.tag--ok { color: var(--p-correct); }
.tag--off { color: var(--p-wrong); }
.q-title { margin: 0; font-size: 14px; font-weight: 500; line-height: 1.65; white-space: pre-wrap; word-break: break-word; overflow-wrap: anywhere; }
.opt-preview {
  margin: 0; padding: 0; list-style: none; display: grid; gap: 4px 12px;
  grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr)); font-size: 13px; color: var(--text-secondary);
}
.opt-preview li {
  word-break: break-word;
  overflow-wrap: anywhere;
}
.opt--ok { color: var(--p-correct); font-weight: 500; }
.q-meta {
  display: flex; flex-direction: column; gap: 4px; padding-top: 6px;
  border-top: 1px solid var(--divider); font-size: 12px; color: var(--text-muted);
  word-break: break-word; overflow-wrap: anywhere;
}
.sub-section { display: flex; flex-direction: column; gap: 10px; }
.sec-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.sec-title { margin: 0; font-size: 15px; }
.card-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr)); }
.entity-card {
  padding: 14px; border: 1px solid var(--divider); border-radius: 12px;
  display: flex; flex-direction: column; gap: 8px;
}
.badge-row { display: flex; gap: 6px; flex-wrap: wrap; }
.muted { color: var(--text-muted); font-size: 12px; margin: 0; }
.desc { min-height: 18px; }
.stats { font-weight: 500; }
.ghost, .primary, .danger {
  padding: 6px 12px; border-radius: 8px; font: inherit; font-size: 13px; cursor: pointer;
  border: 1px solid var(--divider); background: var(--p-idle); color: var(--text-secondary);
}
.primary { background: var(--primary-500); border-color: var(--primary-500); color: var(--primary-contrast); }
.danger { border-color: var(--p-wrong); color: var(--p-wrong); background: transparent; }
.primary:disabled, .ghost:disabled, .danger:disabled { opacity: .55; cursor: default; }
.pager { display: flex; align-items: center; justify-content: center; gap: 12px; }
.page-no { font-size: 12px; color: var(--text-muted); }
.backdrop {
  position: fixed; inset: 0; z-index: 60; background: rgba(0, 0, 0, 0.48);
  display: grid; place-items: center; padding: 16px;
}
.modal {
  width: min(460px, 100%); border-radius: 14px; border: 1px solid var(--divider);
  background: var(--bg-base); display: flex; flex-direction: column;
}
.modal-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 16px; border-bottom: 1px solid var(--divider);
}
.modal-head h3 { margin: 0; font-size: 15px; }
.close-btn { border: 0; background: transparent; color: var(--text-muted); font-size: 16px; cursor: pointer; }
.modal-body { padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.modal-foot {
  padding: 12px 16px; border-top: 1px solid var(--divider);
  display: flex; justify-content: flex-end; gap: 8px;
}
.field { display: flex; flex-direction: column; gap: 5px; font-size: 12px; color: var(--text-secondary); }

@media (max-width: 640px) {
  .head {
    padding: 16px;
  }
  .title {
    font-size: 19px;
  }
  .toolbar {
    padding: 10px;
  }
  .toolbar .ctrl {
    flex: 1 1 calc(50% - 4px);
    min-width: 0;
  }
  .toolbar .search {
    flex: 1 1 100%;
    min-width: 0;
  }
  .q-card,
  .batch-row {
    padding: 12px;
  }
}
</style>
