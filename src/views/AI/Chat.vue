<script setup lang="ts">
import { computed, h, onMounted, ref, watch } from 'vue'
import { Attachment01Icon, File02Icon } from '@hugeicons/core-free-icons'
import type { IconArray } from '@hugeicons/vue'
import {
  AI_IMPORT_MAX_QUESTION_PRESETS,
  fetchAiImportSubjects,
  validateAiImportFile,
  type PersonalSubjectOption,
} from '../../api/aiQuestionImport'
import MessageItem from '../../components/AI/MessageItem.vue'
import PromptBar from '../../components/AI/PromptBar.vue'
import type { PromptBarSendDetail, PromptBarSource } from '../../components/AI/PromptBar.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import BorderGlow from '../../components/vuebits/BorderGlow.vue'
import CrystalizedBall from '../../components/vuebits/CrystalizedBall.vue'
import MagicBento, { type MagicBentoItem } from '../../components/vuebits/MagicBento.vue'
import { useChat } from '../../composables/useChat'
import { useMinimalMode } from '../../composables/useMinimalMode'
import { useSubjects } from '../../composables/useSubjects'
import { useTheme } from '../../composables/useTheme'
import { requestTurnstileToken } from '../../composables/useTurnstileModal'

const theme = useTheme()
const { isMinimalActive } = useMinimalMode()
const chat = useChat()
const { reload: reloadPracticeSubjects } = useSubjects()

let pendingTurnstileToken: string | null = null

// useChat 返回的是「装着 ref 的普通对象」：模板里只有顶层 ref 会自动解构，
// chat.messages 是嵌套属性，所以一次性解构出来用，避免 .value 与不解构混写。
const { catalog, catalogError, messages, sending, errorText, useRag } = chat

const scroller = ref<HTMLElement | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const isDraggingFile = ref(false)
let dragDepth = 0

// ---- 输入框附带文件（支持拖入或点击 + 上传，AI 直接分析并经 MCP 入库） ----
const pendingFile = ref<File | null>(null)
const fileMode = ref<'bank' | 'chat'>('bank')
const fileWarning = ref('')
const personalSubjects = ref<PersonalSubjectOption[]>([])
const targetSubjectValue = ref<string>('new')
const customSubjectName = ref('')
const targetMaxQuestions = ref<number>(0)

const promptSources: PromptBarSource[] = [
  {
    key: 'file-bank',
    name: '上传文件 · AI 分析入个人题库',
    description: '支持 PDF / Word / MD / TXT，自动经 MCP 存入数据库',
    icon: File02Icon as IconArray,
    attach: true,
  },
  {
    key: 'file-chat',
    name: '上传文件 · 读取内容自由对话',
    description: '提取文档正文注入本轮对话进行答疑与总结',
    icon: Attachment01Icon as IconArray,
    attach: true,
  },
]

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function fileExtBadge(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot >= 0 && dot < name.length - 1 ? name.slice(dot + 1).toUpperCase() : 'FILE'
}

async function loadPersonalSubjects(): Promise<void> {
  try {
    const resp = await fetchAiImportSubjects()
    personalSubjects.value = resp.subjects
  } catch {
    // 刷题服务离线时静默保留新建模式
  }
}

function stageFile(file: File | null, preferredMode?: 'bank' | 'chat'): void {
  fileWarning.value = ''
  if (!file) return
  const err = validateAiImportFile(file)
  if (err) {
    fileWarning.value = err
    return
  }
  pendingFile.value = file
  if (preferredMode) fileMode.value = preferredMode
  if (!customSubjectName.value.trim()) {
    const dot = file.name.lastIndexOf('.')
    customSubjectName.value = (dot > 0 ? file.name.slice(0, dot) : file.name).slice(0, 48)
  }
  if (!personalSubjects.value.length) {
    void loadPersonalSubjects()
  }
}

function clearPendingFile(): void {
  pendingFile.value = null
  fileWarning.value = ''
  customSubjectName.value = ''
}

