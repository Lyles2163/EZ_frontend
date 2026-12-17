<!-- src/components/practice/FlashcardDeck.vue -->
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { difficultyText, formatStudyAnswer, shuffleCards } from '../../api/practice/study'
import type { StudyQuestion } from '../../api/practice/types'
import { useMinimalMode } from '../../composables/useMinimalMode'
import { useTheme } from '../../composables/useTheme'
import { usePracticeStore, type FlashcardPreset } from '../../stores/practice'
import HoloCard from '../vuebits/HoloCard.vue'
import { buildStudyHoloCardSvg } from './studyHoloCardSvg'

type HoloShaderPreset = 'shards' | 'gold' | 'cosmos' | 'rainbow' | 'bursts'

const HOLO_PRESETS: ReadonlyArray<{
  id: FlashcardPreset
  label: string
  title: string
  foilDark: string
  foilLight: string
}> = [
  { id: 'none', label: '无条纹', title: '纯净素面卡，无全息条纹与反光干扰', foilDark: '#e2e8f0', foilLight: '#e2e8f0' },
  { id: 'shards', label: '棱晶', title: '棱晶全息折射质感', foilDark: '#6ee7b7', foilLight: '#a7f3d0' },
  { id: 'gold', label: '鎏金', title: '鎏金蚀刻全息质感', foilDark: '#fde68a', foilLight: '#fef08a' },
  { id: 'cosmos', label: '星穹', title: '星穹微光全息质感', foilDark: '#93c5fd', foilLight: '#bae6fd' },
  { id: 'rainbow', label: '虹彩', title: '虹彩光谱全息质感', foilDark: '#e2e8f0', foilLight: '#e2e8f0' },
  { id: 'bursts', label: '星芒', title: '星芒放射全息质感', foilDark: '#c4b5fd', foilLight: '#ddd6fe' },
]

const props = defineProps<{
  subjectId: number | null
  cards: StudyQuestion[]
  loading?: boolean
  togglingFav?: boolean
  calm?: boolean
}>()

const emit = defineEmits<{
  'toggle-favorite': [questionId: number]
  'active-change': [questionId: number]
}>()

const theme = useTheme()
const { isMinimalActive } = useMinimalMode()
const practiceStore = usePracticeStore()
const holoRef = ref<InstanceType<typeof HoloCard> | null>(null)
const isNarrowViewport = ref(typeof window !== 'undefined' ? window.innerWidth < 768 : false)

function syncViewport(): void {
  if (typeof window === 'undefined') return
  isNarrowViewport.value = window.innerWidth < 768
}

const flipped = ref(false)
const hideOptions = ref(false)
const shuffled = ref(false)
const onlyUnmastered = ref(false)
const showFullText = ref(false)
const activePreset = computed<FlashcardPreset>({
  get: () => practiceStore.flashcardPreset,
  set: val => practiceStore.setFlashcardPreset(val),
})
const currentIndex = ref(0)
const orderIds = ref<number[]>([])
const masteredIds = ref<Set<number>>(new Set())

function storageKey(subjectId: number | null): string | null {
  return subjectId !== null ? `ez-memorize-mastered-${subjectId}` : null
}

function loadMastered(subjectId: number | null): void {
  const key = storageKey(subjectId)
  if (!key) {
    masteredIds.value = new Set()
    return
  }
  try {
    const raw = localStorage.getItem(key)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    if (Array.isArray(parsed)) {
      masteredIds.value = new Set(parsed.filter((v): v is number => typeof v === 'number'))
      return
    }
  } catch {
    // ignore corrupted localStorage
  }
  masteredIds.value = new Set()
}

function persistMastered(): void {
  const key = storageKey(props.subjectId)
  if (!key) return
  try {
    localStorage.setItem(key, JSON.stringify([...masteredIds.value]))
  } catch {
    // ignore storage errors
  }
}

function resetFlip(): void {
  flipped.value = false
  holoRef.value?.setFlipped(false)
}

watch(
  () => props.subjectId,
  id => {
    loadMastered(id)
    resetFlip()
    showFullText.value = false
    currentIndex.value = 0
  },
  { immediate: true },
)

const cardById = computed(() => {
  const map = new Map<number, StudyQuestion>()
  for (const c of props.cards) map.set(c.questionId, c)
  return map
})

watch(
  () => props.cards,
  list => {
    const ids = list.map(c => c.questionId)
    orderIds.value = shuffled.value ? shuffleCards(ids) : ids
    if (currentIndex.value >= ids.length) {
      currentIndex.value = 0
    }
    resetFlip()
  },
  { immediate: true },
)

