<!-- src/views/Practice/OjList.vue -->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import EmptyState from '../../components/practice/EmptyState.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import BorderGlow from '../../components/vuebits/BorderGlow.vue'
import { useTheme } from '../../composables/useTheme'
import { errorText } from '../../api/practice/errors'
import {
  OJ_DIFFICULTY_TEXT,
  acceptRatePercent,
  fetchOjProblems,
  type OjProblemItem,
} from '../../api/practice/oj'

const router = useRouter()
const theme = useTheme()
const problems = ref<OjProblemItem[]>([])
const loading = ref(false)
const error = ref<string | null>(null)

const cardGlow = computed(() =>
  theme.value === 'dark'
    ? { bg: '#0d101c', glowColor: '198 84 62', colors: ['#38bdf8', '#34d399', '#818cf8'] }
    : { bg: '#ffffff', glowColor: '198 72 46', colors: ['#0284c7', '#10b981', '#6366f1'] },
)

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    problems.value = await fetchOjProblems()
  } catch (err) {
    error.value = errorText(err) ?? '题目列表加载失败'
  } finally {
    loading.value = false
  }
}

function openProblem(id: number): void {
  void router.push({ name: 'practice-oj-problem', params: { id: String(id) } })
}

onMounted(load)
</script>

<template>
  <div class="oj-list">
    <BorderGlow
      :background-color="cardGlow.bg"
      :glow-color="cardGlow.glowColor"
      :colors="cardGlow.colors"
      :border-radius="22"
      :glow-radius="36"
      :glow-intensity="theme === 'dark' ? 0.9 : 0.6"
      :fill-opacity="theme === 'dark' ? 0.3 : 0.2"
      class-name="oj-shell"
    >
      <header class="oj-list__head">
        <div>
          <p class="oj-eyebrow">ONLINE JUDGE · SANDBOX ARENA</p>
          <h1 class="oj-list__title">
            <ShinyText
              text="在线编程题"
              :color="theme === 'dark' ? '#e4e4e7' : '#18181b'"
              :shine-color="theme === 'dark' ? '#38bdf8' : '#0284c7'"
              :speed="3.2"
              :spread="110"
            />
          </h1>
          <p class="oj-list__sub">支持 Java / Python / C++ 独立沙箱实时评测，提交结果自动计入个人成长热力图。</p>
        </div>
        <div class="oj-total">
          <strong>{{ problems.length }}</strong>
          <span>道启用编程题</span>
        </div>
      </header>
    </BorderGlow>

    <ErrorBar v-if="error" :message="error" @dismiss="error = null" />
    <p v-if="loading && !problems.length" class="oj-tip">正在加载题目…</p>
    <EmptyState
      v-else-if="!problems.length"
      title="还没有编程题"
      hint="题目上架后会显示在这里。"
    />

    <BorderGlow
      v-else
      :background-color="cardGlow.bg"
      :glow-color="cardGlow.glowColor"
      :colors="cardGlow.colors"
      :border-radius="22"
      :glow-radius="34"
      :glow-intensity="theme === 'dark' ? 0.82 : 0.55"
      :fill-opacity="theme === 'dark' ? 0.25 : 0.16"
      class-name="oj-shell"
    >
      <section class="oj-table-wrap" aria-label="编程题列表">
        <div class="oj-table oj-table--head" aria-hidden="true">
          <span>题号</span>
          <span>标题</span>
          <span>难度</span>
          <span class="oj-table__center">提交 / 通过</span>
          <span class="oj-table__rate">通过率</span>
        </div>
        <button
          v-for="p in problems"
          :key="p.id"
          class="oj-table oj-row"
          type="button"
          @click="openProblem(p.id)"
        >
          <span class="oj-id">{{ `OJ-${String(p.id).padStart(3, '0')}` }}</span>
          <span class="oj-name">{{ p.title }}</span>
          <span class="oj-difficulty" :class="`oj-difficulty--${p.difficulty}`">
            {{ OJ_DIFFICULTY_TEXT[p.difficulty] ?? '未知' }}
          </span>
          <span class="oj-count oj-table__center">{{ p.submitCount }} / {{ p.acceptedCount }}</span>
          <span class="oj-rate">
            <span class="oj-rate__track">
              <span class="oj-rate__fill" :style="{ width: acceptRatePercent(p.acceptRate) }" />
            </span>
            <span class="oj-rate__label">{{ acceptRatePercent(p.acceptRate) }}</span>
          </span>
        </button>
      </section>
    </BorderGlow>
  </div>