function triggerFilePicker(mode: 'bank' | 'chat' = 'bank'): void {
  fileMode.value = mode
  fileInputRef.value?.click()
}

function onFileInputChange(e: Event): void {
  const input = e.target as HTMLInputElement
  stageFile(input.files?.[0] ?? null)
  input.value = ''
}

function hasDraggedFiles(e: DragEvent): boolean {
  const types = e.dataTransfer?.types
  if (!types) return false
  return Array.from(types).includes('Files')
}

function onDragEnter(e: DragEvent): void {
  if (!hasDraggedFiles(e)) return
  e.preventDefault()
  dragDepth += 1
  isDraggingFile.value = true
}

function onDragOver(e: DragEvent): void {
  if (!hasDraggedFiles(e)) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
  isDraggingFile.value = true
}

function onDragLeave(e: DragEvent): void {
  if (!hasDraggedFiles(e)) return
  e.preventDefault()
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) isDraggingFile.value = false
}

function onDropFile(e: DragEvent): void {
  e.preventDefault()
  dragDepth = 0
  isDraggingFile.value = false
  const file = e.dataTransfer?.files?.[0] ?? null
  if (file) stageFile(file, 'bank')
}

const promptColors = computed(() =>
  theme.value === 'light'
    ? {
        background: '#ffffff',
        color: '#0f172a',
        menuBackground: '#ffffff',
        sparkColor: '#4f46e5',
      }
    : {
        background: '#0e1222',
        color: '#f1f5f9',
        menuBackground: '#131930',
        sparkColor: '#818cf8',
      }
)

const promptGlow = computed(() =>
  theme.value === 'dark'
    ? { bg: '#0e1222', glowColor: '235 86 72', colors: ['#818cf8', '#38bdf8', '#c084fc'] }
    : { bg: '#ffffff', glowColor: '238 78 58', colors: ['#4f46e5', '#0284c7', '#7c3aed'] }
)

const orbColor = computed(() => (theme.value === 'dark' ? '#818cf8' : '#4f46e5'))

const greetingShine = computed(() =>
  theme.value === 'dark'
    ? { color: '#e2e8f0', shineColor: '#818cf8' }
    : { color: '#0f172a', shineColor: '#4f46e5' }
)

/**
 * #1 的目录必须显式喂给 PromptBar：它自带的 DEFAULT_MODELS 是 gpt-5.5 那类演示值，
 * 不传的话用户选到的模型是假的，发出去只会被后端拒成「不支持的模型」。
 * sources/commands 同理留空 —— @ 菜单里的「Photos & files / Sales data」都不存在。
 */
const barModels = computed(() =>
  (catalog.value?.models ?? []).map(m => ({ key: m.key, name: m.name, tag: m.tag }))
)
const barEfforts = computed(() => catalog.value?.efforts ?? [])
const defaultModel = computed(() => catalog.value?.defaultModel ?? '')
const defaultEffort = computed(() => catalog.value?.defaultEffort ?? '')
const hasMessages = computed(() => messages.value.length > 0)
const lastAssistantIndex = computed(() => {
  for (let i = messages.value.length - 1; i >= 0; i--) {
    if (messages.value[i].role === 'assistant') return i
  }
  return -1
})

