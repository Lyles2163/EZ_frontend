<!-- src/views/Practice/SubjectDelete.vue -->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { errorText } from '../../api/practice/errors'
import {
  batchDeleteSubjects,
  deleteSubject,
  fetchManageableSubjects,
  formatBatchDeleteSummaryMessage,
  formatDeleteSummaryMessage,
  type ManageableSubject,
  type ManageableSubjectScope,
} from '../../api/practice/subject'
import EmptyState from '../../components/practice/EmptyState.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import ShareStatusBadge from '../../components/practice/ShareStatusBadge.vue'
import SubjectDeleteModal, { type DeleteSubjectCandidate } from '../../components/practice/SubjectDeleteModal.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import BorderGlow from '../../components/vuebits/BorderGlow.vue'
import { useSubjects } from '../../composables/useSubjects'
import { useTheme } from '../../composables/useTheme'
import { useAuthStore } from '../../stores/auth'
import { usePracticeStore } from '../../stores/practice'
import { formatDateTime } from '../../utils/datetime'

type ScopeFilter = 'ALL' | ManageableSubjectScope
type StatusFilter = 'ALL' | '1' | '0'

const router = useRouter()
const theme = useTheme()
const auth = useAuthStore()
const practiceStore = usePracticeStore()
const { reload: reloadPublicSubjects } = useSubjects()

const items = ref<ManageableSubject[]>([])
const loading = ref(false)
const error = ref<string | null>(null)
const notice = ref<string | null>(null)

const scopeFilter = ref<ScopeFilter>('ALL')
const statusFilter = ref<StatusFilter>('ALL')
const keyword = ref('')
const selectedIds = ref<number[]>([])

// 删除确认弹窗状态
const modalOpen = ref(false)
const modalTargets = ref<DeleteSubjectCandidate[]>([])
const modalBusy = ref(false)
const modalError = ref<string | null>(null)

const heroGlow = computed(() =>
  theme.value === 'dark'
    ? { bg: '#111018', glowColor: '350 76 58', colors: ['#fb7185', '#f59e0b', '#e11d48'] }
    : { bg: '#ffffff', glowColor: '350 70 48', colors: ['#ef4444', '#f97316', '#dc2626'] },
)

const availableScopes = computed<Array<{ value: ScopeFilter; label: string; count: number }>>(() => {
  const counts = { PUBLIC: 0, SHARED: 0, PERSONAL: 0 }
  for (const s of items.value) counts[s.scope] += 1
  const tabs: Array<{ value: ScopeFilter; label: string; count: number }> = [
    { value: 'ALL', label: '全部题库', count: items.value.length },
  ]
  if (counts.PERSONAL > 0 || !auth.isAdmin) {
    tabs.push({ value: 'PERSONAL', label: '个人题库', count: counts.PERSONAL })
  }
  if (counts.SHARED > 0) {
    tabs.push({ value: 'SHARED', label: '已共享题库', count: counts.SHARED })
  }
  if (counts.PUBLIC > 0 || auth.isAdmin) {
    tabs.push({ value: 'PUBLIC', label: '公共题库', count: counts.PUBLIC })
  }
  return tabs
})

const filteredItems = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return items.value.filter(s => {
    if (scopeFilter.value !== 'ALL' && s.scope !== scopeFilter.value) return false
    if (statusFilter.value === '1' && s.status !== 1) return false
    if (statusFilter.value === '0' && s.status !== 0) return false
    if (kw) {
      const hay = `${s.name} ${s.description} ${s.ownerName}`.toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })
})

const selectedItems = computed(() => {
  const set = new Set(selectedIds.value)
  return items.value.filter(s => set.has(s.id))
})

const allFilteredSelected = computed(() =>
  filteredItems.value.length > 0
  && filteredItems.value.every(s => selectedIds.value.includes(s.id)),
)

