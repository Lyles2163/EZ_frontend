<!-- src/views/Practice/Wrong.vue -->
<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import JellyRadio, { type JellyRadioItem } from '../../components/JellyRadio.vue'
import EmptyState from '../../components/practice/EmptyState.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import BorderGlow from '../../components/vuebits/BorderGlow.vue'
import { useSubjects } from '../../composables/useSubjects'
import { useTheme } from '../../composables/useTheme'
import { useWrong, type WrongFilter } from '../../composables/useWrong'
import { formatDateTime } from '../../utils/datetime'

const router = useRouter()
const theme = useTheme()
const { current: currentSubject, ensure } = useSubjects()
const wrong = useWrong(() => currentSubject.value?.id ?? null)

const filterItems: JellyRadioItem[] = [
  { value: 'all', label: '全部' },
  { value: '1', label: '未掌握' },
  { value: '2', label: '已掌握' },
]

const activeFilterValue = computed(() =>
  wrong.status.value === null ? 'all' : String(wrong.status.value),
)

const cardGlow = computed(() =>
  theme.value === 'dark'
    ? { bg: '#0d101c', glowColor: '350 80 64', colors: ['#f87171', '#fbbf24', '#c084fc'] }
    : { bg: '#ffffff', glowColor: '350 70 48', colors: ['#ef4444', '#f59e0b', '#9333ea'] },
)

const radioPalette = computed(() =>
  theme.value === 'dark'
    ? { chip: 'rgba(255, 255, 255, 0.05)', active: '#f87171', text: '#a1a1aa', activeText: '#18181b' }
    : { chip: 'rgba(24, 24, 27, 0.06)', active: '#dc2626', text: '#52525b', activeText: '#ffffff' },
)

const isEmpty = computed(() => !wrong.loading.value && wrong.page.value.total === 0)

onMounted(() => { void ensure() })

let loadedFor: number | null = null

async function load(): Promise<void> {
  loadedFor = currentSubject.value?.id ?? null
  await wrong.reload()
}

watch(() => currentSubject.value?.id, id => {
  if (id !== null && id !== loadedFor) void load()
}, { immediate: true })

function onFilterChange(val: string): void {
  const next: WrongFilter = val === '1' ? 1 : val === '2' ? 2 : null
  void wrong.setStatus(next)
}

function redo(questionId: number): void {
  void router.push({ name: 'practice-drill', query: { questionId: String(questionId) } })
}
</script>

<template>
  <section class="wrong">
    <BorderGlow
      :background-color="cardGlow.bg"
      :glow-color="cardGlow.glowColor"
      :colors="cardGlow.colors"
      :border-radius="22"
      :glow-radius="34"
      :glow-intensity="theme === 'dark' ? 0.85 : 0.58"
      :fill-opacity="theme === 'dark' ? 0.28 : 0.18"
      class-name="shell"
    >
      <header class="head">
        <div>
          <div class="eyebrow">WRONG BOOK · TARGETED REVIEW</div>
          <h1 class="title">
            <ShinyText
              :text="`${currentSubject?.name ?? '未选题'} · 错题本`"
              :color="theme === 'dark' ? '#e4e4e7' : '#18181b'"
              :shine-color="theme === 'dark' ? '#f87171' : '#dc2626'"
              :speed="3.4"
              :spread="110"
            />
          </h1>
        </div>
        <JellyRadio
          :items="filterItems"
          :value="activeFilterValue"
          aria-label="筛选错题掌握状态"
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
          @change="onFilterChange"
        />
      </header>
    </BorderGlow>

    <ErrorBar v-if="wrong.error.value" :message="wrong.error.value" @dismiss="wrong.error.value = null" />

    <div v-if="isEmpty" class="surface-box">
      <EmptyState
        title="这个筛选下没有错题"
        hint="答错的题会进这里；重做对了以后可以标成已掌握。"
      />
    </div>

    <ul v-else class="list">
      <li v-for="r in wrong.rows.value" :key="r.questionId" class="row">
        <div class="main-col">
          <p class="line1">
            <span class="pill idx">第 {{ r.index ?? '—' }} 题</span>
            <span class="pill">题型 {{ r.type }}</span>
            <span class="pill count">错 {{ r.wrongCount }} 次</span>
            <span v-if="r.mastered" class="pill ok">✓ 已掌握</span>
          </p>
          <p class="brief">{{ r.titleBrief }}</p>
          <p class="meta">上次答错：{{ formatDateTime(r.lastWrongAt) }}</p>
        </div>
        <div class="acts">
          <button class="ghost" type="button" @click="redo(r.questionId)">重做</button>
          <button v-if="!r.mastered" class="primary" type="button" @click="wrong.master(r.questionId)">
            已掌握
          </button>
        </div>
      </li>
    </ul>

    <footer class="pager">
      <button class="ghost" type="button" :disabled="!wrong.page.value.hasPrev" @click="wrong.go(-1)">
        上一页
      </button>
      <span class="page-no">{{ wrong.page.value.pageNum }} / {{ wrong.page.value.pages || 1 }}</span>
      <button class="ghost" type="button" :disabled="!wrong.page.value.hasNext" @click="wrong.go(1)">
        下一页
      </button>
    </footer>
  </section>
</template>

<style scoped>
.wrong {
  max-width: 1180px;
  width: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-bottom: 24px;
}

.shell {
  width: 100%;
  display: block;
}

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
  color: var(--p-wrong);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  margin-bottom: 5px;
}

.title {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.surface-box {
  border-radius: 20px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
}

.list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 18px;
  border: 1px solid var(--p-border);
  border-radius: 16px;
  background: var(--p-surface);
  transition: border-color 160ms ease, transform 160ms ease;
}

.row:hover {
  border-color: var(--p-border-strong);
  transform: translateY(-1px);
}

.main-col {
  flex: 1;
  min-width: 0;
}

.line1 {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0 0 8px;
}

.pill {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  color: var(--text-muted);
}

.pill.count {
  color: var(--p-wrong);
  background: rgba(248, 113, 113, 0.12);
  border-color: rgba(248, 113, 113, 0.28);
}

.pill.ok {
  color: var(--p-correct);
  background: rgba(52, 211, 153, 0.14);
  border-color: rgba(52, 211, 153, 0.30);
}

.brief {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.6;
  color: var(--text-primary);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.meta {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--text-muted);
}

.acts {
  display: flex;
  gap: 8px;
  flex: none;
}

.ghost,
.primary {
  padding: 8px 15px;
  border-radius: 999px;
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-secondary);
  transition: border-color 150ms ease, color 150ms ease;
}

.ghost:hover:not(:disabled) {
  border-color: var(--p-border-strong);
  color: var(--text-primary);
}

.primary {
  background: var(--primary-500);
  border-color: var(--primary-500);
  color: var(--primary-contrast);
}

.ghost:disabled {
  opacity: 0.5;
  cursor: default;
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
  font-variant-numeric: tabular-nums;
}

@media (max-width: 640px) {
  .head {
    padding: 16px;
  }
  .title {
    font-size: 19px;
  }
  .row {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
    padding: 14px 15px;
  }
  .acts {
    justify-content: flex-end;
    padding-top: 10px;
    border-top: 1px solid var(--p-border);
  }
}
</style>
