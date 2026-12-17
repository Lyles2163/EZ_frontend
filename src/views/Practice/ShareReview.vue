<!-- src/views/Practice/ShareReview.vue -->
<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { errorText } from '../../api/practice/errors'
import { formatAnswerSummary } from '../../api/practice/manage'
import { OJ_DIFFICULTY_TEXT } from '../../api/practice/oj'
import {
  SHARE_RESOURCE_TYPE_TEXT,
  approveShareRequest,
  fetchAdminShareRequestDetail,
  fetchAdminShareRequests,
  fetchAdminShareSummary,
  forceUnshareResource,
  rejectShareRequest,
  shareActionLabel,
  type ShareRequestDetail,
  type ShareRequestItem,
  type ShareReviewSummary,
} from '../../api/practice/shareReview'
import EmptyState from '../../components/practice/EmptyState.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import ShareStatusBadge from '../../components/practice/ShareStatusBadge.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import { useTheme } from '../../composables/useTheme'
import { useAuthStore } from '../../stores/auth'
import { formatDateTime } from '../../utils/datetime'

const router = useRouter()
const theme = useTheme()
const auth = useAuthStore()

const loading = ref(false)
const detailLoading = ref(false)
const deciding = ref(false)
const error = ref<string | null>(null)
const notice = ref<string | null>(null)

const summary = ref<ShareReviewSummary>({
  pendingTotal: 0,
  pendingSubjects: 0,
  pendingOjProblems: 0,
  approvedTotal: 0,
  rejectedTotal: 0,
})

const filter = reactive({
  status: 'PENDING',
  resourceType: 'ALL',
  keyword: '',
  pageNum: 1,
  pageSize: 15,
})

const requests = ref<ShareRequestItem[]>([])
const page = reactive({ total: 0, pages: 0 })

const activeItem = ref<ShareRequestItem | null>(null)
const detail = ref<ShareRequestDetail | null>(null)
const reviewNote = ref('')
const questionPage = ref(1)

const STATUS_TABS = [
  { value: 'PENDING', label: '待审核' },
  { value: 'APPROVED', label: '已共享' },
  { value: 'REJECTED', label: '已驳回 / 下架' },
  { value: 'ALL', label: '全部记录' },
] as const

const TYPE_TABS = [
  { value: 'ALL', label: '全部类型' },
  { value: 'OJ_PROBLEM', label: '编程题 OJ' },
  { value: 'SUBJECT', label: '普通题库' },
] as const

const isAdmin = computed(() => auth.isAdmin)

async function loadSummary(): Promise<void> {
  if (!isAdmin.value) return
  try {
    summary.value = await fetchAdminShareSummary()
  } catch {
    // 列表接口会展示具体错误
  }
}

async function loadRequests(): Promise<void> {
  if (!isAdmin.value) return
  loading.value = true
  error.value = null
  try {
    const res = await fetchAdminShareRequests({
      status: filter.status,
      resourceType: filter.resourceType,
      keyword: filter.keyword.trim() || undefined,
      pageNum: filter.pageNum,
      pageSize: filter.pageSize,
    })
    requests.value = res.list
    page.total = res.total
    page.pages = res.pages
  } catch (err) {
    error.value = errorText(err) ?? '加载审核队列失败'
  } finally {
    loading.value = false
  }
}

async function refreshAll(): Promise<void> {
  await Promise.all([loadSummary(), loadRequests()])
}

function setStatusFilter(val: string): void {
  filter.status = val
  filter.pageNum = 1
  void loadRequests()
}

function setTypeFilter(val: string): void {
  filter.resourceType = val
  filter.pageNum = 1
  void loadRequests()
}

function onSearch(): void {
  filter.pageNum = 1
  void loadRequests()
}

function goPage(delta: number): void {
  const next = filter.pageNum + delta
  if (next < 1 || next > Math.max(1, page.pages)) return
  filter.pageNum = next
  void loadRequests()
}

