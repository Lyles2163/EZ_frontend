<!-- src/components/AI/OjAiImportPanel.vue -->
<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  AI_IMPORT_ALLOWED_EXTENSIONS,
  commitAiImportedOjProblems,
  extractOjProblemsFromFile,
  validateAiImportFile,
  type CommitOjResponse,
  type ExtractedOjProblem,
} from '../../api/aiQuestionImport'
import type { ChatModel } from '../../api/chat'
import { HttpError } from '../../api/request'
import { requestTurnstileToken } from '../../composables/useTurnstileModal'

const props = defineProps<{
  models: ChatModel[]
  defaultModelKey: string
}>()

interface DraftOjItem {
  uid: number
  selected: boolean
  expanded: boolean
  data: ExtractedOjProblem
}

const router = useRouter()

const pickedFile = ref<File | null>(null)
const dragOver = ref(false)
const selectedModelKey = ref(props.defaultModelKey)
const maxProblems = ref(5)
const instruction = ref('')

const extracting = ref(false)
const committing = ref(false)
const errorMsg = ref<string | null>(null)

const extractMeta = ref<{
  fileName: string
  fileType: string
  extractedChars: number
  truncated: boolean
  modelUsed: string
  warnings: string[]
} | null>(null)

let uidSeed = 1
const drafts = ref<DraftOjItem[]>([])
const commitResult = ref<CommitOjResponse | null>(null)

const acceptAttr = AI_IMPORT_ALLOWED_EXTENSIONS.map(ext => `.${ext}`).join(',')
const selectedDrafts = computed(() => drafts.value.filter(d => d.selected))

function formatError(err: unknown, fallback: string): string {
  if (err instanceof HttpError) return err.message || fallback
  if (err instanceof Error) return err.message || fallback
  return fallback
}

function acceptFile(file: File | null): void {
  errorMsg.value = null
  if (!file) return
  const bad = validateAiImportFile(file)
  if (bad) {
    errorMsg.value = bad
    return
  }
  pickedFile.value = file
  commitResult.value = null
}

function onFileChange(e: Event): void {
  const input = e.target as HTMLInputElement
  acceptFile(input.files?.[0] ?? null)
  input.value = ''
}

function onDrop(e: DragEvent): void {
  dragOver.value = false
  acceptFile(e.dataTransfer?.files?.[0] ?? null)
}

async function runExtract(): Promise<void> {
  if (!pickedFile.value || extracting.value) return
  const cfToken = await requestTurnstileToken({
    action: 'ai-oj-import',
    title: '编程题识别安全验证',
    subtitle: '完成人机验证后弹窗将自动关闭并开始提取编程题',
  })
  if (!cfToken) return
  extracting.value = true
  errorMsg.value = null
  commitResult.value = null
  try {
    const res = await extractOjProblemsFromFile({
      file: pickedFile.value,
      modelKey: selectedModelKey.value || props.defaultModelKey || undefined,
      maxProblems: maxProblems.value,
      instruction: instruction.value.trim() || undefined,
      turnstileToken: cfToken,
    })
    extractMeta.value = {
      fileName: res.fileName,
      fileType: res.fileType,
      extractedChars: res.extractedChars,
      truncated: res.truncated,
      modelUsed: res.modelUsed,
      warnings: res.warnings,
    }
    drafts.value = res.problems.map(p => ({
      uid: uidSeed++,
      selected: true,
      expanded: false,
      data: {
        ...p,
        testcases: p.testcases.map(tc => ({ ...tc })),
      },
    }))
  } catch (err) {
    errorMsg.value = formatError(err, 'AI 提取编程题失败，请重试或更换模型')
  } finally {
    extracting.value = false
  }
}

function addTestcase(item: DraftOjItem, sample: boolean): void {
  item.data.testcases.push({ inputData: '', expectedOutput: '', sample })
}

function removeTestcase(item: DraftOjItem, idx: number): void {
  if (item.data.testcases.length <= 1) return
  item.data.testcases.splice(idx, 1)
}

function removeDraft(uid: number): void {
  drafts.value = drafts.value.filter(d => d.uid !== uid)
}

