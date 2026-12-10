<!-- src/components/graph/GraphCreateNodeModal.vue -->
<script setup lang="ts">
import { ref, watch } from 'vue'
import type {
  ChapterSummaryVO,
  CreateGraphNodeReq,
  GraphImportance,
  GraphNodeVO,
} from '../../api/graph'

const props = defineProps<{
  open: boolean
  chapters: ChapterSummaryVO[]
  defaultChapterNo: number
  existingNodes: GraphNodeVO[]
  submitting: boolean
}>()

const emit = defineEmits<{
  close: []
  submit: [payload: CreateGraphNodeReq]
}>()

const chapterNo = ref(1)
const title = ref('')
const nodeType = ref('概念')
const importance = ref<GraphImportance>('IMPORTANT')
const summary = ref('')
const formulasRaw = ref('')
const pitfallsRaw = ref('')
const selectedPrereqs = ref<number[]>([])
const err = ref<string | null>(null)

watch(
  () => props.open,
  open => {
    if (!open) return
    chapterNo.value = props.defaultChapterNo > 0 ? props.defaultChapterNo : (props.chapters[0]?.chapterNo ?? 1)
    title.value = ''
    nodeType.value = '概念'
    importance.value = 'IMPORTANT'
    summary.value = ''
    formulasRaw.value = ''
    pitfallsRaw.value = ''
    selectedPrereqs.value = []
    err.value = null
  },
)

function togglePrereq(id: number) {
  if (selectedPrereqs.value.includes(id)) {
    selectedPrereqs.value = selectedPrereqs.value.filter(x => x !== id)
  } else {
    selectedPrereqs.value = [...selectedPrereqs.value, id]
  }
}

function handleSubmit() {
  err.value = null
  if (!title.value.trim()) {
    err.value = '请填写知识点名称'
    return
  }
  const formulas = formulasRaw.value
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean)
  const pitfalls = pitfallsRaw.value
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean)

  emit('submit', {
    chapterNo: chapterNo.value,
    title: title.value.trim(),
    summary: summary.value.trim() || undefined,
    nodeType: nodeType.value,
    importance: importance.value,
    difficulty: importance.value === 'CORE' ? 3 : importance.value === 'IMPORTANT' ? 2 : 1,
    formulas,
    pitfalls,
    prereqNodeIds: selectedPrereqs.value,
  })
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="kg-modal-mask" @click.self="emit('close')">
      <div class="kg-modal" role="dialog" aria-modal="true">
        <header class="kg-modal__head">
          <div>
            <span class="kg-eyebrow">CUSTOM KNOWLEDGE NODE</span>
            <h3>扩展自定义知识点</h3>
          </div>
          <button type="button" class="kg-close" aria-label="关闭" @click="emit('close')">×</button>
        </header>

        <form class="kg-modal__body" @submit.prevent="handleSubmit">
          <div class="kg-row-2">
            <label class="kg-field">
              <span>所属章节</span>
              <select v-model.number="chapterNo" class="kg-input">
                <option v-for="c in chapters" :key="c.chapterNo" :value="c.chapterNo">
                  第 {{ c.chapterNo }} 章 · {{ c.title }}
                </option>
              </select>
            </label>
            <label class="kg-field">
              <span>节点类型 / 重要度</span>
              <div class="kg-inline-2">
                <select v-model="nodeType" class="kg-input">
                  <option value="概念">概念</option>
                  <option value="定理">定理</option>
                  <option value="公式">公式</option>
                  <option value="方法">方法</option>
                  <option value="性质">性质</option>
                  <option value="推论">推论</option>
                </select>
                <select v-model="importance" class="kg-input">
                  <option value="CORE">核心</option>
                  <option value="IMPORTANT">重要</option>
                  <option value="NORMAL">一般</option>
                </select>
              </div>
            </label>
          </div>

          <label class="kg-field">
            <span>知识点名称 *</span>
            <input v-model="title" class="kg-input" maxlength="80" placeholder="例如：斯特林公式与阶乘近似" />
          </label>

          <label class="kg-field">
            <span>核心定义 / 精讲摘要</span>
            <textarea v-model="summary" class="kg-input" rows="2" maxlength="480" placeholder="用 1~2 句话概括该知识点的本质与适用场景..." />
          </label>

          <div class="kg-row-2">
            <label class="kg-field">
              <span>核心公式（每行一条，可选）</span>
              <textarea v-model="formulasRaw" class="kg-input" rows="2" placeholder="n! ~ √(2πn) (n/e)^n" />
            </label>
            <label class="kg-field">
              <span>易错点提醒（每行一条，可选）</span>
              <textarea v-model="pitfallsRaw" class="kg-input" rows="2" placeholder="仅适用于 n → ∞ 时的渐近估计" />
            </label>
          </div>

          <div v-if="existingNodes.length > 0" class="kg-field">
            <span>前置依赖节点（可选，勾选后将自动连线）</span>
            <div class="prereq-pool">
              <button
                v-for="n in existingNodes"
                :key="n.id"
                type="button"
                class="prereq-chip"
                :class="{ active: selectedPrereqs.includes(n.id) }"
                @click="togglePrereq(n.id)"
              >
                {{ n.title }}
              </button>
            </div>
          </div>

          <p v-if="err" class="kg-err">{{ err }}</p>

          <footer class="kg-modal__foot">
            <button type="button" class="k-btn k-btn--ghost" @click="emit('close')">取消</button>
            <button type="submit" class="k-btn k-btn--primary" :disabled="submitting">
              {{ submitting ? '添加中...' : '加入图谱' }}
            </button>
          </footer>
        </form>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.kg-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 1300;
  background: rgba(6, 7, 14, 0.68);
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  padding: 20px;
}

