<!-- src/components/graph/GraphNodeDrawer.vue -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  buildLearningPath,
  importanceLabel,
  statusMeta,
  type GraphEdgeVO,
  type GraphNodeVO,
  type QuizSubmitVO,
} from '../../api/graph'

const props = defineProps<{
  node: GraphNodeVO | null
  allNodes: GraphNodeVO[]
  allEdges: GraphEdgeVO[]
  busy: boolean
}>()

const emit = defineEmits<{
  close: []
  jumpToNode: [nodeId: number]
  setStatus: [nodeId: number, status: 'LEARNING' | 'QUIZ_PENDING' | 'MASTERED' | 'RESET']
  saveNote: [nodeId: number, note: string]
  submitQuiz: [nodeId: number, answers: Array<{ index: number; answer: string }>, done: (res: QuizSubmitVO) => void]
}>()

const router = useRouter()

const detailOpen = ref(true)
const pathOpen = ref(true)
const noteOpen = ref(false)
const quizOpen = ref(false)

const noteDraft = ref('')
const quizAnswers = ref<Record<number, string>>({})
const quizResult = ref<QuizSubmitVO | null>(null)
const quizSubmitting = ref(false)

const nodeById = computed(() => new Map(props.allNodes.map(n => [n.id, n])))

watch(
  () => props.node?.id,
  () => {
    detailOpen.value = true
    pathOpen.value = true
    quizOpen.value = props.node?.status === 'QUIZ_PENDING'
    quizAnswers.value = {}
    quizResult.value = null
    noteDraft.value = props.node?.personalNote ?? ''
    noteOpen.value = Boolean(props.node?.personalNote)
  },
  { immediate: true },
)

const prereqNodes = computed(() => {
  if (!props.node) return []
  return props.node.prereqIds
    .map(id => nodeById.value.get(id))
    .filter((n): n is GraphNodeVO => Boolean(n))
})

const prereqDoneCount = computed(
  () => prereqNodes.value.filter(n => n.status === 'MASTERED').length,
)

const learningPath = computed(() =>
  props.node ? buildLearningPath(props.node.id, props.allNodes) : [],
)

const relatedItems = computed<
  Array<{ node: GraphNodeVO; badge: string; dotColor: string; label: string }>
>(() => {
  if (!props.node) return []
  const nid = props.node.id
  const out: Array<{ node: GraphNodeVO; badge: string; dotColor: string; label: string }> = []
  const seen = new Set<string>()
  for (const e of props.allEdges) {
    if (e.toNodeId === nid) {
      const other = nodeById.value.get(e.fromNodeId)
      if (!other) continue
      const key = `in-${other.id}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push({
        node: other,
        badge: e.relationType === 'PREREQUISITE' ? '前置' : '关联',
        dotColor: e.relationType === 'PREREQUISITE' ? '#6366f1' : '#a855f7',
        label: e.label || '先修依赖',
      })
    } else if (e.fromNodeId === nid) {
      const other = nodeById.value.get(e.toNodeId)
      if (!other) continue
      const key = `out-${other.id}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push({
        node: other,
        badge: e.relationType === 'PREREQUISITE' ? '应用' : '延伸',
        dotColor: e.relationType === 'PREREQUISITE' ? '#f59e0b' : '#a855f7',
        label: e.label || '后续解锁',
      })
    }
  }
  return out
})

function extractOptionKey(opt: string, idx: number): string {
  const m = opt.trim().match(/^([A-Za-z])[\.\s、:：]/)
  if (m && m[1]) return m[1].toUpperCase()
  return String.fromCharCode(65 + idx)
}

function handleQuizSubmit() {
  if (!props.node || quizSubmitting.value) return
  quizSubmitting.value = true
  const payload = props.node.quizQuestions.map(q => ({
    index: q.index,
    answer: quizAnswers.value[q.index] ?? '',
  }))
  emit('submitQuiz', props.node.id, payload, res => {
    quizResult.value = res
    quizSubmitting.value = false
  })
}

