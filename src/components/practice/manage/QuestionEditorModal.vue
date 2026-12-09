<!-- src/components/practice/manage/QuestionEditorModal.vue -->
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  type MyQuestion,
  type MySubject,
  type QuestionSavePayload,
} from '../../../api/practice/manage'

const props = defineProps<{
  open: boolean
  subjects: MySubject[]
  initial: MyQuestion | null
  defaultSubjectId: number | null
}>()

const emit = defineEmits<{
  close: []
  save: [id: number | null, payload: QuestionSavePayload]
}>()

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']

interface OptionDraft {
  optionKey: string
  content: string
}

const form = reactive({
  subjectId: 0,
  type: 1,
  title: '',
  options: [
    { optionKey: 'A', content: '' },
    { optionKey: 'B', content: '' },
    { optionKey: 'C', content: '' },
    { optionKey: 'D', content: '' },
  ] as OptionDraft[],
  singleAnswer: 'A',
  multiAnswers: [] as string[],
  judgeAnswer: true,
  blankSlots: [''] as string[],
  shortAnswer: '',
  analysis: '',
  difficulty: 2,
  tagsText: '',
  status: 1,
})

const validationError = ref<string | null>(null)
const isEdit = computed(() => props.initial !== null)

watch(
  () => [props.open, props.initial] as const,
  ([open]) => {
    if (!open) return
    validationError.value = null
    const q = props.initial
    if (!q) {
      form.subjectId = props.defaultSubjectId ?? props.subjects[0]?.id ?? 0
      form.type = 1
      form.title = ''
      form.options = [
        { optionKey: 'A', content: '' },
        { optionKey: 'B', content: '' },
        { optionKey: 'C', content: '' },
        { optionKey: 'D', content: '' },
      ]
      form.singleAnswer = 'A'
      form.multiAnswers = ['A', 'B']
      form.judgeAnswer = true
      form.blankSlots = ['']
      form.shortAnswer = ''
      form.analysis = ''
      form.difficulty = 2
      form.tagsText = ''
      form.status = 1
      return
    }
    form.subjectId = q.subjectId
    form.type = q.type
    form.title = q.title
    form.analysis = q.analysis
    form.difficulty = q.difficulty
    form.tagsText = q.tags.join(', ')
    form.status = q.status
    form.options = q.options.length > 0
      ? q.options.map(o => ({ optionKey: o.optionKey, content: o.content }))
      : [
          { optionKey: 'A', content: '' },
          { optionKey: 'B', content: '' },
          { optionKey: 'C', content: '' },
          { optionKey: 'D', content: '' },
        ]
    hydrateAnswer(q.type, q.answerJson)
  },
  { immediate: true },
)

function hydrateAnswer(type: number, answerJson: string): void {
  try {
    const parsed: unknown = JSON.parse(answerJson)
    if (type === 1 && typeof parsed === 'string') {
      form.singleAnswer = parsed.toUpperCase()
      return
    }
    if (type === 2 && Array.isArray(parsed)) {
      form.multiAnswers = parsed.map(v => String(v).toUpperCase())
      return
    }
    if (type === 3 && typeof parsed === 'boolean') {
      form.judgeAnswer = parsed
      return
    }
    if (type === 4 && Array.isArray(parsed)) {
      form.blankSlots = parsed.map(slot => (Array.isArray(slot) ? slot.join('/') : String(slot)))
      if (form.blankSlots.length === 0) form.blankSlots = ['']
      return
    }
    if (type === 5 && typeof parsed === 'string') {
      form.shortAnswer = parsed
    }
  } catch {
    form.shortAnswer = answerJson
  }
}

function addOption(): void {
  if (form.options.length >= LETTERS.length) return
  const next = LETTERS[form.options.length]
  if (!next) return
  form.options.push({ optionKey: next, content: '' })
}

function removeOption(idx: number): void {
  if (form.options.length <= 2) return
  const removed = form.options[idx]?.optionKey
  form.options.splice(idx, 1)
  if (removed && form.singleAnswer === removed) {
    form.singleAnswer = form.options[0]?.optionKey ?? 'A'
  }
  if (removed) {
    form.multiAnswers = form.multiAnswers.filter(k => k !== removed)
  }
}

function toggleMulti(key: string): void {
  if (form.multiAnswers.includes(key)) {
    form.multiAnswers = form.multiAnswers.filter(k => k !== key)
  } else {
    form.multiAnswers = [...form.multiAnswers, key].sort()
  }
}

function addBlank(): void {
  form.blankSlots.push('')
}

function removeBlank(idx: number): void {
  if (form.blankSlots.length <= 1) return
  form.blankSlots.splice(idx, 1)
}

