<!-- src/views/Practice/Drill.vue -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { parseJudgeCorrectValue, shouldAutoSubmitOnSelect } from '../../components/practice/singleInstantJudge'
import { errorText } from '../../api/practice/errors'
import { createSeqGuard } from '../../api/practice/http'
import { fetchStudyQuestions } from '../../api/practice/question'
import { formatStudyAnswer } from '../../api/practice/study'
import {
  shareActionButtonLabel,
  shareStatusTone,
  type ShareStatusResult,
} from '../../api/practice/shareReview'
import type { StudyQuestion } from '../../api/practice/types'
import { toggleFavorite } from '../../api/practice/wrongFavorite'
import SpecularButton from '../../components/button/SpecularButton.vue'
import MinimalMoreMenu from '../../components/common/MinimalMoreMenu.vue'
import AnswerCard from '../../components/practice/AnswerCard.vue'
import AutoNextControl from '../../components/practice/AutoNextControl.vue'
import {
  exitCalmFullscreen,
  formatCalmDuration,
  isDocumentFullscreen,
  requestCalmFullscreen,
  shouldExitCalmOnEscape,
} from '../../components/practice/calmFocus'
import DrillVerdictModal from '../../components/practice/DrillVerdictModal.vue'
import EmptyState from '../../components/practice/EmptyState.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import FlashcardDeck from '../../components/practice/FlashcardDeck.vue'
import QuestionBody from '../../components/practice/QuestionBody.vue'
import ScratchpadWindow from '../../components/practice/ScratchpadWindow.vue'
import { hasStoredDraft } from '../../components/practice/scratchpad/storage'
import ShareSubmitModal from '../../components/practice/ShareSubmitModal.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import { useDrill, type DrillTarget } from '../../composables/useDrill'
import { useMinimalMode } from '../../composables/useMinimalMode'
import { useSubjects } from '../../composables/useSubjects'
import { requestThemeToggle, useTheme } from '../../composables/useTheme'

type PracticeMode = 'seq' | 'smart' | 'memorize'

const route = useRoute()
const router = useRouter()
const theme = useTheme()
const { isMinimalActive } = useMinimalMode()
const { current: currentSubject, subjects: subjectList, ensure, reload: reloadSubjects, store: subjectStore } = useSubjects()
const drill = useDrill(() => currentSubject.value?.id ?? null)

const shareModalOpen = ref(false)
const shareNotice = ref<string | null>(null)
const currentShareDisabledReason = computed(() => {
  const s = currentSubject.value
  if (!s || !s.personal) return null
  if (s.questionCount <= 0) return '该个人题库暂无启用题目，请先添加题目后再上传至公共题库'
  return null
})

function openCurrentSubjectShare(): void {
  if (!currentSubject.value?.personal) return
  shareModalOpen.value = true
}

function onCurrentSubjectShareUpdated(res: ShareStatusResult): void {
  shareNotice.value = res.shareStatus === 'PENDING'
    ? '已提交管理员审核，审核通过后该个人题库将自动上传至公共题库'
    : '当前个人题库的公共共享状态已更新'
  void reloadSubjects()
}

const activeMode = ref<PracticeMode>('seq')
const isCompactRail = ref(typeof window !== 'undefined' && window.innerWidth <= 1120)
const railOpen = ref(typeof window === 'undefined' ? true : window.innerWidth > 1120)
let railOpenBeforeMinimal: boolean | null = null

function syncCompactRailViewport(): void {
  if (typeof window === 'undefined') return
  const nextCompact = window.innerWidth <= 1120
  if (nextCompact !== isCompactRail.value) {
    isCompactRail.value = nextCompact
    if (nextCompact) railOpen.value = false
  }
}

// ---- 沉静式黑白极简刷题状态 ----
const isCalmMode = computed(() => subjectStore.calmFocus)

watch(
  isMinimalActive,
  (active) => {
    if (isCalmMode.value) return
    if (active) {
      if (railOpenBeforeMinimal === null) {
        railOpenBeforeMinimal = railOpen.value
      }
      railOpen.value = false
    } else if (railOpenBeforeMinimal !== null) {
      railOpen.value = railOpenBeforeMinimal
      railOpenBeforeMinimal = null
    }
  },
  { immediate: true },
)
const isFullscreen = ref(isDocumentFullscreen())
const calmElapsedSeconds = ref(0)
const calmSolvedCount = ref(0)
const calmTimerText = computed(() => formatCalmDuration(calmElapsedSeconds.value))
let railOpenBeforeCalm: boolean | null = null
let calmTicker: number | null = null
let calmEnteredFullscreen = false

function syncFullscreenState(): void {
  const active = isDocumentFullscreen()
  isFullscreen.value = active
  if (!active) {
    calmEnteredFullscreen = false
  }
}

function stopCalmTimer(): void {
  if (calmTicker !== null && typeof window !== 'undefined') {
    window.clearInterval(calmTicker)
    calmTicker = null
  }
}

function startCalmTimer(): void {
  stopCalmTimer()
  calmElapsedSeconds.value = 0
  calmSolvedCount.value = 0
  if (typeof window !== 'undefined') {
    calmTicker = window.setInterval(() => {
      calmElapsedSeconds.value += 1
    }, 1000)
  }
}

function toggleCalmMode(): void {
  const entering = !isCalmMode.value
  subjectStore.setCalmFocus(entering)
  if (entering) {
    if (requestCalmFullscreen()) {
      calmEnteredFullscreen = true
    }
  } else {
    calmEnteredFullscreen = false
    exitCalmFullscreen()
  }
}

function exitCalmMode(): void {
  subjectStore.setCalmFocus(false)
  calmEnteredFullscreen = false
  exitCalmFullscreen()
}

function toggleCalmFullscreen(): void {
  if (isFullscreen.value) {
    calmEnteredFullscreen = false
    exitCalmFullscreen()
  } else if (requestCalmFullscreen()) {
    calmEnteredFullscreen = true
  }
}

watch(
  isCalmMode,
  active => {
    if (active) {
      if (railOpenBeforeCalm === null) {
        railOpenBeforeCalm = railOpen.value
      }
      railOpen.value = false
      startCalmTimer()
    } else {
      stopCalmTimer()
      if (railOpenBeforeCalm !== null) {
        railOpen.value = railOpenBeforeCalm
        railOpenBeforeCalm = null
      }
    }
  },
  { immediate: true },
)

function onDrillKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  if (
    shouldExitCalmOnEscape({
      calmActive: isCalmMode.value,
      hasModalOpen: verdictOpen.value || shareModalOpen.value || scratchpadOpen.value,
      defaultPrevented: event.defaultPrevented,
    })
  ) {
    event.preventDefault()
    exitCalmMode()
  }
}

// ---- 可拖拽草稿纸状态（纯前端按题号本地缓存） ----
const scratchpadOpen = ref(false)
const scratchpadHasDraft = ref(false)
const scratchpadDraftKey = computed(() => {
  const qId = activeMode.value === 'memorize' ? activeStudyId.value : drill.currentId.value
  if (typeof qId === 'number' && qId > 0) {
    return `drill:q:${qId}`
  }
  return `drill:s:${currentSubject.value?.id ?? 0}`
})
const scratchpadContextLabel = computed(() => {
  if (activeMode.value === 'memorize') {
    const card = studyCards.value.find(c => c.questionId === activeStudyId.value)
    return card && card.index > 0 ? `第 ${card.index} 题` : (currentSubject.value?.name ?? '')
  }
  const idx = drill.question.value?.index
  return typeof idx === 'number' && idx > 0 ? `第 ${idx} 题` : (currentSubject.value?.name ?? '')
})

watch(
  scratchpadDraftKey,
  key => {
    scratchpadHasDraft.value = hasStoredDraft(key)
  },
  { immediate: true },
)

function onScratchpadDraftChange(payload: { hasDraft: boolean }): void {
  scratchpadHasDraft.value = payload.hasDraft
}

// ---- 判分结果弹窗状态 ----
const verdictOpen = ref(false)
const verdictAllowAutoNext = ref(false)
const verdictSelfJudgeOutcome = ref<'correct' | 'wrong' | null>(null)

function resetVerdictModal(): void {
  verdictOpen.value = false
  verdictAllowAutoNext.value = false
  verdictSelfJudgeOutcome.value = null
}

