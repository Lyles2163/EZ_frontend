<!-- src/views/Practice/OjProblem.vue -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import MarkdownBody from '../../components/AI/MarkdownBody.vue'
import CodeEditor from '../../components/practice/CodeEditor.vue'
import EmptyState from '../../components/practice/EmptyState.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import ScratchpadWindow from '../../components/practice/ScratchpadWindow.vue'
import { hasStoredDraft } from '../../components/practice/scratchpad/storage'
import VerdictBadge from '../../components/practice/VerdictBadge.vue'
import { useMinimalMode } from '../../composables/useMinimalMode'
import { useTheme } from '../../composables/useTheme'
import { errorText } from '../../api/practice/errors'
import {
  OJ_DIFFICULTY_TEXT,
  OJ_LANGUAGES,
  acceptRatePercent,
  fetchMyOjSubmissions,
  fetchOjProblem,
  fetchOjSubmission,
  formatBytesLimit,
  isTemplateCompatibleWithLanguage,
  isTerminal,
  ojLanguageLabel,
  submitOjSolution,
  type OjLanguageOption,
  type OjProblem,
  type OjSubmission,
} from '../../api/practice/oj'

const route = useRoute()
const router = useRouter()
const theme = useTheme()
const { isMinimalActive } = useMinimalMode()

const POLL_INTERVAL_MS = 800
const POLL_GIVE_UP_MS = 60_000

const problem = ref<OjProblem | null>(null)
const loading = ref(false)
const loadError = ref<string | null>(null)

const leftTab = ref<'desc' | 'history'>('desc')
const history = ref<OjSubmission[]>([])
const historyLoading = ref(false)
const expandedHistoryId = ref<number | null>(null)

const language = ref<OjLanguageOption['code']>(OJ_LANGUAGES[0]!.code)
const code = ref(OJ_LANGUAGES[0]!.starter)
/** 按语言暂存当前题目的草稿，切换 Python ↔ C 时不丢失刚写好的代码 */
const draftsByLang = ref<Record<string, string>>({})

const fontSize = ref<number>(14)
const copiedKey = ref<string | null>(null)
const submitError = ref<string | null>(null)
const submitting = ref(false)
const submission = ref<OjSubmission | null>(null)

const problemId = computed(() => Number(route.params.id))

const scratchpadOpen = ref(false)
const scratchpadHasDraft = ref(false)
const scratchpadDraftKey = computed(() => {
  const id = problem.value?.id ?? (Number.isFinite(problemId.value) ? problemId.value : 0)
  return `oj:${id}`
})
const scratchpadContextLabel = computed(() =>
  problem.value ? `OJ-${String(problem.value.id).padStart(3, '0')}` : '',
)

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
const activeLangMeta = computed(
  () => OJ_LANGUAGES.find(l => l.code === language.value) ?? OJ_LANGUAGES[0]!,
)
const judging = computed(() =>
  submitting.value || (submission.value !== null && !isTerminal(submission.value.status)),
)

const codeBytes = computed(() => new TextEncoder().encode(code.value).length)
const overLimit = computed(() =>
  problem.value !== null
  && problem.value.maxSourceBytes > 0
  && codeBytes.value > problem.value.maxSourceBytes,
)

const passPercent = computed(() => {
  if (!submission.value || submission.value.total <= 0) return 0
  return Math.round((submission.value.score / submission.value.total) * 100)
})

let pollTimer: number | null = null
let pollToken = 0
let copyTimer: number | null = null

function stopPolling(): void {
  pollToken++
  if (pollTimer !== null) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
}

function starterOf(languageCode: string): string {
  if (problem.value && isTemplateCompatibleWithLanguage(problem.value.templateCode, languageCode)) {
    return problem.value.templateCode!
  }
  return OJ_LANGUAGES.find(l => l.code === languageCode)?.starter ?? ''
}

function onLanguageChange(next: OjLanguageOption['code']): void {
  if (next === language.value || judging.value) return
  draftsByLang.value[language.value] = code.value
  language.value = next
  code.value = draftsByLang.value[next] ?? starterOf(next)
}