function onPrimaryAction() {
  if (!props.node) return
  if (props.node.status === 'AVAILABLE') {
    emit('setStatus', props.node.id, 'LEARNING')
  } else if (props.node.status === 'LEARNING') {
    if (props.node.quizQuestions.length > 0) {
      emit('setStatus', props.node.id, 'QUIZ_PENDING')
      quizOpen.value = true
      quizResult.value = null
    } else {
      emit('setStatus', props.node.id, 'MASTERED')
    }
  } else if (props.node.status === 'QUIZ_PENDING') {
    if (props.node.quizQuestions.length > 0) {
      quizOpen.value = true
    } else {
      emit('setStatus', props.node.id, 'MASTERED')
    }
  } else if (props.node.status === 'MASTERED') {
    quizOpen.value = true
    quizResult.value = null
    quizAnswers.value = {}
  }
}
</script>

<template>
  <Transition name="drawer-slide">
    <aside v-if="node" class="kg-drawer" aria-label="知识点详情面板">
      <!-- 头部：标题 + 3 枚徽章（类型 / 重要度 / 状态） -->
      <header class="drawer-head">
        <div class="drawer-head__main">
          <h2 class="drawer-title">{{ node.title }}</h2>
          <div class="drawer-badges">
            <span class="d-badge d-badge--outline">{{ node.nodeType }}</span>
            <span class="d-badge d-badge--imp">{{ importanceLabel(node.importance) }}</span>
            <span
              class="d-badge"
              :style="{
                background: statusMeta(node.status).softBg,
                color: statusMeta(node.status).color,
              }"
            >
              {{ statusMeta(node.status).label }}
            </span>
          </div>
        </div>
        <button type="button" class="drawer-close" aria-label="关闭详情" @click="emit('close')">
          ×
        </button>
      </header>

      <div class="drawer-scroll">
        <!-- 情况 1：未解锁状态 -> 前置解锁门禁卡片（对齐 ExamCraft） -->
        <section v-if="node.status === 'LOCKED'" class="gate-card">
          <div class="gate-head">
            <span class="gate-lock">🔒 需要先掌握前置知识</span>
            <span class="gate-prog">{{ prereqDoneCount }}/{{ prereqNodes.length }} 已完成</span>
          </div>
          <p class="gate-sub">点击下方前置节点跳转学习并通过测验后，本节点将自动解锁：</p>
          <div class="gate-chips">
            <button
              v-for="pre in prereqNodes"
              :key="pre.id"
              type="button"
              class="gate-chip"
              :class="{ done: pre.status === 'MASTERED' }"
              @click="emit('jumpToNode', pre.id)"
            >
              <span class="gate-dot" :style="{ background: statusMeta(pre.status).color }" />
              <span>{{ pre.title }}</span>
              <span class="gate-chip__st">{{ pre.status === 'MASTERED' ? '✓' : '→' }}</span>
            </button>
          </div>
        </section>

        <!-- 情况 2：已解锁 -> 可折叠知识详解卡（概述 + 公式 + 易错点） -->
        <section v-else class="d-section">
          <button type="button" class="sec-toggle" @click="detailOpen = !detailOpen">
            <span>📘 知识详解</span>
            <span class="sec-chevron">{{ detailOpen ? '▾' : '▸' }}</span>
          </button>

          <div v-if="detailOpen" class="sec-body">
            <p class="summary-text">{{ node.summary }}</p>

            <div v-if="node.formulas.length > 0" class="formula-box">
              <div class="sub-label">核心公式与定理</div>
              <div v-for="(f, i) in node.formulas" :key="i" class="formula-line">
                <code>{{ f }}</code>
              </div>
            </div>

            <div v-if="node.pitfalls.length > 0" class="pitfall-box">
              <div class="sub-label">⚠️ 常见易错点</div>
              <ul>
                <li v-for="(p, i) in node.pitfalls" :key="i">{{ p }}</li>
              </ul>
            </div>
          </div>
        </section>

        <!-- 通关小测验区（待测验 / 已掌握重测 / 手动展开） -->
        <section v-if="node.status !== 'LOCKED' && node.quizQuestions.length > 0" class="d-section">
          <button type="button" class="sec-toggle" @click="quizOpen = !quizOpen">
            <span>
              🎯 通关小测验（{{ node.quizQuestions.length }} 题
              <template v-if="node.quizBestScore > 0"> · 最高 {{ node.quizBestScore }} 分</template>
              ）
            </span>
            <span class="sec-chevron">{{ quizOpen ? '▾' : '▸' }}</span>
          </button>

          <div v-if="quizOpen" class="sec-body quiz-body">
            <div v-if="quizResult" class="quiz-result-banner" :class="quizResult.passed ? 'is-pass' : 'is-fail'">
              <strong>
                {{ quizResult.passed ? `🎉 测验通关 (${quizResult.score} 分)` : `还差一点 (${quizResult.score} 分)` }}
              </strong>
              <span>
                答对 {{ quizResult.correctCount }}/{{ quizResult.totalQuestions }} 题
                {{ quizResult.passed ? '，已自动点亮为「已掌握」' : '，达 60 分即可解锁后续知识点' }}
              </span>
            </div>

            <div v-for="q in node.quizQuestions" :key="q.index" class="quiz-item">
              <p class="quiz-stem">{{ q.index + 1 }}. {{ q.stem }}</p>
              <div class="quiz-opts">
                <button
                  v-for="(opt, oIdx) in q.options"
                  :key="oIdx"
                  type="button"
                  class="quiz-opt"
                  :class="{
                    selected: quizAnswers[q.index] === extractOptionKey(opt, oIdx),
                    correct:
                      quizResult &&
                      quizResult.items[q.index]?.correctAnswer === extractOptionKey(opt, oIdx),
                    wrong:
                      quizResult &&
                      quizAnswers[q.index] === extractOptionKey(opt, oIdx) &&
                      !quizResult.items[q.index]?.correct,
                  }"
                  :disabled="Boolean(quizResult)"
                  @click="quizAnswers[q.index] = extractOptionKey(opt, oIdx)"
                >
                  {{ opt }}
                </button>
              </div>
              <p v-if="quizResult && quizResult.items[q.index]?.explanation" class="quiz-exp">
                解析：{{ quizResult.items[q.index]?.explanation }}
              </p>
            </div>

            <div class="quiz-foot">
              <button
                v-if="!quizResult"
                type="button"
                class="d-btn d-btn--primary"
                :disabled="quizSubmitting"
                @click="handleQuizSubmit"
              >
                {{ quizSubmitting ? '判分中...' : '提交测验判分' }}
              </button>
              <button
                v-else
                type="button"
                class="d-btn d-btn--ghost"
                @click="
                  quizResult = null;
                  quizAnswers = {}
                "
              >
                重新挑战
              </button>
            </div>
          </div>
        </section>

        <!-- 可折叠学习路径（竖向数字步骤条，对齐 ExamCraft） -->
        <section v-if="learningPath.length > 1" class="d-section">
          <button type="button" class="sec-toggle" @click="pathOpen = !pathOpen">
            <span>🧭 学习路径（{{ learningPath.length }} 个知识点）</span>
            <span class="sec-chevron">{{ pathOpen ? '▾' : '▸' }}</span>
          </button>

          <ol v-if="pathOpen" class="path-stepper">
            <li
              v-for="(step, idx) in learningPath"
              :key="step.id"
              class="path-step"
              :class="{ current: step.id === node.id }"
              @click="emit('jumpToNode', step.id)"
            >
              <span
                class="step-num"
                :style="{ background: statusMeta(step.status).color }"
              >
                {{ idx + 1 }}
              </span>
              <span class="step-name">{{ step.title }}</span>
              <span class="step-status" :style="{ color: statusMeta(step.status).color }">
                {{ statusMeta(step.status).label }}
              </span>
            </li>
          </ol>
        </section>

        <!-- 关联知识点（前置 / 应用 / 延伸） -->
        <section v-if="relatedItems.length > 0" class="d-section">
          <div class="sec-static-head">🔗 关联知识点（{{ relatedItems.length }}）</div>
          <div class="rel-list">
            <button
              v-for="item in relatedItems"
              :key="item.badge + item.node.id"
              type="button"
              class="rel-card"
              @click="emit('jumpToNode', item.node.id)"
            >
              <span class="rel-dot" :style="{ background: item.dotColor }" />
              <div class="rel-main">
                <strong>{{ item.node.title }}</strong>
                <span>{{ item.label }}</span>
              </div>
              <span class="rel-badge">{{ item.badge }}</span>
            </button>
          </div>
        </section>

        <!-- 个人笔记（已解锁可见） -->
        <section v-if="node.status !== 'LOCKED'" class="d-section">
          <button type="button" class="sec-toggle" @click="noteOpen = !noteOpen">
            <span>📝 我的学习笔记</span>
            <span class="sec-chevron">{{ noteOpen ? '▾' : '▸' }}</span>
          </button>
          <div v-if="noteOpen" class="sec-body">
            <textarea
              v-model="noteDraft"
              class="note-area"
              rows="3"
              maxlength="3000"
              placeholder="记下你自己的理解口诀、推导步骤或错题反思..."
            />
            <div class="note-foot">
              <button
                type="button"
                class="d-btn d-btn--soft"
                :disabled="busy"
                @click="emit('saveNote', node.id, noteDraft)"
              >
                保存笔记
              </button>
            </div>
          </div>
        </section>

        <!-- 快捷联动 EZ-Up 刷题与 AI -->
        <div class="eco-links">
          <button type="button" class="eco-btn" @click="router.push('/practice/drill')">
            🎯 去题库专项刷题
          </button>
          <button type="button" class="eco-btn" @click="router.push('/ai')">
            ✨ 问 AI 助教精讲
          </button>
        </div>
      </div>

      <!-- 底部固定主行动条 -->
      <footer class="drawer-foot">
        <template v-if="node.status === 'LOCKED'">
          <button type="button" class="cta-main" disabled>还未解锁</button>
          <button
            type="button"
            class="cta-sub-link"
            :disabled="busy"
            @click="emit('setStatus', node.id, 'LEARNING')"
          >
            已熟悉前置？跳过直接开始学习
          </button>
        </template>

        <template v-else>
          <button
            type="button"
            class="cta-main"
            :class="`cta-${node.status.toLowerCase()}`"
            :disabled="busy"
            @click="onPrimaryAction"
          >
            <template v-if="node.status === 'AVAILABLE'">开始学习</template>
            <template v-else-if="node.status === 'LEARNING'">
              {{ node.quizQuestions.length > 0 ? '学完了，开始通关测验' : '标记为已掌握 ✓' }}
            </template>
            <template v-else-if="node.status === 'QUIZ_PENDING'">
              {{ node.quizQuestions.length > 0 ? '去完成通关测验' : '标记为已掌握 ✓' }}
            </template>
            <template v-else>✓ 已掌握 · 再测一遍</template>
          </button>

          <div class="cta-sub-row">
            <button
              v-if="node.status !== 'MASTERED'"
              type="button"
              class="cta-sub-link"
              :disabled="busy"
              @click="emit('setStatus', node.id, 'MASTERED')"
            >
              直接标为已掌握
            </button>
            <button
              v-if="node.status !== 'AVAILABLE'"
              type="button"
              class="cta-sub-link"
              :disabled="busy"
              @click="emit('setStatus', node.id, 'RESET')"
            >
              重置学习状态
            </button>
          </div>
        </template>
      </footer>
    </aside>
  </Transition>