// ---- 背题翻卡状态 ----
const studyCards = ref<StudyQuestion[]>([])
const studyLoading = ref(false)
const studyError = ref<string | null>(null)
const studyLoadedSubjectId = ref<number | null>(null)
const activeStudyId = ref<number | null>(null)
const studyFavBusy = ref(false)
const studyGuard = createSeqGuard()
const flashcardRef = ref<InstanceType<typeof FlashcardDeck> | null>(null)

const primaryBtn = computed(() =>
  theme.value === 'dark'
    ? { tint: '#34d399', textColor: '#052e16', lineColor: '#6ee7b7', baseColor: '#34d399' }
    : { tint: '#059669', textColor: '#ffffff', lineColor: '#34d399', baseColor: '#059669' },
)

const secondaryBtn = computed(() =>
  theme.value === 'dark'
    ? { tint: '#23314c', textColor: '#f1f5f9', lineColor: '#34d399', baseColor: '#1e2a42' }
    : { tint: '#f4f6fb', textColor: '#18181b', lineColor: '#059669', baseColor: '#ffffff' },
)

function queryQuestionId(): number | null {
  const raw = route.query.questionId
  const value = Array.isArray(raw) ? raw[0] : raw
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

function queryMode(): PracticeMode | null {
  const raw = route.query.mode
  const value = Array.isArray(raw) ? raw[0] : raw
  if (value === 'memorize' || value === 'smart' || value === 'seq') return value
  return null
}

function querySubjectId(): number | null {
  const raw = route.query.subjectId
  const value = Array.isArray(raw) ? raw[0] : raw
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

function openCurrent(): void {
  if (activeMode.value === 'memorize') return
  const qid = queryQuestionId()
  const modeNum: 1 | 3 = activeMode.value === 'smart' ? 3 : 1
  void drill.open(qid !== null ? { kind: 'question', questionId: qid } : { kind: 'mode', mode: modeNum })
}

function navigateTo(target: DrillTarget): void {
  resetVerdictModal()
  const wanted = target.kind === 'question' ? String(target.questionId) : ''
  const current = queryQuestionId() === null ? '' : String(queryQuestionId())
  if (wanted === current && !route.query.mode) {
    void drill.open(target)
    return
  }
  void router.replace({
    name: 'practice-drill',
    query: wanted ? { questionId: wanted } : {},
  })
  if (wanted === current) {
    void drill.open(target)
  }
}

async function loadStudyDeck(subjectId: number, force = false): Promise<void> {
  if (!force && studyLoadedSubjectId.value === subjectId && studyCards.value.length > 0) {
    return
  }
  const mine = studyGuard.next()
  studyLoading.value = true
  studyError.value = null
  try {
    const firstPage = await fetchStudyQuestions({ subjectId, pageNum: 1, pageSize: 100 })
    if (!studyGuard.isCurrent(mine)) return
    const all = [...firstPage.list]
    // 超过 100 题时按并发批顺滑续拉，确保大题库背题翻卡与答题卡题号完全一致（安全上限 3000 题）
    const maxPages = Math.min(firstPage.pages, 30)
    const batchSize = 4
    for (let start = 2; start <= maxPages; start += batchSize) {
      const pageNums: number[] = []
      for (let p = start; p < start + batchSize && p <= maxPages; p++) {
        pageNums.push(p)
      }
      const nextPages = await Promise.all(
        pageNums.map(pageNum => fetchStudyQuestions({ subjectId, pageNum, pageSize: 100 })),
      )
      if (!studyGuard.isCurrent(mine)) return
      for (const next of nextPages) {
        all.push(...next.list)
      }
    }
    studyCards.value = all
    studyLoadedSubjectId.value = subjectId
    activeStudyId.value = all[0]?.questionId ?? null
  } catch (err) {
    if (studyGuard.isCurrent(mine)) {
      studyError.value = errorText(err)
      studyCards.value = []
    }
  } finally {
    if (studyGuard.isCurrent(mine)) {
      studyLoading.value = false
    }
  }
}

function switchMode(next: PracticeMode): void {
  if (activeMode.value === next) return
  resetVerdictModal()
  activeMode.value = next
  const sid = currentSubject.value?.id
  if (next === 'memorize') {
    if (typeof sid === 'number') {
      void loadStudyDeck(sid)
    }
    if (route.query.mode !== 'memorize') {
      void router.replace({ name: 'practice-drill', query: { mode: 'memorize' } })
    }
    return
  }
  navigateTo({ kind: 'mode', mode: next === 'smart' ? 3 : 1 })
}

function selectCell(questionId: number): void {
  if (isCompactRail.value) {
    railOpen.value = false
  }
  if (activeMode.value === 'memorize') {
    flashcardRef.value?.jumpToQuestion(questionId)
    return
  }
  navigateTo({ kind: 'question', questionId })
}

function onMobileSubjectChange(event: Event): void {
  const id = Number((event.target as HTMLSelectElement).value)
  if (Number.isInteger(id) && id > 0) {
    subjectStore.setSubject(id)
  }
}

function nextQuestion(): void {
  resetVerdictModal()
  navigateTo({ kind: 'mode', mode: activeMode.value === 'smart' ? 3 : 1 })
}

async function onSubmit(): Promise<void> {
  const qid = drill.currentId.value
  if (qid === null || drill.busy.value) return
  const prevResult = drill.result.value
  await drill.submit()
  if (
    drill.currentId.value === qid
    && drill.error.value === null
    && drill.result.value !== null
    && drill.result.value !== prevResult
  ) {
    verdictSelfJudgeOutcome.value = null
    verdictAllowAutoNext.value = drill.result.value.isCorrect === true
    verdictOpen.value = true
    if (isCalmMode.value) {
      calmSolvedCount.value += 1
    }
  }
}

async function onInstantSelect(value: string | boolean): Promise<void> {
  if (!isInstantJudge.value || drill.busy.value) return
  drill.model.value = value
  await onSubmit()
}

async function onJudge(isCorrect: boolean): Promise<void> {
  const qid = drill.currentId.value
  if (qid === null) return
  const prevResult = drill.result.value
  const prevPending = drill.pendingRecordId.value
  await drill.judge(isCorrect)
  const changed = drill.result.value !== prevResult || drill.pendingRecordId.value !== prevPending
  if (drill.currentId.value !== qid || drill.error.value !== null || !changed) return
  verdictSelfJudgeOutcome.value = isCorrect ? 'correct' : 'wrong'
  verdictAllowAutoNext.value = isCorrect
  verdictOpen.value = true
}

function closeVerdict(): void {
  verdictOpen.value = false
  verdictAllowAutoNext.value = false
}

function reopenVerdict(): void {
  verdictAllowAutoNext.value = false
  verdictOpen.value = true
}

function openPendingJudge(): void {
  verdictSelfJudgeOutcome.value = null
  verdictAllowAutoNext.value = true
  verdictOpen.value = true
}

async function onStudyToggleFavorite(questionId: number): Promise<void> {
  const sid = currentSubject.value?.id
  if (typeof sid !== 'number' || studyFavBusy.value) return
  studyFavBusy.value = true
  try {
    const nowFav = await toggleFavorite(sid, questionId)
    studyCards.value = studyCards.value.map(c =>
      c.questionId === questionId ? { ...c, favorited: nowFav } : c,
    )
    if (drill.question.value?.questionId === questionId) {
      drill.favorited.value = nowFav
    }
  } catch (err) {
    studyError.value = errorText(err)
  } finally {
    studyFavBusy.value = false
  }
}

function percent(accuracy: number): string {
  return `${Math.round(accuracy * 10000) / 100}%`
}

const subjectProgress = computed(() => {
  const s = currentSubject.value
  if (!s || s.questionCount <= 0) return 0
  return Math.min(100, Math.round((s.myTotal / s.questionCount) * 100))
})

const isInstantJudge = computed(() => shouldAutoSubmitOnSelect(drill.question.value?.type))

const instantHintText = computed(() =>
  subjectStore.autoNextSeconds > 0
    ? `点选即判 · 答对显示解析 ${subjectStore.autoNextSeconds}s 后自动下一题，答错停留复盘`
    : '点击任意选项即可直接判题',
)

const revealedResult = computed(() => (drill.showAnswer.value ? drill.result.value : null))

const formattedVerdictAnswer = computed(() => {
  if (!revealedResult.value || !drill.question.value) return null
  return formatStudyAnswer({
    type: drill.question.value.type,
    answerJson: revealedResult.value.correctAnswerJson,
    options: drill.question.value.options,
  })
})

const questionVerdict = computed(() => {
  if (!revealedResult.value) return null
  return {
    isCorrect: revealedResult.value.isCorrect,
    correctKeys: formattedVerdictAnswer.value?.correctKeys ?? [],
    correctJudge: parseJudgeCorrectValue(revealedResult.value.correctAnswerJson),
  }
})

const hasVerdictToReview = computed(() =>
  drill.result.value !== null || verdictSelfJudgeOutcome.value !== null,
)

const activeCardId = computed(() =>
  activeMode.value === 'memorize' ? activeStudyId.value : drill.currentId.value,
)

const cardDisplayCount = computed(() =>
  Math.max(drill.cardTotal.value, drill.cardCells.value.length),
)

const displayError = computed(() =>
  activeMode.value === 'memorize' ? studyError.value : drill.error.value,
)

function dismissError(): void {
  if (activeMode.value === 'memorize') studyError.value = null
  else drill.error.value = null
}

let loadedFor: number | null = null

function loadForSubject(first: boolean): void {
  const sid = currentSubject.value?.id
  if (typeof sid !== 'number') return
  void drill.loadCard()
  if (activeMode.value === 'memorize') {
    void loadStudyDeck(sid, true)
    return
  }
  if (first) openCurrent()
  else navigateTo({ kind: 'mode', mode: activeMode.value === 'smart' ? 3 : 1 })
}

onMounted(async () => {
  if (typeof window !== 'undefined') {
    syncCompactRailViewport()
    window.addEventListener('keydown', onDrillKeydown)
    window.addEventListener('resize', syncCompactRailViewport)
  }
  if (typeof document !== 'undefined') {
    syncFullscreenState()
    document.addEventListener('fullscreenchange', syncFullscreenState)
    document.addEventListener('webkitfullscreenchange', syncFullscreenState)
  }
  const qm = queryMode()
  if (qm) activeMode.value = qm
  const qSid = querySubjectId()
  await ensure()
  if (qSid !== null) {
    subjectStore.setSubject(qSid)
  }
})

onBeforeUnmount(() => {
  stopCalmTimer()
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onDrillKeydown)
    window.removeEventListener('resize', syncCompactRailViewport)
  }
  if (typeof document !== 'undefined') {
    document.removeEventListener('fullscreenchange', syncFullscreenState)
    document.removeEventListener('webkitfullscreenchange', syncFullscreenState)
  }
  if (calmEnteredFullscreen) {
    calmEnteredFullscreen = false
    exitCalmFullscreen()
  }
})

