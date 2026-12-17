<!-- src/views/Practice/KnowledgeGraph.vue -->
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  GRAPH_STATUS_LIST,
  type CreateGraphNodeReq,
  type GraphNodeStatus,
  type GraphViewMode,
  type QuizSubmitVO,
} from '../../api/graph'
import GraphCanvas from '../../components/graph/GraphCanvas.vue'
import GraphListView from '../../components/graph/GraphListView.vue'
import GraphNodeDrawer from '../../components/graph/GraphNodeDrawer.vue'
import GraphCreateNodeModal from '../../components/graph/GraphCreateNodeModal.vue'
import GraphOnboardingModal from '../../components/graph/GraphOnboardingModal.vue'
import { useKnowledgeGraph } from '../../composables/useKnowledgeGraph'
import { useTheme } from '../../composables/useTheme'

const kg = useKnowledgeGraph()
const theme = useTheme()

const canvasRef = ref<InstanceType<typeof GraphCanvas> | null>(null)
const panelOpen = ref(typeof window === 'undefined' ? true : window.innerWidth >= 768)
const createModalOpen = ref(false)
const createSubmitting = ref(false)
const actionBusy = ref(false)

onMounted(() => {
  void kg.init()
})

// 切到列表视图时自动收起左侧大浮卡（像 ExamCraft 一样留出宽阔 2 列网格，可随时点「筛选面板」展开）
watch(
  () => kg.viewMode.value,
  mode => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768
    panelOpen.value = mode !== 'list' && !isMobile
  },
)

const statusCountMap = computed<Record<GraphNodeStatus, number>>(() => {
  const c = kg.graph.value?.statusCounts
  return {
    LOCKED: c?.locked ?? 0,
    AVAILABLE: c?.available ?? 0,
    LEARNING: c?.learning ?? 0,
    QUIZ_PENDING: c?.quizPending ?? 0,
    MASTERED: c?.mastered ?? 0,
  }
})

const courseMasteryPct = computed(() => {
  const c = kg.graph.value?.course
  if (!c || c.totalNodes <= 0) return 0
  return Math.round((c.masteredNodes / c.totalNodes) * 100)
})

function selectAndFocusNode(nodeId: number) {
  kg.selectedNodeId.value = nodeId
  if (kg.viewMode.value !== 'list') {
    canvasRef.value?.focusNode(nodeId)
  }
}

function setMode(mode: GraphViewMode) {
  kg.viewMode.value = mode
}

async function handleSetStatus(
  nodeId: number,
  status: 'LEARNING' | 'QUIZ_PENDING' | 'MASTERED' | 'RESET',
) {
  actionBusy.value = true
  try {
    await kg.setNodeStatus(nodeId, status)
  } catch (err) {
    kg.errorMessage.value = err instanceof Error ? err.message : '更新状态失败'
  } finally {
    actionBusy.value = false
  }
}

async function handleSaveNote(nodeId: number, text: string) {
  actionBusy.value = true
  try {
    await kg.saveNote(nodeId, text)
  } catch (err) {
    kg.errorMessage.value = err instanceof Error ? err.message : '保存笔记失败'
  } finally {
    actionBusy.value = false
  }
}

async function handleSubmitQuiz(
  nodeId: number,
  answers: Array<{ index: number; answer: string }>,
  done: (res: QuizSubmitVO) => void,
) {
  try {
    const res = await kg.submitQuiz(nodeId, answers)
    done(res)
  } catch (err) {
    kg.errorMessage.value = err instanceof Error ? err.message : '提交测验失败'
  }
}

async function handleCreateNode(payload: CreateGraphNodeReq) {
  createSubmitting.value = true
  try {
    await kg.addCustomNode(payload)
    createModalOpen.value = false
  } catch (err) {
    kg.errorMessage.value = err instanceof Error ? err.message : '添加知识点失败'
  } finally {
    createSubmitting.value = false
  }
}
</script>