const visibleCards = computed<StudyQuestion[]>(() => {
  const ordered = orderIds.value
    .map(id => cardById.value.get(id))
    .filter((c): c is StudyQuestion => Boolean(c))
  if (!onlyUnmastered.value) return ordered
  return ordered.filter(c => !masteredIds.value.has(c.questionId))
})

const safeIndex = computed(() => {
  if (!visibleCards.value.length) return 0
  return Math.min(Math.max(currentIndex.value, 0), visibleCards.value.length - 1)
})

const currentCard = computed<StudyQuestion | null>(() => visibleCards.value[safeIndex.value] ?? null)

watch(
  currentCard,
  card => {
    if (card) emit('active-change', card.questionId)
  },
  { immediate: true },
)

const isCurrentMastered = computed(() =>
  currentCard.value ? masteredIds.value.has(currentCard.value.questionId) : false,
)

const formattedAnswer = computed(() =>
  currentCard.value ? formatStudyAnswer(currentCard.value) : null,
)

const isPlainCard = computed(() => Boolean(props.calm) || activePreset.value === 'none')

const holoShaderPreset = computed<HoloShaderPreset>(() =>
  activePreset.value === 'none' ? 'shards' : activePreset.value,
)

const presetMeta = computed(
  () => HOLO_PRESETS.find(p => p.id === activePreset.value) ?? HOLO_PRESETS[0]!,
)

const holoFoilColor = computed(() =>
  theme.value === 'dark' ? presetMeta.value.foilDark : presetMeta.value.foilLight,
)

const holoBundle = computed(() => {
  if (!currentCard.value) return null
  return buildStudyHoloCardSvg(currentCard.value, theme.value, {
    hideOptions: hideOptions.value,
    mastered: isCurrentMastered.value,
    cardPosition: visibleCards.value.length ? safeIndex.value + 1 : 0,
    totalCards: visibleCards.value.length,
    plain: isPlainCard.value,
    monochrome: Boolean(props.calm),
  })
})

const currentDiffLabel = computed(() =>
  currentCard.value ? difficultyText(currentCard.value.difficulty) : null,
)

const currentHasChoices = computed(
  () => Boolean(currentCard.value && (currentCard.value.type === 1 || currentCard.value.type === 2) && currentCard.value.options.length > 0),
)

/**
 * 窄屏（<768px）、极简模式或超长题自动切换原生 HTML 翻卡视图：
 * 避免 1200px SVG 在手机端被缩成极小字号，也确保超长题干/选项/解析完整展示不裁切。
 */
const useReadableHtmlCard = computed(() => {
  if (isNarrowViewport.value || isMinimalActive.value) return true
  if (!holoBundle.value) return false
  return holoBundle.value.truncated || holoBundle.value.svgHeight > 1020
})

const masteredCount = computed(() =>
  props.cards.reduce((acc, c) => acc + (masteredIds.value.has(c.questionId) ? 1 : 0), 0),
)

const progressPercent = computed(() => {
  if (!visibleCards.value.length) return 0
  return Math.round(((safeIndex.value + 1) / visibleCards.value.length) * 100)
})

function onHoloFlipped(val: boolean): void {
  flipped.value = val
}

function flip(): void {
  if (!currentCard.value) return
  if (holoRef.value) {
    holoRef.value.toggle()
  } else {
    flipped.value = !flipped.value
  }
}

function goPrev(): void {
  if (!visibleCards.value.length) return
  resetFlip()
  showFullText.value = false
  currentIndex.value = safeIndex.value > 0 ? safeIndex.value - 1 : visibleCards.value.length - 1
}

function goNext(): void {
  if (!visibleCards.value.length) return
  resetFlip()
  showFullText.value = false
  currentIndex.value = safeIndex.value < visibleCards.value.length - 1 ? safeIndex.value + 1 : 0
}

function toggleShuffle(): void {
  shuffled.value = !shuffled.value
  const ids = props.cards.map(c => c.questionId)
  orderIds.value = shuffled.value ? shuffleCards(ids) : ids
  currentIndex.value = 0
  resetFlip()
}

function toggleFilterUnmastered(): void {
  onlyUnmastered.value = !onlyUnmastered.value
  currentIndex.value = 0
  resetFlip()
}