watch(() => currentSubject.value?.id, id => {
  if (typeof id !== 'number' || id === loadedFor) return
  const first = loadedFor === null
  loadedFor = id
  resetVerdictModal()
  studyLoadedSubjectId.value = null
  loadForSubject(first)
}, { immediate: true })

watch(() => drill.currentId.value, (nextId, prevId) => {
  if (prevId !== undefined && nextId !== prevId) {
    resetVerdictModal()
  }
})

watch(() => route.query.questionId, () => {
  if (activeMode.value !== 'memorize') openCurrent()
})

watch(() => route.query.mode, () => {
  const qm = queryMode()
  if (qm && qm !== activeMode.value) {
    switchMode(qm)
  }
})
</script>

<template>
  <section
    class="drill"
    :class="{
      'drill--expanded': !railOpen,
      'drill--calm': isCalmMode,
      'drill--minimal': isMinimalActive && !isCalmMode,
    }"
  >
    <!-- 移动端专属紧凑顶栏（<=767px：切科、进度、3个对齐图标与等宽模式切换） -->
    <header class="mobile-drill-bar span-all">
      <div class="m-bar-top">
        <div class="m-subject-box">
          <div class="m-subject-select-wrap">
            <span v-if="isCalmMode" class="m-calm-dot" aria-hidden="true" />
            <select
              v-if="subjectList.length > 0"
              class="m-subject-select"
              :value="currentSubject?.id ?? ''"
              aria-label="切换当前练习科目"
              @change="onMobileSubjectChange"
            >
              <option v-if="!currentSubject" value="" disabled>请选择科目</option>
              <option v-for="s in subjectList" :key="s.id" :value="s.id">
                {{ s.name }}
              </option>
            </select>
            <span v-else class="m-subject-fallback">{{ currentSubject?.name ?? '未选择科目' }}</span>
            <svg
              v-if="subjectList.length > 0"
              class="m-subject-caret"
              viewBox="0 0 16 16"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="m4 6 4 4 4-4" />
            </svg>
          </div>
          <div v-if="currentSubject" class="m-stat-line">
            <template v-if="isCalmMode">
              <span class="calm-timer">{{ calmTimerText }}</span>
              <span class="meta-dot">·</span>
            </template>
            <span>共 <b>{{ currentSubject.questionCount }}</b> 题</span>
            <span class="meta-dot">·</span>
            <span>正确率 <b>{{ percent(currentSubject.myAccuracy) }}</b></span>
          </div>
        </div>

        <div class="m-bar-icons">
          <button
            v-if="activeMode !== 'memorize'"
            type="button"
            class="m-icon-btn"
            :class="{ 'is-fav': drill.favorited.value }"
            :aria-label="drill.favorited.value ? '取消收藏' : '收藏本题'"
            :title="drill.favorited.value ? '已收藏' : '收藏'"
            @click="drill.toggleFav()"
          >
            <span class="m-star-glyph" aria-hidden="true">{{ drill.favorited.value ? '★' : '☆' }}</span>
          </button>

          <button
            type="button"
            class="m-icon-btn"
            :class="{ 'is-active': scratchpadOpen }"
            :aria-label="scratchpadOpen ? '关闭草稿纸' : '打开草稿纸'"
            :aria-pressed="scratchpadOpen"
            title="草稿纸"
            @click="scratchpadOpen = !scratchpadOpen"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
            <span v-if="scratchpadHasDraft" class="m-draft-dot" aria-hidden="true" />
          </button>

          <button
            type="button"
            class="m-icon-btn m-icon-btn--card"
            :class="{ 'is-active': railOpen }"
            aria-label="打开答题卡"
            title="答题卡"
            @click="railOpen = !railOpen"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
            <span v-if="cardDisplayCount > 0" class="m-card-dot">{{ cardDisplayCount > 99 ? '99+' : cardDisplayCount }}</span>
          </button>

          <MinimalMoreMenu label="更多" align="right" compact aria-label="刷题更多设置">
            <template #trigger>
              <span class="m-more-trigger" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                  <circle cx="5" cy="12" r="1.9" />
                  <circle cx="12" cy="12" r="1.9" />
                  <circle cx="19" cy="12" r="1.9" />
                </svg>
              </span>
            </template>
            <template #default="{ close }">
              <div v-if="activeMode !== 'memorize'" class="min-menu-autonext">
                <AutoNextControl
                  :model-value="subjectStore.autoNextSeconds"
                  :calm="isCalmMode || isMinimalActive"
                  variant="inline"
                  @update:model-value="subjectStore.setAutoNextSeconds($event)"
                />
              </div>
              <div v-if="activeMode !== 'memorize'" class="min-menu-divider" />
              <button
                type="button"
                class="min-menu-item"
                @click="close(); toggleCalmMode()"
              >
                <span>{{ isCalmMode ? '退出沉静模式' : '沉静专注刷题' }}</span>
                <span class="min-menu-meta">{{ isCalmMode ? '退出' : '全屏' }}</span>
              </button>
              <button
                v-if="isCalmMode"
                type="button"
                class="min-menu-item"
                @click="close(); requestThemeToggle()"
              >
                <span>{{ theme === 'dark' ? '切换白纸黑字' : '切换墨夜白字' }}</span>
              </button>
              <button
                v-if="currentSubject?.personal"
                type="button"
                class="min-menu-item"
                @click="close(); openCurrentSubjectShare()"
              >
                <span>{{ shareActionButtonLabel(currentSubject.shareStatus) }}</span>
                <span class="min-menu-meta">公共库</span>
              </button>
            </template>
          </MinimalMoreMenu>
        </div>
      </div>

      <div class="m-mode-seg" role="tablist" aria-label="切换刷题与背题模式">
        <button
          type="button"
          role="tab"
          :aria-selected="activeMode === 'seq'"
          class="m-mode-tab"
          :class="{ 'is-on': activeMode === 'seq' }"
          @click="switchMode('seq')"
        >
          顺序练习
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeMode === 'smart'"
          class="m-mode-tab"
          :class="{ 'is-on': activeMode === 'smart' }"
          @click="switchMode('smart')"
        >
          智能练习
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeMode === 'memorize'"
          class="m-mode-tab"
          :class="{ 'is-on': activeMode === 'memorize' }"
          @click="switchMode('memorize')"
        >
          背题翻卡
        </button>
      </div>

      <div v-if="currentSubject" class="m-progress-line" aria-hidden="true">
        <div class="m-progress-fill" :style="{ width: `${subjectProgress}%` }" />
      </div>
    </header>

    <!-- 顶部简洁专注控制条（桌面与平板 >=768px） -->
    <header class="studio-bar span-all">
      <div class="bar-left">
        <div class="bar-title-row">
          <span v-if="isCalmMode" class="calm-badge" title="沉静黑白极简模式运行中">
            <i class="calm-badge-dot" aria-hidden="true" />
            沉静
          </span>
          <h1 class="title">
            <span v-if="isCalmMode || isMinimalActive" class="calm-title-text">{{ currentSubject?.name ?? '未选择科目' }}</span>
            <ShinyText
              v-else
              :text="currentSubject?.name ?? '未选择科目'"
              :color="theme === 'dark' ? '#f4f4f5' : '#18181b'"
              :shine-color="theme === 'dark' ? '#34d399' : '#059669'"
              :speed="3.8"
              :spread="110"
            />
          </h1>
          <span v-if="!isCalmMode && !isMinimalActive && currentSubject?.personal" class="personal-pill">个人题库</span>
          <button
            v-if="!isCalmMode && !isMinimalActive && currentSubject?.personal"
            type="button"
            class="share-pill-btn"
            :class="`is-${shareStatusTone(currentSubject.shareStatus)}`"
            @click="openCurrentSubjectShare"
          >
            {{ shareActionButtonLabel(currentSubject.shareStatus) }}
          </button>
        </div>

        <div v-if="currentSubject" class="bar-meta">
          <template v-if="isCalmMode">
            <span class="calm-timer">专注 <b>{{ calmTimerText }}</b></span>
            <span v-if="calmSolvedCount > 0" class="meta-dot">·</span>
            <span v-if="calmSolvedCount > 0">本次 <b>{{ calmSolvedCount }}</b> 题</span>
            <span class="meta-dot">·</span>
            <span>共 <b>{{ currentSubject.questionCount }}</b> 题</span>
            <span class="meta-dot">·</span>
            <span>正确率 <b>{{ percent(currentSubject.myAccuracy) }}</b></span>
          </template>
          <template v-else-if="isMinimalActive">
            <span>共 <b>{{ currentSubject.questionCount }}</b> 题</span>
            <span class="meta-dot">·</span>
            <span>正确率 <b>{{ percent(currentSubject.myAccuracy) }}</b></span>
          </template>
          <template v-else>
            <span>共 <b>{{ currentSubject.questionCount }}</b> 题</span>
            <span class="meta-dot">·</span>
            <span>已答 <b>{{ currentSubject.myTotal }}</b> 次</span>
            <span class="meta-dot">·</span>
            <span>正确率 <b>{{ percent(currentSubject.myAccuracy) }}</b></span>
            <div class="mini-progress" :title="`科目练习覆盖约 ${subjectProgress}%`">
              <div class="mini-progress-fill" :style="{ width: `${subjectProgress}%` }" />
            </div>
          </template>
        </div>
      </div>

      <!-- 三模式切换胶囊 -->
      <div class="mode-switch" role="tablist" aria-label="切换刷题与背题模式">
        <button
          type="button"
          role="tab"
          :aria-selected="activeMode === 'seq'"
          class="mode-tab"
          :class="{ 'mode-tab--on': activeMode === 'seq' }"
          @click="switchMode('seq')"
        >
          顺序练习
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeMode === 'smart'"
          class="mode-tab"
          :class="{ 'mode-tab--on': activeMode === 'smart' }"
          @click="switchMode('smart')"
        >
          智能练习
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeMode === 'memorize'"
          class="mode-tab mode-tab--memorize"
          :class="{ 'mode-tab--on': activeMode === 'memorize' }"
          @click="switchMode('memorize')"
        >
          <span v-if="!isCalmMode && !isMinimalActive" class="mode-spark" aria-hidden="true">✦</span>
          背题翻卡
        </button>
      </div>

      <!-- 右侧快捷动作：极简态仅保留「答题卡 + 更多」，全部低频动作收拢进菜单 -->
      <div class="bar-right">
        <template v-if="isMinimalActive && !isCalmMode">
          <button
            class="tool-btn"
            :class="{ 'is-active': scratchpadOpen }"
            type="button"
            :aria-pressed="scratchpadOpen"
            :title="scratchpadOpen ? '关闭草稿纸' : '打开可拖拽草稿纸（按题本地保存）'"
            @click="scratchpadOpen = !scratchpadOpen"
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
            <span>草稿纸</span>
            <span v-if="scratchpadHasDraft" class="tool-draft-dot" aria-hidden="true" />
          </button>

          <button
            class="tool-btn"
            :class="{ 'is-active': railOpen }"
            type="button"
            :title="railOpen ? '收起答题卡，扩大题目阅读区' : '展开右侧答题卡'"
            @click="railOpen = !railOpen"
          >
            <span>答题卡</span>
            <span v-if="cardDisplayCount > 0" class="tool-badge">{{ cardDisplayCount }}</span>
          </button>

          <MinimalMoreMenu label="更多">
            <template #default="{ close }">
              <button
                v-if="activeMode !== 'memorize'"
                type="button"
                class="min-menu-item"
                @click="drill.toggleFav(); close()"
              >
                <span>{{ drill.favorited.value ? '★ 已收藏本题' : '☆ 收藏本题' }}</span>
              </button>

              <div v-if="activeMode !== 'memorize'" class="min-menu-autonext">
                <span class="min-menu-section">答对自动下一题</span>
                <AutoNextControl
                  :model-value="subjectStore.autoNextSeconds"
                  :calm="true"
                  variant="toolbar"
                  @update:model-value="subjectStore.setAutoNextSeconds($event)"
                />
              </div>

              <div class="min-menu-divider" />

              <button
                type="button"
                class="min-menu-item"
                @click="close(); toggleCalmMode()"
              >
                <span>全屏专注模式</span>
                <span class="min-menu-meta">沉静</span>
              </button>

              <button
                v-if="currentSubject?.personal"
                type="button"
                class="min-menu-item"
                @click="close(); openCurrentSubjectShare()"
              >
                <span>{{ shareActionButtonLabel(currentSubject.shareStatus) }}</span>
                <span class="min-menu-meta">公共库</span>
              </button>
            </template>
          </MinimalMoreMenu>
        </template>

        <template v-else>
          <AutoNextControl
            v-if="activeMode !== 'memorize'"
            :model-value="subjectStore.autoNextSeconds"
            :calm="isCalmMode"
            variant="toolbar"
            @update:model-value="subjectStore.setAutoNextSeconds($event)"
          />

          <button
            v-if="activeMode !== 'memorize'"
            class="tool-btn"
            :class="{ 'is-fav': drill.favorited.value }"
            type="button"
            @click="drill.toggleFav()"
          >
            <span aria-hidden="true">{{ drill.favorited.value ? '★' : '☆' }}</span>
            <span>{{ drill.favorited.value ? '已收藏' : '收藏' }}</span>
          </button>

          <button
            class="tool-btn"
            :class="{ 'is-active': scratchpadOpen }"
            type="button"
            :aria-pressed="scratchpadOpen"
            :title="scratchpadOpen ? '关闭草稿纸' : '打开可拖拽草稿纸（按题本地保存）'"
            @click="scratchpadOpen = !scratchpadOpen"
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
            <span>草稿纸</span>
            <span v-if="scratchpadHasDraft" class="tool-draft-dot" aria-hidden="true" />
          </button>

          <button
            class="tool-btn"
            :class="{ 'is-active': railOpen }"
            type="button"
            :title="railOpen ? '收起答题卡，扩大题目阅读区' : '展开右侧答题卡'"
            @click="railOpen = !railOpen"
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
            <span>答题卡</span>
            <span v-if="cardDisplayCount > 0" class="tool-badge">{{ cardDisplayCount }}</span>
          </button>

          <!-- 沉静模式内置全屏切换（全局顶栏隐藏期间随时切全屏/窗口） -->
          <button
            v-if="isCalmMode"
            class="tool-btn tool-btn--icon"
            type="button"
            :title="isFullscreen ? '退出全屏' : '进入全屏'"
            :aria-label="isFullscreen ? '退出全屏' : '进入全屏'"
            :aria-pressed="isFullscreen"
            @click="toggleCalmFullscreen()"
          >
            <svg
              v-if="!isFullscreen"
              viewBox="0 0 24 24"
              width="15"
              height="15"
              fill="none"
              stroke="currentColor"
              stroke-width="1.85"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" />
            </svg>
            <svg
              v-else
              viewBox="0 0 24 24"
              width="15"
              height="15"
              fill="none"
              stroke="currentColor"
              stroke-width="1.85"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3" />
            </svg>
          </button>

          <!-- 沉静模式内置黑白纸夜切换（全局顶栏隐藏期间随时切白纸/墨夜） -->
          <button
            v-if="isCalmMode"
            class="tool-btn tool-btn--icon"
            type="button"
            :title="theme === 'dark' ? '切换为极简白纸黑字' : '切换为极简墨夜白字'"
            :aria-label="theme === 'dark' ? '切换为极简白纸黑字' : '切换为极简墨夜白字'"
            @click="requestThemeToggle()"
          >
            <svg
              v-if="theme === 'light'"
              viewBox="0 0 24 24"
              width="15"
              height="15"
              fill="none"
              stroke="currentColor"
              stroke-width="1.85"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
            </svg>
            <svg
              v-else
              viewBox="0 0 24 24"
              width="15"
              height="15"
              fill="none"
              stroke="currentColor"
              stroke-width="1.85"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
            </svg>
          </button>

          <!-- 沉静式刷题开关（黑白极简专注模式，点击自动全屏） -->
          <button
            class="tool-btn tool-btn--calm"
            :class="{ 'is-calm-on': isCalmMode }"
            type="button"
            :aria-pressed="isCalmMode"
            :title="isCalmMode ? '退出沉静刷题模式并退出全屏 (Esc)' : '进入沉静刷题模式并自动全屏，屏蔽干扰专注作答'"
            @click="toggleCalmMode()"
          >
            <svg
              v-if="!isCalmMode"
              viewBox="0 0 24 24"
              width="15"
              height="15"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="8.5" />
              <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none" />
            </svg>
            <svg
              v-else
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7" />
            </svg>
            <span>{{ isCalmMode ? '退出沉静' : '沉静刷题' }}</span>
          </button>
        </template>
      </div>
    </header>

    <ErrorBar v-if="displayError" class="span-all" :message="displayError" @dismiss="dismissError" />
    <div v-if="shareNotice" class="share-notice span-all" role="status">
      <span>{{ shareNotice }}</span>
      <button type="button" class="share-notice-close" aria-label="关闭提示" @click="shareNotice = null">✕</button>
    </div>

    <!-- ================= 模式一：背题翻卡模式 ================= -->
    <div v-if="activeMode === 'memorize'" class="stage-main">
      <FlashcardDeck
        ref="flashcardRef"
        :subject-id="currentSubject?.id ?? null"
        :cards="studyCards"
        :loading="studyLoading"
        :toggling-fav="studyFavBusy"
        :calm="isCalmMode"
        @toggle-favorite="onStudyToggleFavorite"
        @active-change="activeStudyId = $event"
      />
    </div>

    <!-- ================= 模式二：刷题作答模式 ================= -->
    <template v-else>
      <div v-if="drill.finished.value" class="stage-main">
        <div class="question-card">
          <EmptyState
            title="这一科已经全部作答"
            hint="可以切换到「背题翻卡」快速巩固全科记忆，或进入「智能练习」攻坚错题。"
          >
            <div class="empty-btns">
              <button class="action-pill action-pill--accent" type="button" @click="switchMode('memorize')">
                ✦ 进入背题翻卡
              </button>
              <button class="action-pill" type="button" @click="switchMode('smart')">
                智能练习
              </button>
            </div>
          </EmptyState>
        </div>
      </div>

      <div v-else-if="drill.question.value" class="stage-main">
        <article class="question-card">
          <QuestionBody
            :question="drill.question.value"
            :model-value="drill.model.value"
            :calm="isCalmMode"
            :disabled="drill.busy.value"
            :verdict="questionVerdict"
            @update:model-value="drill.model.value = $event"
            @instant-select="onInstantSelect"
          />

          <footer
            class="actions"
            :class="{ 'actions--instant-idle': isInstantJudge && !hasVerdictToReview && !drill.canJudge.value }"
          >
            <!-- 单选题 / 判断题：点选选项即自动判题，答对显示解析后自动切题，答错停留复盘 -->
            <template v-if="isInstantJudge">
              <span v-if="drill.busy.value" class="instant-status" role="status">
                正在判题…
              </span>

              <template v-else-if="hasVerdictToReview">
                <button
                  type="button"
                  class="action-pill actions-secondary"
                  @click="reopenVerdict()"
                >
                  查看解析
                </button>
                <button
                  type="button"
                  class="action-pill action-pill--accent actions-primary"
                  @click="nextQuestion()"
                >
                  下一题 →
                </button>
              </template>

              <span v-else class="instant-hint">
                {{ instantHintText }}
              </span>
            </template>

            <!-- 多选题 / 填空题 / 简答题：需主动点击提交 -->
            <template v-else>
              <template v-if="isCalmMode || isMinimalActive">
                <button
                  type="button"
                  class="calm-btn calm-btn--primary actions-primary"
                  :disabled="drill.busy.value"
                  @click="onSubmit()"
                >
                  {{ drill.busy.value ? '提交中…' : '提交答案' }}
                </button>

                <button
                  v-if="hasVerdictToReview"
                  type="button"
                  class="calm-btn calm-btn--secondary actions-secondary"
                  @click="nextQuestion()"
                >
                  下一题 →
                </button>
              </template>

              <template v-else>
                <SpecularButton
                  class="actions-primary-wrap"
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
                  :disabled="drill.busy.value"
                  @click="onSubmit()"
                >
                  {{ drill.busy.value ? '提交中…' : '提交答案' }}
                </SpecularButton>

                <SpecularButton
                  v-if="hasVerdictToReview"
                  class="actions-secondary-wrap"
                  size="md"
                  :radius="999"
                  :tint="secondaryBtn.tint"
                  :tint-opacity="0.96"
                  :blur="0"
                  :text-color="secondaryBtn.textColor"
                  :line-color="secondaryBtn.lineColor"
                  :base-color="secondaryBtn.baseColor"
                  :intensity="0.82"
                  :shine-size="12"
                  :shine-fade="38"
                  :thickness="1"
                  :speed="0.38"
                  follow-mouse
                  :proximity="180"
                  :auto-animate="false"
                  @click="nextQuestion()"
                >
                  下一题 →
                </SpecularButton>
              </template>

              <button
                v-if="hasVerdictToReview"
                type="button"
                class="action-pill actions-secondary"
                @click="reopenVerdict()"
              >
                查看结果与解析
              </button>

              <button
                v-else-if="drill.canJudge.value"
                type="button"
                class="action-pill action-pill--pending"
                @click="openPendingJudge()"
              >
                {{ isCalmMode ? '待自评：去完成自评' : '✦ 待自评：去完成自评' }}
              </button>
            </template>

            <button
              v-if="!isMinimalActive"
              type="button"
              class="subtle-link"
              @click="switchMode('memorize')"
            >
              直接切换背题翻卡 ↗
            </button>
          </footer>

          <p v-if="drill.judgedTip.value" class="tip">{{ drill.judgedTip.value }}</p>
        </article>

        <p v-if="isCalmMode" class="calm-foot-hint">
          沉静刷题模式 · 黑白极简专注 · 按 <kbd>Esc</kbd> 退出
        </p>
      </div>

      <div v-else-if="!drill.loading.value && !drill.error.value" class="stage-main">
        <div class="question-card">
          <EmptyState
            title="当前科目暂无可作答题目"
            hint="你可以从左侧切换其他科目，或前往「AI 智能导题」上传资料一键生成专属个人题库。"
          >
            <RouterLink class="action-pill action-pill--accent" to="/ai/question-import">
              ✦ 去 AI 智能导题
            </RouterLink>
          </EmptyState>
        </div>
      </div>
    </template>

    <!-- ================= 右侧可折叠答题卡（<=1120px 自动 Teleport 到 body 作为原生底部抽屉） ================= -->
    <Teleport to="body" :disabled="!isCompactRail">
      <div
        v-if="railOpen && isCompactRail"
        class="rail-sheet-backdrop"
        aria-hidden="true"
        @click="railOpen = false"
      />
      <aside
        v-if="railOpen"
        class="rail"
        :class="[
          { 'rail--sheet': isCompactRail },
          theme === 'dark' ? 'rail--dark' : 'rail--light',
          { 'rail--calm': isCalmMode, 'rail--minimal': isMinimalActive && !isCalmMode },
        ]"
        :role="isCompactRail ? 'dialog' : undefined"
        :aria-modal="isCompactRail ? 'true' : undefined"
        :aria-label="isCompactRail ? (activeMode === 'memorize' ? '卡片索引' : '答题卡') : undefined"
      >
        <div class="rail-card">
          <div v-if="isCompactRail" class="rail-sheet-handle" aria-hidden="true" />
          <div class="rail-head">
            <div class="rail-title-group">
              <span class="rail-title">{{ activeMode === 'memorize' ? '卡片索引' : '答题卡' }}</span>
              <span class="rail-count">{{ cardDisplayCount }} 题</span>
            </div>
            <button
              type="button"
              class="rail-close"
              title="收起答题卡"
              aria-label="收起答题卡"
              @click="railOpen = false"
            >
              ✕
            </button>
          </div>

          <AnswerCard
            :cells="drill.cardCells.value"
            :current-id="activeCardId"
            :total="cardDisplayCount"
            :loading-more="drill.cardLoading.value && drill.cardCells.value.length > 0"
            :calm="isCalmMode"
            @select="selectCell"
          />
        </div>
      </aside>
    </Teleport>

    <!-- 居中判分结果与答案解析弹窗 -->
    <DrillVerdictModal
      :open="verdictOpen && activeMode !== 'memorize'"
      :allow-auto-next="verdictAllowAutoNext"
      :can-judge="drill.canJudge.value"
      :judging="drill.judging.value"
      :result="drill.result.value"
      :show-answer="drill.showAnswer.value"
      :formatted-answer="formattedVerdictAnswer"
      :judged-tip="drill.judgedTip.value"
      :self-judge-outcome="verdictSelfJudgeOutcome"
      :favorited="drill.favorited.value"
      :auto-next-seconds="subjectStore.autoNextSeconds"
      :question-index="drill.question.value?.index ?? null"
      :question-type-name="drill.question.value?.typeName ?? ''"
      @close="closeVerdict"
      @next="nextQuestion"
      @judge="onJudge"
      @toggle-favorite="drill.toggleFav()"
    />

    <ShareSubmitModal
      :open="shareModalOpen"
      resource-type="SUBJECT"
      :resource-id="currentSubject?.personal ? currentSubject.id : null"
      :resource-title="currentSubject?.name ?? ''"
      :share-status="currentSubject?.shareStatus"
      :disabled-submit-reason="currentShareDisabledReason"
      @close="shareModalOpen = false"
      @updated="onCurrentSubjectShareUpdated"
    />

    <ScratchpadWindow
      v-model:open="scratchpadOpen"
      :draft-key="scratchpadDraftKey"
      :context-label="scratchpadContextLabel"
      :calm="isCalmMode"
      :minimal="isMinimalActive && !isCalmMode"
      @draft-change="onScratchpadDraftChange"
    />
  </section>
