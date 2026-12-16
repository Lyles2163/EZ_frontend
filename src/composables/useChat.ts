// src/composables/useChat.ts
/**
 * 流式状态的唯一持有处：组件只读它，不自己攒 content/steps。
 *
 * 三条规则是上一期踩过或证伪过的，改代码前先读完注释：
 * 1. 两段式停止（见 stop）—— 先本地冻结，再异步通知后端；
 * 2. retry 复用同一个 clientMsgId，regenerate 换新键（幂等键 + regenerate 标志是两套语义）；
 * 3. reasoning 不落库（用户 2026-10-24 的决定）—— 历史行的 steps 恒为空，刷新后思考线消失是预期行为。
 */
import { computed, getCurrentScope, onScopeDispose, ref } from 'vue'
import { useAuthStore } from '../stores/auth'
import { nextPumpDelay } from './thinkingPace'
import { emitChatDone, emitChatError, emitChatThinking, emitWorkStatusClear } from '../services/petBus'
import {
  createConversation,
  fetchModelCatalog,
  listConversations,
  listMessages,
  newClientMsgId,
  stopMessage,
  streamChat,
  type ChatMessage,
  type ChatModel,
  type Conversation,
  type ModelCatalog,
  type StreamPayload
} from '../api/chat'
import type { ErrorPayload, MetaPayload, RagCitation, UsagePayload } from '../api/sse'
import {
  AI_QUESTION_TYPE_OPTIONS,
  cancelQuestionImportJob,
  createQuestionImportJob,
  parseFileTextForChat,
  streamQuestionImportJob,
  type CommitQuestionsResponse,
  type ExtractedQuestion,
  type ImportJobDoneEvent,
} from '../api/aiQuestionImport'
import { formatStudyAnswer } from '../api/practice/study'

export type ChatTurnStatus = 'streaming' | 'done' | 'failed' | 'truncated' | 'superseded'

/** 对话中通过文件识别 + MCP 写入个人题库后的结构化回执 */
export interface ChatImportReceipt {
  via: string
  mcpToolName: string | null
  batchId: number | null
  subjectId: number
  subjectName: string
  savedCount: number
  failedCount: number
  fileName: string
}

export interface SendWithFileOptions {
  file: File
  prompt: string
  mode: 'bank' | 'chat'
  modelKey?: string
  effort?: string
  targetSubjectId?: number | null
  newSubjectName?: string
  maxQuestions?: number
  turnstileToken?: string
}

/** 一条消息在 UI 里的完整形状：历史行与流式中的行共用同一个类型，模板里就不用分两套分支。 */
export interface ChatTurn {
  key: string
  id?: number
  role: 'user' | 'assistant'
  content: string
  status: ChatTurnStatus
  stopReason: string | null
  usage: UsagePayload | null
  steps: string[]
  thinkingOpen: boolean
  /** 秒。ThoughtLine 的 elapsed 单位就是秒（它内部 ×10 自己走 10Hz 的钟） */
  elapsed: number | null
  settled: boolean
  failed: boolean
  retryable: boolean
  /** reasoning 不落库 → 历史行没有思考线，只有本次会话内真跑过的流才有 */
  fromHistory: boolean
  clientMsgId?: string
  /** RAG 检索到的引用资料，正文开始前由 sources 帧注入 */
  citations: RagCitation[]
  /** 文件分析并经刷题 MCP 写入个人题库后的回执卡片 */
  importReceipt?: ChatImportReceipt
}

/** 后端 ChatStreamService 实际会往 done 帧里塞这几个串（AiMessage.STOP_*） */
const TRUNCATED_REASONS = new Set(['stopped', 'length', 'timeout', 'client_disconnect'])

