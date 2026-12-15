<!-- src/components/practice/manage/ImportPanel.vue -->
<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  ALLOWED_IMPORT_EXTENSIONS,
  downloadImportTemplate,
  validateImportFile,
  type ImportResult,
  type MySubject,
  type UploadImportPayload,
} from '../../../api/practice/manage'
import { errorText } from '../../../api/practice/errors'

const props = defineProps<{
  subjects: MySubject[]
  uploading: boolean
  lastImport: ImportResult | null
}>()

const emit = defineEmits<{
  upload: [payload: UploadImportPayload]
  goDrill: [subjectId: number]
  viewBatchQuestions: [batchId: number, subjectId: number]
  viewPapers: [subjectId: number]
  shareSubject: [subjectId: number]
}>()

const picked = ref<File | null>(null)
const pickError = ref<string | null>(null)
const templateError = ref<string | null>(null)
const downloadingFmt = ref<string | null>(null)
const showGuide = ref(false)

/** '__new__' 表示在上传时直接创建一个新的个人科目 */
const targetMode = ref<string>('__new__')
const newSubjectName = ref('')
const generatePaper = ref(false)
const paperTitle = ref('')
const durationMinutes = ref(60)
const defaultScore = ref(5)

const acceptAttr = computed(() => ALLOWED_IMPORT_EXTENSIONS.map(ext => `.${ext}`).join(','))

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

function onPick(e: Event): void {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  picked.value = file
  pickError.value = file ? validateImportFile(file) : null
  if (file && !newSubjectName.value.trim()) {
    const dot = file.name.lastIndexOf('.')
    newSubjectName.value = dot > 0 ? file.name.slice(0, dot) : file.name
  }
  if (file && !paperTitle.value.trim()) {
    const dot = file.name.lastIndexOf('.')
    paperTitle.value = dot > 0 ? file.name.slice(0, dot) : file.name
  }
  input.value = ''
}

function clearFile(): void {
  picked.value = null
  pickError.value = null
}

async function downloadTpl(fmt: 'md' | 'txt' | 'docx'): Promise<void> {
  templateError.value = null
  downloadingFmt.value = fmt
  try {
    await downloadImportTemplate(fmt)
  } catch (err) {
    templateError.value = errorText(err) ?? '模板下载失败'
  } finally {
    downloadingFmt.value = null
  }
}

function submit(): void {
  const file = picked.value
  if (!file || props.uploading) return
  const bad = validateImportFile(file)
  if (bad) {
    pickError.value = bad
    return
  }
  const subjectId = targetMode.value === '__new__' ? null : Number(targetMode.value)
  emit('upload', {
    file,
    subjectId: Number.isFinite(subjectId) ? subjectId : null,
    newSubjectName: targetMode.value === '__new__' ? newSubjectName.value.trim() : undefined,
    generatePaper: generatePaper.value,
    paperTitle: generatePaper.value ? paperTitle.value.trim() : undefined,
    durationMinutes: generatePaper.value ? durationMinutes.value : undefined,
    defaultScore: generatePaper.value ? defaultScore.value : undefined,
  })
}
</script>

<template>
  <div class="import-wrap">
    <!-- 模板与格式说明 -->
    <section class="card glass-lite">
      <div class="card-head">
        <div>
          <h2 class="card-title">上传文档自动生成题库</h2>
          <p class="card-sub">
            支持 <strong>.md / .txt / .docx / .doc</strong>（≤ 10MB），本地规则解析 5 类题型并直接落库，可同步打包为个人套卷。
          </p>
        </div>
        <button class="ghost" type="button" @click="showGuide = !showGuide">
          {{ showGuide ? '收起格式说明' : '查看格式说明' }}
        </button>
      </div>

      <div class="tpl-bar">
        <span class="tpl-label">下载标准示例模板：</span>
        <button class="chip" type="button" :disabled="downloadingFmt !== null" @click="downloadTpl('md')">
          {{ downloadingFmt === 'md' ? '下载中…' : 'Markdown (.md)' }}
        </button>
        <button class="chip" type="button" :disabled="downloadingFmt !== null" @click="downloadTpl('txt')">
          {{ downloadingFmt === 'txt' ? '下载中…' : '纯文本 (.txt)' }}
        </button>
        <button class="chip" type="button" :disabled="downloadingFmt !== null" @click="downloadTpl('docx')">
          {{ downloadingFmt === 'docx' ? '下载中…' : 'Word (.docx)' }}
        </button>
      </div>
      <p v-if="templateError" class="inline-err">{{ templateError }}</p>

      <pre v-if="showGuide" class="guide-box"># 一、单选题