async function openDetail(item: ShareRequestItem, qPage = 1): Promise<void> {
  activeItem.value = item
  questionPage.value = qPage
  reviewNote.value = ''
  detailLoading.value = true
  error.value = null
  try {
    detail.value = await fetchAdminShareRequestDetail(item.resourceType, item.resourceId, {
      questionPage: qPage,
      questionPageSize: 15,
    })
  } catch (err) {
    error.value = errorText(err) ?? '加载审核详情失败'
    detail.value = null
  } finally {
    detailLoading.value = false
  }
}

function closeDetail(): void {
  activeItem.value = null
  detail.value = null
  reviewNote.value = ''
}

function turnQuestionPage(delta: number): void {
  if (!activeItem.value || !detail.value?.subjectPreview) return
  const next = questionPage.value + delta
  if (next < 1 || next > Math.max(1, detail.value.subjectPreview.questionPages)) return
  void openDetail(activeItem.value, next)
}

async function handleApprove(): Promise<void> {
  if (!detail.value || deciding.value) return
  const target = detail.value.summary
  deciding.value = true
  error.value = null
  notice.value = null
  try {
    await approveShareRequest({
      resourceType: target.resourceType,
      resourceId: target.resourceId,
      note: reviewNote.value.trim() || undefined,
    })
    notice.value = `已审核通过《${target.title}》，现已对全站用户公开共享`
    closeDetail()
    await refreshAll()
  } catch (err) {
    error.value = errorText(err) ?? '审核通过失败'
    await refreshAll()
  } finally {
    deciding.value = false
  }
}

async function handleReject(): Promise<void> {
  if (!detail.value || deciding.value) return
  const reason = reviewNote.value.trim()
  if (!reason) {
    error.value = '驳回共享申请前请先填写驳回理由'
    return
  }
  const target = detail.value.summary
  deciding.value = true
  error.value = null
  notice.value = null
  try {
    await rejectShareRequest({
      resourceType: target.resourceType,
      resourceId: target.resourceId,
      note: reason,
    })
    notice.value = `已驳回《${target.title}》的共享申请`
    closeDetail()
    await refreshAll()
  } catch (err) {
    error.value = errorText(err) ?? '驳回申请失败'
    await refreshAll()
  } finally {
    deciding.value = false
  }
}

async function handleForceUnshare(): Promise<void> {
  if (!detail.value || deciding.value) return
  const reason = reviewNote.value.trim()
  if (!reason) {
    error.value = '强制下架共享内容时请填写下架原因'
    return
  }
  const target = detail.value.summary
  if (!window.confirm(`确认强制下架已共享的《${target.title}》吗？下架后全站用户将立即不可见。`)) {
    return
  }
  deciding.value = true
  error.value = null
  notice.value = null
  try {
    await forceUnshareResource({
      resourceType: target.resourceType,
      resourceId: target.resourceId,
      note: reason,
    })
    notice.value = `已强制下架《${target.title}》`
    closeDetail()
    await refreshAll()
  } catch (err) {
    error.value = errorText(err) ?? '强制下架失败'
    await refreshAll()
  } finally {
    deciding.value = false
  }
}

function openOjProblem(id: number): void {
  void router.push({ name: 'practice-oj-problem', params: { id: String(id) } })
}

onMounted(() => {
  if (isAdmin.value) {
    void refreshAll()
  }
})
</script>