function resetTemplate(): void {
  if (judging.value) return
  const fresh = starterOf(language.value)
  code.value = fresh
  draftsByLang.value[language.value] = fresh
}

function adjustFont(delta: number): void {
  fontSize.value = Math.min(18, Math.max(12, fontSize.value + delta))
}

async function copyText(key: string, value: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(value)
    copiedKey.value = key
    if (copyTimer !== null) clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => {
      copiedKey.value = null
    }, 1500)
  } catch {
    // ignore clipboard restrictions
  }
}

function formatTime(raw: string | null): string {
  if (!raw) return '刚刚'
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return raw
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

async function loadHistory(): Promise<void> {
  if (!Number.isInteger(problemId.value) || problemId.value <= 0) return
  historyLoading.value = true
  try {
    history.value = await fetchMyOjSubmissions(problemId.value, 20)
  } catch {
    // 历史列表失败不阻断做题
  } finally {
    historyLoading.value = false
  }
}

async function load(preserveCode = false): Promise<void> {
  if (!Number.isInteger(problemId.value) || problemId.value <= 0) {
    loadError.value = '题目编号不合法'
    return
  }
  loading.value = true
  loadError.value = null
  try {
    const loaded = await fetchOjProblem(problemId.value)
    problem.value = loaded
    if (!preserveCode) {
      draftsByLang.value = {}
      code.value = starterOf(language.value)
      draftsByLang.value[language.value] = code.value
    }
  } catch (err) {
    loadError.value = errorText(err) ?? '题目加载失败'
  } finally {
    loading.value = false
  }
}

async function poll(submissionId: number): Promise<void> {
  const mine = ++pollToken
  const deadline = Date.now() + POLL_GIVE_UP_MS
  while (Date.now() < deadline) {
    await new Promise<void>(resolve => {
      pollTimer = window.setTimeout(resolve, POLL_INTERVAL_MS)
    })
    if (mine !== pollToken) return
    try {
      const next = await fetchOjSubmission(submissionId)
      if (mine !== pollToken) return
      submission.value = next
      if (isTerminal(next.status)) {
        submitting.value = false
        void load(true)
        void loadHistory()
        return
      }
    } catch (err) {
      if (mine !== pollToken) return
      submitting.value = false
      submitError.value = errorText(err) ?? '查询判题结果失败'
      return
    }
  }
  submitting.value = false
  submitError.value = '判题时间过长，请稍后到「我的提交」中查看结果'
}

async function submit(): Promise<void> {
  if (!problem.value || judging.value || overLimit.value) return
  if (!code.value.trim()) {
    submitError.value = '代码不能为空'
    return
  }
  submitError.value = null
  submitting.value = true
  submission.value = null
  stopPolling()
  try {
    const { submissionId } = await submitOjSolution({
      problemId: problem.value.id,
      language: language.value,
      sourceCode: code.value,
    })
    submission.value = {
      id: submissionId,
      language: language.value,
      status: 'PENDING',
      score: 0,
      total: 0,
      timeUsedMs: 0,
      errorMsg: null,
      createTime: null,
    }
    await poll(submissionId)
  } catch (err) {
    submitting.value = false
    submitError.value = errorText(err) ?? '提交失败'
  }
}

function backToList(): void {
  void router.push({ name: 'practice-oj' })
}

watch(problemId, () => {
  stopPolling()
  submission.value = null
  submitError.value = null
  leftTab.value = 'desc'
  history.value = []
  void load(false)
  void loadHistory()
})

onMounted(() => {
  void load(false)
  void loadHistory()
})

onBeforeUnmount(() => {
  stopPolling()
  if (copyTimer !== null) clearTimeout(copyTimer)
})
</script>

<template>
  <div class="oj">
    <ErrorBar v-if="loadError" :message="loadError" @dismiss="loadError = null" />
    <p v-if="loading && !problem" class="oj-tip">正在加载编程题…</p>

    <div v-else-if="!problem" class="oj-panel">
      <EmptyState title="题目不存在或已下架" hint="它可能已被停用或编号有误。">
        <button class="pill-btn" type="button" @click="backToList">返回题目列表</button>
      </EmptyState>
    </div>

    <template v-else>
      <!-- 顶部简洁标题与指标横栏 -->
      <header class="oj-head">
        <div class="oj-head__left">
          <button class="back-btn" type="button" @click="backToList">
            ← 题目列表
          </button>
          <span class="oj-id-badge">{{ `OJ-${String(problem.id).padStart(3, '0')}` }}</span>
          <h1 class="oj-head__title">{{ problem.title }}</h1>
        </div>

        <div class="oj-head__meta">
          <span class="oj-chip" :class="`oj-chip--d${problem.difficulty}`">
            {{ OJ_DIFFICULTY_TEXT[problem.difficulty] ?? '未知' }}
          </span>
          <span class="oj-chip">提交 <b>{{ problem.submitCount }}</b></span>
          <span class="oj-chip">通过 <b>{{ problem.acceptedCount }}</b></span>
          <span class="oj-chip oj-chip--rate">通过率 <b>{{ acceptRatePercent(problem.acceptRate) }}</b></span>
          <button
            type="button"
            class="oj-scratch-btn"
            :class="{ 'is-active': scratchpadOpen }"
            :aria-pressed="scratchpadOpen"
            :title="scratchpadOpen ? '关闭草稿纸' : '打开可拖拽草稿纸（按题本地保存）'"
            @click="scratchpadOpen = !scratchpadOpen"
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
            <span>草稿纸</span>
            <span v-if="scratchpadHasDraft" class="oj-draft-dot" aria-hidden="true" />
          </button>
        </div>
      </header>

      <!-- 双栏满屏 IDE 工作台 -->
      <div class="oj-body">
        <!-- 左：题面 / 我的提交 -->
        <section class="oj-panel oj-left">
          <div class="left-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              :aria-selected="leftTab === 'desc'"
              class="left-tab"
              :class="{ 'left-tab--on': leftTab === 'desc' }"
              @click="leftTab = 'desc'"
            >
              题目描述
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="leftTab === 'history'"
              class="left-tab"
              :class="{ 'left-tab--on': leftTab === 'history' }"
              @click="leftTab = 'history'; loadHistory()"
            >
              我的提交
              <span v-if="history.length" class="tab-count">{{ history.length }}</span>
            </button>
          </div>

          <div v-if="leftTab === 'desc'" class="left-scroll">
            <div class="oj-markdown">
              <MarkdownBody :source="problem.description" :done="true" />
            </div>

            <div v-if="problem.samples.length" class="oj-samples">
              <p class="oj-section-label">样例测试用例</p>
              <div v-for="s in problem.samples" :key="s.seq" class="oj-sample">
                <div class="oj-sample__col">
                  <div class="sample-head">
                    <span class="oj-sample__h">输入 #{{ s.seq }}</span>
                    <button
                      type="button"
                      class="copy-mini"
                      @click="copyText(`in-${s.seq}`, s.inputData)"
                    >
                      {{ copiedKey === `in-${s.seq}` ? '✓ 已复制' : '复制' }}
                    </button>
                  </div>
                  <pre class="oj-pre">{{ s.inputData }}</pre>
                </div>

                <div class="oj-sample__col">
                  <div class="sample-head">
                    <span class="oj-sample__h">期望输出 #{{ s.seq }}</span>
                    <button
                      type="button"
                      class="copy-mini"
                      @click="copyText(`out-${s.seq}`, s.expectedOutput)"
                    >
                      {{ copiedKey === `out-${s.seq}` ? '✓ 已复制' : '复制' }}
                    </button>
                  </div>
                  <pre class="oj-pre">{{ s.expectedOutput }}</pre>
                </div>
              </div>
            </div>

            <div class="oj-limits">
              <p class="oj-section-label">评测环境与限制</p>
              <dl class="oj-limits__grid">
                <div class="oj-limits__item">
                  <dt>时间限制</dt>
                  <dd>{{ problem.timeLimitMs }} ms</dd>
                </div>
                <div class="oj-limits__item">
                  <dt>内存限制</dt>
                  <dd>{{ problem.memoryLimitMb }} MB</dd>
                </div>
                <div class="oj-limits__item">
                  <dt>代码上限</dt>
                  <dd>{{ formatBytesLimit(problem.maxSourceBytes) }}</dd>
                </div>
              </dl>
            </div>
          </div>

          <!-- 我的提交记录 Tab -->
          <div v-else class="left-scroll">
            <p v-if="historyLoading && !history.length" class="history-empty">正在加载提交记录…</p>
            <div v-else-if="!history.length" class="history-empty">
              你还没有提交过这道题，写好 Python 3 或 C 代码后点右侧「提交评测」吧。
            </div>
            <div v-else class="history-list">
              <article
                v-for="item in history"
                :key="item.id"
                class="history-item"
                @click="expandedHistoryId = expandedHistoryId === item.id ? null : item.id"
              >
                <div class="history-top">
                  <VerdictBadge :status="item.status" />
                  <span class="history-lang">{{ ojLanguageLabel(item.language) }}</span>
                  <span class="history-score">{{ item.score }} / {{ item.total }} 用例</span>
                  <span v-if="item.timeUsedMs > 0" class="history-time">{{ item.timeUsedMs }}ms</span>
                  <span class="history-date">{{ formatTime(item.createTime) }}</span>
                </div>
                <pre
                  v-if="item.errorMsg && expandedHistoryId === item.id"
                  class="oj-pre oj-pre--err"
                >{{ item.errorMsg }}</pre>
                <span v-else-if="item.errorMsg" class="history-more">点击查看错误详情 ▾</span>
              </article>
            </div>
          </div>
        </section>

        <!-- 右：Python 3 / C 满高代码工作台 -->
        <section class="oj-panel oj-right">
          <div class="editor-toolbar">
            <!-- Python 3 / C 语言分段切换胶囊 -->
            <div class="lang-switch" role="tablist" aria-label="选择编程语言">
              <button
                v-for="l in OJ_LANGUAGES"
                :key="l.code"
                type="button"
                role="tab"
                :aria-selected="language === l.code"
                :disabled="judging"
                class="lang-tab"
                :class="{ 'lang-tab--on': language === l.code }"
                @click="onLanguageChange(l.code)"
              >
                <i class="lang-dot" :class="`lang-dot--${l.code}`" />
                <span>{{ l.label }}</span>
              </button>
            </div>

            <span class="compiler-pill">{{ activeLangMeta.compilerHint }}</span>

            <div class="toolbar-right">
              <div class="font-stepper" aria-label="编辑器字号">
                <button type="button" class="icon-mini" title="缩小字号" @click="adjustFont(-1)">A-</button>
                <span class="font-val">{{ fontSize }}</span>
                <button type="button" class="icon-mini" title="放大字号" @click="adjustFont(1)">A+</button>
              </div>

              <button
                type="button"
                class="ghost-mini"
                title="复制当前代码"
                @click="copyText('code', code)"
              >
                {{ copiedKey === 'code' ? '✓ 已复制' : '复制' }}
              </button>

              <button
                type="button"
                class="ghost-mini"
                :disabled="judging"
                title="恢复当前语言默认模板"
                @click="resetTemplate"
              >
                重置模板
              </button>

              <span class="oj-size" :class="{ 'oj-size--bad': overLimit }">
                {{ formatBytesLimit(codeBytes) }} / {{ formatBytesLimit(problem.maxSourceBytes) }}
              </span>

              <button
                class="submit-btn"
                type="button"
                :disabled="judging || overLimit"
                title="快捷键 Ctrl + Enter 提交评测"
                @click="submit"
              >
                <span v-if="judging" class="spin-dot" aria-hidden="true" />
                <span v-else aria-hidden="true">▶</span>
                <span>{{ judging ? '沙箱评测中…' : '提交评测' }}</span>
              </button>
            </div>
          </div>

          <div class="editor-stage">
            <CodeEditor
              v-model="code"
              :language="language"
              :theme="theme"
              :disabled="judging"
              :font-size="fontSize"
              @submit="submit"
            />
          </div>

          <ErrorBar v-if="submitError" :message="submitError" @dismiss="submitError = null" />

          <!-- 判题结果面板 -->
          <div v-if="submission" class="oj-result" :class="`oj-result--${submission.status.toLowerCase()}`">
            <div class="oj-result__head">
              <VerdictBadge :status="submission.status" />
              <span v-if="isTerminal(submission.status)" class="oj-result__score">
                {{ submission.score }} / {{ submission.total }} 用例通过
              </span>
              <span v-if="submission.timeUsedMs > 0" class="oj-result__time">
                耗时 {{ submission.timeUsedMs }} ms
              </span>
              <span class="oj-result__lang">{{ ojLanguageLabel(submission.language) }}</span>
              <button
                v-if="isTerminal(submission.status)"
                type="button"
                class="result-close"
                aria-label="收起评测结果"
                @click="submission = null"
              >
                ✕
              </button>
            </div>

            <div v-if="isTerminal(submission.status) && submission.total > 0" class="result-bar">
              <div
                class="result-bar__fill"
                :class="submission.status === 'AC' ? 'is-ac' : 'is-err'"
                :style="{ width: `${passPercent}%` }"
              />
            </div>

            <p v-if="!isTerminal(submission.status)" class="oj-result__hint">
              正在独立 Docker 沙箱中编译并运行测试用例，结果会自动刷新…
            </p>
            <pre v-if="submission.errorMsg" class="oj-pre oj-pre--err">{{ submission.errorMsg }}</pre>
          </div>
        </section>
      </div>
    </template>

    <ScratchpadWindow
      v-model:open="scratchpadOpen"
      :draft-key="scratchpadDraftKey"
      :context-label="scratchpadContextLabel"
      :minimal="isMinimalActive"
      @draft-change="onScratchpadDraftChange"
    />
  </div>
</template>

<style scoped>
.oj {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-width: 1560px;
  width: 100%;
  height: calc(100vh - 132px);
  min-height: 540px;
  margin: 0 auto;
}

.oj-tip {
  margin: 0;
  padding: 36px 0;
  text-align: center;
  color: var(--text-muted);
  font-size: 13.5px;
}

/* ============ 顶部控制条 ============ */
.oj-head {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 18px;
  padding: 13px 20px;
  border-radius: 18px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 10px 28px rgba(0, 0, 0, 0.14);
}

.oj-head__left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex-wrap: wrap;
}