<template>
  <div class="kg-page" :class="theme === 'dark' ? 'is-dark' : 'is-light'">
    <!-- 顶部浮窗消息提示 -->
    <div v-if="kg.errorMessage.value" class="kg-toast kg-toast--err">
      <span>{{ kg.errorMessage.value }}</span>
      <button type="button" @click="kg.errorMessage.value = null">×</button>
    </div>
    <div v-else-if="kg.serviceHint.value" class="kg-toast kg-toast--warn">
      <span>⚠️ {{ kg.serviceHint.value }}</span>
      <button type="button" @click="kg.init">重试</button>
    </div>
    <div v-else-if="kg.noticeMessage.value" class="kg-toast kg-toast--ok">
      <span>{{ kg.noticeMessage.value }}</span>
    </div>

    <!-- 主视口：树状图 / 力引导 / 列表 -->
    <div class="kg-stage">
      <GraphCanvas
        v-if="kg.graph.value && (kg.viewMode.value === 'tree' || kg.viewMode.value === 'force')"
        ref="canvasRef"
        :nodes="kg.graph.value.nodes"
        :edges="kg.graph.value.edges"
        :root-title="kg.graph.value.activeChapterTitle"
        :mode="kg.viewMode.value"
        :selected-node-id="kg.selectedNodeId.value"
        :hidden-statuses="kg.hiddenStatuses.value"
        :matched-node-ids="kg.matchedNodeIds.value"
        :newly-unlocked-ids="kg.newlyUnlockedIds.value"
        :theme="theme"
        @select-node="id => (kg.selectedNodeId.value = id)"
      />

      <GraphListView
        v-else-if="kg.graph.value && kg.viewMode.value === 'list'"
        :nodes="kg.graph.value.nodes"
        :chapters="kg.graph.value.chapters"
        :active-chapter-no="kg.activeChapterNo.value"
        :selected-node-id="kg.selectedNodeId.value"
        :hidden-statuses="kg.hiddenStatuses.value"
        :matched-node-ids="kg.matchedNodeIds.value"
        @select-node="id => (kg.selectedNodeId.value = id)"
      />

      <div v-else-if="kg.loading.value" class="kg-center-loading">
        正在构建知识图谱全景...
      </div>

      <!-- 列表模式或收起态：左上角「筛选面板」折叠胶囊 -->
      <button
        v-if="!panelOpen"
        type="button"
        class="panel-toggle-pill"
        @click="panelOpen = true"
      >
        <span>☰ 筛选面板</span>
        <span class="pill-sub">
          {{ kg.graph.value?.course.title }} · {{ kg.graph.value?.activeChapterTitle }}
        </span>
      </button>

      <!-- 左侧悬浮控制卡（精准复刻 ExamCraft 布局与信息层级） -->
      <aside v-if="panelOpen" class="kg-control-card">
        <!-- 课程标题 + 快捷切课 -->
        <header class="ctrl-head">
          <div class="ctrl-title-row">
            <div class="ctrl-title">
              <span class="book-icon">📖</span>
              <h2>{{ kg.graph.value?.course.title ?? '知识图谱' }}</h2>
            </div>
            <div class="ctrl-head-ops">
              <button
                type="button"
                class="tiny-icon-btn"
                title="查看图谱使用引导"
                @click="kg.showOnboarding.value = true"
              >
                ?
              </button>
              <button
                type="button"
                class="tiny-icon-btn"
                title="收起面板"
                @click="panelOpen = false"
              >
                ‹
              </button>
            </div>
          </div>

          <!-- 课程切换小胶囊（高数 / 数据结构与算法 / Java 核心） -->
          <div v-if="kg.courses.value.length > 1" class="course-pills">
            <button
              v-for="c in kg.courses.value"
              :key="c.courseKey"
              type="button"
              class="course-pill"
              :class="{ active: kg.activeCourseKey.value === c.courseKey }"
              @click="kg.switchCourse(c.courseKey)"
            >
              {{ c.title }}
            </button>
          </div>

          <!-- 课程总掌握进度条 -->
          <div v-if="kg.graph.value" class="course-prog">
            <div class="course-prog__row">
              <span>课程掌握度</span>
              <strong>
                {{ kg.graph.value.course.masteredNodes }}/{{ kg.graph.value.course.totalNodes }}
                ({{ courseMasteryPct }}%)
              </strong>
            </div>
            <div class="course-prog__track">
              <div class="course-prog__fill" :style="{ width: courseMasteryPct + '%' }" />
            </div>
          </div>
        </header>

        <div class="ctrl-scroll">
          <!-- 章节选择（数字方格网格 + 当前章节点/关系统计） -->
          <section v-if="kg.graph.value" class="ctrl-sec">
            <div class="ctrl-sec__label">
              <span>📑 章节选择</span>
              <button
                type="button"
                class="all-ch-btn"
                :class="{ active: kg.activeChapterNo.value === 0 }"
                @click="kg.switchChapter(0)"
              >
                全部
              </button>
            </div>

            <div class="chapter-grid">
              <button
                v-for="ch in kg.graph.value.chapters"
                :key="ch.chapterNo"
                type="button"
                class="ch-num-btn"
                :class="{ active: kg.activeChapterNo.value === ch.chapterNo }"
                :title="`第 ${ch.chapterNo} 章：${ch.title}`"
                @click="kg.switchChapter(ch.chapterNo)"
              >
                {{ ch.chapterNo }}
              </button>
            </div>

            <div class="active-chap-meta">
              <strong>{{ kg.graph.value.activeChapterTitle }}</strong>
              <span>
                {{ kg.graph.value.nodeCount }} 知识点 · {{ kg.graph.value.edgeCount }} 关系
              </span>
            </div>
          </section>

          <!-- 展现形式（树状图 | 力引导 | 列表） -->
          <section class="ctrl-sec">
            <div class="ctrl-sec__label">
              <span>🧩 展现形式</span>
            </div>
            <div class="mode-segment">
              <button
                type="button"
                class="mode-btn"
                :class="{ active: kg.viewMode.value === 'tree' }"
                @click="setMode('tree')"
              >
                树状图
              </button>
              <button
                type="button"
                class="mode-btn"
                :class="{ active: kg.viewMode.value === 'force' }"
                @click="setMode('force')"
              >
                力引导
              </button>
              <button
                type="button"
                class="mode-btn"
                :class="{ active: kg.viewMode.value === 'list' }"
                @click="setMode('list')"
              >
                列表
              </button>
            </div>
          </section>

          <!-- 快速搜索 -->
          <section class="ctrl-sec">
            <input
              v-model="kg.searchQuery.value"
              class="ctrl-search"
              type="text"
              placeholder="🔍 检索本图谱知识点..."
            />
          </section>

          <!-- 推荐起点 -->
          <section v-if="kg.starterNodes.value.length > 0" class="ctrl-sec">
            <div class="ctrl-sec__label">
              <span>⚡ 推荐起点</span>
            </div>
            <div class="starter-chips">
              <button
                v-for="s in kg.starterNodes.value"
                :key="s.id"
                type="button"
                class="starter-chip"
                :class="{ active: kg.selectedNodeId.value === s.id }"
                @click="selectAndFocusNode(s.id)"
              >
                {{ s.title }}
              </button>
            </div>
          </section>
        </div>

        <footer class="ctrl-foot">
          <button type="button" class="add-node-btn" @click="createModalOpen = true">
            + 扩展自定义知识点
          </button>
        </footer>
      </aside>

      <!-- 左下角 5 状态筛选图例条（对齐 ExamCraft，点击切换过滤） -->
      <div v-if="kg.graph.value" class="status-legend-bar" role="group" aria-label="按学习状态筛选">
        <button
          v-for="st in GRAPH_STATUS_LIST"
          :key="st.key"
          type="button"
          class="legend-item"
          :class="{ 'is-off': kg.isStatusHidden(st.key) }"
          :title="`点击切换显示「${st.label}」节点`"
          @click="kg.toggleStatusVisibility(st.key)"
        >
          <span class="legend-dot" :style="{ background: st.color }" />
          <span>{{ st.label }}</span>
          <strong class="legend-num">{{ statusCountMap[st.key] }}</strong>
        </button>
      </div>

      <!-- 右侧知识点详情悬浮抽屉 -->
      <GraphNodeDrawer
        :node="kg.selectedNode.value"
        :all-nodes="kg.graph.value?.nodes ?? []"
        :all-edges="kg.graph.value?.edges ?? []"
        :busy="actionBusy"
        @close="kg.selectedNodeId.value = null"
        @jump-to-node="selectAndFocusNode"
        @set-status="handleSetStatus"
        @save-note="handleSaveNote"
        @submit-quiz="handleSubmitQuiz"
      />
    </div>

    <!-- 自定义新建知识点弹窗 -->
    <GraphCreateNodeModal
      :open="createModalOpen"
      :chapters="kg.graph.value?.chapters ?? []"
      :default-chapter-no="kg.activeChapterNo.value"
      :existing-nodes="kg.graph.value?.nodes ?? []"
      :submitting="createSubmitting"
      @close="createModalOpen = false"
      @submit="handleCreateNode"
    />

    <!-- 首次访问欢迎引导弹窗 -->
    <GraphOnboardingModal
      :open="kg.showOnboarding.value"
      @close="kg.dismissOnboarding"
    />
  </div>
