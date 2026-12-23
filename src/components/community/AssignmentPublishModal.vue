<!-- src/components/community/AssignmentPublishModal.vue -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  COMMUNITY_BANK_SEARCH_LIMIT,
  MAX_ASSIGNMENT_QUESTIONS,
  questionTypeLabel,
  searchCommunityQuestionBank,
  toggleSelectAllBankQuestions,
  type CreateAssignmentReq,
  type CustomQuestionInput,
  type QuestionBankPickVO,
  type QuestionOptionVO,
} from '../../api/community'
import type { SubjectItem } from '../../api/practice/types'
import EzLoading from '../common/EzLoading.vue'

const props = defineProps<{
  open: boolean
  className: string
  subjects: SubjectItem[]
  submitting: boolean
}>()

const emit = defineEmits<{
  close: []
  publish: [payload: CreateAssignmentReq]
}>()

const title = ref('')
const description = ref('')
const subjectId = ref<number | null>(null)
const deadlineLocal = ref('')

// 题库检索状态
const activeSource = ref<'bank' | 'custom'>('bank')
const bankSubjectId = ref<number | null>(null)
const bankKeyword = ref('')
const bankLoading = ref(false)
const bankResults = ref<QuestionBankPickVO[]>([])
const pickedBankQuestions = ref<QuestionBankPickVO[]>([])

// 自编题表单
const customQuestions = ref<CustomQuestionInput[]>([])
const draftType = ref<number>(1)
const draftTitle = ref('')
const draftOptions = ref<QuestionOptionVO[]>([
  { optionKey: 'A', content: '' },
  { optionKey: 'B', content: '' },
  { optionKey: 'C', content: '' },
  { optionKey: 'D', content: '' },
])
const draftSingleAns = ref('A')
const draftMultiAns = ref<string[]>(['A'])
const draftJudgeAns = ref<boolean>(true)
const draftTextAns = ref('')
const draftAnalysis = ref('')
const draftDifficulty = ref(2)
const draftScore = ref(10)

const localError = ref<string | null>(null)
const bankHint = ref<string | null>(null)

const pickedBankIds = computed(() => new Set(pickedBankQuestions.value.map(q => q.id)))
const totalQuestionCount = computed(
  () => pickedBankQuestions.value.length + customQuestions.value.length,
)
const pickedInCurrentResults = computed(() =>
  bankResults.value.reduce((acc, q) => acc + (pickedBankIds.value.has(q.id) ? 1 : 0), 0),
)
const allCurrentPicked = computed(
  () => bankResults.value.length > 0 && pickedInCurrentResults.value === bankResults.value.length,
)
const remainingSlots = computed(() =>
  Math.max(0, MAX_ASSIGNMENT_QUESTIONS - totalQuestionCount.value),
)
const selectAllWillUnselect = computed(
  () =>
    allCurrentPicked.value
    || (remainingSlots.value === 0 && pickedInCurrentResults.value > 0),
)
const selectAllLabel = computed(() => {
  if (allCurrentPicked.value) return `取消全选 (${bankResults.value.length})`
  if (remainingSlots.value === 0 && pickedInCurrentResults.value > 0) {
    return `取消本批已选 (${pickedInCurrentResults.value})`
  }
  const unpicked = bankResults.value.length - pickedInCurrentResults.value
  if (unpicked > remainingSlots.value && remainingSlots.value > 0) {
    return `全选所有题目（补满 ${MAX_ASSIGNMENT_QUESTIONS} 题）`
  }
  return `全选所有题目 (${bankResults.value.length})`
})

function resetDraftQuestion() {
  draftType.value = 1
  draftTitle.value = ''
  draftOptions.value = [
    { optionKey: 'A', content: '' },
    { optionKey: 'B', content: '' },
    { optionKey: 'C', content: '' },
    { optionKey: 'D', content: '' },
  ]
  draftSingleAns.value = 'A'
  draftMultiAns.value = ['A']
  draftJudgeAns.value = true
  draftTextAns.value = ''
  draftAnalysis.value = ''
  draftDifficulty.value = 2
  draftScore.value = 10
}

