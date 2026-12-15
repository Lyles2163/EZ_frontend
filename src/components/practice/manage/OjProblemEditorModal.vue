<!-- src/components/practice/manage/OjProblemEditorModal.vue -->
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type {
  MyOjProblemDetail,
  OjTestcaseDraft,
  SaveOjProblemPayload,
} from '../../../api/practice/ojManage'

const props = defineProps<{
  open: boolean
  initial: MyOjProblemDetail | null
  saving: boolean
}>()

const emit = defineEmits<{
  close: []
  save: [id: number | null, payload: SaveOjProblemPayload]
}>()

const form = reactive({
  title: '',
  difficulty: 1,
  timeLimitMs: 2000,
  memoryLimitMb: 256,
  status: 1,
  description: '',
  templateCode: '',
  testcases: [] as OjTestcaseDraft[],
})

const localError = ref<string | null>(null)

const isEdit = computed(() => props.initial !== null)
const willResetShare = computed(
  () => props.initial !== null
    && (props.initial.shareStatus === 'PENDING' || props.initial.shareStatus === 'APPROVED'),
)

function defaultCases(): OjTestcaseDraft[] {
  return [
    { inputData: '', expectedOutput: '', sample: true },
    { inputData: '', expectedOutput: '', sample: false },
  ]
}

watch(
  () => [props.open, props.initial] as const,
  ([open, initial]) => {
    if (!open) return
    localError.value = null
    if (initial) {
      form.title = initial.title
      form.difficulty = initial.difficulty
      form.timeLimitMs = initial.timeLimitMs
      form.memoryLimitMb = initial.memoryLimitMb
      form.status = initial.status
      form.description = initial.description
      form.templateCode = initial.templateCode ?? ''
      form.testcases = initial.testcases.length
        ? initial.testcases.map(c => ({
            inputData: c.inputData,
            expectedOutput: c.expectedOutput,
            sample: c.sample,
          }))
        : defaultCases()
    } else {
      form.title = ''
      form.difficulty = 1
      form.timeLimitMs = 2000
      form.memoryLimitMb = 256
      form.status = 1
      form.description = ''
      form.templateCode = ''
      form.testcases = defaultCases()
    }
  },
  { immediate: true },
)

function insertDescSkeleton(): void {
  const snippet = `请简要描述题目背景与要求。\n\n### 输入格式\n第一行包含...\n\n### 输出格式\n输出一个结果...\n\n### 数据范围\n1 <= n <= 10^5`
  form.description = form.description.trim()
    ? `${form.description.trim()}\n\n${snippet}`
    : snippet
}

function addTestcase(sample: boolean): void {
  if (form.testcases.length >= 50) {
    localError.value = '单题最多配置 50 条测试用例'
    return
  }
  form.testcases.push({ inputData: '', expectedOutput: '', sample })
}

function removeTestcase(idx: number): void {
  if (form.testcases.length <= 1) {
    localError.value = '至少需要保留 1 条测试用例'
    return
  }
  form.testcases.splice(idx, 1)
}