</template>

<style scoped>
.kg-page {
  position: relative;
  height: calc(100vh - 136px);
  min-height: 620px;
  border-radius: 22px;
  overflow: hidden;
  border: 1px solid var(--kg-border);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.14);
}

.kg-page.is-light {
  --kg-panel-bg: rgba(255, 253, 249, 0.92);
  --kg-card-bg: rgba(255, 255, 255, 0.92);
  --kg-soft-bg: rgba(39, 34, 29, 0.04);
  --kg-code-bg: rgba(39, 34, 29, 0.055);
  --kg-border: rgba(39, 34, 29, 0.1);
  background: #efebe5;
}

.kg-page.is-dark {
  --kg-panel-bg: rgba(22, 24, 34, 0.9);
  --kg-card-bg: rgba(30, 33, 46, 0.86);
  --kg-soft-bg: rgba(255, 255, 255, 0.045);
  --kg-code-bg: rgba(0, 0, 0, 0.28);
  --kg-border: rgba(255, 255, 255, 0.11);
  background: #121318;
}

.kg-stage {
  position: relative;
  width: 100%;
  height: 100%;
}

.kg-center-loading {
  height: 100%;
  display: grid;
  place-items: center;
  font-size: 14px;
  color: var(--text-muted);
}

/* 顶部 Toast */
.kg-toast {
  position: absolute;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 50;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 8px 15px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 700;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.2);
}