</template>

<style scoped>
.drill {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 268px;
  gap: 18px 20px;
  max-width: 1540px;
  margin: 0 auto;
  width: 100%;
  padding-bottom: 28px;
  align-items: start;
}

.drill--expanded {
  grid-template-columns: minmax(0, 1fr);
}

.span-all {
  grid-column: 1 / -1;
}

.mobile-drill-bar {
  display: none;
}

.rail-sheet-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1140;
  background: rgba(6, 10, 20, 0.58);
  backdrop-filter: blur(5px);
  -webkit-backdrop-filter: blur(5px);
}

.rail--sheet {
  --p-surface: #172033;
  --p-surface-2: #202c44;
  --p-surface-hover: #283652;
  --p-border: rgba(148, 163, 184, 0.24);
  --p-border-strong: rgba(203, 213, 225, 0.38);
  --p-accent: #34d399;
  --p-accent-soft: rgba(52, 211, 153, 0.16);
  --p-accent-contrast: #052e16;
  --p-idle: rgba(148, 163, 184, 0.16);
  --p-correct: #34d399;
  --p-wrong: #f87171;
  --p-pending: #fbbf24;

  position: fixed !important;
  top: auto !important;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 1150;
  grid-column: auto !important;
  color: var(--text-primary);
}

.rail--sheet.rail--light {
  --p-surface: #ffffff;
  --p-surface-2: #f4f6fb;
  --p-surface-hover: #ebeff7;
  --p-border: rgba(15, 23, 42, 0.10);
  --p-border-strong: rgba(15, 23, 42, 0.22);
  --p-accent: #059669;
  --p-accent-soft: rgba(5, 150, 105, 0.10);
  --p-accent-contrast: #ffffff;
  --p-idle: rgba(15, 23, 42, 0.06);
  --p-correct: #16a34a;
  --p-wrong: #dc2626;
  --p-pending: #d97706;
}