const totals = computed(() => {
  let questions = 0
  let papers = 0
  for (const s of items.value) {
    questions += s.questionCount
    papers += s.paperCount
  }
  let selectedQuestions = 0
  let selectedPapers = 0
  for (const s of selectedItems.value) {
    selectedQuestions += s.questionCount
    selectedPapers += s.paperCount
  }
  return { questions, papers, selectedQuestions, selectedPapers }
})

function scopeText(scope: ManageableSubjectScope): string {
  if (scope === 'PUBLIC') return '内置公共题库'
  if (scope === 'SHARED') return '已全站共享'
  return '个人题库'
}

function toCandidate(s: ManageableSubject): DeleteSubjectCandidate {
  return {
    id: s.id,
    name: s.name,
    scope: s.scope,
    shared: s.shared,
    questionCount: s.questionCount,
    paperCount: s.paperCount,
    ownerName: s.ownerName || undefined,
  }
}

async function loadList(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const list = await fetchManageableSubjects()
    items.value = list
    const alive = new Set(list.map(s => s.id))
    selectedIds.value = selectedIds.value.filter(id => alive.has(id))
  } catch (err) {
    error.value = errorText(err) ?? '加载可删除题库列表失败'
  } finally {
    loading.value = false
  }
}

function toggleSelectAll(): void {
  const visibleIds = filteredItems.value.map(s => s.id)
  if (allFilteredSelected.value) {
    const visibleSet = new Set(visibleIds)
    selectedIds.value = selectedIds.value.filter(id => !visibleSet.has(id))
  } else {
    const merged = new Set([...selectedIds.value, ...visibleIds])
    selectedIds.value = [...merged]
  }
}

function toggleOne(id: number): void {
  if (selectedIds.value.includes(id)) {
    selectedIds.value = selectedIds.value.filter(v => v !== id)
  } else {
    selectedIds.value = [...selectedIds.value, id]
  }
}

function resetFilters(): void {
  scopeFilter.value = 'ALL'
  statusFilter.value = 'ALL'
  keyword.value = ''
}

function openSingleDelete(s: ManageableSubject): void {
  modalTargets.value = [toCandidate(s)]
  modalError.value = null
  modalOpen.value = true
}

function openBatchDelete(): void {
  if (selectedItems.value.length === 0) return
  modalTargets.value = selectedItems.value.map(toCandidate)
  modalError.value = null
  modalOpen.value = true
}

function closeModal(): void {
  if (modalBusy.value) return
  modalOpen.value = false
  modalError.value = null
}

async function confirmDelete(): Promise<void> {
  if (modalBusy.value || modalTargets.value.length === 0) return
  modalBusy.value = true
  modalError.value = null
  error.value = null
  notice.value = null
  try {
    if (modalTargets.value.length === 1) {
      const target = modalTargets.value[0]!
      const res = await deleteSubject(target.id, true)
      notice.value = formatDeleteSummaryMessage(res)
      selectedIds.value = selectedIds.value.filter(id => id !== target.id)
    } else {
      const ids = modalTargets.value.map(t => t.id)
      const res = await batchDeleteSubjects(ids, true)
      notice.value = formatBatchDeleteSummaryMessage(res)
      const deletedSet = new Set(res.deletedSubjectIds)
      selectedIds.value = selectedIds.value.filter(id => !deletedSet.has(id))
    }
    modalOpen.value = false
    modalTargets.value = []
    await Promise.all([loadList(), reloadPublicSubjects()])
  } catch (err) {
    modalError.value = errorText(err) ?? '删除题库失败，请稍后重试'
  } finally {
    modalBusy.value = false
  }
}

function goDrill(subjectId: number): void {
  practiceStore.setSubject(subjectId)
  void router.push({ name: 'practice-drill' })
}

onMounted(() => {
  void loadList()
})
</script>