function markMastered(mastered: boolean, autoNext = true): void {
  const card = currentCard.value
  if (!card) return
  const next = new Set(masteredIds.value)
  if (mastered) next.add(card.questionId)
  else next.delete(card.questionId)
  masteredIds.value = next
  persistMastered()
  if (autoNext) {
    resetFlip()
    showFullText.value = false
    if (!onlyUnmastered.value && visibleCards.value.length > 1) {
      currentIndex.value = safeIndex.value < visibleCards.value.length - 1 ? safeIndex.value + 1 : 0
    } else if (safeIndex.value >= visibleCards.value.length) {
      currentIndex.value = 0
    }
  }
}

function resetMastery(): void {
  masteredIds.value = new Set()
  persistMastered()
  onlyUnmastered.value = false
  currentIndex.value = 0
  resetFlip()
}

function jumpToQuestion(questionId: number): void {
  if (onlyUnmastered.value && masteredIds.value.has(questionId)) {
    onlyUnmastered.value = false
  }
  const idx = visibleCards.value.findIndex(c => c.questionId === questionId)
  if (idx >= 0) {
    currentIndex.value = idx
    resetFlip()
    showFullText.value = false
  }
}

defineExpose({ jumpToQuestion })

function onKeydown(e: KeyboardEvent): void {
  if (e.defaultPrevented) return
  const target = e.target as HTMLElement | null
  if (
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable)
  ) {
    return
  }
  if (e.code === 'Space' || e.key === 'Enter') {
    if (!currentCard.value) return
    e.preventDefault()
    flip()
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    goPrev()
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    goNext()
  } else if (e.key === 'f' || e.key === 'F') {
    if (currentCard.value) {
      e.preventDefault()
      emit('toggle-favorite', currentCard.value.questionId)
    }
  }
}

onMounted(() => {
  syncViewport()
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('resize', syncViewport, { passive: true })
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', syncViewport)
})
</script>