const scrollToEnd = (): void => {
  requestAnimationFrame(() => {
    const el = scroller.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

const promptPlaceholder = computed(() => {
  if (!pendingFile.value) return '问点什么（可直接拖入文件或点 + 上传，让 AI 分析入个人题库）'
  return fileMode.value === 'bank'
    ? '输入出题要求（如：生成 15 道单选和判断），或直接回车由 AI 自动分析入库…'
    : '输入你想围绕这份文档提问的内容，或直接回车总结重点…'
})

const verifyBeforeSend = async (): Promise<boolean> => {
  const cfToken = await requestTurnstileToken({
    action: 'ai-chat',
    title: 'AI 对话安全验证',
    subtitle: '完成人机验证后弹窗将自动关闭并发送消息',
  })
  if (!cfToken) return false
  pendingTurnstileToken = cfToken
  return true
}

const send = async (text: string, detail: PromptBarSendDetail): Promise<void> => {
  let cfToken = pendingTurnstileToken
  pendingTurnstileToken = null
  if (!cfToken) {
    cfToken = await requestTurnstileToken({
      action: 'ai-chat',
      title: 'AI 对话安全验证',
      subtitle: '完成人机验证后弹窗将自动关闭并发送消息',
    })
    if (!cfToken) return
  }

  if (pendingFile.value) {
    const fileToProcess = pendingFile.value
    const modeToRun = fileMode.value
    const sid = targetSubjectValue.value === 'new' ? null : Number(targetSubjectValue.value)
    const subjectNameToUse = customSubjectName.value.trim()
    const maxQ = targetMaxQuestions.value
    clearPendingFile()

    const committed = await chat.sendWithFile({
      file: fileToProcess,
      prompt: text,
      mode: modeToRun,
      modelKey: detail.model?.key,
      effort: detail.effort,
      targetSubjectId: Number.isFinite(sid) ? sid : null,
      newSubjectName: subjectNameToUse || undefined,
      maxQuestions: maxQ,
      turnstileToken: cfToken,
    })
    scrollToEnd()
    if (committed) {
      void Promise.allSettled([loadPersonalSubjects(), reloadPracticeSubjects()])
    }
    return
  }
  await chat.send(text, detail.model?.key, detail.effort, cfToken)
  scrollToEnd()
}

const sendStarter = async (prompt: string): Promise<void> => {
  if (sending.value) return
  await send(prompt, { attachments: [] })
}

const onRetry = async (): Promise<void> => {
  if (sending.value) return
  const cfToken = await requestTurnstileToken({
    action: 'ai-chat',
    title: 'AI 对话安全验证',
    subtitle: '完成人机验证后弹窗将自动关闭并重新发送',
  })
  if (!cfToken) return
  await chat.retry(cfToken)
}

const onRegenerate = async (): Promise<void> => {
  if (sending.value) return
  const cfToken = await requestTurnstileToken({
    action: 'ai-chat',
    title: 'AI 对话安全验证',
    subtitle: '完成人机验证后弹窗将自动关闭并重新生成回答',
  })
  if (!cfToken) return
  await chat.regenerate(cfToken)
}

const attach = (sourceKey?: string): string[] => {
  triggerFilePicker(sourceKey === 'file-chat' ? 'chat' : 'bank')
  return []
}
const dictate = (): string => ''

type StarterSpec = {
  id: string
  tag: string
  title: string
  hint: string
  prompt: string
  tone: string
}

const STARTERS: StarterSpec[] = [
  {
    id: 'concept',
    tag: '深度精讲',
    title: '拆解底层原理与核心概念',
    hint: '结合对比表格与直观类比，讲透高频难点',
    prompt: '请用清晰的结构和直观例子，帮我拆解操作系统中虚拟内存分页与分段的核心区别。',
    tone: 'tone-indigo',
  },
  {
    id: 'code',
    tag: '代码审阅',
    title: '算法优化与边界排错',
    hint: '分析时间复杂度，定位隐藏 bug 并给出改写方案',
    prompt: '请帮我梳理常见动态规划题的审题步骤、状态转移方程设计套路和边界初始化技巧。',
    tone: 'tone-cyan',
  },
  {
    id: 'rag',
    tag: '知识库溯源',
    title: '结合我的个人资料问答',
    hint: '开启 RAG 后自动检索已入库笔记并标注出处',
    prompt: '请基于我知识库中已入库的资料，总结核心知识点并列出复习提纲。',
    tone: 'tone-emerald',
  },
  {
    id: 'drill',
    tag: '刷题教练',
    title: '分步点拨解题思路',
    hint: '先给启发线索再展开详解，强化独立推导能力',
    prompt: '请给我出一道中等难度的二叉树遍历变形题，先只给思路提示，我回答后再给完整解析。',
    tone: 'tone-violet',
  },
]

const starterItems = computed<MagicBentoItem[]>(() =>
  STARTERS.map(item => ({
    id: item.id,
    content: h('div', { class: ['starter-tile', item.tone] }, [
      h('div', { class: 'starter-top' }, [
        h('span', { class: 'starter-tag' }, item.tag),
        h('span', { class: 'starter-arrow', 'aria-hidden': 'true' }, '↗'),
      ]),
      h('div', { class: 'starter-title' }, item.title),
      h('div', { class: 'starter-hint' }, item.hint),
    ]),
    onClick: () => void sendStarter(item.prompt),
  }))
)

// 流式期间也要跟到底部：新增的行、思考步数与逐帧涨长的正文都是触发源
watch(() => messages.value.length, scrollToEnd)
watch(
  () => messages.value[messages.value.length - 1]?.steps.length ?? 0,
  scrollToEnd
)
watch(
  () => messages.value[messages.value.length - 1]?.content.length ?? 0,
  scrollToEnd
)

// 会话列表归 Layout.vue（它挂在侧边栏里），这里只负责目录
onMounted(() => {
  void chat.loadCatalog()
  void loadPersonalSubjects()
})
</script>

<template>
  <section
    class="chat-page"
    :class="{ 'chat-page--minimal': isMinimalActive }"
    @dragenter="onDragEnter"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDropFile"
  >
    <input
      ref="fileInputRef"
      type="file"
      class="sr-file-input"
      accept=".pdf,.docx,.doc,.md,.markdown,.txt,.csv,.json"
      @change="onFileInputChange"
    />

    <!-- 全局文件拖入遮罩 -->
    <div v-if="isDraggingFile" class="drop-overlay" aria-hidden="true">
      <div class="drop-overlay-card">
        <div class="drop-overlay-icon">✦</div>
        <div class="drop-overlay-title">松开鼠标，立即将文件放入 AI 输入框</div>
        <div class="drop-overlay-sub">支持 PDF / Word (.docx/.doc) / Markdown / TXT / CSV / JSON · AI 自动分析并经 MCP 写入个人题库</div>
      </div>
    </div>

    <div class="chat-main">
      <!-- ===================== 空态欢迎舞台 ===================== -->
      <div v-if="!hasMessages" class="chat-hero">
        <div v-if="isMinimalActive" class="hero-minimal">
          <h1 class="hero-min-title">有什么可以帮你？</h1>
          <p class="hero-min-sub">支持问答解惑、文档一键导题、个人知识库溯源与刷题思路点拨</p>
          <div class="min-starter-grid">
            <button
              v-for="item in STARTERS"
              :key="item.id"
              type="button"
              class="min-starter-btn"
              @click="void sendStarter(item.prompt)"
            >
              <span class="min-starter-tag">{{ item.tag }}</span>
              <span class="min-starter-title">{{ item.title }}</span>
              <span class="min-starter-hint">{{ item.hint }}</span>
            </button>
          </div>
        </div>

        <div v-else class="hero-inner">
          <div class="hero-visual">
            <div class="orb-halo" aria-hidden="true" />
            <div class="orb-stage">
              <CrystalizedBall
                preset="aurora"
                :color="orbColor"
                :theme="theme"
                :size="0.82"
                :particle-count="2200"
                :hover-strength="0.72"
                :interactive="true"
                :intro="true"
              />
            </div>
          </div>

          <div class="hero-copy">
            <div class="hero-pill">
              <span class="live-dot" aria-hidden="true" />
              <span>EZ-AI NEURAL STUDIO</span>
              <span v-if="barModels.length" class="hero-pill-sep">·</span>
              <span v-if="barModels.length">{{ barModels.length }} MODELS READY</span>
            </div>

            <h1 class="greeting">
              <ShinyText
                text="问点什么"
                :color="greetingShine.color"
                :shine-color="greetingShine.shineColor"
                :speed="3.4"
                :spread="112"
              />
            </h1>

            <p class="hero-sub">多模型切换 · 实时思考链 · 个人知识库引用溯源</p>
          </div>

          <div class="starter-wrap">
            <MagicBento
              :items="starterItems"
              :columns="2"
              :row-height="104"
              :gap="12"
              :radius="16"
              :theme="theme"
              :glow-color="theme === 'dark' ? '#818cf8' : '#4f46e5'"
              :enable-border-glow="true"
              :enable-spotlight="true"
              :enable-stars="true"
              :particle-count="5"
              :enable-tilt="true"
              :enable-magnetism="false"
              :click-effect="true"
              :intro="true"
              class-name="chat-starter-bento"
            />
          </div>
        </div>
      </div>

      <!-- ===================== 对话消息流 ===================== -->
      <div v-else ref="scroller" class="chat-scroll">
        <!-- 左侧留出晶球列宽，保证回复卡片与底部 PromptBar 视觉对齐 -->
        <div class="chat-inner">
          <MessageItem
            v-for="(turn, idx) in messages"
            :key="turn.key"
            :turn="turn"
            :is-latest-assistant="idx === lastAssistantIndex"
            @retry="onRetry"
            @regenerate="onRegenerate"
          />
        </div>
      </div>

      <p v-if="fileWarning || errorText || catalogError" class="chat-error" role="alert">
        {{ fileWarning || errorText || catalogError }}
      </p>

      <!-- ===================== 底部复合输入坞 ===================== -->
      <div class="prompt-wrap">
        <div class="composer-bar">
          <div class="composer-left-tools">
            <label class="rag-toggle" :data-on="useRag ? '' : undefined">
              <input v-model="useRag" class="rag-input" type="checkbox" />
              <span class="rag-switch" aria-hidden="true">
                <span class="rag-thumb" />
              </span>
              <span class="rag-label">知识库增强（RAG）</span>
              <span class="rag-state">{{ useRag ? '已开启' : '未开启' }}</span>
            </label>

            <button
              type="button"
              class="upload-quick-btn"
              :disabled="sending"
              title="上传或直接拖入文档，让 AI 自动分析并写入个人题库"
              @click="triggerFilePicker('bank')"
            >
              <span aria-hidden="true">📎</span>
              <span>上传文件入题库</span>
            </button>
          </div>

          <span v-if="!isMinimalActive || sending" class="composer-status" :data-busy="sending ? '' : undefined">
            <span class="status-dot" aria-hidden="true" />
            <template v-if="sending">正在分析处理中…</template>
            <template v-else-if="barModels.length">可用模型 {{ barModels.length }} 个</template>
            <template v-else>正在同步模型目录…</template>
          </span>
        </div>

        <!-- 已附带文件预览与入库目标条 -->
        <div v-if="pendingFile" class="file-dock">
          <div class="file-dock-top">
            <span class="file-ext">{{ fileExtBadge(pendingFile.name) }}</span>
            <div class="file-meta">
              <span class="file-name">{{ pendingFile.name }}</span>
              <span class="file-size">{{ formatFileSize(pendingFile.size) }}</span>
            </div>

            <div class="file-mode-switch" role="group" aria-label="文件处理方式">
              <button
                type="button"
                class="fm-btn"
                :class="{ 'fm-btn--on': fileMode === 'bank' }"
                @click="fileMode = 'bank'"
              >
                ✦ AI 分析入个人题库
              </button>
              <button
                type="button"
                class="fm-btn"
                :class="{ 'fm-btn--on': fileMode === 'chat' }"
                @click="fileMode = 'chat'"
              >
                仅解析内容对话
              </button>
            </div>

            <button
              type="button"
              class="file-remove"
              title="移除附件"
              aria-label="移除附件"
              @click="clearPendingFile"
            >
              ✕
            </button>
          </div>

          <div v-if="fileMode === 'bank'" class="file-dock-options">
            <label class="dock-field">
              <span>存入科目</span>
              <select v-model="targetSubjectValue" class="dock-select">
                <option value="new">+ 自动新建个人科目</option>
                <option v-for="s in personalSubjects" :key="s.id" :value="String(s.id)">
                  {{ s.name }}（{{ s.questionCount }} 题）
                </option>
              </select>
            </label>

            <input
              v-if="targetSubjectValue === 'new'"
              v-model="customSubjectName"
              type="text"
              class="dock-input"
              placeholder="新个人科目名称（可留空由 AI 命名）"
              maxlength="64"
            />

            <label class="dock-field dock-field--qty">
              <span>题量</span>
              <select v-model.number="targetMaxQuestions" class="dock-select">
                <option v-for="opt in AI_IMPORT_MAX_QUESTION_PRESETS" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </option>
              </select>
            </label>
          </div>
        </div>

        <BorderGlow
          :background-color="promptGlow.bg"
          :glow-color="promptGlow.glowColor"
          :colors="promptGlow.colors"
          :border-radius="26"
          :glow-radius="32"
          :glow-intensity="theme === 'dark' ? 0.85 : 0.56"
          :fill-opacity="theme === 'dark' ? 0.28 : 0.16"
          class-name="prompt-glow"
        >
          <PromptBar
            :placeholder="promptPlaceholder"
            :busy="sending"
            :has-external-attachments="Boolean(pendingFile)"
            :sources="promptSources"
            :commands="[]"
            :models="barModels"
            :default-model="defaultModel"
            :efforts="barEfforts"
            :default-effort="defaultEffort"
            :on-before-send="verifyBeforeSend"
            :on-attach="attach"
            :on-dictate="dictate"
            :background="isMinimalActive ? (theme === 'dark' ? '#18191d' : '#ffffff') : promptColors.background"
            :color="promptColors.color"
            :menu-background="isMinimalActive ? (theme === 'dark' ? '#18191d' : '#ffffff') : promptColors.menuBackground"
            :spark-color="promptColors.sparkColor"
            :spark-boost="isMinimalActive ? 0 : 1"
            :width="760"
            :radius="isMinimalActive ? 14 : 25"
            :max-rows="5"
            :morph-duration="isMinimalActive ? 0 : 240"
            :squash="isMinimalActive ? 0 : 0.12"
            :tilt="isMinimalActive ? 0 : 8"
            :press-scale="isMinimalActive ? 1 : 0.96"
            @send="send"
            @stop="chat.stop"
          />
        </BorderGlow>
      </div>
    </div>
  </section>
</template>

<style scoped>
.chat-page {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
}

.sr-file-input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}

.drop-overlay {
  position: absolute;
  inset: 10px 14px;
  z-index: 30;
  border-radius: 24px;
  border: 2px dashed var(--ai-accent);
  background: color-mix(in srgb, var(--ai-surface) 88%, transparent);
  backdrop-filter: blur(12px);
  display: grid;
  place-items: center;
  pointer-events: none;
}

.drop-overlay-card {
  text-align: center;
  padding: 28px 32px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.drop-overlay-icon {
  width: 52px;
  height: 52px;
  border-radius: 16px;
  background: var(--ai-accent-soft);
  color: var(--ai-accent);
  font-size: 24px;
  display: grid;
  place-items: center;
}

.drop-overlay-title {
  font-size: 18px;
  font-weight: 800;
  color: var(--text);
}

.drop-overlay-sub {
  font-size: 13px;
  color: var(--text-muted);
}

.chat-main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 6px 24px 20px;
}

/* ===================== 欢迎舞台 ===================== */
.chat-hero {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px 0 18px;
  scrollbar-width: thin;
}

.hero-inner {
  width: min(100%, 760px);
  margin: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
}

.hero-visual {
  position: relative;
  width: 124px;
  height: 124px;
  display: grid;
  place-items: center;
  flex: none;
}

.orb-halo {
  position: absolute;
  inset: -18px;
  border-radius: 50%;
  background: radial-gradient(circle, color-mix(in srgb, var(--ai-accent) 26%, transparent) 0%, transparent 70%);
  filter: blur(14px);
  pointer-events: none;
}

.orb-stage {
  position: relative;
  width: 124px;
  height: 124px;
  border-radius: 50%;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--ai-accent) 28%, var(--border));
  background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--ai-accent) 14%, transparent), transparent 72%);
  box-shadow: 0 14px 36px -16px color-mix(in srgb, var(--ai-accent) 45%, transparent);
}