async function runBankSearch() {
  bankLoading.value = true
  bankHint.value = null
  try {
    bankResults.value = await searchCommunityQuestionBank({
      subjectId: bankSubjectId.value,
      keyword: bankKeyword.value,
      limit: COMMUNITY_BANK_SEARCH_LIMIT,
    })
  } catch {
    bankResults.value = []
  } finally {
    bankLoading.value = false
  }
}

watch(
  () => props.open,
  open => {
    if (!open) return
    localError.value = null
    bankHint.value = null
    title.value = ''
    description.value = ''
    subjectId.value = null
    deadlineLocal.value = ''
    activeSource.value = 'bank'
    bankSubjectId.value = null
    bankKeyword.value = ''
    pickedBankQuestions.value = []
    customQuestions.value = []
    resetDraftQuestion()
    void runBankSearch()
  },
)

function toggleBankPick(q: QuestionBankPickVO) {
  localError.value = null
  bankHint.value = null
  if (pickedBankIds.value.has(q.id)) {
    pickedBankQuestions.value = pickedBankQuestions.value.filter(x => x.id !== q.id)
  } else {
    if (totalQuestionCount.value >= MAX_ASSIGNMENT_QUESTIONS) {
      localError.value = `单次班级练习最多包含 ${MAX_ASSIGNMENT_QUESTIONS} 道题`
      return
    }
    pickedBankQuestions.value = [...pickedBankQuestions.value, q]
  }
}

function handleToggleSelectAllBank() {
  localError.value = null
  bankHint.value = null
  if (bankResults.value.length === 0) return

  const res = toggleSelectAllBankQuestions({
    visible: bankResults.value,
    picked: pickedBankQuestions.value,
    customCount: customQuestions.value.length,
    maxTotal: MAX_ASSIGNMENT_QUESTIONS,
  })
  pickedBankQuestions.value = res.nextPicked

  if (res.action === 'selected_capped') {
    bankHint.value = `单次练习最多包含 ${MAX_ASSIGNMENT_QUESTIONS} 道题，已按上限补选 ${res.addedCount} 道`
  } else if (res.action === 'at_limit') {
    localError.value = `已达到单次练习 ${MAX_ASSIGNMENT_QUESTIONS} 道题上限，请先移除部分已选题目`
  }
}

function clearPickedBankQuestions() {
  localError.value = null
  bankHint.value = null
  pickedBankQuestions.value = []
}

function clearAllSelectedQuestions() {
  localError.value = null
  bankHint.value = null
  pickedBankQuestions.value = []
  customQuestions.value = []
}

function toggleDraftMultiOption(key: string) {
  if (draftMultiAns.value.includes(key)) {
    draftMultiAns.value = draftMultiAns.value.filter(k => k !== key)
  } else {
    draftMultiAns.value = [...draftMultiAns.value, key].sort()
  }
}

function addCustomQuestion() {
  localError.value = null
  if (totalQuestionCount.value >= MAX_ASSIGNMENT_QUESTIONS) {
    localError.value = `单次班级练习最多包含 ${MAX_ASSIGNMENT_QUESTIONS} 道题`
    return
  }
  const qTitle = draftTitle.value.trim()
  if (!qTitle) {
    localError.value = '请先填写自定义题目的题干内容'
    return
  }

  let options: QuestionOptionVO[] | undefined
  let answerJson = ''

  if (draftType.value === 1 || draftType.value === 2) {
    const cleanOpts = draftOptions.value
      .map(o => ({ optionKey: o.optionKey.trim().toUpperCase(), content: o.content.trim() }))
      .filter(o => o.content.length > 0)
    if (cleanOpts.length < 2) {
      localError.value = '选择题请至少填写 2 个有效选项'
      return
    }
    const validKeys = new Set(cleanOpts.map(o => o.optionKey))
    if (draftType.value === 1) {
      if (!validKeys.has(draftSingleAns.value)) {
        localError.value = '请选择一个已填写内容的选项作为正确答案'
        return
      }
      answerJson = JSON.stringify(draftSingleAns.value)
    } else {
      const selected = draftMultiAns.value.filter(k => validKeys.has(k))
      if (selected.length === 0) {
        localError.value = '多选题请至少勾选 1 个正确答案'
        return
      }
      answerJson = JSON.stringify(selected)
    }
    options = cleanOpts
  } else if (draftType.value === 3) {
    answerJson = JSON.stringify(draftJudgeAns.value)
  } else if (draftType.value === 4) {
    const parts = draftTextAns.value
      .split(/[,，;\n]/)
      .map(s => s.trim())
      .filter(Boolean)
    if (parts.length === 0) {
      localError.value = '填空题请填写至少一个标准答案关键词'
      return
    }
    answerJson = JSON.stringify(parts)
  } else {
    const txt = draftTextAns.value.trim()
    if (!txt) {
      localError.value = '简答题请填写参考答案要点'
      return
    }
    answerJson = JSON.stringify(txt)
  }

  customQuestions.value = [
    ...customQuestions.value,
    {
      type: draftType.value,
      title: qTitle,
      options,
      answerJson,
      analysis: draftAnalysis.value.trim() || undefined,
      difficulty: draftDifficulty.value,
      score: Math.max(1, Math.min(100, draftScore.value || 10)),
    },
  ]
  resetDraftQuestion()
}