function createChat() {
  const auth = useAuthStore()

  const catalog = ref<ModelCatalog | null>(null)
  const catalogError = ref('')
  const conversations = ref<Conversation[]>([])
  const nextCursor = ref<string | null>(null)
  const activeId = ref<number | null>(null)
  const messages = ref<ChatTurn[]>([])
  const sending = ref(false)
  const errorText = ref('')
  /** RAG 开关：默认开启，由 Chat.vue 的复选框双向绑定 */
  const useRag = ref(true)

  let turn: ChatTurn | null = null
  let controller: AbortController | null = null
  let activeImportJobId: string | null = null
  let importAbortController: AbortController | null = null
  /** 重试要复用这一份（含原 clientMsgId）；新一轮发送才换值 */
  let lastPayload: StreamPayload | null = null

  /**
   * 思考行的放帧队列。同一时刻只有一个活跃 turn，所以队列是单个闭包变量而不是 Map。
   *
   * 为什么要队列：后端一句一帧，但浏览器一次 read 能收到好几帧，直接 push 就是「几行同时冒出来」。
   * endSeen 表示 thought_end 已到或流已结束 —— 只有「pending 排空 + endSeen」才收思考线，
   * 这就是"等队列放完再收"。代价：思考线会比正文晚收最多 pending × 220ms（追平逻辑下通常远小于）。
   */
  let thinking: {
    target: ChatTurn
    pending: string[]
    seconds: number | null
    endSeen: boolean
    timer: ReturnType<typeof setTimeout> | null
  } | null = null

  const closeThinking = (): void => {
    const q = thinking
    if (!q) return
    if (q.timer != null) clearTimeout(q.timer)
    q.timer = null
    thinking = null
    q.target.thinkingOpen = false
    q.target.elapsed = q.seconds
  }

  const pumpThinking = (): void => {
    const q = thinking
    if (!q || q.timer != null) return
    if (q.pending.length === 0) {
      if (q.endSeen) closeThinking()
      return
    }
    q.timer = setTimeout(() => {
      const cur = thinking
      if (!cur) return
      cur.timer = null
      const line = cur.pending.shift()
      if (line) cur.target.steps.push(line)
      pumpThinking()
    }, nextPumpDelay(q.pending.length))
  }

  /** 强制收口：停止 / 出错 / 业务拒绝 / 切会话 / 新一轮发送时不等动画，剩下的行一次放完再收。 */
  const flushThinking = (): void => {
    const q = thinking
    if (!q) return
    if (q.pending.length) {
      q.target.steps.push(...q.pending)
      q.pending.length = 0
    }
    closeThinking()
  }

  const activeModelKey = (): string | undefined =>
    conversations.value.find(c => c.id === activeId.value)?.modelKey ?? catalog.value?.defaultModel

  const currentModel = computed<ChatModel | null>(
    () => catalog.value?.models.find(m => m.key === activeModelKey()) ?? catalog.value?.models[0] ?? null
  )
  /** 单一口径：能力来自 #1 的目录，不是前端猜的 */
  const currentModelSupportsThinking = computed(() => currentModel.value?.supportsThinking === true)

  const loadCatalog = async (): Promise<void> => {
    if (catalog.value) return
    try {
      catalog.value = await fetchModelCatalog()
    } catch (err) {
      catalogError.value = messageOf(err)
    }
  }

  /**
   * 设置页改了供应商就得重拉：目录里个人模型的 key 是 u:{providerId}:{modelId}，
   * 新增/删除一个模型后旧目录里那一项要么缺失要么已经失效。chat 未初始化时什么都不做，
   * 别为了刷一个还没人看的目录把单例建出来（见 useProviders 的调用点）。
   */
  const reloadCatalog = async (): Promise<void> => {
    catalogError.value = ''
    try {
      catalog.value = await fetchModelCatalog()
    } catch (err) {
      catalogError.value = messageOf(err)
    }
  }

  const loadConversations = async (): Promise<void> => {
    try {
      const page = await listConversations()
      conversations.value = page.items
      nextCursor.value = page.nextCursor
    } catch (err) {
      errorText.value = messageOf(err)
    }
  }

  const moreConversations = async (): Promise<void> => {
    const cursor = nextCursor.value
    if (!cursor) return
    try {
      const page = await listConversations(cursor)
      const known = new Set(conversations.value.map(c => c.id))
      conversations.value = [...conversations.value, ...page.items.filter(c => !known.has(c.id))]
      nextCursor.value = page.nextCursor
    } catch (err) {
      errorText.value = messageOf(err)
    }
  }

  const openConversation = async (id: number): Promise<void> => {
    abortLocal()
    activeId.value = id
    errorText.value = ''
    try {
      const page = await listMessages(id)
      messages.value = page.items.map(toTurn)
    } catch (err) {
      messages.value = []
      errorText.value = messageOf(err)
    }
  }

  const startConversation = async (): Promise<void> => {
    abortLocal()
    try {
      const created = await createConversation({
        modelKey: currentModel.value?.key,
        effort: catalog.value?.defaultEffort
      })
      conversations.value = [created, ...conversations.value]
      activeId.value = created.id
      messages.value = []
      errorText.value = ''
    } catch (err) {
      errorText.value = messageOf(err)
    }
  }

  /**
   * 侧边栏「New chat」走这里：只清空视图，不发 POST。
   * 真到第一次发送时 send() 里再 startConversation() —— 点一下就建一条空会话，
   * 列表里会攒出一堆 messageCount=0 的垃圾行。
   */
  const newConversation = (): void => {
    abortLocal()
    activeId.value = null
    messages.value = []
    errorText.value = ''
    lastPayload = null
  }

  const send = async (
    text: string,
    modelKey?: string,
    effort?: string,
    turnstileToken?: string,
  ): Promise<void> => {
    if (!text || sending.value) return
    if (activeId.value == null) await startConversation()
    const conversationId = activeId.value
    if (conversationId == null) return

    lastPayload = {
      conversationId,
      content: text,
      modelKey: modelKey ?? activeModelKey(),
      effort: effort ?? catalog.value?.defaultEffort,
      clientMsgId: newClientMsgId(),
      regenerate: false,
      useRag: useRag.value
    }
    await run(lastPayload, turnstileToken)
  }

  /**
   * 携带上传/拖入文件的对话发送：
   * - mode === 'bank'：直接调用 AI 识别文档 → 规范化题目 → 通过刷题模块 MCP 写入个人题库，并在聊天流中呈现实时思考进度与入库操作卡；
   * - mode === 'chat'：先解析文档正文，再注入普通对话流与当前模型自由问答（支持工具的模型仍可随时调用 MCP 存题）。
   */
  const sendWithFile = async (opts: SendWithFileOptions): Promise<CommitQuestionsResponse | null> => {
    if (sending.value) return null
    const chosenModelKey = opts.modelKey ?? activeModelKey()
    const trimmedPrompt = opts.prompt.trim()

    if (opts.mode === 'chat') {
      sending.value = true
      errorText.value = ''
      try {
        const parsed = await parseFileTextForChat(opts.file)
        const docClip = parsed.text.length > 14000 ? `${parsed.text.slice(0, 14000)}\n...(已截断)` : parsed.text
        const userIntent = trimmedPrompt || '请帮我梳理这份文档的核心知识点与重点内容。'
        const composed = `📎 已上传文件：《${parsed.fileName}》（共 ${parsed.extractedChars} 字）\n\n${userIntent}\n\n---\n【文档正文内容】\n${docClip}`
        sending.value = false
        await send(composed, chosenModelKey, opts.effort, opts.turnstileToken)
        return null
      } catch (err) {
        sending.value = false
        const msg = messageOf(err)
        errorText.value = msg
        emitChatError(msg)
        return null
      }
    }

    // ---- mode === 'bank': AI 文档解析 + 刷题 MCP 入个人题库 ----
    sending.value = true
    errorText.value = ''
    emitChatThinking()

    const startedAt = Date.now()
    const opKey = newClientMsgId()
    const userDisplay = `📎 **${opts.file.name}**\n${trimmedPrompt || '请帮我分析这份文件的内容，提取高质量练习题并通过刷题 MCP 存入我的个人题库。'}`

    messages.value.push({
      key: `u-file-${opKey}`,
      role: 'user',
      content: userDisplay,
      status: 'done',
      stopReason: null,
      usage: null,
      steps: [],
      thinkingOpen: false,
      elapsed: null,
      settled: true,
      failed: false,
      retryable: false,
      fromHistory: false,
      citations: [],
    })

    const modelName =
      catalog.value?.models.find(m => m.key === chosenModelKey)?.name ?? chosenModelKey ?? '默认模型'
    const assistantTurn: ChatTurn = {
      key: `a-file-${opKey}`,
      role: 'assistant',
      content: '',
      status: 'streaming',
      stopReason: null,
      usage: null,
      steps: [`正在读取上传文件《${opts.file.name}》并提取正文…`],
      thinkingOpen: true,
      elapsed: null,
      settled: false,
      failed: false,
      retryable: false,
      fromHistory: false,
      citations: [],
    }
    messages.value.push(assistantTurn)
    const liveTurn = messages.value[messages.value.length - 1]

    try {
      liveTurn.steps.push(`正在切分文档语义片段，并准备调用模型「${modelName}」并发识别…`)
      const created = await createQuestionImportJob({
        file: opts.file,
        modelKey: chosenModelKey,
        maxQuestions: opts.maxQuestions ?? 0,
        instruction: trimmedPrompt || undefined,
        autoCommit: true,
        subjectId: opts.targetSubjectId ?? null,
        newSubjectName: opts.targetSubjectId == null ? (opts.newSubjectName?.trim() || undefined) : undefined,
        turnstileToken: opts.turnstileToken,
      })
      activeImportJobId = created.jobId
      importAbortController = new AbortController()

      liveTurn.steps.push(
        `文档共 ${created.originalChars} 字，已切分为 ${created.totalChunks} 个片段，正在并发提取并边抽边经刷题 MCP 入库…`,
      )
      const progressStepIdx = liveTurn.steps.length
      liveTurn.steps.push(`分片进度：0 / ${created.totalChunks} 片 · 已提取 0 题 · 已安全入库 0 题`)

      const previewSamples: ExtractedQuestion[] = []
      let streamError: string | null = null
      let doneEvent: ImportJobDoneEvent | null = null

      await streamQuestionImportJob(
        created.jobId,
        {
          onChunkDone(e) {
            const dedupeSuffix = e.dedupedCount > 0 ? `（已去重 ${e.dedupedCount} 题）` : ''
            liveTurn.steps[progressStepIdx] =
              `分片进度：已完成 ${e.completedChunks} / ${e.totalChunks} 片 · 已提取 ${e.extractedCount} 题${dedupeSuffix} · 已安全入库 ${e.savedCount} 题`
            if (previewSamples.length < 12 && e.newQuestions?.length) {
              for (const q of e.newQuestions) {
                if (previewSamples.length >= 12) break
                previewSamples.push(q)
              }
            }
          },
          onChunkFailed(e) {
            liveTurn.steps[progressStepIdx] =
              `分片进度：已完成 ${e.completedChunks} / ${e.totalChunks} 片（${e.failedChunks} 片降级跳过）· 已提取 ${e.extractedCount} 题 · 已安全入库 ${e.savedCount} 题`
          },
          onDone(e) {
            doneEvent = e
          },
          onError(msg) {
            streamError = msg
          },
        },
        importAbortController.signal,
      )

      if (streamError) {
        throw new Error(streamError)
      }
      if (!doneEvent) {
        throw new Error('分片识别连接意外中断，请检查个人题库确认已入库部分')
      }

      const finalEv: ImportJobDoneEvent = doneEvent
      const committed: CommitQuestionsResponse | null = finalEv.subjectId != null && finalEv.totalSaved > 0
        ? {
            via: finalEv.via || 'mcp',
            mcpToolName: finalEv.mcpToolName,
            batchId: finalEv.batchId,
            subjectId: finalEv.subjectId,
            subjectName: finalEv.subjectName || finalEv.suggestedSubjectName,
            totalRequested: finalEv.totalExtracted,
            savedCount: finalEv.totalSaved,
            failedCount: Math.max(0, finalEv.totalExtracted - finalEv.totalSaved),
            questionIds: [],
            errors: finalEv.warnings ?? [],
          }
        : null

      const channelText = finalEv.via === 'mcp'
        ? `刷题模块 MCP 工具（\`${finalEv.mcpToolName || 'importPersonalQuestions'}\`）`
        : '刷题模块个人题库接口（兼容回落）'

      if (!committed) {
        liveTurn.steps.push(
          finalEv.status === 'CANCELLED'
            ? '■ 已停止识别，本次尚未产生入库题目。'
            : '⚠ 未能从文档中写入有效题目。',
        )
        liveTurn.thinkingOpen = false
        liveTurn.elapsed = (Date.now() - startedAt) / 1000
        liveTurn.status = finalEv.status === 'CANCELLED' ? 'truncated' : 'done'
        liveTurn.settled = true
        liveTurn.content = finalEv.status === 'CANCELLED'
          ? `已手动停止对 **《${finalEv.fileName}》** 的识别任务。`
          : `未能从 **《${finalEv.fileName}》** 提取并保存有效题目，请确认文档正文或更换模型后重试。`
        emitChatDone()
        return null
      }

      const statusNote = finalEv.status === 'CANCELLED'
        ? '（已手动停止，已完成分片全部保留）'
        : finalEv.status === 'PARTIAL'
          ? `（${finalEv.failedChunks} 个分片降级跳过）`
          : ''
      liveTurn.steps.push(
        `✓ 入库完成${statusNote}：共识别 ${finalEv.totalExtracted} 题${finalEv.dedupedCount > 0 ? `（去重 ${finalEv.dedupedCount} 题）` : ''}，成功写入 ${committed.savedCount} 道题到个人科目「${committed.subjectName}」。`,
      )
      liveTurn.thinkingOpen = false
      liveTurn.elapsed = (Date.now() - startedAt) / 1000
      liveTurn.status = finalEv.status === 'CANCELLED' ? 'truncated' : 'done'
      liveTurn.settled = true
      liveTurn.content = buildImportMarkdownSummary(
        finalEv.fileName,
        previewSamples,
        committed,
        channelText,
        finalEv.warnings ?? [],
        finalEv.totalExtracted,
        finalEv.dedupedCount,
        statusNote,
      )
      liveTurn.importReceipt = {
        via: committed.via,
        mcpToolName: committed.mcpToolName,
        batchId: committed.batchId,
        subjectId: committed.subjectId,
        subjectName: committed.subjectName,
        savedCount: committed.savedCount,
        failedCount: committed.failedCount,
        fileName: finalEv.fileName,
      }
      emitChatDone()
      return committed
    } catch (err) {
      const msg = messageOf(err)
      liveTurn.steps.push(`✕ 处理中断：${msg}`)
      liveTurn.thinkingOpen = false
      liveTurn.elapsed = (Date.now() - startedAt) / 1000
      liveTurn.failed = true
      liveTurn.settled = true
      liveTurn.status = 'failed'
      liveTurn.content = `抱歉，未能完成文件分析与入库：**${msg}**\n\n请确认文件内包含可提取的文本内容，或尝试切换模型后重试。`
      errorText.value = msg
      emitChatError(msg)
      return null
    } finally {
      activeImportJobId = null
      importAbortController = null
      sending.value = false
    }
  }

  /** 重新生成：不带 content，后端按 regenerate 复用上个问题并把旧答案置 superseded。 */
  const regenerate = async (turnstileToken?: string): Promise<void> => {
    if (sending.value || activeId.value == null || !lastPayload) return
    // superseded 不进对话流（MessageQueryService 把它过滤了），所以本地也得撤掉，
    // 否则刷新前会看见一条刷新后就消失的旧答案。
    const lastIndex = findLastAssistant()
    if (lastIndex >= 0) messages.value.splice(lastIndex, 1)
    await run({
      conversationId: activeId.value,
      modelKey: lastPayload.modelKey,
      effort: lastPayload.effort,
      clientMsgId: newClientMsgId(),
      regenerate: true,
      useRag: useRag.value
    }, turnstileToken)
  }

  /** 复用 lastPayload（含原 clientMsgId）：后端靠 uk_conv_client 保证不产生第二条用户消息。 */
  const retry = async (turnstileToken?: string): Promise<void> => {
    if (sending.value || !lastPayload) return
    await run(lastPayload, turnstileToken)
  }

  const stop = (): void => {
    if (activeImportJobId) {
      const jobId = activeImportJobId
      void cancelQuestionImportJob(jobId).catch(() => {
        importAbortController?.abort()
      })
      return
    }
    // 两段式：先本地冻结（用户立刻看到停住了），再异步通知后端。
    // 反过来等 /stop 返回，卡的是网关一个往返，用户 perceive 到的是「停止按钮没反应」。
    if (turn && !turn.settled) {
      turn.settled = true
      turn.thinkingOpen = false
      turn.status = 'truncated'
    }
    // 停止是用户主动要的「现在就停」，所以队列不再逐行放，一次倒完就收
    flushThinking()
    sending.value = false
    emitWorkStatusClear()
    controller?.abort()
    const id = turn?.id
    if (id != null) void stopMessage(id).catch(() => undefined)
  }

  const run = async (payload: StreamPayload, turnstileToken?: string): Promise<void> => {
    sending.value = true
    errorText.value = ''
    emitChatThinking()

    const userKey = `u-${payload.clientMsgId}`
    const assistantKey = `a-${payload.clientMsgId ?? 'regenerate'}`
    // retry 会复用同一个 clientMsgId → 同一对 key：问题行不重复推，失败的答位先撤掉。
    if (payload.content && !messages.value.some(m => m.key === userKey)) {
      messages.value.push({
        key: userKey,
        role: 'user',
        content: payload.content,
        status: 'done',
        stopReason: null,
        usage: null,
        steps: [],
        thinkingOpen: false,
        elapsed: null,
        settled: true,
        failed: false,
        retryable: false,
        fromHistory: false,
        clientMsgId: payload.clientMsgId,
        citations: []
      })
    }
    const stale = messages.value.findIndex(m => m.key === assistantKey)
    if (stale >= 0) messages.value.splice(stale, 1)

    const chosenModel = catalog.value?.models.find(m => m.key === payload.modelKey) ?? currentModel.value

    turn = {
      key: assistantKey,
      role: 'assistant',
      content: '',
      status: 'streaming',
      stopReason: null,
      usage: null,
      steps: [],
      thinkingOpen: chosenModel?.supportsThinking === true,
      elapsed: null,
      settled: false,
      failed: false,
      retryable: false,
      fromHistory: false,
      clientMsgId: payload.clientMsgId,
      citations: []
    }
    messages.value.push(turn)
    // push 进 ref([]) 之后必须把引用换成数组里的代理对象：直接改原始对象不会触发重渲染，
    // 流式期间就会出现「数据在涨、界面不动」。
    turn = messages.value[messages.value.length - 1]
    const activeTurn = turn
    // 上一轮还有没放完的思考行就先倒完收起，再开这一轮的队列
    flushThinking()
    thinking = { target: activeTurn, pending: [], seconds: null, endSeen: false, timer: null }
    controller = new AbortController()
    try {
      await streamChat(payload, handlersFor(activeTurn), auth.token, controller.signal, turnstileToken)
    } catch (err) {
      if (!isAbort(err)) {
        const msg = messageOf(err)
        errorText.value = msg
        emitChatError(msg)
      }
    } finally {
      activeTurn.settled = true
      sending.value = false
      controller = null
      if (!activeTurn.failed && activeTurn.status !== 'truncated' && !errorText.value) {
        emitChatDone()
      }
      void loadConversations()
      // 这里不再直接收思考线：正文已经开始流了，队列还得把最后几行放完（用户要的是「等队列放完再收」）
      const q = thinking
      if (q && q.target === activeTurn) {
        q.endSeen = true
        pumpThinking()
      }
    }
  }

  /**
   * 帧 → 状态。每个回调只认自己那一格：thought_step 只进队列，delta 只写 content。
   * 之所以每次都用 activeTurn 而不是模块级的 turn：切换会话会把 turn 置空，
   * 而迟到的帧仍会打进来 —— 让它写到自己那份快照上，不会污染新会话。
   * 队列同理：只有 `thinking.target === target` 时才认这一帧，否则是上一轮的迟到帧。
   */
  const handlersFor = (target: ChatTurn) => ({
    onMeta: (meta: MetaPayload) => {
      target.id = meta.messageId
      target.thinkingOpen = meta.supportsThinking === true
    },
    onThoughtStep: (step: string) => {
      const q = thinking
      if (!step || target.settled || !q || q.target !== target) return
      target.thinkingOpen = true
      q.pending.push(step)
      pumpThinking()
    },
    onThoughtEnd: (seconds: number) => {
      const q = thinking
      if (!q || q.target !== target) {
        target.thinkingOpen = false
        target.elapsed = seconds
        return
      }
      // 不在这里收：记下秒数，等队列放完由 closeThinking 收
      q.seconds = seconds
      q.endSeen = true
      pumpThinking()
    },
    onDelta: (piece: string) => {
      if (piece && !target.settled) {
        // 模型虽声明支持思考但本轮未产生任何思考帧：正文开始流式输出时立即收起空思考线
        const q = thinking
        const hasPending = Boolean(q && q.target === target && q.pending.length > 0)
        if (target.thinkingOpen && target.steps.length === 0 && !hasPending) {
          target.thinkingOpen = false
        }
        target.content += piece
      }
    },
    onUsage: (usage: UsagePayload) => {
      target.usage = usage
    },
    onDone: (reason: string) => {
      target.settled = true
      target.stopReason = reason
      target.status = reason === 'upstream' ? 'failed' : TRUNCATED_REASONS.has(reason) ? 'truncated' : 'done'
      if (target.status === 'failed') target.failed = true
    },
    onError: (err: ErrorPayload) => {
      target.failed = true
      target.retryable = err.retryable
      target.settled = true
      flushThinking()
      errorText.value = err.msg
      emitChatError(err.msg)
    },
    onSources: (sources: { citations: RagCitation[] }) => {
      target.citations = sources.citations
    },
    onReject: (msg: string) => {
      // 建流前就被拒绝：这条 assistant 占位根本没开始生成，撤掉它，问题行留着好改。
      errorText.value = msg
      emitChatError(msg)
      flushThinking()
      const index = messages.value.indexOf(target)
      if (index >= 0) messages.value.splice(index, 1)
      target.settled = true
    }
  })

  const abortLocal = (): void => {
    if (turn && !turn.settled) {
      turn.settled = true
      turn.thinkingOpen = false
    }
    flushThinking()
    controller?.abort()
    controller = null
  }

  const findLastAssistant = (): number => {
    for (let i = messages.value.length - 1; i >= 0; i--) {
      if (messages.value[i].role === 'assistant') return i
    }
    return -1
  }

  // 离开页面时不留悬空 timer：队列里没放的行就不放了，这里只保证不把定时器漏给 GC。
  // 注意不能在这里 flushThinking —— 那时组件已在卸载，往响应式数组里追加没有意义。
  // 单例可能由任意一个组件首次创建，没有活动 scope 时别调 onScopeDispose（Vue 会警告）。
  if (getCurrentScope()) {
    onScopeDispose(() => {
      const q = thinking
      if (q && q.timer != null) clearTimeout(q.timer)
      thinking = null
    })
  }

  return {
    catalog,
    catalogError,
    conversations,
    nextCursor,
    activeId,
    messages,
    sending,
    errorText,
    useRag,
    currentModel,
    currentModelSupportsThinking,
    loadCatalog,
    reloadCatalog,
    loadConversations,
    moreConversations,
    openConversation,
    startConversation,
    newConversation,
    send,
    sendWithFile,
    stop,
    regenerate,
    retry
  }
}