<template>
  <section class="delete-page" :class="`is-${theme}`">
    <BorderGlow
      :background-color="heroGlow.bg"
      :glow-color="heroGlow.glowColor"
      :colors="heroGlow.colors"
      :border-radius="22"
      :glow-radius="34"
      :glow-intensity="theme === 'dark' ? 0.82 : 0.55"
      :fill-opacity="theme === 'dark' ? 0.28 : 0.16"
      class-name="hero-shell"
    >
      <header class="hero">
        <div class="hero-copy">
          <div class="eyebrow">QUESTION BANK CLEANUP · DELETE CENTER</div>
          <h1 class="title">
            <ShinyText
              text="删除题库"
              :color="theme === 'dark' ? '#f8fafc' : '#0f172a'"
              :shine-color="theme === 'dark' ? '#fb7185' : '#dc2626'"
              :speed="3.4"
              :spread="110"
            />
          </h1>
          <p class="sub">
            {{
              auth.isAdmin
                ? '管理员清理视图：可集中查看并永久删除全站公共题库、社区共享题库与个人题库，自动级联清理题目、套卷与历史作答数据。'
                : '集中管理并永久删除你创建的个人题库（含已停用题库），支持单库删除与批量清理，自动同步清理关联题目、套卷与练习记录。'
            }}
          </p>
        </div>
        <div class="hero-acts">
          <button type="button" class="ghost-btn" @click="router.push({ name: 'practice-subject' })">
            ← 返回科目总览
          </button>
          <button type="button" class="ghost-btn" :disabled="loading" @click="loadList">
            {{ loading ? '刷新中…' : '刷新列表' }}
          </button>
        </div>
      </header>
    </BorderGlow>

    <ErrorBar v-if="error" :message="error" @dismiss="error = null" />
    <div v-if="notice" class="notice-bar" role="status">
      <span>{{ notice }}</span>
      <button type="button" class="notice-close" aria-label="关闭提示" @click="notice = null">✕</button>
    </div>

    <!-- KPI 汇总 -->
    <div class="kpi-grid">
      <article class="kpi-card">
        <span>可删除题库</span>
        <strong>{{ items.length }}</strong>
        <small>{{ auth.isAdmin ? '包含公共、共享与个人题库' : '仅展示你创建的个人题库' }}</small>
      </article>
      <article class="kpi-card">
        <span>关联题目总计</span>
        <strong>{{ totals.questions.toLocaleString() }}</strong>
        <small>含停用题目与选项数据</small>
      </article>
      <article class="kpi-card">
        <span>关联套卷总计</span>
        <strong>{{ totals.papers.toLocaleString() }}</strong>
        <small>删除题库时自动级联清理</small>
      </article>
      <article class="kpi-card" :class="{ 'kpi-card--danger': selectedIds.length > 0 }">
        <span>已勾选待清理</span>
        <strong>{{ selectedIds.length }}</strong>
        <small>
          {{
            selectedIds.length > 0
              ? `含 ${totals.selectedQuestions} 道题 · ${totals.selectedPapers} 份套卷`
              : '勾选下方题库支持一键批量删除'
          }}
        </small>
      </article>
    </div>

    <!-- 筛选与搜索条 -->
    <div class="toolbar card">
      <div class="scope-tabs" role="tablist" aria-label="按题库范围筛选">
        <button
          v-for="tab in availableScopes"
          :key="tab.value"
          type="button"
          role="tab"
          :aria-selected="scopeFilter === tab.value"
          class="scope-tab"
          :class="{ 'scope-tab--on': scopeFilter === tab.value }"
          @click="scopeFilter = tab.value"
        >
          <span>{{ tab.label }}</span>
          <span class="scope-cnt">{{ tab.count }}</span>
        </button>
      </div>

      <select v-model="statusFilter" class="ctrl" aria-label="按启用状态筛选">
        <option value="ALL">全部状态</option>
        <option value="1">仅启用中</option>
        <option value="0">仅已停用</option>
      </select>

      <input
        v-model="keyword"
        type="search"
        class="ctrl search"
        placeholder="搜索题库名称、简介或作者…"
      />
    </div>

    <!-- 批量操作栏 -->
    <div v-if="filteredItems.length > 0" class="batch-bar card">
      <label class="check-all">
        <input type="checkbox" :checked="allFilteredSelected" @change="toggleSelectAll" />
        <span>全选当前筛选（{{ filteredItems.length }} 个题库）</span>
      </label>

      <div class="batch-right">
        <span v-if="selectedIds.length > 0" class="batch-summary">
          已选 <b>{{ selectedIds.length }}</b> 个题库（共 {{ totals.selectedQuestions }} 题）
        </span>
        <button
          v-if="selectedIds.length > 0"
          type="button"
          class="ghost-btn sm"
          @click="selectedIds = []"
        >
          清空选择
        </button>
        <button
          type="button"
          class="danger-btn"
          :disabled="selectedIds.length === 0"
          @click="openBatchDelete"
        >
          批量删除已选{{ selectedIds.length > 0 ? ` (${selectedIds.length})` : '' }}
        </button>
      </div>
    </div>

    <!-- 列表主体 -->
    <div v-if="loading && items.length === 0" class="card">
      <EmptyState title="正在加载可删除题库列表…" hint="稍候片刻即可查看全部题库统计与关联数据量。" />
    </div>

    <div v-else-if="items.length === 0" class="card">
      <EmptyState
        title="当前没有可删除的题库"
        :hint="auth.isAdmin ? '系统中暂无题库记录。' : '你还没有创建个人题库，公共题库仅系统管理员可删除。'"
      >
        <div class="empty-acts">
          <button type="button" class="primary-btn" @click="router.push({ name: 'practice-manage' })">
            前往我的题库导入 / 新建
          </button>
          <button type="button" class="ghost-btn" @click="router.push({ name: 'practice-subject' })">
            返回科目总览
          </button>
        </div>
      </EmptyState>
    </div>

    <div v-else-if="filteredItems.length === 0" class="card">
      <EmptyState title="当前筛选条件下没有匹配的题库" hint="可以调整范围筛选或清空搜索关键词后重试。">
        <button type="button" class="ghost-btn" @click="resetFilters">重置筛选条件</button>
      </EmptyState>
    </div>

    <ul v-else class="bank-list">
      <li
        v-for="s in filteredItems"
        :key="s.id"
        class="bank-row card"
        :class="{ 'is-selected': selectedIds.includes(s.id) }"
      >
        <label class="bank-check" :aria-label="`选择删除题库 ${s.name}`">
          <input
            type="checkbox"
            :checked="selectedIds.includes(s.id)"
            @change="toggleOne(s.id)"
          />
        </label>

        <div class="bank-icon" :class="`is-${s.scope.toLowerCase()}`" aria-hidden="true">
          {{ s.name.slice(0, 1) }}
        </div>

        <div class="bank-main">
          <div class="bank-head">
            <strong class="bank-name">{{ s.name }}</strong>
            <span class="scope-badge" :class="`is-${s.scope.toLowerCase()}`">{{ scopeText(s.scope) }}</span>
            <ShareStatusBadge v-if="s.shareStatus" :status="s.shareStatus" compact />
            <span class="status-tag" :class="s.status === 1 ? 'is-on' : 'is-off'">
              {{ s.status === 1 ? '启用中' : '已停用' }}
            </span>
          </div>

          <p class="bank-desc">{{ s.description || '暂无题库描述' }}</p>

          <div class="bank-meta">
            <span>归属：<strong>{{ s.ownerName || '未知' }}</strong></span>
            <span>·</span>
            <span>题目 <strong>{{ s.questionCount }}</strong> 道（启用 {{ s.enabledQuestionCount }} 道）</span>
            <span>·</span>
            <span>套卷 <strong>{{ s.paperCount }}</strong> 份</span>
            <template v-if="s.updatedAt">
              <span>·</span>
              <span>更新于 {{ formatDateTime(s.updatedAt) }}</span>
            </template>
          </div>
        </div>

        <div class="bank-acts">
          <button
            v-if="s.status === 1 && s.enabledQuestionCount > 0"
            type="button"
            class="ghost-btn sm"
            @click="goDrill(s.id)"
          >
            去刷题
          </button>
          <button
            type="button"
            class="danger-outline-btn"
            @click="openSingleDelete(s)"
          >
            删除题库
          </button>
        </div>
      </li>
    </ul>

    <SubjectDeleteModal
      :open="modalOpen"
      :targets="modalTargets"
      :busy="modalBusy"
      :error="modalError"
      @close="closeModal"
      @confirm="confirmDelete"
    />
  </section>