.rail--sheet.rail--minimal,
.rail--sheet.rail--calm {
  --p-surface: var(--bg-elevated);
  --p-surface-2: var(--min-surface, var(--glass-bg));
  --p-surface-hover: var(--min-surface-hover, var(--glass-bg-hover));
  --p-border: var(--min-border, var(--glass-border));
  --p-border-strong: var(--min-border-strong, var(--glass-border-strong));
  --p-accent: var(--primary-500);
  --p-accent-soft: var(--min-accent-soft, rgba(128, 128, 128, 0.14));
  --p-accent-contrast: var(--primary-contrast);
}

.rail--sheet .rail-card {
  max-height: 76vh;
  max-height: 76dvh;
  border-radius: 22px 22px 0 0;
  border-bottom: 0;
  padding: 10px 16px 24px;
  background: var(--p-surface);
  box-shadow: 0 -14px 44px rgba(0, 0, 0, 0.42);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

.rail-sheet-handle {
  display: block;
  width: 38px;
  height: 4px;
  border-radius: 999px;
  background: var(--p-border-strong);
  margin: 0 auto 6px;
}

.instant-hint {
  font-size: 13px;
  color: var(--text-muted);
}

.instant-status {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--p-accent);
}

/* ============ 顶部统一控制条 ============ */
.studio-bar {
  position: relative;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px 20px;
  padding: 16px 22px;
  border-radius: 20px;
  border: 1px solid var(--p-border);
  background: color-mix(in srgb, var(--p-surface) 95%, transparent);
  backdrop-filter: blur(14px);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 12px 32px rgba(0, 0, 0, 0.18);
}