export type Chat = ReturnType<typeof createChat>

/**
 * 单例。会话列表挂在 Layout.vue、消息区挂在 Chat.vue，两边必须是同一份状态 ——
 * 各自 new 一份的话，侧边栏点了会话，消息区不会跟着换。
 */
let shared: Chat | null = null

export function useChat(): Chat {
  if (!shared) shared = createChat()
  return shared
}

/**
 * 供设置页调用：只有对话页已经建过单例时才刷新模型目录，
 * 否则会在纯设置页凭空造出一份 chat 状态。
 */
export function refreshChatCatalog(): void {
  if (!shared) return
  void shared.reloadCatalog()
}

function toTurn(item: ChatMessage): ChatTurn {
  return {
    key: `h-${item.id}`,
    id: item.id,
    role: item.role,
    content: item.content,
    status: item.status,
    stopReason: item.stopReason,
    // 历史里的 usage 只有两槽；reasoningTokens 恒 null，因为 reasoning 不落库
    usage: item.usage ? { ...item.usage, reasoningTokens: null } : null,
    steps: [],
    thinkingOpen: false,
    elapsed: null,
    settled: true,
    failed: item.status === 'failed',
    retryable: false,
    fromHistory: true,
    citations: []
  }
}

function messageOf(err: unknown): string {
  return err instanceof Error && err.message ? err.message : '请求失败，请稍后重试'
}

