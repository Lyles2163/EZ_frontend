// src/composables/usePracticeManage.ts
import { reactive, ref } from 'vue'
import { errorText } from '../api/practice/errors'
import {
  batchDeleteMyQuestions,
  createMyQuestion,
  createMySubject,
  deleteImportBatch,
  deleteMyPaper,
  deleteMyQuestion,
  deleteMySubject,
  fetchImportBatches,
  fetchMyPapers,
  fetchMyQuestions,
  fetchMySubjects,
  packMyPaper,
  updateMyPaper,
  updateMyQuestion,
  updateMySubject,
  uploadImportDocument,
  type ImportBatch,
  type ImportResult,
  type MyPaper,
  type MyQuestion,
  type MySubject,
  type PaperPackPayload,
  type PaperUpdatePayload,
  type QuestionSavePayload,
  type SubjectSavePayload,
  type UploadImportPayload,
} from '../api/practice/manage'
import { useSubjects } from './useSubjects'

export function usePracticeManage() {
  const { reload: reloadPublicSubjects } = useSubjects()

  const error = ref<string | null>(null)
  const notice = ref<string | null>(null)

  const subjects = ref<MySubject[]>([])
  const subjectsLoading = ref(false)

  const uploading = ref(false)
  const lastImport = ref<ImportResult | null>(null)

  // ---- 题目列表状态 ----
  const questions = ref<MyQuestion[]>([])
  const questionsLoading = ref(false)
  const questionFilter = reactive({
    subjectId: null as number | null,
    batchId: null as number | null,
    type: null as number | null,
    difficulty: null as number | null,
    status: null as number | null,
    keyword: '',
    pageNum: 1,
    pageSize: 15,
  })
  const questionPage = reactive({ total: 0, pages: 0 })
  const selectedQuestionIds = ref<number[]>([])

  // ---- 导入批次状态 ----
  const batches = ref<ImportBatch[]>([])
  const batchesLoading = ref(false)
  const batchFilter = reactive({
    subjectId: null as number | null,
    pageNum: 1,
    pageSize: 12,
  })
  const batchPage = reactive({ total: 0, pages: 0 })

  // ---- 个人套卷状态 ----
  const papers = ref<MyPaper[]>([])
  const papersLoading = ref(false)
  const paperFilter = reactive({
    subjectId: null as number | null,
    pageNum: 1,
    pageSize: 12,
  })
  const paperPage = reactive({ total: 0, pages: 0 })

  function clearFeedback(): void {
    error.value = null
    notice.value = null
  }

  async function loadSubjects(): Promise<void> {
    subjectsLoading.value = true
    try {
      subjects.value = await fetchMySubjects()
    } catch (err) {
      error.value = errorText(err) ?? '加载个人科目失败'
    } finally {
      subjectsLoading.value = false
    }
  }

  async function loadQuestions(): Promise<void> {
    questionsLoading.value = true
    try {
      const page = await fetchMyQuestions({
        subjectId: questionFilter.subjectId,
        batchId: questionFilter.batchId,
        type: questionFilter.type,
        difficulty: questionFilter.difficulty,
        status: questionFilter.status,
        keyword: questionFilter.keyword.trim() || undefined,
        pageNum: questionFilter.pageNum,
        pageSize: questionFilter.pageSize,
      })
      questions.value = page.list
      questionPage.total = page.total
      questionPage.pages = page.pages
      // 翻页/刷新时清理已不在当前页的勾选
      const visibleSet = new Set(page.list.map(q => q.questionId))
      selectedQuestionIds.value = selectedQuestionIds.value.filter(id => visibleSet.has(id))
    } catch (err) {
      error.value = errorText(err) ?? '加载题目列表失败'
    } finally {
      questionsLoading.value = false
    }
  }

  async function loadBatches(): Promise<void> {
    batchesLoading.value = true
    try {
      const page = await fetchImportBatches({
        subjectId: batchFilter.subjectId,
        pageNum: batchFilter.pageNum,
        pageSize: batchFilter.pageSize,
      })
      batches.value = page.list
      batchPage.total = page.total
      batchPage.pages = page.pages
    } catch (err) {
      error.value = errorText(err) ?? '加载导入记录失败'
    } finally {
      batchesLoading.value = false
    }
  }

  async function loadPapers(): Promise<void> {
    papersLoading.value = true
    try {
      const page = await fetchMyPapers({
        subjectId: paperFilter.subjectId,
        pageNum: paperFilter.pageNum,
        pageSize: paperFilter.pageSize,
      })
      papers.value = page.list
      paperPage.total = page.total
      paperPage.pages = page.pages
    } catch (err) {
      error.value = errorText(err) ?? '加载个人套卷失败'
    } finally {
      papersLoading.value = false
    }
  }

  async function refreshAll(): Promise<void> {
    await Promise.all([loadSubjects(), loadQuestions(), loadBatches(), loadPapers()])
  }

  async function handleUpload(payload: UploadImportPayload): Promise<ImportResult | null> {
    clearFeedback()
    uploading.value = true
    try {
      const res = await uploadImportDocument(payload)
      lastImport.value = res
      notice.value = res.paperId
        ? `已成功导入 ${res.importedCount} 道题到「${res.subjectName}」，并同步生成套卷《${res.paperTitle ?? ''}》`
        : `已成功导入 ${res.importedCount} 道题到「${res.subjectName}」`
      await Promise.all([refreshAll(), reloadPublicSubjects()])
      return res
    } catch (err) {
      error.value = errorText(err) ?? '文档导入失败'
      return null
    } finally {
      uploading.value = false
    }
  }

  async function saveSubject(id: number | null, payload: SubjectSavePayload): Promise<boolean> {
    clearFeedback()
    try {
      if (id == null) {
        await createMySubject(payload)
        notice.value = '个人科目已创建'
      } else {
        const updated = await updateMySubject(id, payload)
        notice.value = updated.shareReset
          ? '个人科目已更新；因内容变更，共享状态已退回「仅自己可见」，如需继续共享请重新提交审核'
          : '个人科目已更新'
      }
      await Promise.all([loadSubjects(), reloadPublicSubjects()])
      return true
    } catch (err) {
      error.value = errorText(err) ?? '保存科目失败'
      return false
    }
  }

  async function removeSubject(id: number, cascade = false): Promise<boolean> {
    clearFeedback()
    try {
      await deleteMySubject(id, cascade)
      notice.value = '个人科目已删除'
      if (questionFilter.subjectId === id) questionFilter.subjectId = null
      if (batchFilter.subjectId === id) batchFilter.subjectId = null
      if (paperFilter.subjectId === id) paperFilter.subjectId = null
      await Promise.all([refreshAll(), reloadPublicSubjects()])
      return true
    } catch (err) {
      error.value = errorText(err) ?? '删除科目失败'
      return false
    }
  }

  async function saveQuestion(id: number | null, payload: QuestionSavePayload): Promise<boolean> {
    clearFeedback()
    try {
      if (id == null) {
        await createMyQuestion(payload)
        notice.value = '题目已新增'
      } else {
        await updateMyQuestion(id, payload)
        notice.value = '题目已更新'
      }
      await Promise.all([loadQuestions(), loadSubjects(), reloadPublicSubjects()])
      return true
    } catch (err) {
      error.value = errorText(err) ?? '保存题目失败'
      return false
    }
  }

  async function removeQuestion(id: number): Promise<boolean> {
    clearFeedback()
    try {
      await deleteMyQuestion(id)
      notice.value = '题目已删除'
      await Promise.all([loadQuestions(), loadSubjects(), reloadPublicSubjects()])
      return true
    } catch (err) {
      error.value = errorText(err) ?? '删除题目失败'
      return false
    }
  }

  async function removeSelectedQuestions(): Promise<boolean> {
    if (selectedQuestionIds.value.length === 0) return false
    clearFeedback()
    try {
      const deleted = await batchDeleteMyQuestions([...selectedQuestionIds.value])
      selectedQuestionIds.value = []
      notice.value = `已删除 ${deleted} 道题目`
      await Promise.all([loadQuestions(), loadSubjects(), reloadPublicSubjects()])
      return true
    } catch (err) {
      error.value = errorText(err) ?? '批量删除题目失败'
      return false
    }
  }

  async function removeBatch(batchId: number, deleteQuestions: boolean): Promise<boolean> {
    clearFeedback()
    try {
      await deleteImportBatch(batchId, deleteQuestions)
      notice.value = deleteQuestions ? '已撤回该次导入并清理对应题目' : '已删除该条导入记录'
      if (questionFilter.batchId === batchId) questionFilter.batchId = null
      await Promise.all([refreshAll(), reloadPublicSubjects()])
      return true
    } catch (err) {
      error.value = errorText(err) ?? '删除导入记录失败'
      return false
    }
  }

  async function createPaperFromSelection(payload: PaperPackPayload): Promise<boolean> {
    clearFeedback()
    try {
      const paper = await packMyPaper(payload)
      selectedQuestionIds.value = []
      notice.value = `套卷《${paper.title}》已打包生成（共 ${paper.questionCount} 题，总分 ${paper.totalScore} 分）`
      await Promise.all([loadPapers(), loadSubjects()])
      return true
    } catch (err) {
      error.value = errorText(err) ?? '打包套卷失败'
      return false
    }
  }

  async function editPaper(id: number, payload: PaperUpdatePayload): Promise<boolean> {
    clearFeedback()
    try {
      await updateMyPaper(id, payload)
      notice.value = '套卷信息已更新'
      await loadPapers()
      return true
    } catch (err) {
      error.value = errorText(err) ?? '更新套卷失败'
      return false
    }
  }

  async function removePaper(id: number): Promise<boolean> {
    clearFeedback()
    try {
      await deleteMyPaper(id)
      notice.value = '套卷已删除'
      await Promise.all([loadPapers(), loadBatches(), loadSubjects()])
      return true
    } catch (err) {
      error.value = errorText(err) ?? '删除套卷失败'
      return false
    }
  }

  return {
    error,
    notice,
    clearFeedback,
    subjects,
    subjectsLoading,
    uploading,
    lastImport,
    questions,
    questionsLoading,
    questionFilter,
    questionPage,
    selectedQuestionIds,
    batches,
    batchesLoading,
    batchFilter,
    batchPage,
    papers,
    papersLoading,
    paperFilter,
    paperPage,
    loadSubjects,
    loadQuestions,
    loadBatches,
    loadPapers,
    refreshAll,
    handleUpload,
    saveSubject,
    removeSubject,
    saveQuestion,
    removeQuestion,
    removeSelectedQuestions,
    removeBatch,
    createPaperFromSelection,
    editPaper,
    removePaper,
  }
}