<template>
  <div class="flash-wrap" :class="{ 'flash-wrap--calm': calm }">
    <!-- 顶部记忆与全息质感控制条 -->
    <div class="deck-bar">
      <div class="deck-progress-group">
        <div class="deck-counter">
          <span class="counter-now">{{ visibleCards.length ? safeIndex + 1 : 0 }}</span>
          <span class="counter-sep">/</span>
          <span class="counter-total">{{ visibleCards.length }}</span>
        </div>
        <span class="mastery-chip">
          <i class="mastery-dot" />
          已记牢 {{ masteredCount }} / {{ cards.length }}
        </span>
      </div>

      <div class="deck-toggles">
        <!-- 卡片质感切换（沉静模式与原生高清阅读态下隐藏全息质感条） -->
        <div v-if="!calm && !useReadableHtmlCard" class="holo-preset-group" role="group" aria-label="卡片质感">
          <button
            v-for="p in HOLO_PRESETS"
            :key="p.id"
            type="button"
            class="preset-chip"
            :class="{ 'preset-chip--on': activePreset === p.id }"
            :title="p.title"
            :aria-pressed="activePreset === p.id"
            @click="activePreset = p.id"
          >
            {{ p.label }}
          </button>
        </div>
        <span v-else-if="calm" class="calm-card-tag">纯净无条纹 · 黑白素面</span>

        <button
          type="button"
          class="deck-pill"
          :class="{ 'deck-pill--on': hideOptions }"
          @click="hideOptions = !hideOptions"
        >
          {{ hideOptions ? '显示选项' : '隐藏选项自测' }}
        </button>
        <button
          type="button"
          class="deck-pill"
          :class="{ 'deck-pill--on': shuffled }"
          @click="toggleShuffle"
        >
          {{ shuffled ? '已乱序' : '随机打乱' }}
        </button>
        <button
          type="button"
          class="deck-pill"
          :class="{ 'deck-pill--on': onlyUnmastered }"
          @click="toggleFilterUnmastered"
        >
          只看未记牢
        </button>
        <button
          v-if="masteredCount > 0"
          type="button"
          class="deck-pill deck-pill--ghost"
          @click="resetMastery"
        >
          重置记忆
        </button>
      </div>
    </div>

    <!-- 细进度条 -->
    <div class="progress-track" aria-hidden="true">
      <div class="progress-fill" :style="{ width: `${progressPercent}%` }" />
    </div>

    <!-- 加载态 -->
    <div v-if="loading" class="deck-placeholder">
      <div class="skeleton-card">
        <div class="sk-line sk-short" />
        <div class="sk-line sk-long" />
        <div class="sk-line sk-mid" />
        <div class="sk-box" />
      </div>
    </div>

    <!-- 空态：全部记牢或无题目 -->
    <div v-else-if="!currentCard || !holoBundle" class="deck-empty">
      <template v-if="onlyUnmastered && cards.length > 0">
        <div class="empty-badge">✓</div>
        <h3>本科目全部 {{ cards.length }} 张全息卡都已记牢</h3>
        <p>可以切回全部卡片复盘，或重置记忆进度开启新一轮背题。</p>
        <div class="empty-actions">
          <button type="button" class="nav-btn nav-btn--primary" @click="onlyUnmastered = false">
            查看全部卡片
          </button>
          <button type="button" class="nav-btn" @click="resetMastery">
            重置本轮进度
          </button>
        </div>
      </template>
      <template v-else>
        <div class="empty-badge">◇</div>
        <h3>当前科目还没有可背诵的题目</h3>
        <p>切换到其他科目，或在 AI 对话输入框拖入文件自动生成个人题库。</p>
      </template>
    </div>

    <!-- ================= 3D 翻卡主舞台（支持原生完整阅读卡与 WebGL 全息卡） ================= -->
    <template v-else>
      <div class="holo-stage">
        <div v-if="useReadableHtmlCard" class="readable-card-wrap">
          <article
            class="readable-card"
            :class="{ 'is-flipped': flipped }"
            role="button"
            tabindex="0"
            :aria-pressed="flipped"
            :aria-label="`第 ${currentCard.index} 题，点击翻转查看${flipped ? '题目正面' : '标准答案与解析'}`"
            @click="flip"
            @keydown.enter.prevent="flip"
            @keydown.space.prevent="flip"
          >
            <template v-if="!flipped">
              <header class="rc-head">
                <div class="rc-pills">
                  <span class="rc-pill">题目正面</span>
                  <span class="rc-pill rc-pill--accent">{{ currentCard.typeName || '题目' }}</span>
                  <span class="rc-pill rc-pill--mono">#{{ String(currentCard.index).padStart(2, '0') }}</span>
                  <span
                    v-if="currentDiffLabel"
                    class="rc-pill"
                    :class="`rc-pill--d${currentCard.difficulty}`"
                  >
                    {{ currentDiffLabel }}
                  </span>
                  <span v-if="isCurrentMastered" class="rc-pill rc-pill--accent">✓ 已记牢</span>
                </div>
                <span class="rc-pos">
                  {{ currentCard.favorited ? '★ · ' : '' }}{{ safeIndex + 1 }} / {{ visibleCards.length }}
                </span>
              </header>

              <div class="rc-body">
                <p class="rc-stem">{{ currentCard.title }}</p>

                <div v-if="currentCard.tags.length" class="rc-tags">
                  <span v-for="t in currentCard.tags" :key="t" class="rc-tag">{{ t }}</span>
                </div>

                <div v-if="currentHasChoices && hideOptions" class="rc-hidden-box">
                  <strong>主动回忆模式 · 选项已隐藏</strong>
                  <span>先在脑海中回忆关键结论，再点击卡面或按 Space 翻面核对答案</span>
                </div>

                <ul v-else-if="currentHasChoices" class="rc-options">
                  <li v-for="o in currentCard.options" :key="o.optionKey" class="rc-opt">
                    <span class="rc-opt-key">{{ o.optionKey }}</span>
                    <span class="rc-opt-text">{{ o.content }}</span>
                  </li>
                </ul>

                <div v-else class="rc-prompt-box">
                  {{
                    currentCard.type === 3
                      ? '判断题 · 请先判断正误，再点击卡面翻转核对解析'
                      : currentCard.type === 4
                        ? '填空题 · 请先回想各空关键词，再翻转核对标准答案'
                        : '简答题 · 请先梳理核心作答要点，再翻转查看参考答案与精解'
                  }}
                </div>
              </div>

              <footer class="rc-foot">↻ 点击卡面或按 Space 翻转查看标准答案与解析</footer>
            </template>

            <template v-else>
              <header class="rc-head">
                <div class="rc-pills">
                  <span class="rc-pill rc-pill--accent">答案与精解</span>
                  <span class="rc-pill">{{ currentCard.typeName || '题目' }}</span>
                </div>
                <span class="rc-pos">
                  #{{ String(currentCard.index).padStart(2, '0') }} · {{ safeIndex + 1 }} / {{ visibleCards.length }}
                </span>
              </header>

              <div class="rc-body">
                <p class="rc-stem-brief">{{ currentCard.title }}</p>

                <section v-if="formattedAnswer" class="rc-answer-box">
                  <div class="rc-sec-label">标准答案</div>
                  <div class="rc-answer-head">{{ formattedAnswer.headline }}</div>
                  <ul v-if="formattedAnswer.details.length" class="rc-answer-details">
                    <li v-for="(d, idx) in formattedAnswer.details" :key="idx">{{ d }}</li>
                  </ul>
                </section>

                <section class="rc-analysis-box">
                  <div class="rc-sec-label">深度解析</div>
                  <p class="rc-analysis-text">
                    {{ currentCard.analysis?.trim() || '该题暂未补充文字解析，可结合上方标准答案与知识点标签复盘巩固。' }}
                  </p>
                </section>
              </div>

              <footer class="rc-foot">↻ 再次点击卡面翻回题目正面</footer>
            </template>
          </article>
        </div>

        <div v-else class="holo-pedestal">
          <HoloCard
            ref="holoRef"
            :class-name="isPlainCard ? 'study-holo-card study-holo-card--plain' : 'study-holo-card'"
            :image="holoBundle.frontUri"
            :back-image="holoBundle.backUri"
            :alt="`第 ${currentCard.index} 题：${currentCard.title}（点击翻面查看标准答案与解析）`"
            :preset="holoShaderPreset"
            :foil-color="holoFoilColor"
            :intensity="isPlainCard ? 0 : (theme === 'dark' ? 0.52 : 0.32)"
            :glare="isPlainCard ? 0 : (theme === 'dark' ? 0.34 : 0.24)"
            :edge-sparkle="isPlainCard ? 0 : (theme === 'dark' ? 0.85 : 0.72)"
            :frame="isPlainCard ? 0 : 3"
            :width="860"
            :radius="22"
            :tilt-max="isPlainCard ? (calm ? 0 : 3) : 8"
            :hover-scale="isPlainCard ? (calm ? 1 : 1.008) : 1.018"
            :idle="false"
            :shadow="!calm"
            @update:flipped="onHoloFlipped"
          />
        </div>
      </div>

      <!-- 卡片下方集成操作坞：导航 + 翻面 + 收藏 + 记忆打卡 -->
      <div class="action-dock">
        <div class="dock-nav-group">
          <button type="button" class="nav-btn" @click="goPrev">
            ← 上一张
          </button>

          <button type="button" class="nav-btn nav-btn--flip" @click="flip">
            <span>{{ flipped ? '↻ 翻回题面' : '↻ 翻转看答案' }}</span>
            <kbd>Space</kbd>
          </button>

          <button type="button" class="nav-btn nav-btn--primary" @click="goNext">
            下一张 →
          </button>
        </div>

        <div class="dock-mark-group">
          <button
            type="button"
            class="mark-btn"
            :class="{ 'is-fav': currentCard.favorited }"
            :disabled="togglingFav"
            title="收藏 / 取消收藏（快捷键 F）"
            @click="emit('toggle-favorite', currentCard.questionId)"
          >
            <span>{{ currentCard.favorited ? '★' : '☆' }}</span>
            <span>{{ currentCard.favorited ? '已收藏' : '收藏' }}</span>
          </button>

          <button
            type="button"
            class="mark-btn mark-btn--review"
            @click="markMastered(false, true)"
          >
            ↻ 还需巩固
          </button>

          <button
            type="button"
            class="mark-btn mark-btn--done"
            :class="{ 'is-checked': isCurrentMastered }"
            @click="markMastered(true, true)"
          >
            ✓ {{ isCurrentMastered ? '已记牢' : '标为已记牢' }}
          </button>

          <button
            type="button"
            class="mark-btn mark-btn--text"
            :class="{ 'is-highlight': holoBundle.truncated && !showFullText }"
            @click="showFullText = !showFullText"
          >
            {{ showFullText ? '收起原文' : holoBundle.truncated ? '展开完整文字 ▾' : '复制/看原文' }}
          </button>
        </div>
      </div>

      <!-- 可选纯文本抽屉：超长题干/解析或需要复制文字时一键展开 -->
      <section v-if="showFullText" class="fulltext-drawer">
        <div class="ft-block">
          <div class="ft-label">完整题干</div>
          <p class="ft-text">{{ currentCard.title }}</p>
        </div>
        <div v-if="currentCard.options.length" class="ft-block">
          <div class="ft-label">完整选项</div>
          <ul class="ft-list">
            <li v-for="o in currentCard.options" :key="o.optionKey">
              <b>{{ o.optionKey }}.</b> {{ o.content }}
            </li>
          </ul>
        </div>
        <div v-if="formattedAnswer" class="ft-block">
          <div class="ft-label">标准答案</div>
          <p class="ft-answer">
            <strong>{{ formattedAnswer.headline }}</strong>
            <span v-if="formattedAnswer.details.length"> — {{ formattedAnswer.details.join('；') }}</span>
          </p>
        </div>
        <div v-if="currentCard.analysis" class="ft-block">
          <div class="ft-label">完整解析</div>
          <p class="ft-text">{{ currentCard.analysis }}</p>
        </div>
      </section>

      <p class="kbd-legend">
        快捷键：<kbd>Space</kbd> 翻面 · <kbd>←</kbd> / <kbd>→</kbd> 切题 · <kbd>F</kbd> 收藏 ·
        {{ calm ? '沉静黑白极简背题态' : isPlainCard ? '纯净无条纹阅读态' : '移动鼠标体验 3D 全息折射光效' }}
      </p>
    </template>
  </div>
