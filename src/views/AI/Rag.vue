<script setup lang="ts">
/**
 * 知识库管理页。替换掉原先写死假数据的占位页。
 *
 * 样式只用 AI/Layout.vue 定义的那套变量（--sb-bg / --text / --text-muted / --border /
 * --sb-hover / --sb-active / --main-bg 以及 --ai-* 扩展变量）。
 *
 * 上传刻意用原生 <input type="file">：拖拽要处理 dragenter/dragover/dragleave 的计数器
 * （子元素进出会误触发 leave），对一个内部功能页不值得。accept 只限制选择器，
 * 真正的白名单校验在后端 rag.ingest.allowed-extensions。
 */
import { computed, nextTick, onMounted, ref } from 'vue'
import JellyRadio, { type JellyRadioItem } from '../../components/JellyRadio.vue'
import SpecularButton from '../../components/button/SpecularButton.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import BorderGlow from '../../components/vuebits/BorderGlow.vue'
import EmptyState from '../../components/practice/EmptyState.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import FolderFloat, { type FolderFloatItem } from '../../components/AI/FolderFloat.vue'
import { useRagKb } from '../../composables/useRagKb'
import { useTheme } from '../../composables/useTheme'
import { requestTurnstileToken } from '../../composables/useTurnstileModal'
import {
  ALLOWED_EXTENSIONS,
  MAX_FILE_BYTES,
  validateFile,
  type DocStatus,
  type RagDoc,
} from '../../api/ragKb'
import { formatDateTime } from '../../utils/datetime'

const kb = useRagKb()
const theme = useTheme()

// ---- 文件夹视图：按 book 字段分组 ----
interface FolderGroup {
  name: string
  docs: RagDoc[]
}

const UNGROUPED = '未分组'

/** 同一个 folder 里文档多时，每片只露首行并截断，避免物理模拟区域被撑爆 */
const LABEL_MAX = 18
const ellipsisLabel = (s: string) => (s.length > LABEL_MAX ? s.slice(0, LABEL_MAX - 1) + '…' : s)

/** 每个文件夹最多展示这么多便签。
 *  matter-js 每个便签是一个刚体，超过 30 个会掉帧；同时多行便签会撑高上方净空。
 *  多出来的用一个「+N 更多」占位点开滚到列表，不进物理模拟。 */
const MAX_ITEMS_PER_FOLDER = 15

const folders = computed<FolderGroup[]>(() => {
  const map = new Map<string, RagDoc[]>()
  for (const d of kb.docs.value) {
    const key = d.book?.trim() || UNGROUPED
    const arr = map.get(key)
    if (arr) arr.push(d)
    else map.set(key, [d])
  }
  return [...map.entries()].map(([name, docs]) => ({ name, docs }))
})

const stats = computed(() => {
  let indexed = 0
  let chunks = 0
  let tokens = 0
  for (const d of kb.docs.value) {
    if (d.status === 'indexed') indexed++
    chunks += d.chunkCount || 0
    tokens += d.tokenCount || 0
  }
  return { total: kb.docs.value.length, indexed, chunks, tokens }
})

/** 便签数量受限：超过上限的归并成一个「+N 更多」占位，value 用 '__more__' 前缀。 */
function buildItems(docs: RagDoc[]): FolderFloatItem[] {
  const head = docs.slice(0, MAX_ITEMS_PER_FOLDER)
  const items: FolderFloatItem[] = head.map(d => ({
    label: ellipsisLabel(d.title || d.fileName),
    value: String(d.id),
  }))
  const more = docs.length - head.length
  if (more > 0) items.push({ label: `+${more} 更多`, value: '__more__' })
  return items
}

/** spread 控制单行能放多少便签。文档多就放宽，避免堆太多行。 */
function spreadOf(docs: RagDoc[]): number {
  const n = Math.min(docs.length, MAX_ITEMS_PER_FOLDER)
  return Math.max(160, Math.min(360, 140 + n * 16))
}