.hero-copy {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  text-align: center;
}

.hero-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--sb-bg);
  backdrop-filter: blur(12px);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.1em;
  color: var(--text-muted);
}

.hero-pill-sep {
  opacity: 0.45;
}

.live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ai-accent);
  box-shadow: 0 0 10px var(--ai-accent);
}

.greeting {
  margin: 0;
  font-size: clamp(28px, 3vw, 38px);
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -0.03em;
}

.hero-sub {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
  letter-spacing: 0.01em;
}

.starter-wrap {
  width: 100%;
  margin-top: 4px;
}

.starter-wrap :deep(.chat-starter-bento .magic-bento__content) {
  padding: 14px 16px;
  height: 100%;
  box-sizing: border-box;
}

.starter-wrap :deep(.starter-tile) {
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 5px;
  text-align: left;
  box-sizing: border-box;
}

.starter-wrap :deep(.starter-top) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.starter-wrap :deep(.starter-tag) {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--ai-accent-soft);
  color: var(--ai-accent);
}

.starter-wrap :deep(.tone-cyan .starter-tag) {
  background: rgba(56, 189, 248, 0.14);
  color: #38bdf8;
}

.starter-wrap :deep(.tone-emerald .starter-tag) {
  background: rgba(52, 211, 153, 0.14);
  color: #10b981;
}