</template>

<style scoped>
.flash-wrap {
  width: 100%;
  max-width: 1040px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* ============ 顶部控制条 ============ */
.deck-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 14px;
}

.deck-progress-group {
  display: flex;
  align-items: center;
  gap: 10px;
}

.deck-counter {
  display: inline-flex;
  align-items: baseline;
  gap: 3px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
}

.counter-now {
  font-size: 21px;
  font-weight: 800;
  color: var(--text-primary);
}

.counter-sep,
.counter-total {
  font-size: 13.5px;
  color: var(--text-muted);
}

.mastery-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 11px;
  border-radius: 999px;
  background: var(--p-accent-soft);
  color: var(--p-accent);
  font-size: 12px;
  font-weight: 700;
}

.mastery-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--p-accent);
}

.deck-toggles {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.holo-preset-group {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
  gap: 2px;
}

.preset-chip {
  height: 25px;
  padding: 0 10px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  font-size: 11.5px;
  font-weight: 650;
  cursor: pointer;
  transition: all 140ms ease;
}

.preset-chip:hover {
  color: var(--text-primary);
}

.preset-chip--on {
  background: var(--p-accent-soft);
  color: var(--p-accent);
}

.deck-pill {
  height: 31px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
  color: var(--text-secondary);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 150ms ease;
}

.deck-pill:hover {
  border-color: var(--p-border-strong);
  color: var(--text-primary);
}

.deck-pill--on {
  border-color: color-mix(in srgb, var(--p-accent) 48%, transparent);
  background: var(--p-accent-soft);
  color: var(--p-accent);
}

.deck-pill--ghost {
  background: transparent;
}

.progress-track {
  width: 100%;
  height: 5px;
  border-radius: 999px;
  background: var(--p-border);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--p-accent), #38bdf8);
  transition: width 280ms cubic-bezier(0.22, 1, 0.36, 1);
}