</template>

<style scoped>
.kg-drawer {
  position: absolute;
  top: 16px;
  right: 16px;
  bottom: 16px;
  width: min(390px, calc(100% - 32px));
  z-index: 35;
  display: flex;
  flex-direction: column;
  border-radius: 20px;
  background: var(--kg-panel-bg);
  border: 1px solid var(--kg-border);
  box-shadow: 0 22px 60px rgba(0, 0, 0, 0.24);
  backdrop-filter: blur(20px);
  color: var(--text-primary);
  overflow: hidden;
}

.drawer-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 18px 18px 14px;
  border-bottom: 1px solid var(--kg-border);
}

.drawer-title {
  margin: 0 0 8px;
  font-size: 18px;
  font-weight: 800;
  line-height: 1.3;
}

.drawer-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.d-badge {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
}

.d-badge--outline {
  border: 1px solid var(--kg-border);
  color: var(--text-secondary);
}

.d-badge--imp {
  background: rgba(99, 102, 241, 0.16);
  color: #6366f1;
}

.drawer-close {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  border: 1px solid var(--kg-border);
  background: transparent;
  color: var(--text-secondary);
  font-size: 19px;
  cursor: pointer;
  flex: none;
}

.drawer-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 14px 18px 18px;
  display: flex;
  flex-direction: column;
  gap: 13px;
}