.starter-wrap :deep(.tone-violet .starter-tag) {
  background: rgba(192, 132, 252, 0.14);
  color: #a855f7;
}

.starter-wrap :deep(.starter-arrow) {
  font-size: 13px;
  color: var(--text-muted);
  opacity: 0.65;
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.starter-wrap :deep(.starter-tile:hover .starter-arrow) {
  transform: translate(2px, -2px);
  opacity: 1;
}

.starter-wrap :deep(.starter-title) {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--mb-ink, var(--text));
  line-height: 1.3;
}

.starter-wrap :deep(.starter-hint) {
  font-size: 11.5px;
  color: var(--mb-muted, var(--text-muted));
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ===================== 消息流 ===================== */
.chat-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  padding: 12px 0 20px;
  scrollbar-width: thin;
}

/* 左侧为 50px 晶球 + 14px 间距，让 AI 回复卡片与下方 760px PromptBar 宽窄呼应 */
.chat-inner {
  width: min(100%, 824px);
  margin-inline: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.chat-error {
  flex: none;
  width: min(100%, 760px);
  margin: 0 auto 10px;
  padding: 10px 14px;
  border: 1px solid color-mix(in srgb, #e5484d 30%, transparent);
  border-radius: 12px;
  font-size: 13px;
  color: var(--p-error-fg);
  background: var(--p-error-bg);
  backdrop-filter: blur(10px);
}

/* ===================== 底部输入坞 ===================== */
.prompt-wrap {
  position: relative;
  z-index: 4;
  flex: none;
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.composer-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 0 4px;
  flex-wrap: wrap;
}

.composer-left-tools {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.upload-quick-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 27px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--ai-accent) 32%, var(--border));
  background: var(--sb-bg);
  color: var(--text);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease, transform 0.14s ease;
}