.kg-toast--ok { background: #22c55e; color: #052e16; }
.kg-toast--warn { background: #f59e0b; color: #1c1002; }
.kg-toast--err { background: #e11d48; color: #fff; }

.kg-toast button {
  border: 0;
  background: rgba(0, 0, 0, 0.14);
  color: inherit;
  border-radius: 999px;
  padding: 2px 9px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

/* 面板折叠按钮 */
.panel-toggle-pill {
  position: absolute;
  top: 16px;
  left: 16px;
  z-index: 30;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid var(--kg-border);
  background: var(--kg-panel-bg);
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 700;
  backdrop-filter: blur(16px);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.14);
  cursor: pointer;
}

.pill-sub {
  font-weight: 500;
  color: var(--text-muted);
}

/* 左侧悬浮控制卡（与 ExamCraft 左卡保持同等紧凑优雅，底部预留给状态图例防重叠） */
.kg-control-card {
  position: absolute;
  top: 16px;
  left: 16px;
  bottom: 72px;
  width: 248px;
  z-index: 30;
  display: flex;
  flex-direction: column;
  border-radius: 18px;
  background: var(--kg-panel-bg);
  border: 1px solid var(--kg-border);
  backdrop-filter: blur(18px);
  box-shadow: 0 16px 42px rgba(0, 0, 0, 0.14);
  color: var(--text-primary);
  overflow: hidden;
}

.ctrl-head {
  padding: 14px 14px 12px;
  border-bottom: 1px solid var(--kg-border);
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.ctrl-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.ctrl-title {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.ctrl-title h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ctrl-head-ops {
  display: flex;
  gap: 4px;
}

.tiny-icon-btn {
  width: 24px;
  height: 24px;
  border-radius: 7px;
  border: 1px solid var(--kg-border);
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  display: grid;
  place-items: center;
}

.tiny-icon-btn:hover {
  border-color: #22c55e;
  color: var(--text-primary);
}

.course-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.course-pill {
  padding: 3px 8px;
  border-radius: 8px;
  border: 1px solid var(--kg-border);
  background: transparent;
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.course-pill.active {
  background: rgba(34, 197, 94, 0.16);
  border-color: rgba(34, 197, 94, 0.5);
  color: #22c55e;
}

.course-prog {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.course-prog__row {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--text-muted);
}

.course-prog__row strong {
  color: #22c55e;
}

.course-prog__track {
  height: 5px;
  border-radius: 999px;
  background: var(--kg-soft-bg);
  overflow: hidden;
}

.course-prog__fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #22c55e, #34d399);
  transition: width 0.3s ease;
}

.ctrl-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ctrl-sec {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ctrl-sec__label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-primary);
}

.all-ch-btn {
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid var(--kg-border);
  background: transparent;
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.all-ch-btn.active {
  background: var(--kg-soft-bg);
  color: var(--text-primary);
  border-color: rgba(245, 158, 11, 0.5);
}

.chapter-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.ch-num-btn {
  height: 32px;
  border-radius: 9px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
}

.ch-num-btn:hover {
  background: var(--kg-soft-bg);
  color: var(--text-primary);
}

.ch-num-btn.active {
  background: var(--kg-soft-bg);
  border-color: var(--kg-border);
  color: var(--text-primary);
  font-weight: 800;
}

.active-chap-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-top: 6px;
  border-top: 1px solid var(--kg-border);
}

.active-chap-meta strong {
  font-size: 13.5px;
}

.active-chap-meta span {
  font-size: 11.5px;
  color: var(--text-muted);
}

.mode-segment {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: 10px;
  background: var(--kg-soft-bg);
}

.mode-btn {
  padding: 6px 4px;
  border-radius: 8px;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.mode-btn.active {
  background: var(--kg-card-bg);
  color: var(--text-primary);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
}

.ctrl-search {
  width: 100%;
  box-sizing: border-box;
  padding: 7px 10px;
  border-radius: 10px;
  border: 1px solid var(--kg-border);
  background: var(--kg-soft-bg);
  color: var(--text-primary);
  font-size: 12.5px;
  outline: none;
}

.ctrl-search:focus {
  border-color: #22c55e;
}

.starter-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.starter-chip {
  padding: 4px 9px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: var(--kg-soft-bg);
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s;
}

.starter-chip:hover,
.starter-chip.active {
  border-color: rgba(245, 158, 11, 0.55);
  color: var(--text-primary);
  background: rgba(245, 158, 11, 0.12);
}

.ctrl-foot {
  padding: 10px 14px;
  border-top: 1px solid var(--kg-border);
}

.add-node-btn {
  width: 100%;
  padding: 7px 10px;
  border-radius: 10px;
  border: 1px dashed var(--kg-border);
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.add-node-btn:hover {
  border-color: #22c55e;
  color: #22c55e;
}

/* 左下角 5 状态图例筛选栏 */
.status-legend-bar {
  position: absolute;
  left: 16px;
  bottom: 16px;
  z-index: 32;
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 8px 14px;
  border-radius: 14px;
  background: var(--kg-panel-bg);
  border: 1px solid var(--kg-border);
  backdrop-filter: blur(16px);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.14);
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 0;
  padding: 2px 4px;
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
  transition: opacity 0.16s ease;
}

.legend-item:hover {
  color: var(--text-primary);
}

.legend-item.is-off {
  opacity: 0.36;
  text-decoration: line-through;
}

.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.legend-num {
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  color: var(--text-primary);
}

@media (max-width: 860px) {
  .kg-page {
    height: calc(100vh - 180px);
    height: calc(100dvh - 180px);
    min-height: 480px;
  }
  .kg-control-card {
    width: 224px;
  }
  .status-legend-bar {
    gap: 6px;
    padding: 6px 10px;
  }
}

@media (max-width: 767px) {
  .kg-page {
    height: calc(100vh - 176px);
    height: calc(100dvh - 176px);
    min-height: 440px;
    border-radius: 16px;
  }
  .panel-toggle-pill {
    top: 12px;
    left: 12px;
    padding: 7px 12px;
    font-size: 12.5px;
    max-width: calc(100% - 24px);
  }
  .kg-control-card {
    top: 12px;
    left: 12px;
    bottom: 84px;
    width: min(272px, calc(100% - 24px));
  }
  .status-legend-bar {
    left: 12px;
    right: 12px;
    bottom: 12px;
    justify-content: center;
    gap: 6px 8px;
  }
  .kg-toast {
    max-width: calc(100% - 24px);
    font-size: 12px;
  }
}
</style>