.gate-card {
  padding: 14px;
  border-radius: 14px;
  border: 1px dashed var(--kg-border);
  background: var(--kg-soft-bg);
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.gate-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
  font-weight: 700;
}

.gate-prog {
  font-size: 12px;
  color: #f59e0b;
}

.gate-sub {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted);
}

.gate-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.gate-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 10px;
  border: 1px solid var(--kg-border);
  background: var(--kg-card-bg);
  color: var(--text-primary);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.gate-chip:hover {
  border-color: #f59e0b;
}

.gate-chip.done {
  border-color: rgba(34, 197, 94, 0.45);
}

.gate-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.d-section {
  border-radius: 14px;
  border: 1px solid var(--kg-border);
  background: var(--kg-soft-bg);
  overflow: hidden;
}

.sec-toggle,
.sec-static-head {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 11px 14px;
  border: 0;
  background: transparent;
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.sec-static-head {
  cursor: default;
}

.sec-body {
  padding: 0 14px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.summary-text {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--text-primary);
}

.sub-label {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--text-muted);
  margin-bottom: 5px;
}

.formula-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.formula-line {
  padding: 8px 11px;
  border-radius: 9px;
  background: var(--kg-code-bg);
  border: 1px solid var(--kg-border);
  overflow-x: auto;
  font-size: 12.5px;
  color: var(--text-primary);
}

