<!-- src/views/Practice/Favorite.vue -->
<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import EmptyState from '../../components/practice/EmptyState.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import BorderGlow from '../../components/vuebits/BorderGlow.vue'
import { useFavorite } from '../../composables/useFavorite'
import { useSubjects } from '../../composables/useSubjects'
import { useTheme } from '../../composables/useTheme'
import { formatDateTime } from '../../utils/datetime'

const router = useRouter()
const theme = useTheme()
const { current: currentSubject, ensure } = useSubjects()
const fav = useFavorite(() => currentSubject.value?.id ?? null)

const cardGlow = computed(() =>
  theme.value === 'dark'
    ? { bg: '#0d101c', glowColor: '42 88 60', colors: ['#fbbf24', '#38bdf8', '#34d399'] }
    : { bg: '#ffffff', glowColor: '42 80 46', colors: ['#f59e0b', '#0284c7', '#10b981'] },
)

const isEmpty = computed(() => !fav.loading.value && fav.page.value.total === 0)

let loadedFor: number | null = null

async function load(): Promise<void> {
  loadedFor = currentSubject.value?.id ?? null
  await fav.reload()
}

onMounted(() => { void ensure() })

watch(() => currentSubject.value?.id, id => {
  if (id !== null && id !== loadedFor) void load()
}, { immediate: true })

function redo(questionId: number): void {
  void router.push({ name: 'practice-drill', query: { questionId: String(questionId) } })
}
</script>

<template>
  <section class="fav">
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
          <div class="eyebrow">STARRED COLLECTION · KEY QUESTIONS</div>
          <h1 class="title">
            <ShinyText
              :text="`${currentSubject?.name ?? '未选题'} · 收藏本`"
              :color="theme === 'dark' ? '#e4e4e7' : '#18181b'"
              :shine-color="theme === 'dark' ? '#fbbf24' : '#d97706'"
              :speed="3.4"
              :spread="110"
            />
          </h1>
        </div>
        <button class="ghost" type="button" :disabled="fav.loading.value" @click="fav.reload()">
          {{ fav.loading.value ? '加载中…' : '刷新列表' }}
        </button>
      </header>
    </BorderGlow>

    <ErrorBar v-if="fav.error.value" :message="fav.error.value" @dismiss="fav.error.value = null" />

    <div v-if="isEmpty" class="surface-box">
      <EmptyState title="还没有收藏的题目" hint="在练习页右上点「收藏本题」就会进这里。" />
    </div>

    <ul v-else class="list">
      <li v-for="r in fav.rows.value" :key="r.questionId" class="row">
        <div class="main-col">
          <p class="line1">
            <span class="pill star">★ 重点收藏</span>
            <span class="pill">第 {{ r.index ?? '—' }} 题</span>
            <span class="pill">题型 {{ r.type }}</span>
          </p>
          <p class="brief">{{ r.titleBrief }}</p>
          <p class="meta">收藏于 {{ formatDateTime(r.createdAt) }}</p>
        </div>
        <div class="acts">
          <button class="ghost" type="button" @click="redo(r.questionId)">重做</button>
          <button class="primary" type="button" @click="fav.unfavorite(r.questionId)">取消收藏</button>
        </div>
      </li>
    </ul>

    <footer class="pager">
      <button class="ghost" type="button" :disabled="!fav.page.value.hasPrev" @click="fav.go(-1)">
        上一页
      </button>
      <span class="page-no">{{ fav.page.value.pageNum }} / {{ fav.page.value.pages || 1 }}</span>
      <button class="ghost" type="button" :disabled="!fav.page.value.hasNext" @click="fav.go(1)">
        下一页
      </button>
    </footer>
  </section>
</template>

<style scoped>
.fav {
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
  color: var(--p-pending);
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

.pill.star {
  color: var(--p-pending);
  background: rgba(251, 191, 36, 0.14);
  border-color: rgba(251, 191, 36, 0.30);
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
