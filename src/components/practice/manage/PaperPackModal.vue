<!-- src/components/practice/manage/PaperPackModal.vue -->
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { MyQuestion, PaperPackPayload } from '../../../api/practice/manage'

const props = defineProps<{
  open: boolean
  selectedQuestions: MyQuestion[]
}>()

const emit = defineEmits<{
  close: []
  confirm: [payload: PaperPackPayload]
}>()

const form = reactive({
  title: '',
  durationMinutes: 60,
  examYear: new Date().getFullYear(),
  examMonth: new Date().getMonth() + 1,
  setNo: 1,
  defaultScore: 5,
  description: '',
})

const perQuestionScore = ref<Record<number, number>>({})
const validationError = ref<string | null>(null)

const subjectIds = computed(() => [...new Set(props.selectedQuestions.map(q => q.subjectId))])
const crossSubject = computed(() => subjectIds.value.length > 1)
const hasDisabled = computed(() => props.selectedQuestions.some(q => q.status !== 1))

watch(
  () => props.open,
  open => {
    if (!open) return
    validationError.value = null
    const first = props.selectedQuestions[0]
    form.title = first ? `${first.subjectName || '个人题库'} · 专题测验卷` : '自定义套卷'
    form.durationMinutes = Math.max(15, props.selectedQuestions.length * 3)
    form.defaultScore = 5
    form.description = ''
    const scoreMap: Record<number, number> = {}
    for (const q of props.selectedQuestions) {
      scoreMap[q.questionId] = form.defaultScore
    }
    perQuestionScore.value = scoreMap
  },
)

function applyDefaultToAll(): void {
  const next: Record<number, number> = {}
  for (const q of props.selectedQuestions) {
    next[q.questionId] = form.defaultScore
  }
  perQuestionScore.value = next
}

const totalScore = computed(() => {
  let sum = 0
  for (const q of props.selectedQuestions) {
    const v = Number(perQuestionScore.value[q.questionId] ?? form.defaultScore)
    if (Number.isFinite(v) && v > 0) sum += v
  }
  return Math.round(sum * 100) / 100
})

function submit(): void {
  validationError.value = null
  if (props.selectedQuestions.length === 0) {
    validationError.value = '请至少选择 1 道题目'
    return
  }
  if (crossSubject.value) {
    validationError.value = '同一套卷的题目必须属于同一个科目，请先按科目筛选后再勾选'
    return
  }
  if (hasDisabled.value) {
    validationError.value = '选中的题目中包含停用题，请先启用后再打包'
    return
  }
  if (!form.title.trim()) {
    validationError.value = '请输入套卷名称'
    return
  }
  const subjectId = subjectIds.value[0]
  if (subjectId == null) return

  emit('confirm', {
    subjectId,
    title: form.title.trim(),
    examYear: form.examYear || null,
    examMonth: form.examMonth || null,
    setNo: form.setNo || null,
    durationMinutes: form.durationMinutes,
    description: form.description.trim() || undefined,
    defaultScore: form.defaultScore,
    items: props.selectedQuestions.map(q => ({
      questionId: q.questionId,
      score: Number(perQuestionScore.value[q.questionId] ?? form.defaultScore),
    })),
  })
}
</script>