.formula-line code {
  font-family: ui-monospace, 'Cambria Math', Menlo, monospace;
  white-space: nowrap;
}

.pitfall-box {
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(245, 158, 11, 0.1);
  border: 1px solid rgba(245, 158, 11, 0.28);
}

.pitfall-box ul {
  margin: 0;
  padding-left: 16px;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--text-secondary);
}

.quiz-result-banner {
  padding: 10px 12px;
  border-radius: 10px;
  font-size: 12.5px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.quiz-result-banner.is-pass {
  background: rgba(34, 197, 94, 0.16);
  color: #22c55e;
}

.quiz-result-banner.is-fail {
  background: rgba(244, 63, 94, 0.14);
  color: #fb7185;
}

.quiz-item {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.quiz-stem {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.5;
}

.quiz-opts {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.quiz-opt {
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--kg-border);
  background: var(--kg-card-bg);
  color: var(--text-primary);
  text-align: left;
  font-size: 12.5px;
  cursor: pointer;
}

.quiz-opt.selected {
  border-color: #f59e0b;
  background: rgba(245, 158, 11, 0.15);
}

.quiz-opt.correct {
  border-color: #22c55e;
  background: rgba(34, 197, 94, 0.18);
}

.quiz-opt.wrong {
  border-color: #f43f5e;
  background: rgba(244, 63, 94, 0.16);
}

.quiz-exp {
  margin: 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.quiz-foot {
  display: flex;
  justify-content: flex-end;
}

.path-stepper {
  list-style: none;
  margin: 0;
  padding: 0 14px 12px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.path-step {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 6px 8px;
  border-radius: 9px;
  cursor: pointer;
  font-size: 12.5px;
}

.path-step:hover {
  background: var(--kg-card-bg);
}

.path-step.current {
  background: rgba(245, 158, 11, 0.14);
  font-weight: 700;
}

.step-num {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  color: #fff;
  font-size: 11px;
  font-weight: 800;
  display: grid;
  place-items: center;
  flex: none;
}

.step-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.step-status {
  font-size: 11px;
  font-weight: 700;
}

.rel-list {
  padding: 0 14px 12px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.rel-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--kg-border);
  background: var(--kg-card-bg);
  color: var(--text-primary);
  text-align: left;
  cursor: pointer;
}

.rel-card:hover {
  border-color: rgba(245, 158, 11, 0.5);
}

.rel-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex: none;
}

.rel-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rel-main strong {
  font-size: 12.5px;
}

.rel-main span {
  font-size: 11px;
  color: var(--text-muted);
}

.rel-badge {
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 700;
  background: var(--kg-soft-bg);
  color: var(--text-secondary);
}

.note-area {
  width: 100%;
  box-sizing: border-box;
  padding: 9px 11px;
  border-radius: 10px;
  border: 1px solid var(--kg-border);
  background: var(--kg-card-bg);
  color: var(--text-primary);
  font-size: 13px;
  resize: vertical;
  outline: none;
}

.note-foot {
  display: flex;
  justify-content: flex-end;
}

.eco-links {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.eco-btn {
  padding: 8px 10px;
  border-radius: 11px;
  border: 1px solid var(--kg-border);
  background: var(--kg-card-bg);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.eco-btn:hover {
  color: var(--text-primary);
  border-color: rgba(52, 211, 153, 0.5);
}

.drawer-foot {
  padding: 13px 18px 15px;
  border-top: 1px solid var(--kg-border);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cta-main {
  width: 100%;
  padding: 10px 16px;
  border-radius: 12px;
  border: 0;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  background: linear-gradient(135deg, #f59e0b, #ea580c);
  color: #0b0a0e;
}

.cta-main:disabled {
  background: rgba(148, 163, 184, 0.25);
  color: var(--text-muted);
  cursor: not-allowed;
}

.cta-learning {
  background: linear-gradient(135deg, #a855f7, #7c3aed);
  color: #fff;
}

.cta-quiz_pending {
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  color: #fff;
}

.cta-mastered {
  background: linear-gradient(135deg, #22c55e, #059669);
  color: #041f12;
}

.cta-sub-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}

.cta-sub-link {
  border: 0;
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  cursor: pointer;
  text-align: center;
}

.cta-sub-link:hover {
  color: #f59e0b;
}

.d-btn {
  padding: 6px 13px;
  border-radius: 9px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  border: 1px solid transparent;
}

.d-btn--primary {
  background: #f59e0b;
  color: #0b0a0e;
}

.d-btn--soft {
  background: rgba(52, 211, 153, 0.16);
  color: #10b981;
}

.d-btn--ghost {
  background: transparent;
  border-color: var(--kg-border);
  color: var(--text-secondary);
}

.drawer-slide-enter-active,
.drawer-slide-leave-active {
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease;
}

.drawer-slide-enter-from,
.drawer-slide-leave-to {
  transform: translateX(28px);
  opacity: 0;
}
</style>