1. [单选] Java 中以下哪个不是基本数据类型？
A. int
B. boolean
C. String
D. double
答案：C
解析：String 是引用类型。
难度：简单
标签：Java, 基础
分值：5

# 多选答案示例：AC（或 A,C） ｜ 判断答案示例：正确 / 错误 / true / false
# 填空答案示例：JVM/Java虚拟机 | GC/垃圾回收（| 分多空，/ 分同义词）</pre>

      <!-- 文件选择与目标配置 -->
      <div class="form-grid">
        <div class="field field--full">
          <label class="label">1. 选择题库文件</label>
          <div class="file-row">
            <label class="pick-btn">
              <input type="file" :accept="acceptAttr" hidden @change="onPick" />
              {{ picked ? '重新选择文件' : '选择 md / txt / word 文件' }}
            </label>
            <span v-if="picked" class="file-meta">
              {{ picked.name }}（{{ formatSize(picked.size) }}）
              <button class="link-btn" type="button" @click="clearFile">清除</button>
            </span>
            <span v-else class="hint">尚未选择文件</span>
          </div>
          <p v-if="pickError" class="inline-err">{{ pickError }}</p>
        </div>

        <div class="field">
          <label class="label">2. 目标个人科目</label>
          <select v-model="targetMode" class="ctrl">
            <option value="__new__">+ 上传时自动新建个人科目</option>
            <option v-for="s in subjects" :key="s.id" :value="String(s.id)">
              {{ s.name }}（现有 {{ s.questionCount }} 题）
            </option>
          </select>
        </div>

        <div v-if="targetMode === '__new__'" class="field">
          <label class="label">新科目名称</label>
          <input
            v-model="newSubjectName"
            class="ctrl"
            type="text"
            maxlength="64"
            placeholder="留空则默认使用文件名"
          />
        </div>

        <div class="field field--full">
          <label class="check-row">
            <input v-model="generatePaper" type="checkbox" />
            <span>同步一键打包生成个人套卷（<code>qb_paper</code>）</span>
          </label>
        </div>

        <template v-if="generatePaper">
          <div class="field">
            <label class="label">套卷标题</label>
            <input
              v-model="paperTitle"
              class="ctrl"
              type="text"
              maxlength="200"
              placeholder="留空默认使用文件名"
            />
          </div>
          <div class="field">
            <label class="label">考试时长（分钟）</label>
            <input v-model.number="durationMinutes" class="ctrl" type="number" min="1" max="600" />
          </div>
          <div class="field">
            <label class="label">默认单题分值（文档未标分值时使用）</label>
            <input v-model.number="defaultScore" class="ctrl" type="number" min="0.5" max="1000" step="0.5" />
          </div>
        </template>
      </div>

      <div class="actions">
        <button
          class="primary"
          type="button"
          :disabled="!picked || Boolean(pickError) || uploading"
          @click="submit"
        >
          {{ uploading ? '正在解析并写入数据库…' : '上传并写入个人题库' }}
        </button>
      </div>
    </section>

    <!-- 最近一次导入结果反馈 -->
    <section v-if="lastImport" class="card glass-lite result-card">
      <div class="card-head">
        <div>
          <h3 class="card-title">最近一次导入结果 · {{ lastImport.fileName }}</h3>
          <p class="card-sub">
            目标科目：<strong>{{ lastImport.subjectName }}</strong>
            · 共识别 {{ lastImport.totalParsed }} 块
            · <span class="ok">成功入库 {{ lastImport.importedCount }} 题</span>
            <span v-if="lastImport.skippedCount > 0" class="warn">
              · 跳过 {{ lastImport.skippedCount }} 块
            </span>
            <span v-if="lastImport.paperId">
              · 已生成套卷《{{ lastImport.paperTitle }}》
            </span>
          </p>
        </div>
        <div class="result-acts">
          <button class="primary" type="button" @click="emit('goDrill', lastImport.subjectId)">
            去刷这批题
          </button>
          <button
            class="share-cta"
            type="button"
            @click="emit('shareSubject', lastImport.subjectId)"
          >
            ↑ 上传至公共题库
          </button>
          <button
            class="ghost"
            type="button"
            @click="emit('viewBatchQuestions', lastImport.batchId, lastImport.subjectId)"
          >
            管理本批题目
          </button>
          <button
            v-if="lastImport.paperId"
            class="ghost"
            type="button"
            @click="emit('viewPapers', lastImport.subjectId)"
          >
            查看生成套卷
          </button>
        </div>
      </div>

      <div v-if="lastImport.warnings.length > 0" class="warnings">
        <p class="warn-title">解析跳过 / 提示明细（{{ lastImport.warnings.length }} 条）：</p>
        <ul>
          <li v-for="(w, i) in lastImport.warnings" :key="i">{{ w }}</li>
        </ul>
      </div>
    </section>
  </div>