</template>

<style scoped>
.delete-page {
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-bottom: 28px;
}

.hero-shell {
  width: 100%;
  display: block;
}

.hero {
  padding: 22px 26px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
}

.hero-copy {
  min-width: 0;
  flex: 1 1 240px;
}

.eyebrow {
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: var(--p-wrong);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  margin-bottom: 6px;
}

.title {
  margin: 0;
  font-size: clamp(23px, 2.6vw, 30px);
  font-weight: 800;
  letter-spacing: -0.025em;
}

.sub {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-secondary);
}

.hero-acts {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.card {
  border-radius: 18px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
  padding: 16px 20px;
}

.notice-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 15px;
  border-radius: 12px;
  border: 1px solid rgba(52, 211, 153, 0.44);
  background: rgba(52, 211, 153, 0.12);
  color: var(--p-correct);
  font-size: 13px;
  font-weight: 600;
}

.notice-close {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr));
  gap: 12px;
}

.kpi-card {
  padding: 16px 18px;
  border-radius: 16px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.kpi-card span {
  font-size: 12px;
  color: var(--text-muted);
}

.kpi-card strong {
  font-size: 28px;
  font-weight: 800;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.kpi-card small {
  font-size: 11.5px;
  color: var(--text-muted);
}

.kpi-card--danger {
  border-color: rgba(248, 113, 113, 0.44);
  background: rgba(248, 113, 113, 0.08);
}

.kpi-card--danger strong {
  color: var(--p-wrong);
}

.toolbar {
  padding: 12px 16px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.scope-tabs {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  padding: 3px;
  border-radius: 12px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  gap: 3px;
}

.scope-tab {
  height: 31px;
  padding: 0 11px;
  border-radius: 9px;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: background-color 140ms ease, color 140ms ease;
}

.scope-tab:hover {
  color: var(--text-primary);
}

.scope-tab--on {
  background: var(--p-surface);
  color: var(--text-primary);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.14);
}

.scope-cnt {
  padding: 0 6px;
  border-radius: 999px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
}

.ctrl {
  height: 37px;
  padding: 0 11px;
  border-radius: 10px;
  border: 1px solid var(--p-border-strong);
  background: var(--p-surface-2);
  color: var(--text-primary);
  font: inherit;
  font-size: 13px;
}

.search {
  flex: 1 1 200px;
  min-width: 0;
}

.batch-bar {
  padding: 12px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.check-all {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  font-size: 13.5px;
  font-weight: 650;
  color: var(--text-primary);
  cursor: pointer;
}

.batch-right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.batch-summary {
  font-size: 12.5px;
  color: var(--text-secondary);
}

.batch-summary b {
  color: var(--p-wrong);
}

.bank-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.bank-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 18px;
  transition: border-color 150ms ease, background-color 150ms ease;
}

.bank-row:hover {
  border-color: var(--p-border-strong);
}

.bank-row.is-selected {
  border-color: rgba(248, 113, 113, 0.55);
  background: color-mix(in srgb, var(--p-wrong) 6%, var(--p-surface));
}

.bank-check {
  flex: none;
  display: grid;
  place-items: center;
  cursor: pointer;
}

.bank-check input,
.check-all input {
  width: 16px;
  height: 16px;
  accent-color: #dc2626;
  cursor: pointer;
}

.bank-icon {
  flex: none;
  width: 42px;
  height: 42px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  font-size: 17px;
  font-weight: 800;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border-strong);
  color: var(--text-primary);
}

.bank-icon.is-public {
  background: rgba(248, 113, 113, 0.14);
  border-color: rgba(248, 113, 113, 0.36);
  color: var(--p-wrong);
}

.bank-icon.is-shared {
  background: rgba(52, 211, 153, 0.14);
  border-color: rgba(52, 211, 153, 0.36);
  color: var(--p-correct);
}

.bank-icon.is-personal {
  background: rgba(167, 139, 250, 0.14);
  border-color: rgba(167, 139, 250, 0.36);
  color: #a78bfa;
}

.bank-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.bank-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.bank-name {
  font-size: 15.5px;
  font-weight: 750;
  color: var(--text-primary);
}

.scope-badge {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-secondary);
}