.back-btn {
  height: 32px;
  padding: 0 13px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-secondary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all 150ms ease;
}

.back-btn:hover {
  color: var(--text-primary);
  border-color: var(--p-border-strong);
  background: var(--p-surface-hover);
}

.oj-id-badge {
  padding: 3px 9px;
  border-radius: 8px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  color: var(--p-accent);
  font-size: 12px;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.oj-head__title {
  margin: 0;
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--text-primary);
  overflow-wrap: anywhere;
  word-break: break-word;
}

.oj-head__meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.oj-chip {
  padding: 4px 11px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-secondary);
  font-size: 12px;
  white-space: nowrap;
}

.oj-chip b {
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.oj-chip--d1 {
  color: var(--p-correct);
  border-color: rgba(52, 211, 153, 0.4);
  background: rgba(52, 211, 153, 0.14);
  font-weight: 700;
}

.oj-chip--d2 {
  color: var(--p-pending);
  border-color: rgba(251, 191, 36, 0.4);
  background: rgba(251, 191, 36, 0.14);
  font-weight: 700;
}

.oj-chip--d3 {
  color: var(--p-wrong);
  border-color: rgba(248, 113, 113, 0.4);
  background: rgba(248, 113, 113, 0.14);
  font-weight: 700;
}

.oj-scratch-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-secondary);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: all 150ms ease;
}