</template>

<style scoped>
.oj-list {
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-width: 1180px;
  width: 100%;
  margin: 0 auto;
  padding-bottom: 24px;
}

.oj-shell {
  width: 100%;
  display: block;
}

.oj-list__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
  padding: 24px 26px;
}

.oj-eyebrow {
  margin: 0 0 6px;
  color: #38bdf8;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.oj-list__title {
  margin: 0;
  font-size: clamp(22px, 2.6vw, 28px);
  line-height: 1.15;
  font-weight: 800;
  letter-spacing: -0.03em;
}

.oj-list__sub {
  margin: 6px 0 0;
  color: var(--text-secondary);
  font-size: 13px;
}

.oj-total {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  padding: 10px 16px;
  border-radius: 14px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  color: var(--text-muted);
  font-size: 11.5px;
}

.oj-total strong {
  color: var(--text-primary);
  font-size: 24px;
  line-height: 1.15;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.oj-tip {
  margin: 0;
  padding: 36px 0;
  text-align: center;
  color: var(--text-muted);
  font-size: 13px;
}

.oj-table-wrap {
  overflow-x: auto;
  padding: 8px 10px;
}

.oj-table {
  display: grid;
  grid-template-columns: 88px minmax(120px, 1fr) 72px 92px minmax(112px, 168px);
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 14px 14px;
  box-sizing: border-box;
}

.oj-table--head {
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  border-bottom: 1px solid var(--p-border);
}

.oj-table__center {
  text-align: center;
}

.oj-row {
  border: 0;
  border-bottom: 1px solid var(--p-border);
  border-radius: 12px;
  text-align: left;
  cursor: pointer;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 13px;
  transition: background-color 160ms ease, transform 140ms ease;
}

.oj-row:last-child {
  border-bottom: 0;
}

.oj-row:hover {
  background: var(--p-surface-hover);
}

.oj-id {
  color: var(--text-muted);
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
}

.oj-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-primary);
  font-weight: 600;
}

.oj-difficulty {
  justify-self: start;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
}

.oj-difficulty--1 {
  color: var(--p-correct);
  background: rgba(52, 211, 153, 0.14);
}

.oj-difficulty--2 {
  color: var(--p-pending);
  background: rgba(251, 191, 36, 0.15);
}

.oj-difficulty--3 {
  color: var(--p-wrong);
  background: rgba(248, 113, 113, 0.15);
}

.oj-count {
  font-variant-numeric: tabular-nums;
  color: var(--text-secondary);
}

.oj-rate {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.oj-rate__track {
  flex: 1;
  height: 5px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.18);
}

.oj-rate__fill {
  display: block;
  height: 100%;
  min-width: 0;
  border-radius: inherit;
  background: linear-gradient(90deg, #34d399, #38bdf8);
  transition: width 240ms ease;
}

.oj-rate__label {
  width: 46px;
  text-align: right;
  color: var(--text-secondary);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 1024px) {
  .oj-table {
    grid-template-columns: 72px minmax(96px, 1fr) 56px 76px 96px;
    gap: 8px;
    padding-inline: 10px;
  }
  .oj-rate {
    gap: 6px;
  }
  .oj-rate__label {
    width: 38px;
  }
}

@media (max-width: 767px) {
  .oj-list__head {
    padding: 18px 16px;
  }
  .oj-table {
    grid-template-columns: 64px minmax(90px, 1fr) 50px 68px 82px;
    gap: 6px;
    padding-inline: 8px;
    font-size: 12px;
  }
}
</style>