/** 行高来自 FolderFloat.vue 里的 ROW=52，便签向上铺，每多一行就要多留一份净空。 */
const maxRowsAcrossFolders = computed(() => {
  let max = 1
  for (const f of folders.value) {
    const shown = Math.min(f.docs.length, MAX_ITEMS_PER_FOLDER)
    const perRow = Math.max(1, Math.floor(spreadOf(f.docs) / 90))
    max = Math.max(max, Math.ceil(shown / perRow))
  }
  return max
})

const listRef = ref<HTMLElement | null>(null)
async function pickDoc(value: string): Promise<void> {
  if (value === '__more__') {
    listRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    return
  }
  const id = Number(value)
  if (!Number.isFinite(id)) return
  await kb.toggleChunks(id)
  await nextTick()
  const el = listRef.value?.querySelector<HTMLElement>(`[data-doc-id="${id}"]`)
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

// 主题色：FolderFloat 与 AI 工作室曜石星穹 / 雪花石膏冷银视觉统一
const folderPalette = computed(() => {
  const dark = theme.value === 'dark'
  return dark
    ? {
        folderColor: '#232946',
        frontColor: '#373e68',
        paperColor: '#13182a',
        itemColor: '#eef2ff',
        itemTextColor: '#0f172a',
        labelColor: '#f8fafc',
      }
    : {
        folderColor: '#312e81',
        frontColor: '#4f46e5',
        paperColor: '#f8fafc',
        itemColor: '#ffffff',
        itemTextColor: '#0f172a',
        labelColor: '#ffffff',
      }
})

// ---- 本地示例数据（仅前端演示，不写后端）----
let sampleSeq = -1000
function makeSampleDoc(over: Partial<RagDoc>): RagDoc {
  const now = Date.now()
  return {
    id: sampleSeq--,
    fileName: 'sample.md',
    title: '示例文档',
    book: null,
    scope: 'personal',
    ownerName: '我',
    subjectId: 0,
    mimeType: 'text/markdown',
    fileSize: 4096,
    status: 'indexed',
    chunkCount: 12,
    tokenCount: 1800,
    errorMsg: null,
    createTime: now,
    updateTime: now,
    ...over,
  }
}

const SAMPLE_DOCS: RagDoc[] = [
  makeSampleDoc({ id: -1001, fileName: 'ds-overview.md', title: '数据结构概览', book: '《数据结构》', chunkCount: 8, tokenCount: 1200 }),
  makeSampleDoc({ id: -1002, fileName: 'ds-binary-tree.md', title: '二叉树与遍历', book: '《数据结构》', chunkCount: 15, tokenCount: 2400 }),
  makeSampleDoc({ id: -1003, fileName: 'ds-graph.md', title: '图的存储与遍历', book: '《数据结构》', chunkCount: 11, tokenCount: 1900 }),
  makeSampleDoc({ id: -1008, fileName: 'ds-linked-list.md', title: '链表操作', book: '《数据结构》', chunkCount: 6, tokenCount: 900 }),
  makeSampleDoc({ id: -1009, fileName: 'ds-stack-queue.md', title: '栈与队列', book: '《数据结构》', chunkCount: 7, tokenCount: 1000 }),
  makeSampleDoc({ id: -1010, fileName: 'ds-sort.md', title: '排序算法对比', book: '《数据结构》', chunkCount: 12, tokenCount: 1800 }),
  makeSampleDoc({ id: -1011, fileName: 'ds-search.md', title: '查找与哈希', book: '《数据结构》', chunkCount: 9, tokenCount: 1400 }),
  makeSampleDoc({ id: -1012, fileName: 'ds-heap.md', title: '堆与优先队列', book: '《数据结构》', chunkCount: 8, tokenCount: 1200 }),
  makeSampleDoc({ id: -1013, fileName: 'ds-avl.md', title: 'AVL 平衡树', book: '《数据结构》', chunkCount: 10, tokenCount: 1600 }),
  makeSampleDoc({ id: -1014, fileName: 'ds-b-tree.md', title: 'B 树与 B+ 树', book: '《数据结构》', chunkCount: 11, tokenCount: 1700 }),
  makeSampleDoc({ id: -1015, fileName: 'ds-trie.md', title: '字典树', book: '《数据结构》', chunkCount: 6, tokenCount: 800 }),
  makeSampleDoc({ id: -1016, fileName: 'ds-union-find.md', title: '并查集', book: '《数据结构》', chunkCount: 5, tokenCount: 700 }),
  makeSampleDoc({ id: -1017, fileName: 'ds-string-match.md', title: '字符串匹配', book: '《数据结构》', chunkCount: 9, tokenCount: 1300 }),
  makeSampleDoc({ id: -1018, fileName: 'ds-red-black.md', title: '红黑树', book: '《数据结构》', chunkCount: 13, tokenCount: 2000 }),
  makeSampleDoc({ id: -1019, fileName: 'ds-skip-list.md', title: '跳表', book: '《数据结构》', chunkCount: 7, tokenCount: 1100 }),
  makeSampleDoc({ id: -1020, fileName: 'ds-bloom.md', title: '布隆过滤器', book: '《数据结构》', chunkCount: 4, tokenCount: 600 }),
  makeSampleDoc({ id: -1021, fileName: 'ds-lsm.md', title: 'LSM 树', book: '《数据结构》', chunkCount: 10, tokenCount: 1500 }),
  makeSampleDoc({ id: -1004, fileName: 'os-scheduling.md', title: '进程调度算法', book: '《操作系统》', chunkCount: 9, tokenCount: 1500 }),
  makeSampleDoc({ id: -1005, fileName: 'os-memory.md', title: '虚拟内存与分页', book: '《操作系统》', chunkCount: 13, tokenCount: 2100 }),
  makeSampleDoc({ id: -1006, fileName: 'cn-tcp.md', title: 'TCP 三次握手与四次挥手', book: '《计算机网络》', chunkCount: 7, tokenCount: 1100 }),
  makeSampleDoc({ id: -1007, fileName: 'misc-note.md', title: '零散笔记（无书名）', book: null, chunkCount: 3, tokenCount: 500 }),
]

function seedSamples(): void {
  if (kb.docs.value.some(d => d.id < 0)) return
  kb.docs.value = [...SAMPLE_DOCS, ...kb.docs.value]
  kb.notice.value = '已注入本地示例文档（刷新后消失），点文件夹查看效果'
}

// ---- 上传表单 ----
const picked = ref<File | null>(null)
const pickError = ref<string | null>(null)
const scope = ref<'personal' | 'official'>('personal')
const book = ref('')
const title = ref('')

const acceptAttr = computed(() => ALLOWED_EXTENSIONS.map(e => `.${e}`).join(','))

function onPick(e: Event): void {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  picked.value = file
  pickError.value = file ? validateFile(file) : null
  input.value = ''
}

function clearPick(): void {
  picked.value = null
  pickError.value = null
}

async function submit(): Promise<void> {
  const file = picked.value
  if (!file || kb.uploading.value) return
  const bad = validateFile(file)
  if (bad) {
    pickError.value = bad
    return
  }
  const cfToken = await requestTurnstileToken({
    action: 'ai-rag-upload',
    title: '知识库入库安全验证',
    subtitle: '完成人机验证后弹窗将自动关闭并上传向量化文档',
  })
  if (!cfToken) return
  const ok = await kb.upload({
    file,
    scope: scope.value,
    title: title.value || undefined,
    book: book.value || undefined,
    turnstileToken: cfToken,
  })
  if (ok) {
    picked.value = null
    title.value = ''
    book.value = ''
  }
}

// ---- 状态展示 ----
const STATUS_LABEL: Record<DocStatus, string> = {
  pending: '待处理',
  parsing: '解析中',
  chunking: '切片中',
  embedding: '向量化中',
  indexed: '已入库',
  failed: '失败',
}

const FILTER_RADIO_ITEMS: JellyRadioItem[] = [
  { value: 'all', label: '全部' },
  { value: 'indexed', label: '已入库' },
  { value: 'failed', label: '失败' },
  { value: 'embedding', label: '处理中' },
]

const activeFilterKey = computed(() => kb.statusFilter.value || 'all')

function onFilterChange(val: string): void {
  if (val === 'all') {
    kb.setStatusFilter('')
    return
  }
  if (val === 'indexed' || val === 'failed' || val === 'embedding') {
    kb.setStatusFilter(val)
  }
}

function statusLabel(s: DocStatus): string {
  return STATUS_LABEL[s] ?? s
}

/** 能否重放：入库失败的、或一片都没进 ES 的才需要；已成功的重放是空跑 */
function canReindex(d: RagDoc): boolean {
  return d.status === 'failed' || d.status === 'embedding' || d.chunkCount === 0
}

function formatSize(bytes: number | null): string {
  if (bytes == null) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

async function onDelete(d: RagDoc): Promise<void> {
  const label = d.title || d.fileName
  const ok = window.confirm(
    `删除「${label}」？\n\n会同时清掉它在检索索引里的 ${d.chunkCount} 个切片，不可恢复。`
  )
  if (!ok) return
  await kb.remove(d.id)
}

const panelGlow = computed(() =>
  theme.value === 'dark'
    ? { bg: '#0c101d', glowColor: '235 84 70', colors: ['#818cf8', '#38bdf8', '#c084fc'] }
    : { bg: '#ffffff', glowColor: '238 74 56', colors: ['#4f46e5', '#0284c7', '#7c3aed'] }
)

const titleShine = computed(() =>
  theme.value === 'dark'
    ? { color: '#e2e8f0', shineColor: '#818cf8' }
    : { color: '#0f172a', shineColor: '#4f46e5' }
)

const radioPalette = computed(() =>
  theme.value === 'dark'
    ? { chip: 'rgba(255, 255, 255, 0.05)', active: '#818cf8', text: '#94a3b8', activeText: '#09090b' }
    : { chip: 'rgba(15, 23, 42, 0.05)', active: '#4f46e5', text: '#64748b', activeText: '#ffffff' }
)

const uploadBtnStyle = computed(() =>
  theme.value === 'dark'
    ? {
        tint: '#6366f1',
        tintOpacity: 0.42,
        blur: 14,
        textColor: '#ffffff',
        lineColor: '#c7d2fe',
        baseColor: '#4f46e5',
      }
    : {
        tint: '#18181b',
        tintOpacity: 0.94,
        blur: 12,
        textColor: '#ffffff',
        lineColor: '#818cf8',
        baseColor: '#3f3f46',
      }
)

onMounted(async () => {
  await kb.reload()
  if (kb.docs.value.length === 0) seedSamples()
})
</script>

<template>
  <section class="kb">
    <div class="kb-container">
      <!-- ============ 顶部 Hero 概览卡 ============ -->
      <BorderGlow
        :background-color="panelGlow.bg"
        :glow-color="panelGlow.glowColor"
        :colors="panelGlow.colors"
        :border-radius="22"
        :glow-radius="34"
        :glow-intensity="theme === 'dark' ? 0.82 : 0.56"
        :fill-opacity="theme === 'dark' ? 0.28 : 0.16"
        class-name="kb-panel"
      >
        <header class="head">
          <div class="head-top">
            <div class="head-text">
              <span class="eyebrow">KNOWLEDGE ENGINE · RAG</span>
              <h1 class="title">
                <ShinyText
                  text="知识库"
                  :color="titleShine.color"
                  :shine-color="titleShine.shineColor"
                  :speed="3.4"
                  :spread="112"
                />
              </h1>
              <p class="desc">
                上传的文档会切片、向量化并写入检索索引；对话时开启「知识库增强（RAG）」即可引用这些资料并看到出处。
                目前支持 {{ ALLOWED_EXTENSIONS.join(' / ') }}，单文件不超过 {{ MAX_FILE_BYTES / 1024 / 1024 }}MB。
              </p>
            </div>
            <div class="head-actions">
              <button class="ghost" type="button" @click="seedSamples">生成示例</button>
              <button class="ghost" type="button" :disabled="kb.loading.value" @click="kb.reload()">
                {{ kb.loading.value ? '加载中…' : '刷新' }}
              </button>
            </div>
          </div>

          <div class="telemetry">
            <div class="metric">
              <span class="metric-label">当前文档</span>
              <span class="metric-val">{{ stats.total }}</span>
            </div>
            <div class="metric">
              <span class="metric-label">已入库</span>
              <span class="metric-val tone-ok">{{ stats.indexed }}</span>
            </div>
            <div class="metric">
              <span class="metric-label">索引切片</span>
              <span class="metric-val">{{ stats.chunks.toLocaleString() }}</span>
            </div>
            <div class="metric">
              <span class="metric-label">总 Tokens</span>
              <span class="metric-val">{{ stats.tokens.toLocaleString() }}</span>
            </div>
          </div>
        </header>
      </BorderGlow>

      <!-- ============ 上传区 ============ -->
      <BorderGlow
        :background-color="panelGlow.bg"
        :glow-color="panelGlow.glowColor"
        :colors="panelGlow.colors"
        :border-radius="20"
        :glow-radius="30"
        :glow-intensity="theme === 'dark' ? 0.72 : 0.48"
        :fill-opacity="theme === 'dark' ? 0.22 : 0.14"
        class-name="kb-panel"
      >
        <form class="upload" @submit.prevent="submit">
          <div class="section-head">
            <span class="section-eyebrow">INGESTION PIPELINE</span>
            <h2 class="section-title">上传文档并入库</h2>
          </div>

          <div class="pick-row">
            <label class="pick" :data-picked="picked ? '' : undefined">
              <input type="file" :accept="acceptAttr" :disabled="kb.uploading.value" @change="onPick" />
              <svg class="pick-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              <span>{{ picked ? picked.name : '点击选择本地文档（txt / md 等）' }}</span>
            </label>
            <button v-if="picked" class="ghost" type="button" @click="clearPick">清除</button>
            <span v-if="picked" class="size">{{ formatSize(picked.size) }}</span>
          </div>

          <p v-if="pickError" class="pick-error">{{ pickError }}</p>

          <div class="fields">
            <label class="field">
              <span class="field-label">归属</span>
              <select v-model="scope" :disabled="kb.uploading.value">
                <option value="personal">个人库（仅自己可见）</option>
                <option value="official">官方库（所有人可见，需管理员）</option>
              </select>
            </label>
            <label class="field">
              <span class="field-label">书名 / 课程名</span>
              <input v-model="book" type="text" placeholder="选填，如《数据结构》" :disabled="kb.uploading.value" />
            </label>
            <label class="field">
              <span class="field-label">标题</span>
              <input v-model="title" type="text" placeholder="选填，默认取正文首行" :disabled="kb.uploading.value" />
            </label>
          </div>

          <div class="submit-row">
            <SpecularButton
              type="submit"
              size="sm"
              :radius="999"
              :tint="uploadBtnStyle.tint"
              :tint-opacity="uploadBtnStyle.tintOpacity"
              :blur="uploadBtnStyle.blur"
              :text-color="uploadBtnStyle.textColor"
              :line-color="uploadBtnStyle.lineColor"
              :base-color="uploadBtnStyle.baseColor"
              :intensity="1.05"
              :shine-size="14"
              :shine-fade="40"
              :thickness="1.1"
              :speed="0.38"
              follow-mouse
              :proximity="220"
              :auto-animate="false"
              :disabled="!picked || !!pickError || kb.uploading.value"
            >
              {{ kb.uploading.value ? '入库中，请稍候…' : '上传并入库' }}
            </SpecularButton>
            <span v-if="kb.uploading.value" class="hint">要向量化全部切片，文件大时可能需要几十秒</span>
          </div>
        </form>
      </BorderGlow>

      <ErrorBar v-if="kb.error.value" :message="kb.error.value" @dismiss="kb.error.value = null" />

      <div v-if="kb.notice.value" class="notice" role="status">
        <span class="notice-dot" aria-hidden="true" />
        <span class="notice-text">{{ kb.notice.value }}</span>
        <button class="notice-x" type="button" aria-label="关闭提示" @click="kb.notice.value = null">×</button>
      </div>

      <!-- ============ 筛选条 ============ -->
      <div class="filter-bar">
        <JellyRadio
          :items="FILTER_RADIO_ITEMS"
          :value="activeFilterKey"
          aria-label="按入库状态筛选文档"
          size="sm"
          :gap="6"
          :radius="999"
          :chip-color="radioPalette.chip"
          :active-color="radioPalette.active"
          :text-color="radioPalette.text"
          :active-text-color="radioPalette.activeText"
          :swell="0.08"
          :barge="3"
          :jelly="0.85"
          @change="onFilterChange"
        />
        <span class="filter-count">共 {{ kb.docs.value.length }} 条记录</span>
      </div>

      <!-- ============ 文件夹视图 ============ -->
      <BorderGlow
        v-if="folders.length"
        :background-color="panelGlow.bg"
        :glow-color="panelGlow.glowColor"
        :colors="panelGlow.colors"
        :border-radius="20"
        :glow-radius="30"
        :glow-intensity="theme === 'dark' ? 0.7 : 0.45"
        :fill-opacity="theme === 'dark' ? 0.2 : 0.12"
        class-name="kb-panel folder-panel"
      >
        <div class="folders">
          <div class="folders-head">
            <div>
              <span class="section-eyebrow">INTERACTIVE SHELF</span>
              <p class="folders-title">按书 / 课程分组 · 点击文件夹展开便签并跳转定位</p>
            </div>
            <span class="folder-count">{{ folders.length }} 个分组</span>
          </div>
          <div
            class="folder-grid"
            :style="{ paddingTop: `${60 + maxRowsAcrossFolders * 52}px` }"
          >
            <FolderFloat
              v-for="f in folders"
              :key="f.name"
              :label="f.name"
              :items="buildItems(f.docs)"
              trigger="click"
              :close-on-select="false"
              :spread="spreadOf(f.docs)"
              :folder-color="folderPalette.folderColor"
              :front-color="folderPalette.frontColor"
              :paper-color="folderPalette.paperColor"
              :item-color="folderPalette.itemColor"
              :item-text-color="folderPalette.itemTextColor"
              :label-color="folderPalette.labelColor"
              @select="pickDoc"
            />
          </div>
        </div>
      </BorderGlow>

      <!-- ============ 列表 ============ -->
      <EmptyState
        v-if="!kb.loading.value && kb.docs.value.length === 0"
        title="还没有文档"
        :hint="kb.statusFilter.value
          ? '当前筛选条件下没有文档，换个条件试试。'
          : '上传一份 txt 或 Markdown，几分钟就能在对话里引用它。'"
      />

      <ul v-else ref="listRef" class="list">
        <li v-for="d in kb.docs.value" :key="d.id" class="row" :data-doc-id="d.id">
          <div class="main-col">
            <p class="line1">
              <span class="badge" :data-status="d.status">{{ statusLabel(d.status) }}</span>
              <span class="scope-tag">{{ d.scope === 'official' ? '官方库' : '个人库' }}</span>
              <span v-if="d.book" class="book-tag ellipsis">{{ d.book }}</span>
            </p>
            <p class="name">{{ d.title || d.fileName }}</p>
            <p class="meta">
              {{ d.fileName }} · {{ formatSize(d.fileSize) }}
              · {{ d.chunkCount }} 片 / {{ d.tokenCount }} tokens
              · {{ formatDateTime(d.updateTime) }}
            </p>
            <p v-if="d.status === 'failed' && d.errorMsg" class="fail-reason">{{ d.errorMsg }}</p>
          </div>

          <div class="acts">
            <button class="ghost" type="button" @click="kb.toggleChunks(d.id)">
              {{ kb.expandedId.value === d.id ? '收起切片' : '查看切片' }}
            </button>
            <button v-if="canReindex(d)" class="ghost" type="button" @click="kb.reindex(d.id)">重放</button>
            <button class="danger" type="button" @click="onDelete(d)">删除</button>
          </div>

          <!-- 切片明细：排查「为什么这段话没被检索到」时看这里 -->
          <div v-if="kb.expandedId.value === d.id" class="chunks">
            <p v-if="kb.chunksLoading.value" class="chunks-note">加载中…</p>
            <template v-else>
              <div v-for="c in kb.chunksOf.value" :key="c.id" class="chunk">
                <p class="chunk-head">
                  <span class="chunk-seq">#{{ c.seq }}</span>
                  <span class="chunk-status" :data-status="c.indexStatus">{{ c.indexStatus }}</span>
                  <span>{{ c.tokenCount ?? 0 }} tokens</span>
                  <span v-if="c.pageNo">第 {{ c.pageNo }} 页</span>
                </p>
                <p v-if="c.chapterPath" class="chunk-path">{{ c.chapterPath }}</p>
                <pre class="chunk-body">{{ c.content }}</pre>
              </div>
              <p v-if="kb.chunksOf.value.length === 0" class="chunks-note">没有切片</p>
            </template>
          </div>
        </li>
      </ul>

      <footer v-if="kb.docs.value.length" class="pager">
        <button class="ghost" type="button" :disabled="!kb.canPrev.value" @click="kb.goPrev()">上一页</button>
        <span class="page-no">第 {{ kb.pageNo.value }} 页</span>
        <button class="ghost" type="button" :disabled="!kb.canNext.value" @click="kb.goNext()">下一页</button>
      </footer>
    </div>
  </section>
</template>

<style scoped>
.kb {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 28px 44px;
  scrollbar-width: thin;
}

.kb-container {
  max-width: 960px;
  margin-inline: auto;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.kb-panel {
  width: 100%;
}

.kb-panel :deep(.border-glow-inner) {
  overflow: visible;
}

.head {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px 24px;
}

.head-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.head-text {
  flex: 1;
  min-width: 240px;
}

.eyebrow,
.section-eyebrow {
  display: block;
  margin-bottom: 4px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
  color: var(--ai-accent);
}

.head-actions {
  display: flex;
  gap: 8px;
  flex: none;
}

.title {
  margin: 0 0 6px;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.15;
}

.desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.65;
  color: var(--text-muted);
}

.telemetry {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
}

.metric {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--ai-surface-2, var(--main-bg));
}

.metric-label {
  font-size: 11px;
  color: var(--text-muted);
}

.metric-val {
  font-size: 18px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--text);
}