.bar-left {
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1 1 200px;
  min-width: 0;
}

.bar-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

.title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}

.personal-pill {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(192, 132, 252, 0.16);
  color: #c084fc;
  font-size: 11px;
  font-weight: 700;
}

.share-pill-btn {
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid rgba(56, 189, 248, 0.45);
  background: rgba(56, 189, 248, 0.14);
  color: #0284c7;
  font: inherit;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, transform 140ms ease;
}

:global(.practice-shell.dark) .share-pill-btn {
  color: #38bdf8;
}

.share-pill-btn:hover {
  background: rgba(56, 189, 248, 0.22);
  transform: translateY(-1px);
}

.share-pill-btn.is-pending {
  color: var(--p-pending);
  background: rgba(251, 191, 36, 0.14);
  border-color: rgba(251, 191, 36, 0.38);
}

.share-pill-btn.is-correct {
  color: var(--p-correct);
  background: rgba(52, 211, 153, 0.14);
  border-color: rgba(52, 211, 153, 0.38);
}

.share-pill-btn.is-wrong {
  color: var(--p-wrong);
  background: rgba(248, 113, 113, 0.14);
  border-color: rgba(248, 113, 113, 0.4);
}

.share-notice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid rgba(52, 211, 153, 0.42);
  background: rgba(52, 211, 153, 0.12);
  color: var(--p-correct);
  font-size: 13px;
}