<template>
  <section class="review-page">
    <header class="rev-hero">
      <div>
        <div class="eyebrow">ADMIN MODERATION · UNIFIED SHARE REVIEW</div>
        <h1 class="title">
          <ShinyText
            text="题库与编程题共享审核中心"
            :color="theme === 'dark' ? '#f8fafc' : '#0f172a'"
            :shine-color="theme === 'dark' ? '#38bdf8' : '#0284c7'"
            :speed="3.4"
            :spread="110"
          />
        </h1>
        <p class="sub">统一审核用户提交的个人题库与 OJ 编程题共享申请，完整核验题面与隐藏测试用例后放行至全站公共库。</p>
      </div>
      <button v-if="isAdmin" type="button" class="ghost" :disabled="loading" @click="refreshAll">
        {{ loading ? '刷新中…' : '刷新队列' }}
      </button>
    </header>

    <div v-if="!isAdmin" class="card">
      <EmptyState
        title="仅系统管理员可访问共享审核中心"
        hint="如果你提交了个人题库或编程题共享申请，可以在「我的题库」中随时查看当前审核状态和审核意见。"
      >
        <button type="button" class="primary" @click="router.push({ name: 'practice-manage' })">
          返回我的题库
        </button>
      </EmptyState>
    </div>

    <template v-else>
      <ErrorBar v-if="error" :message="error" @dismiss="error = null" />
      <div v-if="notice" class="notice-bar">
        <span>{{ notice }}</span>
        <button type="button" class="notice-close" @click="notice = null">✕</button>
      </div>

      <!-- 顶部统计卡 -->
      <div class="kpi-grid">
        <article class="kpi-card kpi-card--pending">
          <span>待审核总计</span>
          <strong>{{ summary.pendingTotal }}</strong>
          <small>编程题 {{ summary.pendingOjProblems }} · 普通题库 {{ summary.pendingSubjects }}</small>
        </article>
        <article class="kpi-card">
          <span>待审编程题</span>
          <strong>{{ summary.pendingOjProblems }}</strong>
          <small>含全部隐藏用例复核</small>
        </article>
        <article class="kpi-card">
          <span>待审普通题库</span>
          <strong>{{ summary.pendingSubjects }}</strong>
          <small>含完整题干与答案预览</small>
        </article>
        <article class="kpi-card kpi-card--ok">
          <span>已通过全站共享</span>
          <strong>{{ summary.approvedTotal }}</strong>
          <small>已驳回 / 下架 {{ summary.rejectedTotal }}</small>
        </article>
      </div>

      <!-- 筛选条 -->
      <div class="toolbar card">
        <div class="tabs-group">
          <button
            v-for="t in STATUS_TABS"
            :key="t.value"
            type="button"
            class="pill-tab"
            :class="{ 'pill-tab--on': filter.status === t.value }"
            @click="setStatusFilter(t.value)"
          >
            {{ t.label }}
          </button>
        </div>

        <div class="tabs-group">
          <button
            v-for="t in TYPE_TABS"
            :key="t.value"
            type="button"
            class="pill-tab"
            :class="{ 'pill-tab--on': filter.resourceType === t.value }"
            @click="setTypeFilter(t.value)"
          >
            {{ t.label }}
          </button>
        </div>

        <input
          v-model="filter.keyword"
          type="search"
          class="ctrl search"
          placeholder="搜索标题或提交说明…"
          @keyup.enter="onSearch"
        />
        <button type="button" class="ghost" @click="onSearch">检索</button>
      </div>

      <div v-if="!loading && requests.length === 0" class="card">
        <EmptyState
          title="当前筛选下没有共享审核记录"
          hint="所有待审申请已处理完毕，或尝试切换到其他状态/资源类型查看。"
        />
      </div>

      <ul v-else class="req-list">
        <li v-for="item in requests" :key="`${item.resourceType}-${item.resourceId}`" class="req-card card">
          <div class="req-top">
            <div class="req-title-row">
              <span class="type-pill" :class="`type-pill--${item.resourceType.toLowerCase()}`">
                {{ SHARE_RESOURCE_TYPE_TEXT[item.resourceType] }}
              </span>
              <strong class="req-title">{{ item.title }}</strong>
              <ShareStatusBadge :status="item.shareStatus" compact />
              <span v-if="item.difficulty" class="mini-tag">{{ OJ_DIFFICULTY_TEXT[item.difficulty] ?? '简单' }}</span>
            </div>
            <button type="button" class="primary" @click="openDetail(item)">
              {{ item.shareStatus === 'PENDING' ? '立即审阅 →' : '查看详情' }}
            </button>
          </div>

          <p v-if="item.description" class="req-desc">{{ item.description }}</p>

          <div class="req-meta">
            <span>提交作者：<strong>{{ item.ownerName }}</strong></span>
            <span v-if="item.resourceType === 'OJ_PROBLEM'">
              测试用例：共 {{ item.itemCount }} 条（示例 {{ item.sampleCount ?? 0 }} 条）
            </span>
            <span v-else>启用题目：{{ item.itemCount }} 道</span>
            <span v-if="item.submittedAt">提交于 {{ formatDateTime(item.submittedAt) }}</span>
            <span v-if="item.reviewerName">审核人：{{ item.reviewerName }}</span>
          </div>

          <p v-if="item.submitNote" class="note-line">
            <strong>作者备注：</strong>{{ item.submitNote }}
          </p>
          <p v-if="item.reviewNote" class="note-line note-line--review">
            <strong>审核意见：</strong>{{ item.reviewNote }}
          </p>
        </li>
      </ul>

      <footer v-if="page.total > 0" class="pager">
        <button type="button" class="ghost" :disabled="filter.pageNum <= 1" @click="goPage(-1)">上一页</button>
        <span class="page-no">第 {{ filter.pageNum }} / {{ Math.max(1, page.pages) }} 页（共 {{ page.total }} 条）</span>
        <button type="button" class="ghost" :disabled="filter.pageNum >= page.pages" @click="goPage(1)">下一页</button>
      </footer>
    </template>

    <!-- 审核详情抽屉/弹窗 -->
    <Teleport to="body">
      <div
        v-if="activeItem"
        class="drawer-mask"
        :class="theme === 'dark' ? 'is-dark' : 'is-light'"
        @click.self="closeDetail"
      >
        <div class="drawer-panel" role="dialog" aria-modal="true" aria-label="共享审核详情">
          <header class="drawer-head">
            <div>
              <span class="eyebrow">
                {{ SHARE_RESOURCE_TYPE_TEXT[activeItem.resourceType] }} #{{ activeItem.resourceId }}
              </span>
              <h2 class="drawer-title">{{ activeItem.title }}</h2>
            </div>
            <div class="drawer-head-right">
              <ShareStatusBadge :status="detail?.summary.shareStatus ?? activeItem.shareStatus" />
              <button type="button" class="close-btn" aria-label="关闭" @click="closeDetail">✕</button>
            </div>
          </header>

          <div v-if="detailLoading" class="drawer-loading">正在加载完整内容与测试用例…</div>

          <div v-else-if="detail" class="drawer-body">
            <!-- 基本信息 -->
            <div class="info-bar">
              <span>提交作者：<strong>{{ detail.summary.ownerName }}</strong></span>
              <span v-if="detail.summary.submittedAt">提交时间：{{ formatDateTime(detail.summary.submittedAt) }}</span>
              <span v-if="detail.summary.submitNote">作者备注：{{ detail.summary.submitNote }}</span>
            </div>

            <!-- 编程题完整预览（含全部隐藏测试用例） -->
            <template v-if="detail.ojPreview">
              <section class="preview-sec">
                <div class="sec-head">
                  <h3>编程题题面与限制</h3>
                  <button type="button" class="ghost" @click="openOjProblem(detail.ojPreview.id)">
                    前往 OJ 沙箱试跑 ↗
                  </button>
                </div>
                <div class="meta-pills">
                  <span class="mini-tag">难度：{{ OJ_DIFFICULTY_TEXT[detail.ojPreview.difficulty] ?? '简单' }}</span>
                  <span class="mini-tag">时间限制：{{ detail.ojPreview.timeLimitMs }}ms</span>
                  <span class="mini-tag">内存限制：{{ detail.ojPreview.memoryLimitMb }}MB</span>
                  <span class="mini-tag">用例总数：{{ detail.ojPreview.testcases.length }} 条</span>
                </div>
                <pre class="code-box">{{ detail.ojPreview.description }}</pre>

                <template v-if="detail.ojPreview.templateCode">
                  <h4>初始代码模板</h4>
                  <pre class="code-box">{{ detail.ojPreview.templateCode }}</pre>
                </template>
              </section>

              <section class="preview-sec">
                <h3>全部测试用例（含隐藏用例，共 {{ detail.ojPreview.testcases.length }} 条）</h3>
                <div class="tc-preview-list">
                  <article v-for="tc in detail.ojPreview.testcases" :key="tc.seq" class="tc-preview-card">
                    <div class="tc-preview-head">
                      <strong>用例 #{{ tc.seq }}</strong>
                      <span class="mini-tag" :class="tc.sample ? 'mini-tag--ok' : 'mini-tag--hidden'">
                        {{ tc.sample ? '示例用例（公开）' : '隐藏评测用例' }}
                      </span>
                    </div>
                    <div class="tc-preview-io">
                      <div>
                        <span class="io-label">标准输入 (stdin)</span>
                        <pre class="code-box sm">{{ tc.inputData || '(空输入)' }}</pre>
                      </div>
                      <div>
                        <span class="io-label">期望输出 (stdout)</span>
                        <pre class="code-box sm">{{ tc.expectedOutput }}</pre>
                      </div>
                    </div>
                  </article>
                </div>
              </section>
            </template>

            <!-- 普通题库科目分页题目预览 -->
            <template v-else-if="detail.subjectPreview">
              <section class="preview-sec">
                <h3>科目概览</h3>
                <p class="sub-desc">{{ detail.subjectPreview.description || '暂无科目描述' }}</p>
                <div class="meta-pills">
                  <span class="mini-tag">总题数：{{ detail.subjectPreview.totalQuestions }}</span>
                  <span class="mini-tag">启用题数：{{ detail.subjectPreview.enabledQuestions }}</span>
                </div>
              </section>

              <section class="preview-sec">
                <div class="sec-head">
                  <h3>题目抽查预览（第 {{ detail.subjectPreview.questionPageNum }} / {{ Math.max(1, detail.subjectPreview.questionPages) }} 页）</h3>
                  <div class="pager-inline">
                    <button
                      type="button"
                      class="ghost"
                      :disabled="detail.subjectPreview.questionPageNum <= 1"
                      @click="turnQuestionPage(-1)"
                    >上一页</button>
                    <button
                      type="button"
                      class="ghost"
                      :disabled="detail.subjectPreview.questionPageNum >= detail.subjectPreview.questionPages"
                      @click="turnQuestionPage(1)"
                    >下一页</button>
                  </div>
                </div>

                <ul class="q-preview-list">
                  <li v-for="q in detail.subjectPreview.questions" :key="q.questionId" class="q-preview-card">
                    <div class="q-preview-head">
                      <span class="mini-tag">{{ q.typeName }}</span>
                      <span class="mini-tag">难度 {{ q.difficulty }}</span>
                      <span class="mini-tag" :class="q.status === 1 ? 'mini-tag--ok' : ''">{{ q.status === 1 ? '启用' : '停用' }}</span>
                    </div>
                    <p class="q-preview-title">{{ q.title }}</p>
                    <ul v-if="q.options.length" class="q-opt-list">
                      <li v-for="o in q.options" :key="o.optionKey" :class="{ 'opt-ok': o.correct }">
                        <strong>{{ o.optionKey }}.</strong> {{ o.content }}
                      </li>
                    </ul>
                    <p class="q-ans"><strong>答案：</strong>{{ formatAnswerSummary(q.type, q.answerJson) }}</p>
                    <p v-if="q.analysis" class="q-ans"><strong>解析：</strong>{{ q.analysis }}</p>
                  </li>
                </ul>
              </section>
            </template>

            <!-- 审核日志 -->
            <section v-if="detail.logs.length" class="preview-sec">
              <h3>审核流转历史</h3>
              <ul class="log-list">
                <li v-for="log in detail.logs" :key="log.id" class="log-row">
                  <div class="log-head">
                    <strong>{{ shareActionLabel(log.action) }}</strong>
                    <span>{{ log.operatorName }} · {{ formatDateTime(log.createdAt) }}</span>
                  </div>
                  <p v-if="log.note" class="log-note">{{ log.note }}</p>
                </li>
              </ul>
            </section>
          </div>

          <!-- 底部审核操作区 -->
          <footer v-if="detail" class="drawer-foot">
            <textarea
              v-model="reviewNote"
              class="ctrl review-note-input"
              rows="2"
              maxlength="500"
              :placeholder="
                detail.summary.shareStatus === 'PENDING'
                  ? '填写审核备注（通过时选填；驳回时必填理由）…'
                  : detail.summary.shareStatus === 'APPROVED'
                    ? '如需强制下架该已共享内容，请填写下架原因（必填）…'
                    : '该记录当前不可审核操作'
              "
            />
            <div class="foot-btns">
              <button type="button" class="ghost" @click="closeDetail">关闭</button>
              <template v-if="detail.summary.shareStatus === 'PENDING'">
                <button type="button" class="danger" :disabled="deciding" @click="handleReject">
                  {{ deciding ? '处理中…' : '驳回申请' }}
                </button>
                <button type="button" class="primary" :disabled="deciding" @click="handleApprove">
                  {{ deciding ? '处理中…' : '通过并全站共享' }}
                </button>
              </template>
              <button
                v-else-if="detail.summary.shareStatus === 'APPROVED'"
                type="button"
                class="danger"
                :disabled="deciding"
                @click="handleForceUnshare"
              >
                {{ deciding ? '处理中…' : '强制下架共享' }}
              </button>
            </div>
          </footer>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.review-page {
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-bottom: 28px;
}

