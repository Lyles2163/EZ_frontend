<!-- src/views/Practice/Drill.vue -->
<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import JellyRadio, { type JellyRadioItem } from '../../components/JellyRadio.vue'
import SpecularButton from '../../components/button/SpecularButton.vue'
import AnswerCard from '../../components/practice/AnswerCard.vue'
import EmptyState from '../../components/practice/EmptyState.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import QuestionBody from '../../components/practice/QuestionBody.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import BorderGlow from '../../components/vuebits/BorderGlow.vue'
import { useDrill, type DrillTarget } from '../../composables/useDrill'
import { useSubjects } from '../../composables/useSubjects'
import { useTheme } from '../../composables/useTheme'

const route = useRoute()
const router = useRouter()
const theme = useTheme()
const { current: currentSubject, ensure } = useSubjects()
const drill = useDrill(() => currentSubject.value?.id ?? null)

const modeItems: JellyRadioItem[] = [
  { value: '1', label: '顺序练习' },
  { value: '3', label: '智能练习' },
]

const cardGlow = computed(() =>
  theme.value === 'dark'
    ? { bg: '#0d101c', glowColor: '158 76 58', colors: ['#34d399', '#38bdf8', '#818cf8'] }
    : { bg: '#ffffff', glowColor: '158 68 42', colors: ['#10b981', '#0284c7', '#6366f1'] },
)

const radioPalette = computed(() =>
  theme.value === 'dark'
    ? { chip: 'rgba(255, 255, 255, 0.05)', active: '#34d399', text: '#a1a1aa', activeText: '#052e16' }
    : { chip: 'rgba(24, 24, 27, 0.06)', active: '#059669', text: '#52525b', activeText: '#ffffff' },
)

const primaryBtn = computed(() =>
  theme.value === 'dark'
    ? { tint: '#ffffff', textColor: '#09090b', lineColor: '#e4e4e7', baseColor: '#fafafa' }
    : { tint: '#18181b', textColor: '#ffffff', lineColor: '#3f3f46', baseColor: '#18181b' },
)

const secondaryBtn = computed(() =>
  theme.value === 'dark'
    ? { tint: '#14192b', textColor: '#e4e4e7', lineColor: '#34d399', baseColor: '#111524' }
    : { tint: '#f4f6fb', textColor: '#18181b', lineColor: '#059669', baseColor: '#ffffff' },
)