.share-notice-close {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.bar-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12.5px;
  color: var(--text-muted);
}

.bar-meta b {
  color: var(--text-primary);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.meta-dot {
  opacity: 0.45;
}

.mini-progress {
  width: 68px;
  height: 5px;
  border-radius: 999px;
  background: var(--p-border);
  overflow: hidden;
  margin-left: 4px;
}

.mini-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--p-accent);
  transition: width 260ms ease;
}

/* 三模式分段切换 */
.mode-switch {
  display: inline-flex;
  align-items: center;
  padding: 4px;
  border-radius: 999px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  gap: 4px;
}

.mode-tab {
  height: 34px;
  padding: 0 16px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: all 160ms ease;
}

.mode-tab:hover {
  color: var(--text-primary);
}

.mode-tab--on {
  background: var(--p-accent);
  color: var(--p-accent-contrast, #052e16);
  box-shadow: 0 4px 14px color-mix(in srgb, var(--p-accent) 32%, transparent);
}

.mode-spark {
  font-size: 12px;
}

.bar-right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

.tool-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 13px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-secondary);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 150ms ease;
}

.tool-btn:hover {
  border-color: var(--p-border-strong);
  color: var(--text-primary);
}

.tool-btn.is-active {
  border-color: color-mix(in srgb, var(--p-accent) 44%, transparent);
  background: var(--p-accent-soft);
  color: var(--p-accent);
}

.tool-btn.is-fav {
  border-color: rgba(251, 191, 36, 0.5);
  background: rgba(251, 191, 36, 0.14);
  color: #fbbf24;
}

.tool-badge {
  padding: 1px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--p-surface) 80%, transparent);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.tool-draft-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--p-accent);
  flex: none;
}

/* ============ 主阅读与翻卡内容区 ============ */
.stage-main {
  grid-column: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.drill--expanded .stage-main {
  max-width: 1140px;
  width: 100%;
  margin: 0 auto;
}

.question-card {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 32px 36px;
  border-radius: 24px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 20px 48px rgba(0, 0, 0, 0.22);
  display: flex;
  flex-direction: column;
  gap: 26px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding-top: 18px;
  border-top: 1px solid var(--p-border);
}

.subtle-link {
  margin-left: auto;
  border: none;
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  padding: 6px 10px;
  border-radius: 8px;
  transition: color 150ms ease, background-color 150ms ease;
}

.subtle-link:hover {
  color: var(--p-accent);
  background: var(--p-accent-soft);
}

.empty-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.action-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 38px;
  padding: 0 18px;
  border-radius: 999px;
  border: 1px solid var(--p-border-strong);
  background: var(--p-surface-2);
  color: var(--text-primary);
  text-decoration: none;
  font: inherit;
  font-size: 13.5px;
  font-weight: 650;
  cursor: pointer;
  transition: all 150ms ease;
}

.action-pill:hover {
  border-color: var(--p-accent);
}

.action-pill--accent {
  background: var(--p-accent);
  border-color: var(--p-accent);
  color: var(--p-accent-contrast, #052e16);
}

.action-pill--pending {
  border-color: color-mix(in srgb, var(--p-pending) 48%, transparent);
  background: color-mix(in srgb, var(--p-pending) 14%, var(--p-surface-2));
  color: var(--p-pending);
}

.action-pill--pending:hover {
  border-color: var(--p-pending);
}

.action-pill:disabled {
  opacity: 0.6;
  cursor: default;
}

/* ============ 右侧答题卡抽屉 ============ */
.rail {
  grid-column: 2;
  min-width: 0;
  position: sticky;
  top: 0;
}

.rail-card {
  padding: 18px;
  border-radius: 20px;
  border: 1px solid var(--p-border);
  background: color-mix(in srgb, var(--p-surface) 96%, transparent);
  backdrop-filter: blur(12px);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 14px 36px rgba(0, 0, 0, 0.2);
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-height: calc(100vh - 150px);
  overflow-y: auto;
  scrollbar-width: thin;
}

.rail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.rail-title-group {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.rail-title {
  font-size: 14px;
  font-weight: 750;
  color: var(--text-primary);
}

.rail-count {
  font-size: 12px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.rail-close {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  border: 1px solid var(--p-border);
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  cursor: pointer;
  display: grid;
  place-items: center;
}

.rail-close:hover {
  color: var(--text-primary);
  border-color: var(--p-border-strong);
}

.tip {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
}

@media (max-width: 1120px) {
  .drill {
    grid-template-columns: minmax(0, 1fr);
  }
  .stage-main {
    grid-column: 1;
  }
}

@media (max-width: 767px) {
  .drill {
    gap: 12px;
    padding-bottom: 24px;
  }

  .studio-bar {
    display: none;
  }

  .mobile-drill-bar {
    position: relative;
    z-index: 25;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 12px 13px;
    border-radius: 16px;
    border: 1px solid var(--p-border);
    background: color-mix(in srgb, var(--p-surface) 96%, transparent);
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.12);
    overflow: visible;
  }

  .drill--minimal .mobile-drill-bar,
  .drill--calm .mobile-drill-bar {
    box-shadow: none;
    border-radius: 12px;
    background: var(--p-surface);
  }

  .m-bar-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-width: 0;
  }

  .m-subject-box {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .m-subject-select-wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    max-width: 100%;
    min-width: 0;
  }

  .m-calm-dot {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--text-primary);
  }

  .m-subject-select {
    appearance: none;
    -webkit-appearance: none;
    max-width: 100%;
    min-width: 0;
    padding: 0 18px 0 0;
    border: 0;
    background: transparent;
    color: var(--text-primary);
    font: inherit;
    font-size: 16px;
    font-weight: 750;
    letter-spacing: -0.02em;
    line-height: 1.3;
    text-overflow: ellipsis;
    overflow: hidden;
    white-space: nowrap;
    outline: none;
    cursor: pointer;
  }

  .m-subject-select option {
    background: var(--bg-elevated);
    color: var(--text-primary);
    font-weight: 500;
  }

  .m-subject-fallback {
    font-size: 16px;
    font-weight: 750;
    color: var(--text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-subject-caret {
    position: absolute;
    right: 0;
    color: var(--text-muted);
    pointer-events: none;
    flex: none;
  }

  .m-stat-line {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 11.5px;
    color: var(--text-muted);
    line-height: 1.3;
  }

  .m-stat-line b {
    color: var(--text-secondary);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .m-bar-icons {
    flex: none;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .m-icon-btn {
    position: relative;
    width: 34px;
    height: 34px;
    padding: 0;
    border-radius: 10px;
    border: 1px solid var(--p-border);
    background: var(--p-surface-2);
    color: var(--text-secondary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
  }

  .m-icon-btn.is-fav {
    border-color: rgba(251, 191, 36, 0.5);
    background: rgba(251, 191, 36, 0.14);
    color: #fbbf24;
  }

  .m-icon-btn.is-active {
    border-color: color-mix(in srgb, var(--p-accent) 48%, transparent);
    background: var(--p-accent-soft);
    color: var(--p-accent);
  }

  .m-star-glyph {
    font-size: 16px;
    line-height: 1;
  }

  .m-card-dot {
    position: absolute;
    top: -4px;
    right: -4px;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    border-radius: 999px;
    background: var(--p-accent);
    color: var(--p-accent-contrast, #052e16);
    font-size: 9.5px;
    font-weight: 800;
    line-height: 16px;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }

  .m-draft-dot {
    position: absolute;
    top: 4px;
    right: 4px;
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: var(--p-accent);
  }

  .m-bar-icons :deep(.min-more-trigger) {
    width: 34px;
    height: 34px;
    padding: 0;
    border-radius: 10px;
    border-color: var(--p-border);
    background: var(--p-surface-2);
    color: var(--text-secondary);
    justify-content: center;
  }

  .m-more-trigger {
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .m-mode-seg {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 3px;
    padding: 3px;
    border-radius: 11px;
    background: var(--p-surface-2);
    border: 1px solid var(--p-border);
  }

  .m-mode-tab {
    appearance: none;
    height: 32px;
    padding: 0 4px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--text-secondary);
    font: inherit;
    font-size: 12.5px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    transition: background-color 150ms ease, color 150ms ease, box-shadow 150ms ease;
  }

  .m-mode-tab.is-on {
    background: var(--p-accent);
    color: var(--p-accent-contrast, #052e16);
    font-weight: 700;
    box-shadow: 0 2px 8px color-mix(in srgb, var(--p-accent) 28%, transparent);
  }

  .drill--minimal .m-mode-tab.is-on,
  .drill--calm .m-mode-tab.is-on {
    box-shadow: none;
  }

  .m-progress-line {
    position: absolute;
    left: 12px;
    right: 12px;
    bottom: 0;
    height: 2px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--p-border) 65%, transparent);
    overflow: hidden;
  }

  .m-progress-fill {
    height: 100%;
    border-radius: 999px;
    background: var(--p-accent);
    transition: width 260ms ease;
  }

  .question-card {
    padding: 18px 15px 18px;
    border-radius: 18px;
    gap: 18px;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.14);
  }

  .actions {
    gap: 10px;
    padding-top: 14px;
  }

  .actions--instant-idle {
    padding-top: 4px;
    border-top: 0;
    justify-content: center;
  }

  .instant-hint {
    font-size: 12px;
    line-height: 1.5;
    text-align: center;
    opacity: 0.78;
  }

  .actions-primary,
  .actions-primary-wrap {
    flex: 1 1 140px;
    width: 100%;
  }

  .actions-primary-wrap :deep(button) {
    width: 100%;
    justify-content: center;
  }

  .actions-secondary,
  .actions-secondary-wrap {
    flex: 1 1 120px;
  }

  .actions-secondary-wrap :deep(button) {
    width: 100%;
    justify-content: center;
  }

  .subtle-link {
    display: none;
  }
}

/* ============ 沉静刷题入口按钮与黑白极简专注布局 ============ */
.tool-btn--icon {
  width: 36px;
  padding: 0;
  justify-content: center;
}

.tool-btn--calm {
  border-color: var(--p-border-strong);
  color: var(--text-primary);
}

.tool-btn--calm:hover {
  background: var(--text-primary);
  border-color: var(--text-primary);
  color: var(--p-surface);
}

.calm-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--p-border-strong);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--text-primary);
}

.calm-badge-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--text-primary);
}