.metric-val.tone-ok {
  color: #10b981;
}

.section-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.section-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}

.upload {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 22px;
}

.pick-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex-wrap: wrap;
}

.pick {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border: 1px dashed var(--border-strong, var(--border));
  border-radius: 12px;
  background: var(--ai-surface-2, var(--main-bg));
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  color: var(--text);
  min-width: 0;
  overflow: hidden;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}

.pick:hover {
  background: var(--sb-hover);
  border-color: var(--ai-accent);
}

.pick[data-picked] {
  border-style: solid;
  border-color: color-mix(in srgb, var(--ai-accent) 48%, transparent);
  background: var(--ai-accent-soft);
}

.pick-icon {
  flex: none;
  color: var(--ai-accent);
}

.pick input {
  display: none;
}

.pick span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 340px;
}

.size {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--ai-surface-2, var(--sb-hover));
  border: 1px solid var(--border);
  font-size: 11.5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--text-muted);
  flex: none;
}

.pick-error {
  margin: 0;
  font-size: 12px;
  color: var(--p-error-fg, #e5484d);
}

.fields {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.field-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted);
}

.field select,
.field input {
  padding: 9px 11px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--ai-surface-2, var(--main-bg));
  color: var(--text);
  font: inherit;
  font-size: 13px;
  outline: none;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.field select:focus,