.upload-quick-btn:hover:not(:disabled) {
  border-color: var(--ai-accent);
  background: var(--ai-accent-soft);
  transform: translateY(-1px);
}

.upload-quick-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.file-dock {
  padding: 10px 14px;
  border-radius: 16px;
  border: 1px solid color-mix(in srgb, var(--ai-accent) 36%, var(--border));
  background: var(--sb-bg);
  backdrop-filter: blur(14px);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.file-dock-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.file-ext {
  flex: none;
  padding: 4px 8px;
  border-radius: 8px;
  background: var(--ai-accent-soft);
  color: var(--ai-accent);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  font-weight: 800;
}

.file-meta {
  flex: 1;
  min-width: 120px;
  display: flex;
  align-items: baseline;
  gap: 8px;
  overflow: hidden;
}

.file-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-size {
  flex: none;
  font-size: 11.5px;
  color: var(--text-muted);
}

.file-mode-switch {
  display: inline-flex;
  padding: 2px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--ai-surface-2);
  gap: 2px;
}

.fm-btn {
  height: 26px;
  padding: 0 11px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  font-size: 11.5px;
  font-weight: 650;
  cursor: pointer;
  transition: all 0.15s ease;
}

.fm-btn--on {
  background: var(--ai-accent);
  color: #ffffff;
}