function submit(): void {
  validationError.value = null
  if (!form.subjectId) {
    validationError.value = '请先选择一个个人科目'
    return
  }
  if (!form.title.trim()) {
    validationError.value = '题干不能为空'
    return
  }

  let optionsPayload: Array<{ optionKey: string; content: string }> = []
  let answerJson = ''

  if (form.type === 1 || form.type === 2) {
    const clean = form.options
      .map(o => ({ optionKey: o.optionKey.trim().toUpperCase(), content: o.content.trim() }))
      .filter(o => o.content.length > 0)
    if (clean.length < 2) {
      validationError.value = '选择题至少需要填写 2 个非空选项'
      return
    }
    const keys = new Set(clean.map(o => o.optionKey))
    if (form.type === 1) {
      if (!keys.has(form.singleAnswer)) {
        validationError.value = '请选择一个有效的单选正确答案'
        return
      }
      answerJson = JSON.stringify(form.singleAnswer)
    } else {
      const validMulti = form.multiAnswers.filter(k => keys.has(k)).sort()
      if (validMulti.length === 0) {
        validationError.value = '多选题请至少勾选 1 个正确答案'
        return
      }
      answerJson = JSON.stringify(validMulti)
    }
    optionsPayload = clean
  } else if (form.type === 3) {
    answerJson = form.judgeAnswer ? 'true' : 'false'
  } else if (form.type === 4) {
    const slots = form.blankSlots
      .map(s => s.trim())
      .filter(s => s.length > 0)
      .map(s => {
        if (s.includes('/')) {
          const alts = s.split('/').map(a => a.trim()).filter(Boolean)
          return alts.length > 1 ? alts : alts[0] ?? s
        }
        return s
      })
    if (slots.length === 0) {
      validationError.value = '填空题请至少填写 1 个空的答案'
      return
    }
    answerJson = JSON.stringify(slots)
  } else {
    if (!form.shortAnswer.trim()) {
      validationError.value = '简答题参考答案不能为空'
      return
    }
    answerJson = JSON.stringify(form.shortAnswer.trim())
  }

  const tags = form.tagsText
    .split(/[,，、;；]+/)
    .map(t => t.trim())
    .filter(Boolean)

  emit('save', props.initial?.questionId ?? null, {
    subjectId: form.subjectId,
    type: form.type,
    title: form.title.trim(),
    options: optionsPayload,
    answerJson,
    analysis: form.analysis.trim(),
    difficulty: form.difficulty,
    tags,
    status: form.status,
  })
}
</script>