/* ============ HoloCard 舞台 ============ */
.holo-stage {
  width: 100%;
  display: flex;
  justify-content: center;
  padding: 6px 0 8px;
}

.holo-pedestal {
  width: 100%;
  display: flex;
  justify-content: center;
}

:deep(.study-holo-card) {
  width: min(860px, 100%) !important;
}

/* 纯净无条纹态：彻底隐去 WebGL 全息镀膜画布，直出高清 SVG 素面，同时保留 180° 弹簧翻面 */
:deep(.study-holo-card--plain .holo-card__face canvas) {
  opacity: 0 !important;
  pointer-events: none;
}

.calm-card-tag {
  display: inline-flex;
  align-items: center;
  height: 31px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: transparent;
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
}

/* ============ 下方综合操作坞 ============ */
.action-dock {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 16px;
  padding: 12px 16px;
  border-radius: 18px;
  border: 1px solid var(--p-border);
  background: color-mix(in srgb, var(--p-surface) 92%, transparent);
  backdrop-filter: blur(12px);
}

.dock-nav-group,
.dock-mark-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.nav-btn {
  height: 38px;
  padding: 0 16px;
  border-radius: 999px;
  border: 1px solid var(--p-border-strong);
  background: var(--p-surface);
  color: var(--text-primary);
  font: inherit;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  transition: all 150ms ease;
}

.nav-btn:hover {
  border-color: var(--p-accent);
  background: var(--p-surface-hover);
  transform: translateY(-1px);
}

.nav-btn--flip {
  border-color: color-mix(in srgb, var(--p-accent) 45%, var(--p-border));
  background: var(--p-accent-soft);
  color: var(--p-accent);
}