.rev-hero,
.card {
  border-radius: 18px;
  border: 1px solid var(--p-border);
  background: var(--p-surface);
  padding: 20px 24px;
}

.rev-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
}

.eyebrow {
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #38bdf8;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  margin-bottom: 5px;
}

.title {
  margin: 0;
  font-size: clamp(22px, 2.5vw, 28px);
  font-weight: 800;
}

.sub {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--text-secondary);
}

.notice-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px solid var(--p-correct);
  color: var(--p-correct);
  background: var(--p-surface);
  font-size: 13px;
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
  font-variant-numeric: tabular-nums;
}

.kpi-card small {
  font-size: 11.5px;
  color: var(--text-muted);
}

.kpi-card--pending strong {
  color: var(--p-pending);
}

.kpi-card--ok strong {
  color: var(--p-correct);
}

.toolbar {
  padding: 12px 16px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.tabs-group {
  display: inline-flex;
  flex-wrap: wrap;
  padding: 3px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  gap: 4px;
}

.pill-tab {
  height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
}

.pill-tab--on {
  background: var(--p-accent);
  color: #052e16;
}

.ctrl {
  padding: 8px 11px;
  border-radius: 9px;
  border: 1px solid var(--p-border-strong);
  background: var(--p-idle);
  color: var(--text-primary);
  font: inherit;
  font-size: 13px;
}

.search {
  flex: 1;
  min-width: 180px;
}

.req-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.req-card {
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.req-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.req-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.type-pill {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
}

.type-pill--oj_problem {
  background: rgba(56, 189, 248, 0.16);
  color: #38bdf8;
}

.type-pill--subject {
  background: rgba(192, 132, 252, 0.16);
  color: #c084fc;
}

.req-title {
  font-size: 16px;
}

.req-desc {
  margin: 0;
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.5;
}

.req-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 12px;
  color: var(--text-muted);
}

.note-line {
  margin: 0;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--p-surface-2);
  font-size: 12.5px;
  color: var(--text-secondary);
}