function removeCustomQuestion(index: number) {
  customQuestions.value = customQuestions.value.filter((_, i) => i !== index)
}

function handlePublish() {
  localError.value = null
  if (!title.value.trim()) {
    localError.value = '请填写本次班级练习的标题'
    return
  }
  if (totalQuestionCount.value === 0) {
    localError.value = '请至少从题库勾选 1 道题或添加 1 道自编题'
    return
  }
  if (totalQuestionCount.value > MAX_ASSIGNMENT_QUESTIONS) {
    localError.value = `单次班级练习最多包含 ${MAX_ASSIGNMENT_QUESTIONS} 道题`
    return
  }
  let deadlineAt: number | null = null
  if (deadlineLocal.value) {
    const parsed = new Date(deadlineLocal.value).getTime()
    if (!Number.isNaN(parsed)) deadlineAt = parsed
  }

  emit('publish', {
    title: title.value.trim(),
    description: description.value.trim() || undefined,
    subjectId: subjectId.value,
    deadlineAt,
    questionIds: pickedBankQuestions.value.map(q => q.id),
    customQuestions: customQuestions.value,
  })
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="pub-mask" @click.self="emit('close')">
      <div class="pub-modal" role="dialog" aria-modal="true">
        <header class="pub-head">
          <div>
            <span class="pub-eyebrow">ASSIGNMENT STUDIO · {{ className }}</span>
            <h3 class="pub-title">发布班级练习</h3>
          </div>
          <button type="button" class="pub-close" aria-label="关闭" @click="emit('close')">×</button>
        </header>

        <div class="pub-scroll">
          <!-- 基础信息 -->
          <section class="pub-grid-2">
            <label class="pub-field">
              <span class="pub-label">练习标题 *</span>
              <input
                v-model="title"
                class="pub-input"
                maxlength="100"
                placeholder="例如：第 4 周 · 并发集合随堂测验"
              />
            </label>
            <label class="pub-field">
              <span class="pub-label">关联科目（可选）</span>
              <select v-model="subjectId" class="pub-input">
                <option :value="null">通用 / 综合科目</option>
                <option v-for="s in subjects" :key="s.id" :value="s.id">{{ s.name }}</option>
              </select>
            </label>
            <label class="pub-field">
              <span class="pub-label">练习说明</span>
              <input
                v-model="description"
                class="pub-input"
                maxlength="240"
                placeholder="给同学的作答提示或考核重点..."
              />
            </label>
            <label class="pub-field">
              <span class="pub-label">截止时间（可选）</span>
              <input v-model="deadlineLocal" class="pub-input" type="datetime-local" />
            </label>
          </section>

          <!-- 选题模式切换 -->
          <section class="pub-builder">
            <div class="pub-tabs">
              <button
                type="button"
                class="pub-tab"
                :class="{ active: activeSource === 'bank' }"
                @click="activeSource = 'bank'"
              >
                从题库选题（已选 {{ pickedBankQuestions.length }}）
              </button>
              <button
                type="button"
                class="pub-tab"
                :class="{ active: activeSource === 'custom' }"
                @click="activeSource = 'custom'"
              >
                老师现场出题（已添 {{ customQuestions.length }}）
              </button>
            </div>

            <!-- 模式 A：题库选题 -->
            <div v-if="activeSource === 'bank'" class="pub-bank">
              <div class="pub-bank-bar">
                <select v-model="bankSubjectId" class="pub-input pub-input--sm" @change="runBankSearch">
                  <option :value="null">全部可见科目</option>
                  <option v-for="s in subjects" :key="s.id" :value="s.id">{{ s.name }}</option>
                </select>
                <input
                  v-model="bankKeyword"
                  class="pub-input pub-input--sm pub-grow"
                  placeholder="输入题目关键词检索..."
                  @keyup.enter="runBankSearch"
                />
                <button type="button" class="pub-btn pub-btn--soft" @click="runBankSearch">
                  {{ bankLoading ? '检索中...' : '搜索题库' }}
                </button>
              </div>

              <div v-if="!bankLoading && bankResults.length > 0" class="pub-bank-ops">
                <div class="pub-bank-ops__info">
                  <span>
                    检索到 <strong>{{ bankResults.length }}</strong> 题 · 本批已选
                    <strong>{{ pickedInCurrentResults }}</strong> 题
                  </span>
                  <span class="pub-bank-ops__cap">（单次上限 {{ MAX_ASSIGNMENT_QUESTIONS }} 题）</span>
                </div>
                <div class="pub-bank-ops__btns">
                  <button
                    type="button"
                    class="pub-mini-btn"
                    :class="selectAllWillUnselect ? 'pub-mini-btn--active' : 'pub-mini-btn--accent'"
                    @click="handleToggleSelectAllBank"
                  >
                    {{ selectAllLabel }}
                  </button>
                  <button
                    v-if="pickedBankQuestions.length > 0"
                    type="button"
                    class="pub-mini-btn pub-mini-btn--ghost"
                    @click="clearPickedBankQuestions"
                  >
                    清空已选 ({{ pickedBankQuestions.length }})
                  </button>
                </div>
              </div>
              <p v-if="bankHint" class="pub-bank-hint">{{ bankHint }}</p>

              <div v-if="bankLoading" class="pub-empty-hint">
                <EzLoading size="sm" inline label="正在检索题库…" />
              </div>
              <div v-else-if="bankResults.length === 0" class="pub-empty-hint">
                暂无匹配题目，可切换条件或点击「老师现场出题」自定义新题。
              </div>
              <div v-else class="pub-bank-list">
                <button
                  v-for="q in bankResults"
                  :key="q.id"
                  type="button"
                  class="bank-row"
                  :class="{ picked: pickedBankIds.has(q.id) }"
                  @click="toggleBankPick(q)"
                >
                  <span class="bank-check">{{ pickedBankIds.has(q.id) ? '✓' : '+' }}</span>
                  <div class="bank-main">
                    <div class="bank-meta">
                      <span class="mini-pill">{{ questionTypeLabel(q.type) }}</span>
                      <span class="mini-pill mini-pill--muted">{{ q.subjectName }}</span>
                      <span class="mini-pill mini-pill--muted">难度 {{ q.difficulty }}</span>
                    </div>
                    <p class="bank-title">{{ q.title }}</p>
                  </div>
                </button>
              </div>
            </div>

            <!-- 模式 B：自编题 -->
            <div v-else class="pub-custom">
              <div class="pub-grid-3">
                <label class="pub-field">
                  <span class="pub-label">题型</span>
                  <select v-model.number="draftType" class="pub-input pub-input--sm">
                    <option :value="1">单选题</option>
                    <option :value="2">多选题</option>
                    <option :value="3">判断题</option>
                    <option :value="4">填空题</option>
                    <option :value="5">简答题</option>
                  </select>
                </label>
                <label class="pub-field">
                  <span class="pub-label">分值</span>
                  <input v-model.number="draftScore" class="pub-input pub-input--sm" type="number" min="1" max="100" />
                </label>
                <label class="pub-field">
                  <span class="pub-label">难度</span>
                  <select v-model.number="draftDifficulty" class="pub-input pub-input--sm">
                    <option :value="1">1 · 简单</option>
                    <option :value="2">2 · 中等</option>
                    <option :value="3">3 · 困难</option>
                  </select>
                </label>
              </div>

              <label class="pub-field">
                <span class="pub-label">题干 *</span>
                <textarea
                  v-model="draftTitle"
                  class="pub-input"
                  rows="2"
                  placeholder="请输入完整题目内容..."
                />
              </label>

              <!-- 选择题选项 -->
              <div v-if="draftType === 1 || draftType === 2" class="opt-grid">
                <div v-for="opt in draftOptions" :key="opt.optionKey" class="opt-row">
                  <button
                    v-if="draftType === 1"
                    type="button"
                    class="opt-key"
                    :class="{ correct: draftSingleAns === opt.optionKey }"
                    title="设为标准答案"
                    @click="draftSingleAns = opt.optionKey"
                  >
                    {{ opt.optionKey }}
                  </button>
                  <button
                    v-else
                    type="button"
                    class="opt-key"
                    :class="{ correct: draftMultiAns.includes(opt.optionKey) }"
                    title="勾选标准答案"
                    @click="toggleDraftMultiOption(opt.optionKey)"
                  >
                    {{ opt.optionKey }}
                  </button>
                  <input
                    v-model="opt.content"
                    class="pub-input pub-input--sm"
                    :placeholder="`选项 ${opt.optionKey} 内容（点击左侧字母标为正确答案）`"
                  />
                </div>
              </div>

              <!-- 判断题答案 -->
              <div v-else-if="draftType === 3" class="judge-row">
                <span class="pub-label">标准答案：</span>
                <button
                  type="button"
                  class="judge-pill"
                  :class="{ active: draftJudgeAns === true }"
                  @click="draftJudgeAns = true"
                >
                  ✓ 正确
                </button>
                <button
                  type="button"
                  class="judge-pill"
                  :class="{ active: draftJudgeAns === false }"
                  @click="draftJudgeAns = false"
                >
                  ✕ 错误
                </button>
              </div>

              <!-- 填空 / 简答答案 -->
              <label v-else class="pub-field">
                <span class="pub-label">
                  {{ draftType === 4 ? '标准答案（多个空或同义答案用逗号分隔）*' : '参考答案要点 *' }}
                </span>
                <input
                  v-model="draftTextAns"
                  class="pub-input pub-input--sm"
                  :placeholder="draftType === 4 ? '例如：CAS, 自旋锁' : '输入参考解答思路...'"
                />
              </label>

              <label class="pub-field">
                <span class="pub-label">解析（可选，同学交卷后展示）</span>
                <input
                  v-model="draftAnalysis"
                  class="pub-input pub-input--sm"
                  placeholder="补充考点说明与易错点..."
                />
              </label>

              <div class="pub-custom-actions">
                <button type="button" class="pub-btn pub-btn--soft" @click="addCustomQuestion">
                  + 添加到本次练习
                </button>
              </div>
            </div>
          </section>

          <!-- 已选题目清单 -->
          <section v-if="totalQuestionCount > 0" class="pub-selected">
            <div class="pub-selected__head">
              <span>已纳入练习（共 {{ totalQuestionCount }} / {{ MAX_ASSIGNMENT_QUESTIONS }} 题）</span>
              <button type="button" class="selected-clear" @click="clearAllSelectedQuestions">
                清空全部
              </button>
            </div>
            <div class="selected-chips">
              <div v-for="q in pickedBankQuestions" :key="'b-' + q.id" class="selected-item">
                <span class="mini-pill">题库</span>
                <span class="mini-pill mini-pill--muted">{{ questionTypeLabel(q.type) }}</span>
                <span class="selected-text">{{ q.title }}</span>
                <button type="button" class="selected-del" @click="toggleBankPick(q)">移除</button>
              </div>
              <div v-for="(q, idx) in customQuestions" :key="'c-' + idx" class="selected-item">
                <span class="mini-pill mini-pill--amber">自编</span>
                <span class="mini-pill mini-pill--muted">{{ questionTypeLabel(q.type) }}</span>
                <span class="selected-text">{{ q.title }}</span>
                <button type="button" class="selected-del" @click="removeCustomQuestion(idx)">移除</button>
              </div>
            </div>
          </section>
        </div>

        <footer class="pub-foot">
          <span v-if="localError" class="pub-err">{{ localError }}</span>
          <span v-else class="pub-count">共 {{ totalQuestionCount }} 道习题将下发给全班同学</span>
          <div class="pub-foot-btns">
            <button type="button" class="pub-btn pub-btn--ghost" @click="emit('close')">取消</button>
            <button
              type="button"
              class="pub-btn pub-btn--primary"
              :disabled="submitting"
              @click="handlePublish"
            >
              <EzLoading v-if="submitting" size="xs" inline surface="primary" label="发布中…" />
              <template v-else>立即发布练习</template>
            </button>
          </div>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.pub-mask {
  position: fixed;
  inset: 0;
  z-index: 1250;
  background: rgba(6, 7, 14, 0.76);
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  padding: 20px;
}

.pub-modal {
  width: min(860px, 100%);
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  border-radius: 22px;
  background: var(--bg-elevated, #12131f);
  border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.12));
  box-shadow: 0 28px 80px rgba(0, 0, 0, 0.5);
  color: var(--text-primary);
  overflow: hidden;
}