.oj-scratch-btn:hover {
  color: var(--text-primary);
  border-color: var(--p-border-strong);
  background: var(--p-surface-hover);
}

.oj-scratch-btn.is-active {
  border-color: color-mix(in srgb, var(--p-accent) 44%, transparent);
  background: var(--p-accent-soft);
  color: var(--p-accent);
}

.oj-draft-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--p-accent);
  flex: none;
}

/* ============ 双栏满高主体 ============ */
.oj-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 44fr) minmax(0, 56fr);
  gap: 16px;
}

.oj-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 20px;
  border-radius: 20px;
  background: var(--p-surface);
  border: 1px solid var(--p-border);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 16px 40px rgba(0, 0, 0, 0.18);
  min-height: 0;
}

/* ============ 左栏：题面与提交历史 ============ */
.left-tabs {
  flex: none;
  display: inline-flex;
  align-self: flex-start;
  padding: 3px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  gap: 3px;
}

.left-tab {
  height: 30px;
  padding: 0 14px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: all 140ms ease;
}

.left-tab--on {
  background: var(--p-accent);
  color: #052e16;
}

.tab-count {
  padding: 0 6px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.18);
  font-size: 11px;
}

.left-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding-right: 4px;
  scrollbar-width: thin;
}

.oj-markdown {
  font-size: 15px;
  line-height: 1.8;
  color: var(--text-primary);
}