async function runCommit(): Promise<void> {
  if (committing.value) return
  const chosen = selectedDrafts.value.map(d => d.data)
  if (chosen.length === 0) {
    errorMsg.value = '请至少勾选 1 道编程题再写入题库'
    return
  }
  committing.value = true
  errorMsg.value = null
  try {
    commitResult.value = await commitAiImportedOjProblems({
      sourceFileName: extractMeta.value?.fileName ?? pickedFile.value?.name,
      problems: chosen,
    })
  } catch (err) {
    errorMsg.value = formatError(err, '写入个人编程题失败')
  } finally {
    committing.value = false
  }
}

function goMyOj(): void {
  void router.push({ name: 'practice-manage', query: { tab: 'oj' } })
}

function goSandbox(id: number): void {
  void router.push({ name: 'practice-oj-problem', params: { id: String(id) } })
}
</script>

<template>
  <div class="oj-ai-wrap">
    <div v-if="errorMsg" class="err-box" role="alert">
      <span>{{ errorMsg }}</span>
      <button type="button" class="close-btn" @click="errorMsg = null">✕</button>
    </div>

    <!-- 阶段 1：文档上传与参数 -->
    <section class="panel-card">
      <div class="card-head">
        <div>
          <h2 class="card-title">1. 上传编程题文档 / 算法讲义</h2>
          <p class="card-sub">
            支持 PDF / Word / Markdown / TXT / CSV / JSON（≤ 15MB），AI 将自动提取标准 stdin/stdout 题面并生成示例与隐藏边界测试用例。
          </p>
        </div>
      </div>

      <label
        class="dropzone"
        :class="{ 'is-over': dragOver, 'has-file': Boolean(pickedFile) }"
        @dragover.prevent="dragOver = true"
        @dragleave.prevent="dragOver = false"
        @drop.prevent="onDrop"
      >
        <input type="file" :accept="acceptAttr" hidden @change="onFileChange" />
        <template v-if="pickedFile">
          <strong>{{ pickedFile.name }}</strong>
          <span class="muted">点击或拖拽新文件以替换</span>
        </template>
        <template v-else>
          <strong>拖拽编程题文档到此处，或点击选择文件</strong>
          <span class="muted">例如算法讲义、实验指导书、OJ 题目集 PDF/Word/Markdown</span>
        </template>
      </label>

      <div class="cfg-grid">
        <label class="field">
          <span>识别模型</span>
          <select v-model="selectedModelKey" class="ctrl">
            <option value="">默认对话模型</option>
            <option v-for="m in models" :key="m.key" :value="m.key">
              {{ m.name }} ({{ m.key }})
            </option>
          </select>
        </label>

        <label class="field">
          <span>最多提取题数</span>
          <select v-model.number="maxProblems" class="ctrl">
            <option :value="3">最多 3 道</option>
            <option :value="5">最多 5 道（推荐）</option>
            <option :value="10">最多 10 道</option>
            <option :value="20">最多 20 道</option>
          </select>
        </label>

        <label class="field field--full">
          <span>附加要求（可选）</span>
          <input
            v-model="instruction"
            class="ctrl"
            type="text"
            placeholder="例如：难度偏入门、重点覆盖边界负数与空边界、每题至少给 4 组隐藏用例…"
          />
        </label>
      </div>

      <div class="actions">
        <button
          type="button"
          class="primary"
          :disabled="!pickedFile || extracting"
          @click="runExtract"
        >
          {{ extracting ? 'AI 正在解析文档并构造测试用例…' : '开始 AI 识别编程题' }}
        </button>
      </div>
    </section>

    <!-- 入库回执 -->
    <section v-if="commitResult" class="panel-card receipt-card">
      <div class="receipt-head">
        <div>
          <h3>编程题已写入我的个人 OJ 题库</h3>
          <p class="card-sub">
            通道：<strong>{{ commitResult.via === 'mcp' ? 'MCP 工具直写' : 'HTTP 内部通道' }}</strong>
            · 成功入库 <strong>{{ commitResult.savedCount }}</strong> / {{ commitResult.totalRequested }} 道
            （默认仅自己可见，可先去沙箱试跑再提交管理员审核共享）
          </p>
        </div>
        <div class="receipt-acts">
          <button type="button" class="primary" @click="goMyOj">去我的编程题申请共享</button>
          <button
            v-if="commitResult.problemIds.length > 0"
            type="button"
            class="ghost"
            @click="goSandbox(commitResult.problemIds[0]!)"
          >
            去沙箱试跑第 1 题
          </button>
        </div>
      </div>
      <ul v-if="commitResult.errors.length" class="warn-list">
        <li v-for="(err, idx) in commitResult.errors" :key="idx">{{ err }}</li>
      </ul>
    </section>

    <!-- 阶段 2：编程题草稿审核与入库 -->
    <section v-if="drafts.length > 0" class="panel-card">
      <div class="card-head">
        <div>
          <h2 class="card-title">2. 预览、核对测试用例并入库（已选 {{ selectedDrafts.length }} / {{ drafts.length }} 题）</h2>
          <p v-if="extractMeta" class="card-sub">
            来源：{{ extractMeta.fileName }} · 模型：{{ extractMeta.modelUsed }} · 提取正文 {{ extractMeta.extractedChars }} 字符
          </p>
        </div>
        <button
          type="button"
          class="primary"
          :disabled="selectedDrafts.length === 0 || committing"
          @click="runCommit"
        >
          {{ committing ? '正在写入个人编程题…' : `确认写入选中的 ${selectedDrafts.length} 道编程题` }}
        </button>
      </div>

      <ul v-if="extractMeta?.warnings.length" class="warn-list">
        <li v-for="(w, i) in extractMeta.warnings" :key="i">{{ w }}</li>
      </ul>

      <div class="draft-list">
        <article v-for="(item, idx) in drafts" :key="item.uid" class="draft-card">
          <div class="draft-top">
            <label class="draft-check">
              <input v-model="item.selected" type="checkbox" />
              <strong>#{{ idx + 1 }} {{ item.data.title }}</strong>
            </label>
            <div class="draft-tags">
              <span class="pill">{{ item.data.difficulty === 1 ? '简单' : item.data.difficulty === 2 ? '中等' : '困难' }}</span>
              <span class="pill">{{ item.data.timeLimitMs }}ms / {{ item.data.memoryLimitMb }}MB</span>
              <span class="pill">用例 {{ item.data.testcases.length }} 条</span>
              <button type="button" class="ghost sm" @click="item.expanded = !item.expanded">
                {{ item.expanded ? '收起编辑' : '展开编辑题面与用例' }}
              </button>
              <button type="button" class="danger sm" @click="removeDraft(item.uid)">移除</button>
            </div>
          </div>

          <p v-if="!item.expanded" class="draft-preview">{{ item.data.description }}</p>

          <div v-else class="draft-editor">
            <div class="cfg-grid">
              <label class="field">
                <span>标题</span>
                <input v-model="item.data.title" class="ctrl" type="text" maxlength="128" />
              </label>
              <label class="field">
                <span>难度</span>
                <select v-model.number="item.data.difficulty" class="ctrl">
                  <option :value="1">简单</option>
                  <option :value="2">中等</option>
                  <option :value="3">困难</option>
                </select>
              </label>
              <label class="field">
                <span>时间限制 (ms)</span>
                <input v-model.number="item.data.timeLimitMs" class="ctrl" type="number" min="200" max="10000" />
              </label>
              <label class="field">
                <span>内存限制 (MB)</span>
                <input v-model.number="item.data.memoryLimitMb" class="ctrl" type="number" min="32" max="1024" />
              </label>
            </div>

            <label class="field">
              <span>题目描述（Markdown）</span>
              <textarea v-model="item.data.description" class="ctrl mono" rows="5" />
            </label>

            <div class="tc-bar">
              <span>测试用例（{{ item.data.testcases.length }} 条）</span>
              <div class="tc-bar-acts">
                <button type="button" class="ghost sm" @click="addTestcase(item, true)">+ 示例用例</button>
                <button type="button" class="ghost sm" @click="addTestcase(item, false)">+ 隐藏用例</button>
              </div>
            </div>

            <div v-for="(tc, ti) in item.data.testcases" :key="ti" class="tc-row">
              <div class="tc-row-head">
                <label class="draft-check">
                  <input v-model="tc.sample" type="checkbox" />
                  <span>#{{ ti + 1 }} {{ tc.sample ? '示例用例' : '隐藏用例' }}</span>
                </label>
                <button
                  type="button"
                  class="danger sm"
                  :disabled="item.data.testcases.length <= 1"
                  @click="removeTestcase(item, ti)"
                >删除</button>
              </div>
              <div class="tc-io">
                <textarea v-model="tc.inputData" class="ctrl mono" rows="2" placeholder="输入 (stdin)" />
                <textarea v-model="tc.expectedOutput" class="ctrl mono" rows="2" placeholder="期望输出 (stdout)" />
              </div>
            </div>
          </div>
        </article>
      </div>
    </section>
  </div>