.calm-title-text {
  color: var(--text-primary);
  font-weight: 800;
}

.calm-timer {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
}

.calm-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 40px;
  padding: 0 22px;
  border-radius: 10px;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
  transition: transform 140ms ease, opacity 140ms ease, background-color 140ms ease, border-color 140ms ease;
}

.calm-btn:active:not(:disabled) {
  transform: scale(0.985);
}

.calm-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.calm-btn--primary {
  border: 1px solid var(--p-accent);
  background: var(--p-accent);
  color: var(--p-accent-contrast);
}

.calm-btn--primary:hover:not(:disabled) {
  opacity: 0.88;
  transform: translateY(-1px);
}

.calm-btn--secondary {
  border: 1px solid var(--p-border-strong);
  background: transparent;
  color: var(--text-primary);
}

.calm-btn--secondary:hover {
  background: var(--p-surface-hover);
  border-color: var(--text-primary);
  transform: translateY(-1px);
}

.calm-foot-hint {
  margin: 0;
  text-align: center;
  font-size: 11.5px;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.calm-foot-hint kbd {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 5px;
  border: 1px solid var(--p-border-strong);
  background: var(--p-surface);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  color: var(--text-secondary);
}

/* 沉静模式整体极简覆写：去除毛玻璃、重阴影与一切彩色装饰 */
.drill--calm {
  max-width: 1180px;
  gap: 24px 22px;
}

.drill--calm .studio-bar {
  padding: 10px 4px 16px;
  border-radius: 0;
  border: none;
  border-bottom: 1px solid var(--p-border);
  background: transparent;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  box-shadow: none;
}

.drill--calm .title {
  font-size: 18px;
  letter-spacing: -0.015em;
}

.drill--calm .mode-switch {
  padding: 3px;
  border-radius: 10px;
  background: var(--p-surface);
  border: 1px solid var(--p-border);
  gap: 2px;
}

.drill--calm .mode-tab {
  height: 30px;
  padding: 0 13px;
  border-radius: 7px;
  font-size: 12.5px;
  font-weight: 600;
}

.drill--calm .mode-tab--on {
  background: var(--p-accent);
  color: var(--p-accent-contrast);
  box-shadow: none;
}

.drill--calm .tool-btn {
  height: 34px;
  border-radius: 9px;
  background: transparent;
  border: 1px solid var(--p-border);
  color: var(--text-secondary);
  font-size: 12.5px;
}

.drill--calm .tool-btn:hover {
  border-color: var(--text-primary);
  color: var(--text-primary);
  background: var(--p-surface-hover);
}

/* 极简模式刷题栏：清晰 1px 扁平层次，去掉厚重卡片阴影与视觉噪音 */
.drill--minimal .studio-bar {
  padding: 12px 16px;
  border-radius: 10px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
  box-shadow: none;
}

.drill--minimal .title {
  font-size: 17px;
  font-weight: 700;
}

.drill--minimal .mode-switch {
  padding: 3px;
  border-radius: 9px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  gap: 2px;
}

.drill--minimal .mode-tab {
  height: 30px;
  padding: 0 12px;
  border-radius: 7px;
  font-size: 13px;
  font-weight: 500;
}

.drill--minimal .mode-tab--on {
  background: var(--p-accent);
  color: var(--p-accent-contrast);
  font-weight: 600;
  box-shadow: none;
}

.drill--minimal .tool-btn {
  height: 34px;
  border-radius: 8px;
  background: var(--p-surface);
  border: 1px solid var(--p-border);
  color: var(--text-primary);
  font-size: 13px;
}

.drill--minimal .tool-btn:hover {
  background: var(--p-surface-hover);
  border-color: var(--p-border-strong);
}

.min-menu-autonext {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 2px 4px 6px;
}

.drill--calm .tool-btn.is-active,
.drill--calm .tool-btn.is-fav {
  border-color: var(--text-primary);
  background: var(--p-accent-soft);
  color: var(--text-primary);
}

.drill--calm .tool-btn--calm.is-calm-on {
  border-color: var(--p-accent);
  background: var(--p-accent);
  color: var(--p-accent-contrast);
}

.drill--calm .tool-btn--calm.is-calm-on:hover {
  opacity: 0.86;
}

.drill--calm .tool-badge {
  background: var(--p-surface-2);
  color: var(--text-primary);
}

.drill--calm.drill--expanded .stage-main {
  max-width: 820px;
}

.drill--calm .question-card {
  padding: 40px 46px;
  border-radius: 14px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
  box-shadow: none;
  gap: 30px;
}

.drill--calm .actions {
  padding-top: 22px;
  border-top: 1px solid var(--p-border);
}

.drill--calm .action-pill {
  height: 40px;
  border-radius: 10px;
  background: transparent;
  border: 1px solid var(--p-border-strong);
  color: var(--text-primary);
}

.drill--calm .action-pill:hover {
  border-color: var(--text-primary);
  background: var(--p-surface-hover);
}

.drill--calm .action-pill--pending {
  border-style: dashed;
  border-color: var(--p-border-strong);
  background: var(--p-surface-2);
  color: var(--text-primary);
}

.drill--calm .subtle-link:hover {
  color: var(--text-primary);
  background: var(--p-accent-soft);
}

.drill--calm .rail-card {
  border-radius: 14px;
  background: var(--p-surface);
  border: 1px solid var(--p-border);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  box-shadow: none;
  max-height: calc(100vh - 110px);
}

.drill--calm .share-notice {
  border-color: var(--p-border-strong);
  background: var(--p-surface);
  color: var(--text-primary);
}

@media (max-width: 767px) {
  .drill--calm .question-card {
    padding: 18px 15px;
    gap: 18px;
  }
  .drill--calm .actions.actions--instant-idle {
    padding-top: 4px;
    border-top: 0;
  }
  .drill--calm .rail-card {
    border-radius: 22px 22px 0 0;
    max-height: 76dvh;
  }
}
</style>