.field input:focus {
  border-color: var(--ai-accent);
  box-shadow: 0 0 0 3px var(--ai-accent-soft);
}

.submit-row {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  padding-top: 2px;
}

.hint {
  font-size: 12px;
  color: var(--text-muted);
}

.notice {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 14px;
  border-radius: 12px;
  font-size: 13px;
  background: rgba(16, 185, 129, 0.12);
  border: 1px solid rgba(16, 185, 129, 0.28);
  color: var(--text);
}

.notice-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #10b981;
  flex: none;
}

.notice-text {
  flex: 1;
  min-width: 0;
}

.notice-x {
  flex: none;
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: inherit;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.notice-x:hover {
  background: var(--sb-hover);
}

.filter-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.filter-count {
  font-size: 12px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

/* ===================== 文件夹视图 ===================== */
.folders {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px 22px 20px;
}

.folders-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.folders-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text);
}

.folder-count {
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--ai-surface-2, var(--sb-hover));
  font-size: 11.5px;
  color: var(--text-muted);
}

.folder-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 28px 36px;
  padding-bottom: 12px;
  align-items: flex-start;
}

.list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
  padding: 15px 18px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--sb-bg);
  backdrop-filter: blur(12px);
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.row:hover {
  border-color: var(--border-strong, var(--border));
}