function queryQuestionId(): number | null {
  const raw = route.query.questionId
  const value = Array.isArray(raw) ? raw[0] : raw
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

function openCurrent(): void {
  const qid = queryQuestionId()
  void drill.open(qid !== null ? { kind: 'question', questionId: qid } : { kind: 'mode', mode: drill.mode.value })
}

function navigateTo(target: DrillTarget): void {
  const wanted = target.kind === 'question' ? String(target.questionId) : ''
  const current = queryQuestionId() === null ? '' : String(queryQuestionId())
  if (wanted === current) {
    void drill.open(target)
    return
  }
  void router.replace({
    name: 'practice-drill',
    query: wanted ? { questionId: wanted } : {},
  })
}

function onModeChange(val: string): void {
  navigateTo({ kind: 'mode', mode: val === '3' ? 3 : 1 })
}

function selectCell(questionId: number): void {
  navigateTo({ kind: 'question', questionId })
}

function nextQuestion(): void {
  navigateTo({ kind: 'mode', mode: drill.mode.value })
}

function percent(accuracy: number): string {
  return `${Math.round(accuracy * 10000) / 100}%`
}

const revealedResult = computed(() => (drill.showAnswer.value ? drill.result.value : null))

const verdictTone = computed(() => {
  if (drill.canJudge.value) return 'is-pending'
  if (drill.result.value?.isCorrect) return 'is-correct'
  return 'is-wrong'
})

function dismissError(): void {
  drill.error.value = null
}

let loadedFor: number | null = null

function loadForSubject(first: boolean): void {
  void drill.loadCard()
  if (first) openCurrent()
  else navigateTo({ kind: 'mode', mode: drill.mode.value })
}

onMounted(() => { void ensure() })

watch(() => currentSubject.value?.id, id => {
  if (typeof id !== 'number' || id === loadedFor) return
  const first = loadedFor === null
  loadedFor = id
  loadForSubject(first)
}, { immediate: true })

watch(() => route.query.questionId, openCurrent)
</script>

<template>
  <section class="drill">
    <!-- 顶部科目控制横栏 -->
    <BorderGlow
      :background-color="cardGlow.bg"
      :glow-color="cardGlow.glowColor"
      :colors="cardGlow.colors"
      :border-radius="20"
      :glow-radius="32"
      :glow-intensity="theme === 'dark' ? 0.85 : 0.58"
      :fill-opacity="theme === 'dark' ? 0.3 : 0.2"
      class-name="span-all"
    >
      <header class="head">
        <div class="head-main">
          <div class="eyebrow">FOCUS DRILL SESSION</div>
          <h1 class="title">
            <ShinyText
              :text="currentSubject?.name ?? '未选题'"
              :color="theme === 'dark' ? '#e4e4e7' : '#18181b'"
              :shine-color="theme === 'dark' ? '#34d399' : '#059669'"
              :speed="3.4"
              :spread="110"
            />
          </h1>
          <p v-if="currentSubject" class="stat">
            共 {{ currentSubject.questionCount }} 题 · 已答 {{ currentSubject.myTotal }} 次 ·
            正确率 {{ percent(currentSubject.myAccuracy) }}
          </p>
        </div>

        <div class="head-controls">
          <JellyRadio
            :items="modeItems"
            :value="String(drill.mode.value)"
            aria-label="切换练习模式"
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
            @change="onModeChange"
          />

          <button
            class="fav-btn"
            :class="{ 'is-fav': drill.favorited.value }"
            type="button"
            @click="drill.toggleFav()"
          >
            <span aria-hidden="true">{{ drill.favorited.value ? '★' : '☆' }}</span>
            <span>{{ drill.favorited.value ? '已收藏' : '收藏本题' }}</span>
          </button>
        </div>
      </header>
    </BorderGlow>

    <ErrorBar v-if="drill.error.value" class="span-all" :message="drill.error.value" @dismiss="dismissError" />

    <BorderGlow
      v-if="drill.finished.value"
      :background-color="cardGlow.bg"
      :glow-color="cardGlow.glowColor"
      :colors="cardGlow.colors"
      :border-radius="20"
      class-name="span-all"
    >
      <EmptyState
        title="这一科已经全部作答"
        hint="换个模式，或者去错题本看看没掌握的题目。"
      >
        <button class="ghost" type="button" @click="navigateTo({ kind: 'mode', mode: 3 })">智能练习</button>
      </EmptyState>
    </BorderGlow>

    <div v-else-if="drill.question.value" class="q-main">
      <BorderGlow
        :background-color="cardGlow.bg"
        :glow-color="cardGlow.glowColor"
        :colors="cardGlow.colors"
        :border-radius="22"
        :glow-radius="34"
        :glow-intensity="theme === 'dark' ? 0.82 : 0.56"
        :fill-opacity="theme === 'dark' ? 0.28 : 0.18"
        class-name="card-shell"
      >
        <div class="question-surface">
          <QuestionBody
            :question="drill.question.value"
            :model-value="drill.model.value"
            @update:model-value="drill.model.value = $event"
          />

          <div class="actions">
            <SpecularButton
              size="md"
              :radius="999"
              :tint="primaryBtn.tint"
              :tint-opacity="1"
              :blur="0"
              :text-color="primaryBtn.textColor"
              :line-color="primaryBtn.lineColor"
              :base-color="primaryBtn.baseColor"
              :intensity="0.92"
              :shine-size="14"
              :shine-fade="40"
              :thickness="1"
              :speed="0.35"
              follow-mouse
              :proximity="200"
              :auto-animate="false"
              :disabled="drill.busy.value"
              @click="drill.submit()"
            >
              {{ drill.busy.value ? '提交中…' : '提交答案' }}
            </SpecularButton>

            <SpecularButton
              v-if="drill.result.value"
              size="md"
              :radius="999"
              :tint="secondaryBtn.tint"
              :tint-opacity="0.96"
              :blur="0"
              :text-color="secondaryBtn.textColor"
              :line-color="secondaryBtn.lineColor"
              :base-color="secondaryBtn.baseColor"
              :intensity="0.86"
              :shine-size="12"
              :shine-fade="38"
              :thickness="1"
              :speed="0.38"
              follow-mouse
              :proximity="200"
              :auto-animate="false"
              @click="nextQuestion()"
            >
              下一题 →
            </SpecularButton>
          </div>

          <p v-if="drill.judgedTip.value" class="tip">{{ drill.judgedTip.value }}</p>
        </div>
      </BorderGlow>

      <div v-if="drill.result.value || drill.canJudge.value" class="panel" :class="verdictTone">
        <p class="verdict">
          <template v-if="drill.canJudge.value">这道题不自动判分，请自评。</template>
          <template v-else-if="drill.result.value?.isCorrect">✓ 回答正确</template>
          <template v-else>✕ 回答有误</template>
        </p>

        <template v-if="revealedResult">
          <p class="row"><b>正确答案</b><code>{{ revealedResult.correctAnswerJson }}</code></p>
          <p v-if="revealedResult.analysis" class="row"><b>解析</b>{{ revealedResult.analysis }}</p>
          <p v-if="drill.stat.value" class="row">
            <b>科目统计</b>共 {{ drill.stat.value.total }} 题 · 对 {{ drill.stat.value.correct }} ·
            错 {{ drill.stat.value.wrong }} · 正确率 {{ percent(drill.stat.value.accuracy) }}
          </p>
          <p class="row">
            <b>本题</b>累计答错 {{ revealedResult.wrongCount }} 次
            <span v-if="revealedResult.wrongMastered">· 已掌握</span>
            <span v-else>· 未掌握</span>
          </p>
        </template>

        <div v-if="drill.canJudge.value" class="judge-actions">
          <button type="button" class="primary" :disabled="drill.judging.value" @click="drill.judge(true)">
            我答对了
          </button>
          <button type="button" class="ghost" :disabled="drill.judging.value" @click="drill.judge(false)">
            我答错了
          </button>
        </div>
      </div>
    </div>

    <p v-else-if="!drill.loading.value && !drill.error.value" class="tip span-all">
      这道题暂时打不开，换个模式或去列表里点一道。
    </p>

    <aside class="rail">
      <BorderGlow
        :background-color="cardGlow.bg"
        :glow-color="cardGlow.glowColor"
        :colors="cardGlow.colors"
        :border-radius="20"
        :glow-radius="28"
        :glow-intensity="theme === 'dark' ? 0.78 : 0.52"
        :fill-opacity="theme === 'dark' ? 0.24 : 0.16"
        class-name="card-shell"
      >
        <div class="rail-inner">
          <div class="rail-title">
            <span>答题卡</span>
            <span class="rail-count">{{ drill.cardCells.value.length }} 题</span>
          </div>
          <AnswerCard
            :cells="drill.cardCells.value"
            :current-id="drill.currentId.value"
            @select="selectCell"
          />
        </div>
      </BorderGlow>
    </aside>
  </section>
</template>

<style scoped>
.drill {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 292px;
  gap: 18px 20px;
  max-width: 1180px;
  margin: 0 auto;
  width: 100%;
  padding-bottom: 24px;
}

.span-all {
  grid-column: 1 / -1;
}

.card-shell {
  width: 100%;
  display: block;
}

.head {
  padding: 20px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.head-main {
  flex: 1;
  min-width: 180px;
}

.eyebrow {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: var(--p-accent);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  margin-bottom: 4px;
}

.title {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.stat {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--text-muted);
}

.head-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.fav-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-secondary);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 160ms ease, color 160ms ease, background-color 160ms ease;
}