.file-remove {
  width: 24px;
  height: 24px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  cursor: pointer;
  display: grid;
  place-items: center;
}

.file-remove:hover {
  color: var(--p-error-fg);
  border-color: var(--p-error-fg);
}

.file-dock-options {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--border);
}

.dock-field {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-muted);
}

.dock-select,
.dock-input {
  height: 30px;
  padding: 0 10px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--ai-surface);
  color: var(--text);
  font: inherit;
  font-size: 12.5px;
  outline: none;
}

.dock-input {
  flex: 1;
  min-width: 170px;
}

.dock-select:focus,
.dock-input:focus {
  border-color: var(--ai-accent);
}

.rag-toggle {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 11px 4px 7px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--sb-bg);
  backdrop-filter: blur(12px);
  font-size: 12px;
  color: var(--text-muted);
  cursor: pointer;
  user-select: none;
  transition: border-color 0.18s ease, background-color 0.18s ease, color 0.18s ease;
}

.rag-toggle:hover {
  border-color: var(--border-strong);
  color: var(--text);
}

.rag-toggle[data-on] {
  border-color: color-mix(in srgb, var(--ai-accent) 42%, transparent);
  background: var(--ai-accent-soft);
  color: var(--text);
}

.rag-input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}

.rag-switch {
  position: relative;
  width: 26px;
  height: 15px;
  border-radius: 999px;
  background: var(--border-strong);
  transition: background-color 0.2s ease;
}