</template>

<style scoped>
.oj-ai-wrap {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.err-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid rgba(248, 113, 113, 0.45);
  background: rgba(248, 113, 113, 0.14);
  color: #fecaca;
  font-size: 13px;
}

.close-btn {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.panel-card {
  padding: 18px 20px;
  border-radius: 16px;
  border: 1px solid var(--divider, rgba(148, 163, 184, 0.2));
  background: var(--glass-bg, rgba(15, 23, 42, 0.6));
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.receipt-card {
  border-color: rgba(52, 211, 153, 0.45);
}

.card-head,
.receipt-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.card-title,
.receipt-head h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}

.card-sub,
.muted {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--text-muted);
}

.dropzone {
  padding: 26px 18px;
  border-radius: 14px;
  border: 1.5px dashed var(--divider, rgba(148, 163, 184, 0.35));
  background: rgba(148, 163, 184, 0.06);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  text-align: center;
}

.dropzone.is-over,
.dropzone.has-file {
  border-color: #34d399;
  background: rgba(52, 211, 153, 0.08);
}

.cfg-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 12px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12.5px;
  color: var(--text-secondary);
}

.field--full {
  grid-column: 1 / -1;
}

.ctrl {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 11px;
  border-radius: 9px;
  border: 1px solid var(--divider, rgba(148, 163, 184, 0.26));
  background: var(--bg-elevated, rgba(15, 23, 42, 0.72));
  color: var(--text-primary);
  font: inherit;
  font-size: 13px;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}