.fav-btn:hover {
  border-color: var(--p-border-strong);
  color: var(--text-primary);
}

.fav-btn.is-fav {
  border-color: rgba(251, 191, 36, 0.5);
  background: rgba(251, 191, 36, 0.14);
  color: #fbbf24;
}

.q-main {
  grid-column: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.question-surface {
  padding: 24px 26px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.rail {
  grid-column: 2;
  min-width: 0;
  align-self: start;
  position: sticky;
  top: 0;
}

.rail-inner {
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.rail-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text-primary);
}

.rail-count {
  font-size: 11.5px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.drill:not(:has(.q-main)) .rail {
  grid-column: 1 / -1;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--p-border);
}

.panel {
  padding: 18px 20px;
  border-radius: 18px;
  border: 1px solid var(--p-border);
  border-left: 4px solid var(--p-accent);
  background: var(--p-surface);
  display: grid;
  gap: 9px;
}

.panel.is-correct {
  border-left-color: var(--p-correct);
}

.panel.is-wrong {
  border-left-color: var(--p-wrong);
}

.panel.is-pending {
  border-left-color: var(--p-pending);
}

.verdict {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
}

.panel.is-correct .verdict { color: var(--p-correct); }
.panel.is-wrong .verdict { color: var(--p-wrong); }
.panel.is-pending .verdict { color: var(--p-pending); }

.row {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--text-secondary);
}

.row b {
  margin-right: 8px;
  color: var(--text-muted);
  font-weight: 600;
}

.row code {
  padding: 2px 8px;
  border-radius: 7px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  color: var(--text-primary);
}

.judge-actions {
  display: flex;
  gap: 10px;
  margin-top: 4px;
}

.ghost,
.primary {
  padding: 8px 16px;
  border-radius: 999px;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-secondary);
}

.primary {
  background: var(--primary-500);
  border-color: var(--primary-500);
  color: var(--primary-contrast);
}

.ghost:disabled,
.primary:disabled {
  opacity: 0.6;
  cursor: default;
}

.tip {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
}

@media (max-width: 1099px) {
  .drill {
    grid-template-columns: minmax(0, 1fr);
  }
  .q-main,
  .rail {
    grid-column: 1;
  }
  .rail {
    position: static;
  }
}
</style>
