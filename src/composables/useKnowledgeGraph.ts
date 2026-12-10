// src/composables/useKnowledgeGraph.ts
import { computed, ref } from 'vue'
import {
  createCustomGraphNode,
  fetchCourseGraph,
  fetchGraphCourses,
  saveGraphNodeNote,
  submitGraphNodeQuiz,
  updateGraphNodeStatus,
  type CourseGraphVO,
  type CourseSummaryVO,
  type CreateGraphNodeReq,
  type GraphNodeStatus,
  type GraphNodeVO,
  type GraphViewMode,
  type QuizSubmitVO,
} from '../api/graph'
import { HttpError } from '../api/request'

const ONBOARDING_KEY = 'ez-graph-onboarded-v1'

function extractErr(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

function isServiceNotReady(err: unknown): boolean {
  return err instanceof HttpError && (err.status === 404 || err.status === 502 || err.status === 503)
}

export function useKnowledgeGraph() {
  const courses = ref<CourseSummaryVO[]>([])
  const activeCourseKey = ref<string>('gaoshu')
  const activeChapterNo = ref<number>(1)
  const graph = ref<CourseGraphVO | null>(null)

  const viewMode = ref<GraphViewMode>('tree')
  const hiddenStatuses = ref<Set<GraphNodeStatus>>(new Set())
  const searchQuery = ref('')
  const selectedNodeId = ref<number | null>(null)
  const newlyUnlockedIds = ref<number[]>([])

  const loading = ref(false)
  const errorMessage = ref<string | null>(null)
  const noticeMessage = ref<string | null>(null)
  const serviceHint = ref<string | null>(null)
  const showOnboarding = ref(
    typeof window !== 'undefined' ? localStorage.getItem(ONBOARDING_KEY) !== '1' : false,
  )

  let noticeTimer: ReturnType<typeof setTimeout> | null = null

  function showNotice(msg: string) {
    noticeMessage.value = msg
    if (noticeTimer) clearTimeout(noticeTimer)
    noticeTimer = setTimeout(() => {
      noticeMessage.value = null
    }, 3600)
  }

  function dismissOnboarding() {
    showOnboarding.value = false
    if (typeof window !== 'undefined') {
      localStorage.setItem(ONBOARDING_KEY, '1')
    }
  }

  const selectedNode = computed<GraphNodeVO | null>(() => {
    if (selectedNodeId.value == null || !graph.value) return null
    return graph.value.nodes.find(n => n.id === selectedNodeId.value) ?? null
  })

  const starterNodes = computed<GraphNodeVO[]>(() => {
    if (!graph.value) return []
    const ids = new Set(graph.value.starterNodeIds)
    return graph.value.nodes.filter(n => ids.has(n.id))
  })

  const matchedNodeIds = computed<Set<number>>(() => {
    const q = searchQuery.value.trim().toLowerCase()
    if (!q || !graph.value) return new Set()
    return new Set(
      graph.value.nodes
        .filter(
          n =>
            n.title.toLowerCase().includes(q) ||
            n.summary.toLowerCase().includes(q) ||
            n.nodeType.toLowerCase().includes(q),
        )
        .map(n => n.id),
    )
  })

  function toggleStatusVisibility(status: GraphNodeStatus) {
    const next = new Set(hiddenStatuses.value)
    if (next.has(status)) next.delete(status)
    else next.add(status)
    hiddenStatuses.value = next
  }

  function isStatusHidden(status: GraphNodeStatus): boolean {
    return hiddenStatuses.value.has(status)
  }

  async function loadGraph(courseKey = activeCourseKey.value, chapterNo = activeChapterNo.value) {
    loading.value = true
    errorMessage.value = null
    serviceHint.value = null
    try {
      const data = await fetchCourseGraph(courseKey, chapterNo)
      graph.value = data
      activeCourseKey.value = data.course.courseKey
      activeChapterNo.value = data.activeChapterNo
      if (selectedNodeId.value != null && !data.nodes.some(n => n.id === selectedNodeId.value)) {
        selectedNodeId.value = null
      }
    } catch (err) {
      if (isServiceNotReady(err)) {
        serviceHint.value =
          '知识图谱后端尚未就绪（重启 PracticeModule 后将自动建表、初始化高数/算法/Java 图谱并开放 /practice/graph/** 接口）。'
      } else {
        errorMessage.value = extractErr(err, '加载知识图谱失败')
      }
    } finally {
      loading.value = false
    }
  }

  async function init() {
    loading.value = true
    errorMessage.value = null
    serviceHint.value = null
    try {
      const list = await fetchGraphCourses()
      courses.value = list
      const initialKey = list.length > 0 ? list[0]!.courseKey : 'gaoshu'
      activeCourseKey.value = initialKey
      await loadGraph(initialKey, 1)
    } catch (err) {
      if (isServiceNotReady(err)) {
        serviceHint.value =
          '知识图谱后端尚未就绪（重启 PracticeModule 后将自动建表、初始化高数/算法/Java 图谱并开放 /practice/graph/** 接口）。'
      } else {
        errorMessage.value = extractErr(err, '加载知识图谱课程失败')
      }
      loading.value = false
    }
  }

  async function switchCourse(courseKey: string) {
    if (courseKey === activeCourseKey.value && graph.value) return
    selectedNodeId.value = null
    hiddenStatuses.value = new Set()
    searchQuery.value = ''
    await loadGraph(courseKey, 1)
  }

  async function switchChapter(chapterNo: number) {
    selectedNodeId.value = null
    await loadGraph(activeCourseKey.value, chapterNo)
  }

  async function setNodeStatus(
    nodeId: number,
    status: 'LEARNING' | 'QUIZ_PENDING' | 'MASTERED' | 'RESET',
  ) {
    const res = await updateGraphNodeStatus(nodeId, status)
    newlyUnlockedIds.value = res.newlyUnlockedNodeIds
    await Promise.all([loadGraph(activeCourseKey.value, activeChapterNo.value), refreshCoursesQuietly()])
    if (res.newlyUnlockedNodeIds.length > 0) {
      showNotice(`🎉 恭喜掌握！已自动解锁 ${res.newlyUnlockedNodeIds.length} 个后续知识点`)
    } else if (status === 'LEARNING') {
      showNotice('已开始学习，节点已点亮为「学习中」')
    } else if (status === 'QUIZ_PENDING') {
      showNotice('已进入「待测验」状态，快完成通关小测验吧！')
    } else if (status === 'MASTERED') {
      showNotice('✓ 已标记为「已掌握」')
    }
  }

  async function saveNote(nodeId: number, text: string) {
    const saved = await saveGraphNodeNote(nodeId, text)
    const node = graph.value?.nodes.find(n => n.id === nodeId)
    if (node) node.personalNote = saved
    showNotice('个人学习笔记已保存')
  }

  async function submitQuiz(
    nodeId: number,
    answers: Array<{ index: number; answer: string }>,
  ): Promise<QuizSubmitVO> {
    const res = await submitGraphNodeQuiz(nodeId, answers)
    newlyUnlockedIds.value = res.newlyUnlockedNodeIds
    await Promise.all([loadGraph(activeCourseKey.value, activeChapterNo.value), refreshCoursesQuietly()])
    if (res.passed) {
      showNotice(
        res.newlyUnlockedNodeIds.length > 0
          ? `🎉 测验 ${res.score} 分通关！已自动解锁 ${res.newlyUnlockedNodeIds.length} 个新知识点`
          : `🎉 测验 ${res.score} 分通关！节点已点亮为「已掌握」`,
      )
    }
    return res
  }

  async function addCustomNode(req: CreateGraphNodeReq) {
    const created = await createCustomGraphNode(activeCourseKey.value, req)
    await Promise.all([loadGraph(activeCourseKey.value, req.chapterNo), refreshCoursesQuietly()])
    selectedNodeId.value = created.id
    showNotice(`已添加自定义知识点「${created.title}」`)
    return created
  }

  async function refreshCoursesQuietly() {
    try {
      courses.value = await fetchGraphCourses()
    } catch {
      // 忽略静默刷新失败
    }
  }

  return {
    courses,
    activeCourseKey,
    activeChapterNo,
    graph,
    viewMode,
    hiddenStatuses,
    searchQuery,
    selectedNodeId,
    selectedNode,
    starterNodes,
    matchedNodeIds,
    newlyUnlockedIds,
    loading,
    errorMessage,
    noticeMessage,
    serviceHint,
    showOnboarding,
    init,
    loadGraph,
    switchCourse,
    switchChapter,
    toggleStatusVisibility,
    isStatusHidden,
    setNodeStatus,
    saveNote,
    submitQuiz,
    addCustomNode,
    dismissOnboarding,
    showNotice,
  }
}