.note-line--review {
  border-left: 3px solid var(--p-pending);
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
}

/* ============ 审核详情弹窗 ============ */
.drawer-mask {
  --text-primary: #18181b;
  --text-secondary: #3f3f46;
  --text-muted: #71717a;
  --p-idle: #ffffff;
  --p-surface: #ffffff;
  --p-surface-2: #f8fafc;
  --p-border: rgba(24, 24, 27, 0.12);
  --p-border-strong: rgba(24, 24, 27, 0.22);
  --p-accent: #059669;
  --p-correct: #16a34a;
  --p-wrong: #dc2626;
  --p-pending: #d97706;

  position: fixed;
  inset: 0;
  z-index: 1280;
  background: rgba(15, 23, 42, 0.52);
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  padding: 20px;
}

.drawer-mask.is-dark {
  --text-primary: #f8fafc;
  --text-secondary: #dbe4f0;
  --text-muted: #9eb0c9;
  --p-idle: #243047;
  --p-surface: #172033;
  --p-surface-2: #202c44;
  --p-border: rgba(148, 163, 184, 0.24);
  --p-border-strong: rgba(203, 213, 225, 0.4);
  --p-accent: #34d399;
  --p-correct: #4ade80;
  --p-wrong: #f87171;
  --p-pending: #fbbf24;
  background: rgba(6, 10, 20, 0.76);
}