.pub-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 18px 24px 14px;
  border-bottom: 1px solid var(--divider, rgba(255, 255, 255, 0.08));
}

.pub-eyebrow {
  display: block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #f59e0b;
  margin-bottom: 4px;
}

.pub-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.pub-close {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  border: 1px solid var(--divider, rgba(255, 255, 255, 0.1));
  background: transparent;
  color: var(--text-secondary);
  font-size: 20px;
  cursor: pointer;
}

.pub-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 18px 24px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.pub-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.pub-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.pub-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pub-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.pub-input {
  width: 100%;
  box-sizing: border-box;
  padding: 9px 12px;
  border-radius: 11px;
  border: 1px solid var(--divider, rgba(255, 255, 255, 0.12));
  background: var(--bg-soft, rgba(255, 255, 255, 0.04));
  color: var(--text-primary);
  font-size: 13.5px;
  outline: none;
}

.pub-input:focus {
  border-color: #f59e0b;
}

.pub-input--sm {
  padding: 7px 11px;
  font-size: 13px;
}

.pub-grow {
  flex: 1;
}

.pub-builder {
  border: 1px solid var(--divider, rgba(255, 255, 255, 0.1));
  border-radius: 16px;
  padding: 14px;
  background: var(--bg-soft, rgba(255, 255, 255, 0.02));
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.pub-tabs {
  display: flex;
  gap: 8px;
}

.pub-tab {
  padding: 7px 14px;
  border-radius: 10px;
  border: 1px solid var(--divider, rgba(255, 255, 255, 0.1));
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.pub-tab.active {
  background: rgba(245, 158, 11, 0.16);
  border-color: rgba(245, 158, 11, 0.5);
  color: #f59e0b;
}

.pub-bank-bar {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.pub-bank-bar select {
  width: 170px;
}

.pub-bank-ops {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 8px 12px;
  margin-top: 8px;
  border-radius: 10px;
  border: 1px solid var(--divider, rgba(255, 255, 255, 0.08));
  background: var(--bg-soft, rgba(255, 255, 255, 0.03));
}

.pub-bank-ops__info {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 12.5px;
  color: var(--text-secondary);
}

.pub-bank-ops__info strong {
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.pub-bank-ops__cap {
  font-size: 11.5px;
  color: var(--text-muted);
}

.pub-bank-ops__btns {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.pub-mini-btn {
  padding: 5px 11px;
  border-radius: 8px;
  font: inherit;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
  border: 1px solid var(--divider, rgba(255, 255, 255, 0.14));
  background: transparent;
  color: var(--text-secondary);
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}

.pub-mini-btn--accent {
  border-color: rgba(245, 158, 11, 0.5);
  background: rgba(245, 158, 11, 0.16);
  color: #f59e0b;
}

.pub-mini-btn--accent:hover {
  background: rgba(245, 158, 11, 0.26);
}

.pub-mini-btn--active {
  border-color: rgba(16, 185, 129, 0.48);
  background: rgba(16, 185, 129, 0.16);
  color: #10b981;
}

.pub-mini-btn--active:hover {
  background: rgba(16, 185, 129, 0.24);
}

.pub-mini-btn--ghost:hover {
  border-color: rgba(244, 63, 94, 0.45);
  color: #f43f5e;
}

.pub-bank-hint {
  margin: 6px 0 0;
  font-size: 12px;
  color: #f59e0b;
}

.pub-empty-hint {
  padding: 24px 12px;
  text-align: center;
  font-size: 13px;
  color: var(--text-muted);
}

.pub-bank-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
  max-height: 240px;
  overflow-y: auto;
  padding-right: 4px;
}

.bank-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--divider, rgba(255, 255, 255, 0.09));
  background: var(--bg-elevated, rgba(255, 255, 255, 0.02));
  text-align: left;
  color: var(--text-primary);
  cursor: pointer;
  transition: border-color 0.18s, background 0.18s;
}

.bank-row.picked {
  border-color: rgba(245, 158, 11, 0.65);
  background: rgba(245, 158, 11, 0.1);
}

.bank-check {
  width: 24px;
  height: 24px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  flex: none;
  font-weight: 700;
  font-size: 13px;
  background: var(--bg-soft, rgba(255, 255, 255, 0.07));
  color: var(--text-secondary);
}

.bank-row.picked .bank-check {
  background: #f59e0b;
  color: #0b0a0e;
}

.bank-main {
  flex: 1;
  min-width: 0;
}

.bank-meta {
  display: flex;
  gap: 6px;
  margin-bottom: 4px;
}

.bank-title {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.45;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.pub-custom {
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.opt-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.opt-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.opt-key {
  width: 32px;
  height: 32px;
  flex: none;
  border-radius: 9px;
  border: 1px solid var(--divider, rgba(255, 255, 255, 0.14));
  background: transparent;
  color: var(--text-secondary);
  font-weight: 700;
  cursor: pointer;
}

.opt-key.correct {
  background: #10b981;
  border-color: #10b981;
  color: #06130e;
}

.judge-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.judge-pill {
  padding: 6px 14px;
  border-radius: 999px;
  border: 1px solid var(--divider, rgba(255, 255, 255, 0.14));
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.judge-pill.active {
  background: rgba(16, 185, 129, 0.18);
  border-color: #10b981;
  color: #10b981;
}

.pub-custom-actions {
  display: flex;
  justify-content: flex-end;
}

.pub-selected {
  border-top: 1px solid var(--divider, rgba(255, 255, 255, 0.08));
  padding-top: 12px;
}

.pub-selected__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-secondary);
  margin-bottom: 8px;
}

.selected-clear {
  border: 0;
  background: transparent;
  color: #f43f5e;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.selected-chips {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 180px;
  overflow-y: auto;
  padding-right: 4px;
}

.selected-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 11px;
  border-radius: 10px;
  background: var(--bg-soft, rgba(255, 255, 255, 0.04));
  font-size: 13px;
}

.selected-text {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.selected-del {
  border: 0;
  background: transparent;
  color: #f43f5e;
  font-size: 12px;
  cursor: pointer;
}

.mini-pill {
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  background: rgba(129, 140, 248, 0.18);
  color: #818cf8;
  flex: none;
}

.mini-pill--amber {
  background: rgba(245, 158, 11, 0.18);
  color: #f59e0b;
}

.mini-pill--muted {
  background: var(--bg-soft, rgba(255, 255, 255, 0.07));
  color: var(--text-muted);
}

.pub-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 24px;
  border-top: 1px solid var(--divider, rgba(255, 255, 255, 0.08));
}

.pub-count {
  font-size: 13px;
  color: var(--text-muted);
}

.pub-err {
  font-size: 13px;
  color: #f43f5e;
}

.pub-foot-btns {
  display: flex;
  gap: 10px;
}

.pub-btn {
  padding: 8px 16px;
  border-radius: 11px;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
}

.pub-btn--ghost {
  background: transparent;
  border-color: var(--divider, rgba(255, 255, 255, 0.14));
  color: var(--text-secondary);
}

.pub-btn--soft {
  background: rgba(245, 158, 11, 0.14);
  border-color: rgba(245, 158, 11, 0.4);
  color: #f59e0b;
}

.pub-btn--primary {
  background: linear-gradient(135deg, #f59e0b, #ea580c);
  color: #0b0a0e;
}

.pub-btn--primary:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

@media (max-width: 720px) {
  .pub-grid-2,
  .pub-grid-3,
  .opt-grid {
    grid-template-columns: 1fr;
  }
}
</style>