<template>
  <div v-if="open" class="backdrop" @click.self="emit('close')">
    <div class="modal glass-lite" role="dialog" aria-modal="true">
      <header class="modal-head">
        <h3>一键打包成个人套卷（已选 {{ selectedQuestions.length }} 题 · 总分 {{ totalScore }} 分）</h3>
        <button class="close-btn" type="button" @click="emit('close')">✕</button>
      </header>

      <div class="modal-body">
        <p v-if="validationError" class="err-box">{{ validationError }}</p>
        <p v-if="crossSubject" class="err-box">
          当前勾选了多个不同科目的题目，请先筛选单一科目后再打包。
        </p>
        <p v-if="hasDisabled" class="err-box">
          选中的题目中包含已停用的题目，入卷要求题目为启用状态。
        </p>

        <label class="field">
          <span>套卷名称</span>
          <input v-model="form.title" class="ctrl" type="text" maxlength="200" />
        </label>

        <div class="row-4">
          <label class="field">
            <span>考试时长(分钟)</span>
            <input v-model.number="form.durationMinutes" class="ctrl" type="number" min="1" max="600" />
          </label>
          <label class="field">
            <span>年份</span>
            <input v-model.number="form.examYear" class="ctrl" type="number" min="1990" max="2100" />
          </label>
          <label class="field">
            <span>月份</span>
            <input v-model.number="form.examMonth" class="ctrl" type="number" min="1" max="12" />
          </label>
          <label class="field">
            <span>套次</span>
            <input v-model.number="form.setNo" class="ctrl" type="number" min="1" max="99" />
          </label>
        </div>

        <div class="score-bar">
          <label class="inline-field">
            <span>统一分值：</span>
            <input v-model.number="form.defaultScore" class="ctrl small-num" type="number" min="0.5" step="0.5" />
          </label>
          <button class="mini-btn" type="button" @click="applyDefaultToAll">应用到全部题目</button>
        </div>

        <ul class="q-list">
          <li v-for="(q, idx) in selectedQuestions" :key="q.questionId" class="q-row">
            <span class="q-idx">#{{ idx + 1 }}</span>
            <span class="q-type">{{ q.typeName }}</span>
            <span class="q-title">{{ q.title }}</span>
            <input
              v-model.number="perQuestionScore[q.questionId]"
              class="ctrl small-num"
              type="number"
              min="0.5"
              step="0.5"
            />
            <span class="unit">分</span>
          </li>
        </ul>

        <label class="field">
          <span>套卷说明（可选）</span>
          <textarea v-model="form.description" class="ctrl" rows="2" maxlength="500" />
        </label>
      </div>

      <footer class="modal-foot">
        <button class="ghost" type="button" @click="emit('close')">取消</button>
        <button
          class="primary"
          type="button"
          :disabled="crossSubject || hasDisabled || selectedQuestions.length === 0"
          @click="submit"
        >确认生成套卷</button>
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
  width: min(640px, 100%); max-height: 88vh; display: flex; flex-direction: column;
  border-radius: 14px; border: 1px solid var(--divider); background: var(--bg-base);
}
.modal-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 16px; border-bottom: 1px solid var(--divider);
}
.modal-head h3 { margin: 0; font-size: 15px; }
.close-btn { border: 0; background: transparent; color: var(--text-muted); font-size: 16px; cursor: pointer; }
.modal-body { padding: 16px; overflow: auto; display: flex; flex-direction: column; gap: 12px; }
.modal-foot {
  padding: 12px 16px; border-top: 1px solid var(--divider);
  display: flex; justify-content: flex-end; gap: 8px;
}
.err-box {
  margin: 0; padding: 8px 10px; border-radius: 8px;
  background: var(--p-error-bg); color: var(--p-error-fg); font-size: 12px;
}
.field { display: flex; flex-direction: column; gap: 5px; font-size: 12px; color: var(--text-secondary); }
.row-4 { display: grid; gap: 8px; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); }
.ctrl {
  padding: 7px 10px; border: 1px solid var(--divider); border-radius: 8px;
  background: var(--p-idle); color: var(--text-primary); font: inherit; font-size: 13px;
}
.small-num { width: 78px; }
.score-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.inline-field { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-secondary); }
.mini-btn {
  padding: 5px 10px; border-radius: 7px; border: 1px solid var(--divider);
  background: var(--p-idle); color: var(--text-secondary); font: inherit; font-size: 12px; cursor: pointer;
}
.q-list {
  margin: 0; padding: 0; list-style: none; max-height: 220px; overflow: auto;
  border: 1px solid var(--divider); border-radius: 10px;
}
.q-row {
  display: flex; align-items: center; gap: 8px; padding: 7px 10px;
  border-bottom: 1px solid var(--divider); font-size: 12px;
}
.q-row:last-child { border-bottom: 0; }
.q-idx { color: var(--text-muted); min-width: 28px; }
.q-type {
  flex: none; padding: 1px 6px; border-radius: 6px; background: var(--glass-bg); color: var(--text-secondary);
}
.q-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.unit { color: var(--text-muted); }
.ghost, .primary {
  padding: 8px 14px; border-radius: 9px; font: inherit; cursor: pointer;
  border: 1px solid var(--divider); background: var(--p-idle); color: var(--text-secondary);
}
.primary { background: var(--primary-500); border-color: var(--primary-500); color: var(--primary-contrast); }
.primary:disabled { opacity: .55; cursor: default; }
</style>