.drawer-panel {
  width: min(960px, 100%);
  max-height: 92vh;
  display: flex;
  flex-direction: column;
  border-radius: 20px;
  border: 1px solid var(--p-border-strong, rgba(148, 163, 184, 0.34));
  background: var(--p-surface, #172033);
  color: var(--text-primary, #f8fafc);
  box-shadow: 0 28px 72px rgba(0, 0, 0, 0.55);
  overflow: hidden;
}

.drawer-head {
  padding: 16px 22px;
  border-bottom: 1px solid var(--p-border);
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.drawer-title {
  margin: 0;
  font-size: 18px;
  font-weight: 750;
}

.drawer-head-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.close-btn {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  border: 1px solid var(--p-border);
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}

.drawer-loading {
  padding: 48px 20px;
  text-align: center;
  color: var(--text-muted);
}

.drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: 16px 22px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.info-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  font-size: 12.5px;
  color: var(--text-secondary);
}

.preview-sec {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.preview-sec h3 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 700;
}

.preview-sec h4 {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-secondary);
}

.sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.meta-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.mini-tag {
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  font-size: 11.5px;
  color: var(--text-secondary);
}

.mini-tag--ok {
  color: var(--p-correct);
  border-color: rgba(52, 211, 153, 0.36);
}

.mini-tag--hidden {
  color: #f59e0b;
  border-color: rgba(245, 158, 11, 0.36);
}

.code-box {
  margin: 0;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 300px;
  overflow: auto;
}

.code-box.sm {
  padding: 8px 10px;
  max-height: 140px;
}

.tc-preview-list,
.q-preview-list,
.log-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.tc-preview-card,
.q-preview-card,
.log-row {
  padding: 12px;
  border-radius: 12px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tc-preview-head,
.log-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12.5px;
}

.tc-preview-io {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.io-label {
  display: block;
  margin-bottom: 4px;
  font-size: 11.5px;
  color: var(--text-muted);
}

.q-preview-head {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.q-preview-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.q-opt-list {
  margin: 0;
  padding-left: 18px;
  font-size: 12.5px;
  color: var(--text-secondary);
  word-break: break-word;
  overflow-wrap: anywhere;
}

.q-opt-list .opt-ok {
  color: var(--p-correct);
  font-weight: 600;
}

.q-ans,
.log-note,
.sub-desc {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-secondary);
  line-height: 1.5;
}

.pager-inline {
  display: flex;
  gap: 6px;
}

.drawer-foot {
  padding: 14px 22px;
  border-top: 1px solid var(--p-border);
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: var(--p-surface);
}

.review-note-input {
  width: 100%;
  box-sizing: border-box;
  resize: vertical;
}

.foot-btns {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}

.ghost,
.primary,
.danger {
  height: 36px;
  padding: 0 15px;
  border-radius: 10px;
  font: inherit;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
}

.ghost {
  border: 1px solid var(--p-border-strong);
  background: var(--p-surface-2);
  color: var(--text-secondary);
}

.primary {
  border: 1px solid var(--p-accent);
  background: var(--p-accent);
  color: #052e16;
}

.danger {
  border: 1px solid rgba(248, 113, 113, 0.48);
  background: rgba(248, 113, 113, 0.14);
  color: var(--p-wrong);
}

.primary:disabled,
.ghost:disabled,
.danger:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

@media (max-width: 720px) {
  .rev-hero,
  .card {
    padding: 15px 14px;
  }
  .tabs-group {
    width: 100%;
    box-sizing: border-box;
    border-radius: 12px;
  }
  .pill-tab {
    flex: 1 1 auto;
    padding: 0 8px;
  }
  .search {
    min-width: 0;
    width: 100%;
  }
  .drawer-mask {
    padding: 10px;
  }
  .drawer-head,
  .drawer-body,
  .drawer-foot {
    padding-inline: 14px;
  }
  .tc-preview-io {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
