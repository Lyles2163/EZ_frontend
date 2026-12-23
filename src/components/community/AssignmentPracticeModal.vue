<!-- src/components/community/AssignmentPracticeModal.vue -->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  fetchAssignmentDetail,
  formatDateTimeShort,
  formatDurationZh,
  parseAnswerDisplay,
  questionTypeLabel,
  submitClassAssignment,
  type AssignmentDetailVO,
  type AssignmentQuestionVO,
  type SubmitAssignmentVO,
} from '../../api/community'
import AuthAvatar from './AuthAvatar.vue'
import EzLoading from '../common/EzLoading.vue'

const props = defineProps<{
  assignmentId: number | null
}>()

const emit = defineEmits<{
  close: []
  submitted: []
}>()

const loading = ref(false)
const submitting = ref(false)
const error = ref<string | null>(null)
const detail = ref<AssignmentDetailVO | null>(null)
const result = ref<SubmitAssignmentVO | null>(null)

const activePane = ref<'practice' | 'roster'>('practice')
const retryMode = ref(false)

// 按 questionId 存放草稿答案
const singleMap = ref<Record<number, string>>({})
const multiMap = ref<Record<number, string[]>>({})
const judgeMap = ref<Record<number, boolean | null>>({})
const textMap = ref<Record<number, string>>({})

const elapsedSeconds = ref(0)
let timerHandle: ReturnType<typeof setInterval> | null = null

function stopTimer() {
  if (timerHandle) {
    clearInterval(timerHandle)
    timerHandle = null
  }
}

function startTimer() {
  stopTimer()
  elapsedSeconds.value = 0
  timerHandle = setInterval(() => {
    elapsedSeconds.value += 1
  }, 1000)
}

const formattedClock = computed(() => {
  const m = Math.floor(elapsedSeconds.value / 60)
  const s = elapsedSeconds.value % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
})

const isReviewMode = computed(() => {
  if (!detail.value) return false
  if (result.value) return true
  if (detail.value.summary.mySubmitted && !retryMode.value) return true
  return false
})

const canSubmit = computed(() => {
  if (!detail.value) return false
  if (detail.value.summary.status === 'CLOSED') return false
  return !isReviewMode.value
})

function seedDrafts(questions: AssignmentQuestionVO[], clearExisting: boolean) {
  const sMap: Record<number, string> = {}
  const mMap: Record<number, string[]> = {}
  const jMap: Record<number, boolean | null> = {}
  const tMap: Record<number, string> = {}

  for (const q of questions) {
    if (!clearExisting && q.myAnswerJson) {
      try {
        const parsed: unknown = JSON.parse(q.myAnswerJson)
        if (q.type === 1 && typeof parsed === 'string') sMap[q.id] = parsed
        else if (q.type === 2 && Array.isArray(parsed)) mMap[q.id] = parsed.map(String)
        else if (q.type === 3 && typeof parsed === 'boolean') jMap[q.id] = parsed
        else if (q.type === 4 && Array.isArray(parsed)) tMap[q.id] = parsed.map(String).join(', ')
        else if (typeof parsed === 'string') tMap[q.id] = parsed
      } catch {
        tMap[q.id] = q.myAnswerJson
      }
    } else {
      mMap[q.id] = []
      jMap[q.id] = null
      tMap[q.id] = ''
    }
  }
  singleMap.value = sMap
  multiMap.value = mMap
  judgeMap.value = jMap
  textMap.value = tMap
}