.nav-btn--primary {
  background: var(--p-accent);
  border-color: var(--p-accent);
  color: var(--p-accent-contrast, #052e16);
  font-weight: 750;
}

.nav-btn--primary:hover {
  background: var(--p-accent);
  filter: brightness(1.06);
}

.mark-btn {
  height: 34px;
  padding: 0 13px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-secondary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: all 140ms ease;
}

.mark-btn:hover {
  border-color: var(--p-border-strong);
  color: var(--text-primary);
}

.mark-btn.is-fav {
  border-color: rgba(251, 191, 36, 0.5);
  background: rgba(251, 191, 36, 0.14);
  color: #d97706;
}

.mark-btn--review {
  border-color: rgba(245, 158, 11, 0.34);
  background: rgba(245, 158, 11, 0.1);
  color: var(--p-pending);
}

.mark-btn--done {
  border-color: color-mix(in srgb, var(--p-accent) 44%, transparent);
  background: var(--p-accent-soft);
  color: var(--p-accent);
}

.mark-btn--done.is-checked {
  background: var(--p-accent);
  border-color: var(--p-accent);
  color: var(--p-accent-contrast, #052e16);
}

.mark-btn--text.is-highlight {
  border-color: var(--p-accent);
  color: var(--p-accent);
}

/* ============ 纯文本抽屉 ============ */
.fulltext-drawer {
  padding: 18px 22px;
  border-radius: 18px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
  display: flex;
  flex-direction: column;
  gap: 14px;
  user-select: text;
}

.ft-block {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.ft-label {
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.ft-text,
.ft-answer {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.75;
  color: var(--text-primary);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.ft-answer strong {
  color: var(--p-accent);
}

.ft-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
  gap: 8px;
  font-size: 14px;
  color: var(--text-secondary);
}

.ft-list li {
  word-break: break-word;
  overflow-wrap: anywhere;
}

/* ============ 原生高清完整阅读翻卡（移动端 / 极简态 / 超长题自动启用） ============ */
.readable-card-wrap {
  width: min(860px, 100%);
}

.readable-card {
  width: 100%;
  box-sizing: border-box;
  border-radius: 20px;
  border: 1px solid var(--p-border-strong);
  background: var(--p-surface);
  color: var(--text-primary);
  padding: 22px 24px 18px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  cursor: pointer;
  user-select: text;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.14);
  transition: border-color 160ms ease, background-color 160ms ease;
}

.readable-card:hover {
  border-color: var(--p-accent);
}

.rc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--p-border);
}

.rc-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.rc-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 700;
}

.rc-pill--accent {
  border-color: color-mix(in srgb, var(--p-accent) 40%, transparent);
  background: var(--p-accent-soft);
  color: var(--p-accent);
}

.rc-pill--mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.rc-pill--d1 {
  color: var(--p-correct);
  background: rgba(34, 197, 94, 0.12);
  border-color: transparent;
}

.rc-pill--d2 {
  color: var(--p-pending);
  background: rgba(245, 158, 11, 0.12);
  border-color: transparent;
}

.rc-pill--d3 {
  color: var(--p-wrong);
  background: rgba(239, 68, 68, 0.12);
  border-color: transparent;
}

.rc-pos {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
}