function handleSave(): void {
  localError.value = null
  const title = form.title.trim()
  const description = form.description.trim()
  if (!title) {
    localError.value = '请填写题目标题'
    return
  }
  if (!description) {
    localError.value = '请填写题目描述（Markdown）'
    return
  }
  if (form.testcases.length === 0) {
    localError.value = '请至少添加 1 条测试用例'
    return
  }
  for (let i = 0; i < form.testcases.length; i++) {
    const tc = form.testcases[i]!
    if (!tc.expectedOutput.trim()) {
      localError.value = `第 ${i + 1} 条测试用例的期望输出不能为空`
      return
    }
  }
  const payload: SaveOjProblemPayload = {
    subjectId: props.initial?.subjectId ?? 0,
    title,
    description,
    templateCode: form.templateCode.trim() ? form.templateCode : null,
    difficulty: form.difficulty,
    timeLimitMs: Math.max(200, Math.min(10000, Number(form.timeLimitMs) || 2000)),
    memoryLimitMb: Math.max(32, Math.min(1024, Number(form.memoryLimitMb) || 256)),
    status: form.status,
    testcases: form.testcases.map(tc => ({
      inputData: tc.inputData,
      expectedOutput: tc.expectedOutput,
      sample: Boolean(tc.sample),
    })),
  }
  emit('save', props.initial?.id ?? null, payload)
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="oj-ed-mask" @click.self="emit('close')">
      <div class="oj-ed-modal" role="dialog" aria-modal="true" :aria-label="isEdit ? '编辑编程题' : '新建编程题'">
        <header class="oj-ed-head">
          <div>
            <span class="oj-ed-eyebrow">PERSONAL OJ STUDIO</span>
            <h3 class="oj-ed-title">{{ isEdit ? `编辑编程题 · OJ-${String(initial!.id).padStart(3, '0')}` : '手动新建编程题' }}</h3>
          </div>
          <button type="button" class="oj-ed-close" aria-label="关闭" @click="emit('close')">✕</button>
        </header>

        <div class="oj-ed-body">
          <p v-if="willResetShare" class="warn-banner">
            注意：该题当前处于「{{ initial?.shareStatus === 'APPROVED' ? '全站已共享' : '共享审核中' }}」状态，保存修改后将自动退回「仅自己可见」，如需共享请重新提交管理员审核。
          </p>

          <div class="grid-meta">
            <label class="field field--title">
              <span>题目标题 *</span>
              <input v-model="form.title" class="ctrl" type="text" maxlength="128" placeholder="例如：两数之和（标准输入版）" />
            </label>

            <label class="field">
              <span>难度</span>
              <select v-model.number="form.difficulty" class="ctrl">
                <option :value="1">简单</option>
                <option :value="2">中等</option>
                <option :value="3">困难</option>
              </select>
            </label>

            <label class="field">
              <span>时间限制 (ms)</span>
              <input v-model.number="form.timeLimitMs" class="ctrl" type="number" min="200" max="10000" step="100" />
            </label>

            <label class="field">
              <span>内存限制 (MB)</span>
              <input v-model.number="form.memoryLimitMb" class="ctrl" type="number" min="32" max="1024" step="32" />
            </label>

            <label v-if="isEdit" class="field">
              <span>启用状态</span>
              <select v-model.number="form.status" class="ctrl">
                <option :value="1">启用</option>
                <option :value="0">下架</option>
              </select>
            </label>
          </div>

          <div class="field">
            <div class="label-row">
              <span>题目描述（支持 Markdown，标准 stdin/stdout 交互）*</span>
              <button type="button" class="link-btn" @click="insertDescSkeleton">+ 插入标准题面框架</button>
            </div>
            <textarea
              v-model="form.description"
              class="ctrl mono"
              rows="6"
              placeholder="请写明题目描述、输入格式、输出格式与数据范围…"
            />
          </div>

          <label class="field">
            <span>初始代码模板（可选，推荐 Python 3 / C11，留空使用系统默认模板）</span>
            <textarea
              v-model="form.templateCode"
              class="ctrl mono"
              rows="4"
              placeholder="可选：填写起步代码框架…"
            />
          </label>

          <!-- 测试用例编辑区 -->
          <section class="tc-sec">
            <div class="tc-head">
              <div>
                <h4>测试用例（共 {{ form.testcases.length }} 条 · 至少 1 条）</h4>
                <p class="tc-sub">「示例用例」会展示在题面供做题者参考；「隐藏用例」仅用于沙箱判题与管理员审核，不对普通用户展示。</p>
              </div>
              <div class="tc-adds">
                <button type="button" class="ghost" @click="addTestcase(true)">+ 示例用例</button>
                <button type="button" class="ghost" @click="addTestcase(false)">+ 隐藏用例</button>
              </div>
            </div>

            <div class="tc-list">
              <article v-for="(tc, idx) in form.testcases" :key="idx" class="tc-card">
                <div class="tc-card-head">
                  <div class="tc-card-left">
                    <span class="tc-idx">#{{ idx + 1 }}</span>
                    <label class="tc-check">
                      <input v-model="tc.sample" type="checkbox" />
                      <span>{{ tc.sample ? '示例用例（用户可见）' : '隐藏评测用例' }}</span>
                    </label>
                  </div>
                  <button
                    type="button"
                    class="del-btn"
                    :disabled="form.testcases.length <= 1"
                    @click="removeTestcase(idx)"
                  >删除</button>
                </div>

                <div class="tc-io-grid">
                  <label class="field">
                    <span>标准输入 (stdin)</span>
                    <textarea v-model="tc.inputData" class="ctrl mono" rows="3" placeholder="留空表示无输入" />
                  </label>
                  <label class="field">
                    <span>期望输出 (stdout) *</span>
                    <textarea v-model="tc.expectedOutput" class="ctrl mono" rows="3" placeholder="期望的标准输出结果" />
                  </label>
                </div>
              </article>
            </div>
          </section>
        </div>

        <footer class="oj-ed-foot">
          <span v-if="localError" class="err-msg">{{ localError }}</span>
          <span v-else class="foot-hint">保存后可先到 OJ 沙箱自行试跑验证，再提交管理员审核共享</span>
          <div class="foot-acts">
            <button type="button" class="ghost" :disabled="saving" @click="emit('close')">取消</button>
            <button type="button" class="primary" :disabled="saving" @click="handleSave">
              {{ saving ? '保存中…' : isEdit ? '保存修改' : '创建编程题' }}
            </button>
          </div>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.oj-ed-mask {
  position: fixed;
  inset: 0;
  z-index: 1250;
  background: rgba(6, 10, 20, 0.76);
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  padding: 20px;
}

.oj-ed-modal {
  width: min(880px, 100%);
  max-height: 92vh;
  display: flex;
  flex-direction: column;
  border-radius: 20px;
  border: 1px solid var(--p-border-strong, rgba(148, 163, 184, 0.32));
  background: var(--p-surface, #172033);
  color: var(--text-primary, #f8fafc);
  box-shadow: 0 28px 72px rgba(0, 0, 0, 0.5);
  overflow: hidden;
}

.oj-ed-head {
  padding: 16px 22px;
  border-bottom: 1px solid var(--p-border);
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.oj-ed-eyebrow {
  display: block;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: var(--p-accent);
  margin-bottom: 3px;
}

.oj-ed-title {
  margin: 0;
  font-size: 18px;
  font-weight: 750;
}

.oj-ed-close {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  border: 1px solid var(--p-border);
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}

.oj-ed-body {
  flex: 1;
  overflow-y: auto;
  padding: 16px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.warn-banner {
  margin: 0;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid rgba(251, 191, 36, 0.42);
  background: rgba(251, 191, 36, 0.12);
  color: var(--p-pending);
  font-size: 12.5px;
  line-height: 1.5;
}

.grid-meta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}

.field--title {
  grid-column: 1 / -1;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12.5px;
  color: var(--text-secondary);
}

.label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.link-btn {
  border: 0;
  background: transparent;
  color: var(--p-accent);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.ctrl {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--p-border-strong);
  background: var(--p-idle);
  color: var(--text-primary);
  font: inherit;
  font-size: 13px;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px;
  line-height: 1.5;
}

.tc-sec {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--p-border);
}

.tc-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.tc-head h4 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
}

.tc-sub {
  margin: 3px 0 0;
  font-size: 12px;
  color: var(--text-muted);
}

.tc-adds {
  display: flex;
  gap: 8px;
}

.tc-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.tc-card {
  padding: 12px;
  border-radius: 12px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tc-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.tc-card-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.tc-idx {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--p-accent-soft);
  color: var(--p-accent);
  font-size: 11.5px;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.tc-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--text-secondary);
  cursor: pointer;
}

.del-btn {
  border: 0;
  background: transparent;
  color: var(--p-wrong);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.del-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.tc-io-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.oj-ed-foot {
  padding: 14px 22px;
  border-top: 1px solid var(--p-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.err-msg {
  font-size: 12.5px;
  color: var(--p-wrong);
  font-weight: 600;
}

.foot-hint {
  font-size: 12px;
  color: var(--text-muted);
}

.foot-acts {
  display: flex;
  gap: 8px;
}

.ghost,
.primary {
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

.primary:disabled,
.ghost:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

@media (max-width: 720px) {
  .tc-io-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