async function loadDetail(id: number) {
  loading.value = true
  error.value = null
  result.value = null
  retryMode.value = false
  activePane.value = 'practice'
  stopTimer()
  try {
    const data = await fetchAssignmentDetail(id)
    detail.value = data
    seedDrafts(data.questions, false)
    if (!data.summary.mySubmitted && data.summary.status === 'PUBLISHED') {
      startTimer()
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : '加载班级练习失败'
  } finally {
    loading.value = false
  }
}

watch(
  () => props.assignmentId,
  id => {
    if (id == null) {
      stopTimer()
      detail.value = null
      result.value = null
      return
    }
    void loadDetail(id)
  },
  { immediate: true },
)

onBeforeUnmount(stopTimer)

function toggleMulti(qid: number, key: string) {
  if (isReviewMode.value) return
  const cur = multiMap.value[qid] ?? []
  if (cur.includes(key)) {
    multiMap.value[qid] = cur.filter(k => k !== key)
  } else {
    multiMap.value[qid] = [...cur, key].sort()
  }
}

function beginRetry() {
  if (!detail.value) return
  result.value = null
  retryMode.value = true
  seedDrafts(detail.value.questions, true)
  startTimer()
}

function serializeAnswer(q: AssignmentQuestionVO): string | null {
  if (q.type === 1) {
    const v = singleMap.value[q.id]
    return v ? JSON.stringify(v) : null
  }
  if (q.type === 2) {
    const arr = multiMap.value[q.id] ?? []
    return arr.length > 0 ? JSON.stringify(arr) : null
  }
  if (q.type === 3) {
    const v = judgeMap.value[q.id]
    return v === true || v === false ? JSON.stringify(v) : null
  }
  if (q.type === 4) {
    const raw = (textMap.value[q.id] ?? '').trim()
    if (!raw) return null
    const parts = raw
      .split(/[,，;\n]/)
      .map(s => s.trim())
      .filter(Boolean)
    return parts.length > 0 ? JSON.stringify(parts) : null
  }
  const txt = (textMap.value[q.id] ?? '').trim()
  return txt ? JSON.stringify(txt) : null
}

async function handleSubmit() {
  if (!detail.value || submitting.value) return
  submitting.value = true
  error.value = null
  stopTimer()
  try {
    const answers = detail.value.questions.map(q => ({
      questionId: q.id,
      userAnswerJson: serializeAnswer(q),
    }))
    const res = await submitClassAssignment(detail.value.summary.id, {
      answers,
      durationSeconds: Math.max(5, elapsedSeconds.value),
    })
    result.value = res
    retryMode.value = false
    // 拉一次最新详情（带标准答案、解析与最新提交榜单）
    detail.value = await fetchAssignmentDetail(detail.value.summary.id)
    seedDrafts(detail.value.questions, false)
    emit('submitted')
  } catch (err) {
    error.value = err instanceof Error ? err.message : '提交练习失败'
  } finally {
    submitting.value = false
  }
}

function verdictOf(q: AssignmentQuestionVO): 'correct' | 'wrong' | 'self' | null {
  if (result.value) {
    const g = result.value.items.find(i => i.questionId === q.id)
    if (!g) return null
    if (g.needSelfJudge) return 'self'
    return g.isCorrect ? 'correct' : 'wrong'
  }
  if (q.needSelfJudge) return 'self'
  if (q.myCorrect === true) return 'correct'
  if (q.myCorrect === false) return 'wrong'
  return null
}
</script>

<template>
  <Teleport to="body">
    <div v-if="assignmentId != null" class="prac-mask" @click.self="emit('close')">
      <div class="prac-modal" role="dialog" aria-modal="true">
        <header class="prac-head">
          <div class="prac-head-left">
            <span class="prac-eyebrow">
              {{ detail?.summary.subjectName || 'CLASS PRACTICE' }}
              <template v-if="detail"> · 出题老师：{{ detail.summary.teacherName }}</template>
            </span>
            <h3 class="prac-title">{{ detail?.summary.title || '加载练习中...' }}</h3>
          </div>
          <div class="prac-head-right">
            <span v-if="canSubmit" class="prac-clock" title="本次练习计时">⏱ {{ formattedClock }}</span>
            <div v-if="detail?.canManage" class="prac-pane-switch">
              <button
                type="button"
                class="pane-btn"
                :class="{ active: activePane === 'practice' }"
                @click="activePane = 'practice'"
              >
                试题 ({{ detail.questions.length }})
              </button>
              <button
                type="button"
                class="pane-btn"
                :class="{ active: activePane === 'roster' }"
                @click="activePane = 'roster'"
              >
                提交榜单 ({{ detail.submissions.length }})
              </button>
            </div>
            <button type="button" class="prac-close" aria-label="关闭" @click="emit('close')">×</button>
          </div>
        </header>

        <div class="prac-body">
          <div v-if="loading" class="prac-center">
            <EzLoading size="md" label="正在加载班级练习题目…" />
          </div>
          <div v-else-if="error" class="prac-err">{{ error }}</div>

          <template v-else-if="detail">
            <!-- 老师查看学生提交榜单 -->
            <section v-if="activePane === 'roster' && detail.canManage" class="roster-wrap">
              <div v-if="detail.submissions.length === 0" class="prac-center">
                还没有同学提交本次练习，分享班级邀请码或提醒同学们开练吧！
              </div>
              <table v-else class="roster-table">
                <thead>
                  <tr>
                    <th>排名</th>
                    <th>学生</th>
                    <th>得分</th>
                    <th>正确题数</th>
                    <th>正确率</th>
                    <th>耗时</th>
                    <th>提交时间</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, idx) in detail.submissions" :key="row.userId">
                    <td class="roster-rank">#{{ idx + 1 }}</td>
                    <td>
                      <div class="roster-user">
                        <AuthAvatar :src="row.avatarUrl" :name="row.displayName" :size="28" />
                        <span>{{ row.displayName }}</span>
                      </div>
                    </td>
                    <td class="roster-score">{{ row.earnedScore }} / {{ row.maxScore }}</td>
                    <td>{{ row.correctCount }} / {{ row.totalQuestions }}</td>
                    <td>{{ Math.round(row.accuracyRate * 100) }}%</td>
                    <td>{{ formatDurationZh(row.durationSeconds) }}</td>
                    <td class="roster-time">{{ formatDateTimeShort(row.submittedAt) }}</td>
                  </tr>
                </tbody>
              </table>
            </section>

            <!-- 做题 / 成绩复盘区 -->
            <template v-else>
              <!-- 成绩概览横幅 -->
              <div
                v-if="isReviewMode && (result || detail.summary.mySubmitted)"
                class="score-banner"
              >
                <div class="score-banner__main">
                  <span class="score-tag">已完成自动判分</span>
                  <div class="score-big">
                    {{ result?.earnedScore ?? detail.summary.myEarnedScore ?? 0 }}
                    <span class="score-max">
                      / {{ result?.maxScore ?? detail.summary.myMaxScore ?? 0 }} 分
                    </span>
                  </div>
                  <p class="score-meta">
                    答对 {{ result?.correctCount ?? detail.summary.myCorrectCount ?? 0 }} /
                    {{ detail.questions.length }} 题 · 耗时
                    {{ formatDurationZh(result?.durationSeconds ?? detail.summary.myDurationSeconds ?? 0) }}
                  </p>
                </div>
                <button
                  v-if="detail.summary.status === 'PUBLISHED'"
                  type="button"
                  class="prac-btn prac-btn--soft"
                  @click="beginRetry"
                >
                  再刷一遍
                </button>
              </div>

              <p v-if="detail.summary.description" class="prac-desc">
                {{ detail.summary.description }}
              </p>

              <div class="q-list">
                <article
                  v-for="(q, idx) in detail.questions"
                  :key="q.id"
                  class="q-card"
                  :class="verdictOf(q) ? `is-${verdictOf(q)}` : ''"
                >
                  <div class="q-card__head">
                    <div class="q-tags">
                      <span class="q-no">Q{{ idx + 1 }}</span>
                      <span class="q-pill">{{ questionTypeLabel(q.type) }}</span>
                      <span class="q-pill q-pill--muted">{{ q.score }} 分</span>
                    </div>
                    <span v-if="verdictOf(q) === 'correct'" class="q-verdict q-verdict--ok">✓ 回答正确</span>
                    <span v-else-if="verdictOf(q) === 'wrong'" class="q-verdict q-verdict--bad">✕ 回答有误</span>
                    <span v-else-if="verdictOf(q) === 'self'" class="q-verdict q-verdict--self">简答题 · 对照参考答案</span>
                  </div>

                  <p class="q-title">{{ q.title }}</p>

                  <!-- 单选 / 多选 -->
                  <div v-if="q.type === 1 || q.type === 2" class="q-options">
                    <button
                      v-for="opt in q.options"
                      :key="opt.optionKey"
                      type="button"
                      class="q-opt"
                      :class="{
                        selected:
                          q.type === 1
                            ? singleMap[q.id] === opt.optionKey
                            : (multiMap[q.id] ?? []).includes(opt.optionKey),
                      }"
                      :disabled="isReviewMode"
                      @click="
                        q.type === 1
                          ? (singleMap[q.id] = opt.optionKey)
                          : toggleMulti(q.id, opt.optionKey)
                      "
                    >
                      <span class="q-opt__key">{{ opt.optionKey }}</span>
                      <span class="q-opt__txt">{{ opt.content }}</span>
                    </button>
                  </div>

                  <!-- 判断 -->
                  <div v-else-if="q.type === 3" class="q-judge">
                    <button
                      type="button"
                      class="q-opt q-opt--half"
                      :class="{ selected: judgeMap[q.id] === true }"
                      :disabled="isReviewMode"
                      @click="judgeMap[q.id] = true"
                    >
                      <span class="q-opt__key">✓</span>
                      <span>正确</span>
                    </button>
                    <button
                      type="button"
                      class="q-opt q-opt--half"
                      :class="{ selected: judgeMap[q.id] === false }"
                      :disabled="isReviewMode"
                      @click="judgeMap[q.id] = false"
                    >
                      <span class="q-opt__key">✕</span>
                      <span>错误</span>
                    </button>
                  </div>

                  <!-- 填空 / 简答 -->
                  <div v-else class="q-input-wrap">
                    <input
                      v-if="q.type === 4"
                      v-model="textMap[q.id]"
                      class="q-input"
                      :disabled="isReviewMode"
                      placeholder="请输入填空答案（多空用逗号分隔）"
                    />
                    <textarea
                      v-else
                      v-model="textMap[q.id]"
                      class="q-input"
                      rows="3"
                      :disabled="isReviewMode"
                      placeholder="请输入你的解答思路..."
                    />
                  </div>

                  <!-- 答案与解析（已交卷或老师预览可见） -->
                  <div v-if="q.answerJson != null" class="q-analysis">
                    <div class="q-ans-line">
                      <strong>标准答案：</strong>
                      <span>{{ parseAnswerDisplay(q.type, q.answerJson) }}</span>
                    </div>
                    <p v-if="q.analysis" class="q-analysis-txt">
                      <strong>解析：</strong>{{ q.analysis }}
                    </p>
                  </div>
                </article>
              </div>
            </template>
          </template>
        </div>

        <footer v-if="detail && activePane === 'practice'" class="prac-foot">
          <span class="prac-foot-info">
            <template v-if="detail.summary.status === 'CLOSED'">该练习已截止关闭</template>
            <template v-else-if="isReviewMode">答题记录与刷题时长已自动同步至班级榜单</template>
            <template v-else>完成后点击交卷，系统即时判分并累计刷题时长</template>
          </span>
          <div class="prac-foot-btns">
            <button type="button" class="prac-btn prac-btn--ghost" @click="emit('close')">关闭</button>
            <button
              v-if="canSubmit"
              type="button"
              class="prac-btn prac-btn--primary"
              :disabled="submitting"
              @click="handleSubmit"
            >
              <EzLoading v-if="submitting" size="xs" inline surface="primary" label="正在判分…" />
              <template v-else>提交答卷</template>
            </button>
          </div>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.prac-mask {
  position: fixed;
  inset: 0;
  z-index: 1250;
  background: rgba(6, 7, 14, 0.78);
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  padding: 20px;
}