function buildImportMarkdownSummary(
  fileName: string,
  questions: ExtractedQuestion[],
  committed: CommitQuestionsResponse,
  channelText: string,
  warnings: string[],
  totalExtracted = questions.length,
  dedupedCount = 0,
  statusNote = '',
): string {
  const dedupeText = dedupedCount > 0 ? `（自动去重 ${dedupedCount} 题）` : ''
  const lines: string[] = [
    `已完成文件 **《${fileName}》** 的分片识别与建库${statusNote}，已通过 ${channelText} 成功写入 **${committed.savedCount} 道题**${dedupeText} 到个人科目 **「${committed.subjectName}」**。`,
    '',
    '### 本次入库题目预览',
  ]
  const preview = questions.slice(0, 12)
  preview.forEach((q, idx) => {
    const typeName = AI_QUESTION_TYPE_OPTIONS.find(t => t.value === q.type)?.label ?? '题目'
    const formatted = formatStudyAnswer(q)
    const answerText = q.type === 5 ? (formatted.details[0] || formatted.headline) : formatted.headline
    lines.push(`${idx + 1}. **[${typeName}]** ${q.title}`)
    lines.push(`   - **标准答案**：\`${answerText}\`${q.analysis ? ` · **解析**：${q.analysis}` : ''}`)
  })
  const remaining = Math.max(0, Math.max(totalExtracted, committed.savedCount) - preview.length)
  if (remaining > 0) {
    lines.push('', `> 其余 ${remaining} 道题已全部安全落库，可在下方一键进入背题翻卡或个人题库查看。`)
  }
  if (warnings.length) {
    lines.push('', `> 规范化提示：${warnings.slice(0, 3).join('；')}`)
  }
  return lines.join('\n')
}

function isAbort(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError'
}