.main-col {
  flex: 1;
  min-width: 0;
}

.line1 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 6px;
  font-size: 11.5px;
  color: var(--text-muted);
  min-width: 0;
  flex-wrap: wrap;
}

.ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.badge {
  flex: none;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: var(--sb-active);
  color: var(--text);
}

.badge[data-status="indexed"] {
  background: rgba(16, 185, 129, 0.16);
  color: #10b981;
}

.badge[data-status="failed"] {
  background: rgba(239, 68, 68, 0.16);
  color: #ef4444;
}

.badge[data-status="embedding"],
.badge[data-status="parsing"],
.badge[data-status="chunking"],
.badge[data-status="pending"] {
  background: rgba(56, 189, 248, 0.16);
  color: #38bdf8;
}

.scope-tag,
.book-tag {
  padding: 1.5px 8px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--ai-surface-2, transparent);
}

.name {
  margin: 0 0 4px;
  font-size: 14.5px;
  font-weight: 600;
  color: var(--text);
}

.meta {
  margin: 0;
  font-size: 12px;
  color: var(--text-muted);
}

.fail-reason {
  margin: 8px 0 0;
  padding: 7px 11px;
  border-radius: 9px;
  font-size: 12px;
  background: var(--p-error-bg);
  color: var(--p-error-fg);
}