.prac-modal {
  width: min(880px, 100%);
  max-height: 90vh;
  max-height: 90dvh;
  display: flex;
  flex-direction: column;
  border-radius: 22px;
  background: var(--bg-elevated, #12131f);
  border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.12));
  box-shadow: 0 28px 80px rgba(0, 0, 0, 0.52);
  color: var(--text-primary);
  overflow: hidden;
}

.prac-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 14px;
  padding: 18px 24px;
  border-bottom: 1px solid var(--divider, rgba(255, 255, 255, 0.08));
}

.prac-head-left {
  flex: 1 1 200px;
  min-width: 0;
}

.prac-eyebrow {
  display: block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #f59e0b;
  margin-bottom: 4px;
}

.prac-title {
  margin: 0;
  font-size: 19px;
  font-weight: 700;
}

.prac-head-right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
  flex: none;
}

.prac-clock {
  padding: 5px 11px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  background: rgba(245, 158, 11, 0.14);
  color: #f59e0b;
}

.prac-pane-switch {
  display: flex;
  padding: 3px;
  border-radius: 10px;
  background: var(--bg-soft, rgba(255, 255, 255, 0.05));
}

.pane-btn {
  padding: 5px 11px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.pane-btn.active {
  background: rgba(245, 158, 11, 0.2);
  color: #f59e0b;
}

.prac-close {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  border: 1px solid var(--divider, rgba(255, 255, 255, 0.1));
  background: transparent;
  color: var(--text-secondary);
  font-size: 20px;
  cursor: pointer;
}

.prac-body {
  flex: 1;
  overflow-y: auto;
  padding: 18px 24px 24px;
}

.prac-center {
  padding: 48px 16px;
  text-align: center;
  color: var(--text-muted);
}

.prac-err {
  padding: 14px 16px;
  border-radius: 12px;
  background: rgba(244, 63, 94, 0.14);
  color: #fb7185;
  font-size: 13.5px;
}

.score-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 16px;
  padding: 16px 20px;
  margin-bottom: 16px;
  border-radius: 16px;
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.16), rgba(16, 185, 129, 0.12));
  border: 1px solid rgba(245, 158, 11, 0.34);
}