.rc-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.rc-stem {
  margin: 0;
  font-size: clamp(16px, 2.2vw, 19px);
  font-weight: 700;
  line-height: 1.75;
  color: var(--text-primary);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.rc-stem-brief {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--text-muted);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.rc-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.rc-tag {
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 600;
}

.rc-options {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
  gap: 10px;
}

.rc-opt {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 13px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  min-width: 0;
}

.rc-opt-key {
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 800;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  background: var(--p-accent-soft);
  border: 1px solid color-mix(in srgb, var(--p-accent) 36%, transparent);
  color: var(--p-accent);
  margin-top: 1px;
}

.rc-opt-text {
  flex: 1;
  min-width: 0;
  font-size: 14.5px;
  line-height: 1.65;
  color: var(--text-primary);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.rc-hidden-box,
.rc-prompt-box {
  padding: 16px;
  border-radius: 14px;
  border: 1px dashed var(--p-border-strong);
  background: var(--p-surface-2);
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--text-secondary);
}

.rc-hidden-box strong {
  color: var(--p-accent);
}

.rc-answer-box,
.rc-analysis-box {
  padding: 14px 16px;
  border-radius: 14px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rc-answer-box {
  border-color: color-mix(in srgb, var(--p-accent) 36%, var(--p-border));
  background: color-mix(in srgb, var(--p-accent) 8%, var(--p-surface-2));
}

.rc-sec-label {
  font-size: 11.5px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: var(--p-accent);
}

.rc-analysis-box .rc-sec-label {
  color: var(--text-muted);
}

.rc-answer-head {
  font-size: 17px;
  font-weight: 800;
  color: var(--text-primary);
  word-break: break-word;
  overflow-wrap: anywhere;
}

.rc-answer-details {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 14px;
  line-height: 1.65;
  color: var(--text-primary);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.rc-analysis-text {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.75;
  color: var(--text-secondary);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.rc-foot {
  padding-top: 12px;
  border-top: 1px solid var(--p-border);
  text-align: center;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-muted);
}

.kbd-legend {
  margin: 0;
  text-align: center;
  font-size: 12px;
  color: var(--text-muted);
}

kbd {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 6px;
  border: 1px solid var(--p-border-strong);
  background: var(--p-surface-2);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  color: var(--text-secondary);
}

/* ============ 空态 & 骨架 ============ */
.deck-empty,
.deck-placeholder {
  border-radius: 24px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
  padding: 52px 28px;
  text-align: center;
}

.empty-badge {
  width: 48px;
  height: 48px;
  margin: 0 auto 14px;
  border-radius: 14px;
  background: var(--p-accent-soft);
  color: var(--p-accent);
  display: grid;
  place-items: center;
  font-size: 22px;
  font-weight: 800;
}

.deck-empty h3 {
  margin: 0 0 8px;
  font-size: 18px;
  color: var(--text-primary);
}

.deck-empty p {
  margin: 0;
  font-size: 14px;
  color: var(--text-muted);
}

.empty-actions {
  margin-top: 20px;
  display: flex;
  justify-content: center;
  gap: 10px;
}

.skeleton-card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 720px;
  margin: 0 auto;
}

.sk-line,
.sk-box {
  border-radius: 10px;
  background: var(--p-surface-2);
  animation: pulse 1.4s ease-in-out infinite;
}

.sk-short { width: 32%; height: 18px; }
.sk-long { width: 92%; height: 28px; }
.sk-mid { width: 68%; height: 22px; }
.sk-box { width: 100%; height: 160px; border-radius: 16px; }

@keyframes pulse {
  0%, 100% { opacity: 0.45; }
  50% { opacity: 0.85; }
}

@media (max-width: 900px) {
  .action-dock {
    justify-content: center;
  }
}

@media (max-width: 767px) {
  .deck-bar {
    gap: 8px 10px;
  }
  .deck-toggles {
    width: 100%;
  }
  .holo-preset-group {
    max-width: 100%;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .holo-preset-group::-webkit-scrollbar {
    display: none;
  }
  .readable-card {
    padding: 16px 16px 14px;
    border-radius: 16px;
    gap: 13px;
  }
  .rc-options {
    grid-template-columns: minmax(0, 1fr);
  }
  .action-dock {
    padding: 10px 12px;
    gap: 10px;
  }
  .dock-nav-group {
    width: 100%;
    justify-content: space-between;
  }
  .dock-nav-group .nav-btn {
    flex: 1 1 auto;
    justify-content: center;
    padding: 0 10px;
    font-size: 13px;
  }
  .dock-nav-group .nav-btn kbd {
    display: none;
  }
  .dock-mark-group {
    width: 100%;
    justify-content: center;
  }
  .fulltext-drawer {
    padding: 14px 16px;
  }
  .kbd-legend {
    display: none;
  }
}

/* ============ 沉静黑白极简背题覆写 ============ */
.flash-wrap--calm :deep(.study-holo-card .holo-card__face) {
  box-shadow: 0 0 0 1px var(--p-border);
}

.flash-wrap--calm .progress-track {
  height: 3px;
}

.flash-wrap--calm .progress-fill {
  background: var(--text-primary);
}

.flash-wrap--calm .action-dock {
  background: var(--p-surface);
  backdrop-filter: none;
  border-radius: 14px;
}

.flash-wrap--calm .mark-btn.is-fav,
.flash-wrap--calm .mark-btn--review,
.flash-wrap--calm .mark-btn--done {
  border-color: var(--p-border-strong);
  background: var(--p-surface-2);
  color: var(--text-primary);
}

.flash-wrap--calm .mark-btn.is-fav,
.flash-wrap--calm .mark-btn--done.is-checked {
  background: var(--p-accent);
  border-color: var(--p-accent);
  color: var(--p-accent-contrast);
}

.flash-wrap--calm .empty-badge {
  background: var(--p-surface-2);
  border: 1px solid var(--p-border-strong);
  color: var(--text-primary);
}
</style>