.kg-modal {
  width: min(600px, 100%);
  max-height: 88vh;
  display: flex;
  flex-direction: column;
  border-radius: 20px;
  background: var(--bg-elevated, #141521);
  border: 1px solid var(--glass-border-strong, rgba(255, 255, 255, 0.14));
  color: var(--text-primary);
  overflow: hidden;
}

.kg-modal__head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 16px 20px;
  border-bottom: 1px solid var(--glass-border, rgba(255, 255, 255, 0.08));
}

.kg-eyebrow {
  display: block;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #22c55e;
  margin-bottom: 3px;
}

.kg-modal__head h3 {
  margin: 0;
  font-size: 18px;
}

.kg-close {
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font-size: 21px;
  cursor: pointer;
}

.kg-modal__body {
  overflow-y: auto;
  padding: 16px 20px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.kg-row-2,
.kg-inline-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.kg-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12.5px;
  color: var(--text-secondary);
}

.kg-input {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 11px;
  border-radius: 10px;
  border: 1px solid var(--glass-border-strong, rgba(255, 255, 255, 0.16));
  background: transparent;
  color: var(--text-primary);
  font-size: 13px;
  outline: none;
}

.kg-input:focus {
  border-color: #22c55e;
}

.prereq-pool {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 112px;
  overflow-y: auto;
}

.prereq-chip {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--glass-border-strong, rgba(255, 255, 255, 0.14));
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
}

.prereq-chip.active {
  border-color: #22c55e;
  background: rgba(34, 197, 94, 0.16);
  color: #22c55e;
  font-weight: 700;
}

.kg-err {
  margin: 0;
  font-size: 12.5px;
  color: #f43f5e;
}

.kg-modal__foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 6px;
}

.k-btn {
  padding: 8px 16px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  border: 1px solid transparent;
}

.k-btn--ghost {
  background: transparent;
  border-color: var(--glass-border-strong, rgba(255, 255, 255, 0.16));
  color: var(--text-secondary);
}

.k-btn--primary {
  background: linear-gradient(135deg, #22c55e, #059669);
  color: #041f12;
}
</style>