.rag-toggle[data-on] .rag-switch {
  background: var(--ai-accent);
}

.rag-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  transition: transform 0.2s cubic-bezier(0.23, 1, 0.32, 1);
}

.rag-toggle[data-on] .rag-thumb {
  transform: translateX(11px);
}

.rag-label {
  font-weight: 500;
}

.rag-state {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--text-muted);
}

.rag-toggle[data-on] .rag-state {
  color: var(--ai-accent);
}

.composer-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: var(--text-muted);
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #10b981;
}

.composer-status[data-busy] .status-dot {
  background: var(--ai-accent);
  box-shadow: 0 0 8px var(--ai-accent);
}

.prompt-glow {
  width: 100%;
}

/* 关键：PromptBar 的模型/深度下拉菜单向上弹出，必须放开 inner 的 overflow 防止裁剪 */
.prompt-glow :deep(.border-glow-inner) {
  overflow: visible;
}

/* 极简模式对话欢迎舞台与扁平输入区 */
.hero-minimal {
  width: 100%;
  max-width: 720px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 20px 0 8px;
}

.hero-min-title {
  margin: 0;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--text);
}

.hero-min-sub {
  margin: 0;
  font-size: 13.5px;
  color: var(--text-muted);
  text-align: center;
}

.min-starter-grid {
  width: 100%;
  margin-top: 8px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.min-starter-btn {
  appearance: none;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 13px 15px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--ai-surface);
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.min-starter-btn:hover {
  border-color: var(--border-strong);
  background: var(--ai-surface-2);
}

.min-starter-tag {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
}

.min-starter-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.min-starter-hint {
  font-size: 12px;
  line-height: 1.45;
  color: var(--text-muted);
}

.chat-page--minimal .rag-toggle,
.chat-page--minimal .upload-quick-btn {
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  border-radius: 8px;
  background: var(--ai-surface);
}

@media (max-width: 767px) {
  .min-starter-grid {
    grid-template-columns: 1fr;
  }

  .chat-main {
    padding: 4px 12px 14px;
  }

  .hero-visual,
  .orb-stage {
    width: 96px;
    height: 96px;
  }

  .hero-inner {
    gap: 14px;
  }
}
</style>