.acts {
  display: flex;
  gap: 7px;
  flex: none;
  flex-wrap: wrap;
}

.ghost,
.danger {
  padding: 6px 13px;
  border-radius: 999px;
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  border: 1px solid var(--border);
  background: var(--ai-surface-2, transparent);
  color: var(--text);
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.ghost:hover:not(:disabled) {
  background: var(--sb-hover);
  border-color: var(--border-strong, var(--border));
}

.danger {
  color: #ef4444;
  border-color: rgba(239, 68, 68, 0.28);
}

.danger:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.12);
}

.ghost:disabled {
  opacity: 0.45;
  cursor: default;
}

.chunks {
  flex: 1 0 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
  min-width: 0;
}

.chunks-note {
  margin: 0;
  font-size: 12px;
  color: var(--text-muted);
}

.chunk {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.chunk-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin: 0;
  font-size: 11px;
  color: var(--text-muted);
}

.chunk-seq {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-weight: 700;
  color: var(--ai-accent);
}

.chunk-status[data-status="indexed"] {
  color: #10b981;
}

.chunk-status[data-status="pending"],
.chunk-status[data-status="embedded"] {
  color: #38bdf8;
}

.chunk-status[data-status="failed"] {
  color: #ef4444;
}

.chunk-path {
  margin: 0;
  font-size: 11px;
  color: var(--text-muted);
}

.chunk-body {
  margin: 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--main-bg);
  border: 1px solid var(--border);
  color: var(--text);
  font-size: 12px;
  line-height: 1.65;
  font-family: inherit;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 170px;
  overflow-y: auto;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding-top: 4px;
}

.page-no {
  font-size: 12px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

@media (max-width: 820px) {
  .telemetry {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .fields {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 767px) {
  .kb {
    padding: 10px 14px 32px;
  }

  .head,
  .upload,
  .folders {
    padding: 16px;
  }

  .row {
    align-items: flex-start;
  }

  .acts {
    width: 100%;
  }
}
</style>