</template>

<style scoped>
.import-wrap { display: flex; flex-direction: column; gap: 14px; }
.card {
  padding: 16px; border: 1px solid var(--divider); border-radius: 12px;
  display: flex; flex-direction: column; gap: 14px;
}
.card-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
.card-title { margin: 0; font-size: 15px; font-weight: 600; }
.card-sub { margin: 4px 0 0; font-size: 12px; color: var(--text-muted); }
.tpl-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.tpl-label { font-size: 12px; color: var(--text-muted); }
.chip {
  padding: 5px 11px; border: 1px solid var(--divider); border-radius: 999px;
  background: var(--p-idle); color: var(--text-secondary); font: inherit; font-size: 12px; cursor: pointer;
}
.chip:hover { border-color: var(--glass-border-strong); color: var(--text-primary); }
.guide-box {
  margin: 0; padding: 12px; border-radius: 10px; border: 1px solid var(--divider);
  background: var(--bg-elevated); color: var(--text-secondary);
  font-size: 12px; line-height: 1.55; overflow-x: auto; white-space: pre-wrap;
}
.form-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
.field { display: flex; flex-direction: column; gap: 6px; }
.field--full { grid-column: 1 / -1; }
.label { font-size: 12px; color: var(--text-secondary); font-weight: 500; }
.ctrl {
  padding: 8px 10px; border: 1px solid var(--divider); border-radius: 8px;
  background: var(--p-idle); color: var(--text-primary); font: inherit;
}
.file-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.pick-btn {
  display: inline-flex; align-items: center; padding: 8px 14px; border-radius: 9px;
  border: 1px dashed var(--glass-border-strong); background: var(--glass-bg);
  color: var(--text-primary); cursor: pointer; font-weight: 500;
}
.file-meta { font-size: 13px; color: var(--text-primary); display: flex; align-items: center; gap: 8px; }
.hint { font-size: 12px; color: var(--text-muted); }
.link-btn {
  border: 0; background: transparent; color: var(--p-wrong); font: inherit; font-size: 12px; cursor: pointer;
}
.check-row { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; color: var(--text-primary); }
.actions { display: flex; justify-content: flex-end; }
.ghost, .primary {
  padding: 8px 14px; border-radius: 9px; font: inherit; cursor: pointer;
  border: 1px solid var(--divider); background: var(--p-idle); color: var(--text-secondary);
}
.primary { background: var(--primary-500); border-color: var(--primary-500); color: var(--primary-contrast); }
.share-cta {
  padding: 8px 14px; border-radius: 9px; font: inherit; font-weight: 650; cursor: pointer;
  border: 1px solid rgba(2, 132, 199, 0.4); background: rgba(2, 132, 199, 0.12); color: #0284c7;
}
:global(.practice-shell.dark) .share-cta {
  border-color: rgba(56, 189, 248, 0.48); background: rgba(56, 189, 248, 0.16); color: #38bdf8;
}
.primary:disabled, .ghost:disabled { opacity: .55; cursor: default; }
.inline-err { margin: 0; font-size: 12px; color: var(--p-wrong); }
.result-card { border-color: var(--glass-border-strong); }
.result-acts { display: flex; gap: 8px; flex-wrap: wrap; }
.ok { color: var(--p-correct); font-weight: 600; }
.warn { color: var(--p-pending); font-weight: 600; }
.warnings {
  padding: 10px 12px; border-radius: 8px; background: var(--p-error-bg); color: var(--p-error-fg);
  font-size: 12px;
}
.warn-title { margin: 0 0 6px; font-weight: 600; }
.warnings ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 3px; }
</style>