.oj-section-label {
  margin: 0 0 10px;
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.oj-samples {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.oj-sample {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.oj-sample__col {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.sample-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.oj-sample__h {
  font-size: 12px;
  font-weight: 650;
  color: var(--text-secondary);
}

.copy-mini {
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-muted);
  border-radius: 7px;
  padding: 2px 8px;
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  transition: all 140ms ease;
}

.copy-mini:hover {
  color: var(--p-accent);
  border-color: var(--p-accent);
}

.oj-pre {
  margin: 0;
  padding: 11px 13px;
  border-radius: 12px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  color: var(--text-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 200px;
  overflow: auto;
}

.oj-pre--err {
  color: var(--p-error-fg);
  background: var(--p-error-bg);
  border-color: color-mix(in srgb, var(--p-error-fg) 35%, transparent);
}

.oj-limits__grid {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.oj-limits__item {
  padding: 12px 14px;
  border-radius: 14px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
}

.oj-limits__item dt {
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 600;
}

.oj-limits__item dd {
  margin: 4px 0 0;
  font-size: 14.5px;
  font-weight: 750;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

/* 提交历史列表 */
.history-empty {
  padding: 36px 12px;
  text-align: center;
  font-size: 13.5px;
  color: var(--text-muted);
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.history-item {
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  display: flex;
  flex-direction: column;
  gap: 8px;
  cursor: pointer;
  transition: border-color 140ms ease;
}

.history-item:hover {
  border-color: var(--p-border-strong);
}

.history-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12.5px;
}

.history-lang {
  padding: 2px 8px;
  border-radius: 7px;
  background: var(--p-surface);
  border: 1px solid var(--p-border);
  color: var(--text-primary);
  font-weight: 650;
  font-size: 11.5px;
}

.history-score {
  color: var(--text-primary);
  font-weight: 650;
}

.history-time,
.history-date {
  color: var(--text-muted);
  font-size: 12px;
}

.history-date {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
}

.history-more {
  font-size: 11.5px;
  color: var(--p-accent);
}

/* ============ 右栏：IDE 编辑器工作台 ============ */
.editor-toolbar {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.lang-switch {
  display: inline-flex;
  padding: 3px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  gap: 4px;
}

.lang-tab {
  height: 32px;
  padding: 0 14px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  transition: all 150ms ease;
}

.lang-tab:hover:not(:disabled) {
  color: var(--text-primary);
}

.lang-tab--on {
  background: var(--p-accent);
  color: #052e16;
  box-shadow: 0 4px 12px color-mix(in srgb, var(--p-accent) 30%, transparent);
}

.lang-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.lang-dot--python3 { background: #38bdf8; }
.lang-dot--c { background: #34d399; }
.lang-tab--on .lang-dot { background: #052e16; }

.compiler-pill {
  padding: 3px 9px;
  border-radius: 8px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  color: var(--text-muted);
  font-size: 11.5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.toolbar-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.font-stepper {
  display: inline-flex;
  align-items: center;
  border-radius: 9px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  overflow: hidden;
}

.icon-mini {
  height: 30px;
  padding: 0 8px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}

.icon-mini:hover {
  background: var(--p-surface-hover);
  color: var(--text-primary);
}

.font-val {
  padding: 0 5px;
  font-size: 11.5px;
  color: var(--text-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.ghost-mini {
  height: 30px;
  padding: 0 11px;
  border-radius: 9px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-secondary);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 140ms ease;
}

.ghost-mini:hover:not(:disabled) {
  color: var(--text-primary);
  border-color: var(--p-border-strong);
  background: var(--p-surface-hover);
}

.oj-size {
  color: var(--text-muted);
  font-size: 11.5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  white-space: nowrap;
}

.oj-size--bad {
  color: var(--p-wrong);
  font-weight: 700;
}

.submit-btn {
  height: 36px;
  padding: 0 18px;
  border-radius: 999px;
  border: 1px solid var(--p-accent);
  background: var(--p-accent);
  color: #052e16;
  font: inherit;
  font-size: 13.5px;
  font-weight: 800;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  box-shadow: 0 6px 18px color-mix(in srgb, var(--p-accent) 28%, transparent);
  transition: transform 140ms ease, filter 140ms ease;
}

.submit-btn:hover:not(:disabled) {
  filter: brightness(1.06);
  transform: translateY(-1px);
}

.submit-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.spin-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 2px solid currentColor;
  border-top-color: transparent;
  animation: oj-spin 0.75s linear infinite;
}

@keyframes oj-spin {
  to { transform: rotate(360deg); }
}

.editor-stage {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

/* ============ 判题结果面板 ============ */
.oj-result {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  border-radius: 14px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
}

.oj-result--ac {
  border-color: rgba(52, 211, 153, 0.45);
}

.oj-result__head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.oj-result__score {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text-primary);
}

.oj-result__time,
.oj-result__lang {
  font-size: 12px;
  color: var(--text-muted);
}

.result-close {
  margin-left: auto;
  width: 24px;
  height: 24px;
  border-radius: 7px;
  border: 1px solid var(--p-border);
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}

.result-bar {
  height: 5px;
  border-radius: 999px;
  background: var(--p-surface);
  overflow: hidden;
}

.result-bar__fill {
  height: 100%;
  border-radius: inherit;
  transition: width 260ms ease;
}

.result-bar__fill.is-ac {
  background: var(--p-correct);
}

.result-bar__fill.is-err {
  background: var(--p-wrong);
}

.oj-result__hint {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-secondary);
}

.pill-btn {
  height: 36px;
  padding: 0 18px;
  border-radius: 999px;
  border: 1px solid var(--p-border-strong);
  background: var(--p-surface-2);
  color: var(--text-primary);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

@media (max-width: 1120px) {
  .oj {
    height: auto;
    min-height: 0;
  }
  .oj-body {
    grid-template-columns: minmax(0, 1fr);
  }
  .editor-stage {
    min-height: 380px;
  }
}

@media (max-width: 767px) {
  .oj-head {
    padding: 12px 14px;
    gap: 10px;
  }
  .oj-head__title {
    font-size: 16.5px;
  }
  .oj-panel {
    padding: 14px;
  }
  .toolbar-right {
    margin-left: 0;
    width: 100%;
    justify-content: space-between;
  }
  .oj-sample,
  .oj-limits__grid {
    grid-template-columns: 1fr;
  }
  .compiler-pill {
    display: none;
  }
}
</style>