.actions,
.receipt-acts,
.draft-tags,
.tc-bar-acts {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.actions {
  justify-content: flex-end;
}

.primary,
.ghost,
.danger {
  padding: 8px 14px;
  border-radius: 9px;
  font: inherit;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
}

.sm {
  padding: 5px 10px;
  font-size: 12px;
}

.primary {
  border: 1px solid #34d399;
  background: #34d399;
  color: #052e16;
}

.ghost {
  border: 1px solid var(--divider, rgba(148, 163, 184, 0.28));
  background: transparent;
  color: var(--text-secondary);
}

.danger {
  border: 1px solid rgba(248, 113, 113, 0.42);
  background: rgba(248, 113, 113, 0.14);
  color: #f87171;
}

.primary:disabled,
.ghost:disabled,
.danger:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.warn-list {
  margin: 0;
  padding-left: 18px;
  color: #fbbf24;
  font-size: 12.5px;
}

.draft-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.draft-card {
  padding: 14px;
  border-radius: 12px;
  border: 1px solid var(--divider, rgba(148, 163, 184, 0.22));
  background: rgba(15, 23, 42, 0.35);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.draft-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.draft-check {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: 14px;
}

.pill {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.14);
  font-size: 11.5px;
  color: var(--text-secondary);
}

.draft-preview {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--text-secondary);
  white-space: pre-wrap;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.draft-editor {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.tc-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  font-weight: 700;
}

.tc-row {
  padding: 10px;
  border-radius: 10px;
  border: 1px solid var(--divider, rgba(148, 163, 184, 0.2));
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tc-row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.tc-io {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

@media (max-width: 720px) {
  .tc-io {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