<template>
  <div v-if="open" class="backdrop" @click.self="emit('close')">
    <div class="modal glass-lite" role="dialog" aria-modal="true">
      <header class="modal-head">
        <h3>{{ isEdit ? '编辑个人题目' : '新增个人题目' }}</h3>
        <button class="close-btn" type="button" @click="emit('close')">✕</button>
      </header>

      <div class="modal-body">
        <p v-if="validationError" class="err-box">{{ validationError }}</p>

        <div class="row-2">
          <label class="field">
            <span>所属科目</span>
            <select v-model.number="form.subjectId" class="ctrl">
              <option v-for="s in subjects" :key="s.id" :value="s.id">{{ s.name }}</option>
            </select>
          </label>
          <label class="field">
            <span>题型</span>
            <select v-model.number="form.type" class="ctrl">
              <option v-for="(label, k) in QUESTION_TYPE_LABELS" :key="k" :value="Number(k)">
                {{ label }}
              </option>
            </select>
          </label>
        </div>

        <label class="field">
          <span>题干</span>
          <textarea v-model="form.title" class="ctrl area" rows="3" placeholder="请输入题目内容" />
        </label>

        <!-- 单选 / 多选 选项与正确答案 -->
        <div v-if="form.type === 1 || form.type === 2" class="sub-box">
          <div class="sub-head">
            <span>选项列表（点击左侧单选/复选标记正确答案）</span>
            <button
              v-if="form.options.length < LETTERS.length"
              class="mini-btn"
              type="button"
              @click="addOption"
            >+ 添加选项</button>
          </div>
          <div v-for="(opt, idx) in form.options" :key="opt.optionKey" class="opt-row">
            <input
              v-if="form.type === 1"
              type="radio"
              name="single-correct"
              :checked="form.singleAnswer === opt.optionKey"
              @change="form.singleAnswer = opt.optionKey"
            />
            <input
              v-else
              type="checkbox"
              :checked="form.multiAnswers.includes(opt.optionKey)"
              @change="toggleMulti(opt.optionKey)"
            />
            <span class="opt-key">{{ opt.optionKey }}</span>
            <input v-model="opt.content" class="ctrl opt-input" type="text" :placeholder="`选项 ${opt.optionKey} 内容`" />
            <button
              v-if="form.options.length > 2"
              class="mini-del"
              type="button"
              @click="removeOption(idx)"
            >删</button>
          </div>
        </div>

        <!-- 判断题 -->
        <div v-else-if="form.type === 3" class="sub-box">
          <span class="sub-label">正确答案</span>
          <div class="judge-row">
            <button
              class="chip"
              :class="{ 'chip--on': form.judgeAnswer }"
              type="button"
              @click="form.judgeAnswer = true"
            >正确 (true)</button>
            <button
              class="chip"
              :class="{ 'chip--on': !form.judgeAnswer }"
              type="button"
              @click="form.judgeAnswer = false"
            >错误 (false)</button>
          </div>
        </div>

        <!-- 填空题 -->
        <div v-else-if="form.type === 4" class="sub-box">
          <div class="sub-head">
            <span>各空答案（同一空可用 / 分隔同义词，如 JVM/Java虚拟机）</span>
            <button class="mini-btn" type="button" @click="addBlank">+ 添加一空</button>
          </div>
          <div v-for="(_, idx) in form.blankSlots" :key="idx" class="opt-row">
            <span class="opt-key">空{{ idx + 1 }}</span>
            <input v-model="form.blankSlots[idx]" class="ctrl opt-input" type="text" placeholder="填入标准答案" />
            <button v-if="form.blankSlots.length > 1" class="mini-del" type="button" @click="removeBlank(idx)">
              删
            </button>
          </div>
        </div>

        <!-- 简答题 -->
        <label v-else class="field">
          <span>参考答案</span>
          <textarea v-model="form.shortAnswer" class="ctrl area" rows="3" placeholder="请输入参考答案要点" />
        </label>

        <label class="field">
          <span>答案解析（可选）</span>
          <textarea v-model="form.analysis" class="ctrl area" rows="2" placeholder="可选：解题思路或知识点说明" />
        </label>

        <div class="row-3">
          <label class="field">
            <span>难度</span>
            <select v-model.number="form.difficulty" class="ctrl">
              <option v-for="(label, k) in DIFFICULTY_LABELS" :key="k" :value="Number(k)">
                {{ label }}
              </option>
            </select>
          </label>
          <label class="field">
            <span>状态</span>
            <select v-model.number="form.status" class="ctrl">
              <option :value="1">启用（可刷题）</option>
              <option :value="0">停用（隐藏）</option>
            </select>
          </label>
          <label class="field">
            <span>标签（逗号分隔）</span>
            <input v-model="form.tagsText" class="ctrl" type="text" placeholder="如：Java, 集合" />
          </label>
        </div>
      </div>

      <footer class="modal-foot">
        <button class="ghost" type="button" @click="emit('close')">取消</button>
        <button class="primary" type="button" @click="submit">保存题目</button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed; inset: 0; z-index: 60; background: rgba(0, 0, 0, 0.48);
  display: grid; place-items: center; padding: 16px;
}
.modal {
  width: min(660px, 100%); max-height: 88vh; display: flex; flex-direction: column;
  border-radius: 14px; border: 1px solid var(--divider); background: var(--bg-base);
}
.modal-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 16px; border-bottom: 1px solid var(--divider);
}
.modal-head h3 { margin: 0; font-size: 15px; }
.close-btn { border: 0; background: transparent; color: var(--text-muted); font-size: 16px; cursor: pointer; }
.modal-body {
  padding: 16px; overflow: auto; display: flex; flex-direction: column; gap: 12px;
}
.modal-foot {
  padding: 12px 16px; border-top: 1px solid var(--divider);
  display: flex; justify-content: flex-end; gap: 8px;
}
.err-box {
  margin: 0; padding: 8px 10px; border-radius: 8px;
  background: var(--p-error-bg); color: var(--p-error-fg); font-size: 12px;
}
.row-2 { display: grid; gap: 10px; grid-template-columns: 1fr 1fr; }
.row-3 { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
.field { display: flex; flex-direction: column; gap: 5px; font-size: 12px; color: var(--text-secondary); }
.ctrl {
  padding: 8px 10px; border: 1px solid var(--divider); border-radius: 8px;
  background: var(--p-idle); color: var(--text-primary); font: inherit; font-size: 13px;
}
.area { resize: vertical; }
.sub-box {
  padding: 10px 12px; border: 1px solid var(--divider); border-radius: 10px;
  display: flex; flex-direction: column; gap: 8px;
}
.sub-head { display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: var(--text-muted); }
.sub-label { font-size: 12px; color: var(--text-muted); }
.opt-row { display: flex; align-items: center; gap: 8px; }
.opt-key { min-width: 28px; font-size: 12px; font-weight: 600; color: var(--text-secondary); }
.opt-input { flex: 1; min-width: 0; }
.judge-row { display: flex; gap: 8px; }
.chip {
  padding: 6px 12px; border: 1px solid var(--divider); border-radius: 999px;
  background: var(--p-idle); color: var(--text-secondary); font: inherit; cursor: pointer;
}
.chip--on { border-color: var(--primary-500); color: var(--text-primary); font-weight: 600; }
.mini-btn, .mini-del {
  padding: 4px 8px; border-radius: 6px; border: 1px solid var(--divider);
  background: transparent; color: var(--text-secondary); font: inherit; font-size: 12px; cursor: pointer;
}
.mini-del { color: var(--p-wrong); }
.ghost, .primary {
  padding: 8px 14px; border-radius: 9px; font: inherit; cursor: pointer;
  border: 1px solid var(--divider); background: var(--p-idle); color: var(--text-secondary);
}
.primary { background: var(--primary-500); border-color: var(--primary-500); color: var(--primary-contrast); }
</style>