.score-tag {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #10b981;
}

.score-big {
  font-size: 28px;
  font-weight: 800;
  line-height: 1.2;
}

.score-max {
  font-size: 15px;
  font-weight: 600;
  color: var(--text-secondary);
}

.score-meta {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-secondary);
}

.prac-desc {
  margin: 0 0 14px;
  font-size: 13.5px;
  color: var(--text-secondary);
}

.q-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.q-card {
  padding: 16px 18px;
  border-radius: 16px;
  border: 1px solid var(--divider, rgba(255, 255, 255, 0.09));
  background: var(--bg-soft, rgba(255, 255, 255, 0.03));
}

.q-card.is-correct {
  border-color: rgba(16, 185, 129, 0.45);
}

.q-card.is-wrong {
  border-color: rgba(244, 63, 94, 0.45);
}

.q-card__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  margin-bottom: 10px;
}

.q-tags {
  display: flex;
  align-items: center;
  gap: 7px;
}

.q-no {
  font-size: 12px;
  font-weight: 800;
  color: #f59e0b;
}

.q-pill {
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  background: rgba(129, 140, 248, 0.16);
  color: #818cf8;
}

.q-pill--muted {
  background: var(--bg-elevated, rgba(255, 255, 255, 0.06));
  color: var(--text-muted);
}