.scope-badge.is-public {
  border-color: rgba(248, 113, 113, 0.42);
  background: rgba(248, 113, 113, 0.14);
  color: var(--p-wrong);
}

.scope-badge.is-shared {
  border-color: rgba(52, 211, 153, 0.40);
  background: rgba(52, 211, 153, 0.14);
  color: var(--p-correct);
}

.scope-badge.is-personal {
  border-color: rgba(167, 139, 250, 0.36);
  background: rgba(167, 139, 250, 0.14);
  color: #a78bfa;
}

.delete-page.is-light .scope-badge.is-personal {
  color: #7c3aed;
}

.status-tag {
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 650;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
}

.status-tag.is-on {
  color: var(--p-correct);
}

.status-tag.is-off {
  color: var(--p-wrong);
}

.bank-desc {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bank-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.bank-meta strong {
  color: var(--text-secondary);
}

.bank-acts {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
}

.empty-acts {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 8px;
}

.ghost-btn,
.primary-btn,
.danger-btn,
.danger-outline-btn {
  height: 36px;
  padding: 0 14px;
  border-radius: 10px;
  font: inherit;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, opacity 140ms ease;
}

.ghost-btn.sm {
  height: 32px;
  padding: 0 11px;
  font-size: 12.5px;
}

.ghost-btn {
  border: 1px solid var(--p-border-strong);
  background: var(--p-surface-2);
  color: var(--text-secondary);
}

.ghost-btn:hover:not(:disabled) {
  color: var(--text-primary);
  background: var(--p-surface-hover);
}

.primary-btn {
  border: 1px solid var(--p-accent);
  background: var(--p-accent);
  color: var(--p-accent-contrast, #052e16);
}

.danger-btn {
  border: 1px solid #dc2626;
  background: #dc2626;
  color: #ffffff;
}

.danger-btn:hover:not(:disabled) {
  background: #b91c1c;
  border-color: #b91c1c;
}

.danger-outline-btn {
  height: 32px;
  padding: 0 12px;
  font-size: 12.5px;
  border: 1px solid rgba(248, 113, 113, 0.45);
  background: rgba(248, 113, 113, 0.10);
  color: var(--p-wrong);
}

.danger-outline-btn:hover {
  background: #dc2626;
  border-color: #dc2626;
  color: #ffffff;
}

.ghost-btn:disabled,
.danger-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@media (max-width: 767px) {
  .hero {
    padding: 16px;
  }
  .card {
    padding: 14px;
  }
  .toolbar .ctrl,
  .toolbar .search {
    width: 100%;
    box-sizing: border-box;
  }
  .bank-row {
    flex-wrap: wrap;
    align-items: flex-start;
  }
  .bank-acts {
    width: 100%;
    justify-content: flex-end;
    padding-top: 8px;
    border-top: 1px solid var(--p-border);
  }
}
</style>