.q-verdict {
  font-size: 12px;
  font-weight: 700;
}

.q-verdict--ok { color: #10b981; }
.q-verdict--bad { color: #f43f5e; }
.q-verdict--self { color: #f59e0b; }

.q-title {
  margin: 0 0 12px;
  font-size: 15px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.q-options,
.q-judge {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.q-judge {
  flex-direction: row;
}

.q-opt {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 10px 13px;
  border-radius: 12px;
  border: 1px solid var(--divider, rgba(255, 255, 255, 0.1));
  background: transparent;
  color: var(--text-primary);
  text-align: left;
  font-size: 14px;
  line-height: 1.55;
  cursor: pointer;
  transition: all 0.16s;
}

.q-opt__txt {
  flex: 1;
  min-width: 0;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.q-opt--half {
  flex: 1;
}

.q-opt:hover:not(:disabled) {
  border-color: rgba(245, 158, 11, 0.5);
}

.q-opt.selected {
  border-color: #f59e0b;
  background: rgba(245, 158, 11, 0.15);
}

.q-opt:disabled {
  cursor: default;
}

.q-opt__key {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  flex: none;
  font-size: 12.5px;
  font-weight: 700;
  background: var(--bg-soft, rgba(255, 255, 255, 0.08));
}

.q-opt.selected .q-opt__key {
  background: #f59e0b;
  color: #0b0a0e;
}

.q-input {
  width: 100%;
  box-sizing: border-box;
  padding: 10px 13px;
  border-radius: 11px;
  border: 1px solid var(--divider, rgba(255, 255, 255, 0.12));
  background: var(--bg-elevated, rgba(255, 255, 255, 0.04));
  color: var(--text-primary);
  font-size: 14px;
  outline: none;
}

.q-analysis {
  margin-top: 12px;
  padding: 10px 13px;
  border-radius: 11px;
  background: rgba(16, 185, 129, 0.09);
  border: 1px solid rgba(16, 185, 129, 0.25);
  font-size: 13px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.q-analysis-txt {
  margin: 4px 0 0;
  color: var(--text-secondary);
}

.roster-wrap {
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.roster-table {
  width: 100%;
  min-width: 560px;
  border-collapse: collapse;
  font-size: 13.5px;
}

.roster-table th,
.roster-table td {
  padding: 11px 10px;
  text-align: left;
  border-bottom: 1px solid var(--divider, rgba(255, 255, 255, 0.08));
}

.roster-table th {
  font-size: 12px;
  color: var(--text-muted);
  font-weight: 600;
}

.roster-rank {
  font-weight: 800;
  color: #f59e0b;
}

.roster-user {
  display: flex;
  align-items: center;
  gap: 9px;
}

.roster-score {
  font-weight: 700;
  color: #10b981;
}

.roster-time {
  color: var(--text-muted);
  font-size: 12.5px;
}

.prac-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 12px;
  padding: 14px 24px;
  border-top: 1px solid var(--divider, rgba(255, 255, 255, 0.08));
}

.prac-foot-info {
  font-size: 13px;
  color: var(--text-muted);
}

.prac-foot-btns {
  display: flex;
  gap: 10px;
}

.prac-btn {
  padding: 8px 17px;
  border-radius: 11px;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
}

.prac-btn--ghost {
  background: transparent;
  border-color: var(--divider, rgba(255, 255, 255, 0.14));
  color: var(--text-secondary);
}

.prac-btn--soft {
  background: rgba(245, 158, 11, 0.16);
  border-color: rgba(245, 158, 11, 0.42);
  color: #f59e0b;
}

.prac-btn--primary {
  background: linear-gradient(135deg, #f59e0b, #ea580c);
  color: #0b0a0e;
}

.prac-btn--primary:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

@media (max-width: 640px) {
  .prac-mask {
    padding: 10px;
  }
  .prac-modal {
    border-radius: 16px;
    max-height: 94vh;
    max-height: 94dvh;
  }
  .prac-head,
  .prac-body,
  .prac-foot {
    padding-left: 14px;
    padding-right: 14px;
  }
  .q-card {
    padding: 14px;
  }
  .prac-foot-btns {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
