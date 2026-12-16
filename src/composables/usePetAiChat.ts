import { computed, ref } from 'vue'
import {
  createConversation,
  fetchModelCatalog,
  newClientMsgId,
  stopMessage,
  streamChat,
  type ModelCatalog,
  type StreamHandlers,
} from '../api/chat'
import { AuthError, BizError, HttpError } from '../api/request'

export interface PetChatAnchor {
  x: number
  y: number
  width: number
  height: number
}

export type PetChatTurnStatus = 'streaming' | 'done' | 'failed' | 'stopped'

export interface PetChatTurn {
  key: string
  id?: number
  role: 'user' | 'assistant'
  content: string
  thinkingLine: string
  status: PetChatTurnStatus
  errorText?: string
}

export interface PetAiChatApi {
  fetchModelCatalog: typeof fetchModelCatalog
  createConversation: typeof createConversation
  streamChat: typeof streamChat
  stopMessage: typeof stopMessage
  newClientMsgId: typeof newClientMsgId
}

export interface PetAiChatCallbacks {
  onThinking?: () => void
  onReplied?: (excerpt: string) => void
  onError?: (message: string) => void
  onStopped?: () => void
}

export interface PetAiChatOptions {
  getToken: () => string | null
  isLoggedIn: () => boolean
  api?: Partial<PetAiChatApi>
  callbacks?: PetAiChatCallbacks
}

const DEFAULT_API: PetAiChatApi = {
  fetchModelCatalog,
  createConversation,
  streamChat,
  stopMessage,
  newClientMsgId,
}

const POPOVER_W = 368
const POPOVER_H = 448
const EDGE_GAP = 14
const HEADER_SAFE_TOP = 92
const BUBBLE_EXCERPT_LIMIT = 54

function messageOf(err: unknown): string {
  if (err instanceof AuthError) return err.message || '登录状态已失效，请重新登录'
  if (err instanceof BizError || err instanceof HttpError) return err.message
  if (err instanceof Error && err.message) return err.message
  return 'AI 服务暂时不可用，请确认后端网关已启动'
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError'
}

/**
 * 将 AI 回复提炼成适合桌宠头顶气泡播报的一句精简摘录：
 * 去除代码块、Markdown 符号与多余空白，避免超长代码撑爆气泡。
 */
export function buildPetBubbleExcerpt(raw: string, maxLen = BUBBLE_EXCERPT_LIMIT): string {
  const cleaned = raw
    .replace(/```[\s\S]*?```/g, ' [代码] ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()

  if (!cleaned) return '回答写好啦，在对话卡片里看详细内容吧~'
  if (cleaned.length <= maxLen) return cleaned
  return `${cleaned.slice(0, Math.max(8, maxLen - 1)).trimEnd()}…`
}

/**
 * 根据桌宠命中盒与视口尺寸计算对话浮窗的贴合位置：
 * 优先摆在桌宠左侧（靠近底部时向上对齐），空间不够自动翻到右侧并严控在可视区内。
 */
export function computePopoverPosition(
  anchor: PetChatAnchor | null,
  viewport: { width: number; height: number },
  size: { width?: number; height?: number } = {},
): { left: number; top: number } {
  const w = Math.min(size.width ?? POPOVER_W, Math.max(260, viewport.width - EDGE_GAP * 2))
  const h = Math.min(size.height ?? POPOVER_H, Math.max(240, viewport.height - HEADER_SAFE_TOP - EDGE_GAP))

  if (!anchor) {
    return {
      left: Math.max(EDGE_GAP, Math.round(viewport.width - w - 24)),
      top: Math.max(HEADER_SAFE_TOP, Math.round(viewport.height - h - 24)),
    }
  }

  const gap = 14
  const preferLeft = anchor.x - w - gap
  const fallbackRight = anchor.x + anchor.width + gap
  let left = preferLeft >= EDGE_GAP ? preferLeft : fallbackRight
  if (left + w > viewport.width - EDGE_GAP) {
    left = viewport.width - w - EDGE_GAP
  }
  left = Math.max(EDGE_GAP, Math.round(left))

  // 默认底边与桌宠脚底平齐，视觉上像从桌宠身旁浮出的快捷窗口
  const preferredTop = anchor.y + anchor.height - h
  const maxTop = Math.max(HEADER_SAFE_TOP, viewport.height - h - EDGE_GAP)
  const top = Math.round(Math.min(maxTop, Math.max(HEADER_SAFE_TOP, preferredTop)))
  return { left, top }
}

export function usePetAiChat(options: PetAiChatOptions) {
  const api: PetAiChatApi = { ...DEFAULT_API, ...options.api }
  const callbacks = options.callbacks ?? {}

  const open = ref(false)
  const anchor = ref<PetChatAnchor | null>(null)
  const catalog = ref<ModelCatalog | null>(null)
  const catalogLoading = ref(false)
  const catalogError = ref('')
  const selectedModelKey = ref('')
  const useRag = ref(false)

  const conversationId = ref<number | null>(null)
  const turns = ref<PetChatTurn[]>([])
  const sending = ref(false)
  const errorText = ref('')

  let controller: AbortController | null = null
  let activeMessageId: number | null = null
  let seq = 0

  const models = computed(() => catalog.value?.models ?? [])

  const activeModel = computed(() => {
    const list = models.value
    if (!list.length) return null
    return (
      list.find((m) => m.key === selectedModelKey.value) ??
      list.find((m) => m.key === catalog.value?.defaultModel) ??
      list[0]
    )
  })

  async function loadCatalog(force = false): Promise<void> {
    if (!options.isLoggedIn()) return
    if (catalog.value && !force) return
    if (catalogLoading.value) return
    catalogLoading.value = true
    catalogError.value = ''
    try {
      const data = await api.fetchModelCatalog()
      catalog.value = data
      if (!selectedModelKey.value || !data.models.some((m) => m.key === selectedModelKey.value)) {
        selectedModelKey.value = data.defaultModel || data.models[0]?.key || ''
      }
    } catch (err) {
      catalogError.value = messageOf(err)
    } finally {
      catalogLoading.value = false
    }
  }

  function openPopover(nextAnchor?: PetChatAnchor | null): void {
    if (nextAnchor !== undefined) anchor.value = nextAnchor
    open.value = true
    if (options.isLoggedIn()) {
      void loadCatalog()
    }
  }

  function closePopover(): void {
    open.value = false
  }

  function abortInFlight(): void {
    if (controller) {
      controller.abort()
      controller = null
    }
  }

  function stop(): void {
    if (!sending.value) return
    const msgId = activeMessageId
    abortInFlight()
    sending.value = false
    const last = turns.value[turns.value.length - 1]
    if (last && last.role === 'assistant' && last.status === 'streaming') {
      last.status = 'stopped'
      last.thinkingLine = ''
    }
    if (msgId != null) {
      void api.stopMessage(msgId).catch(() => undefined)
    }
    callbacks.onStopped?.()
  }

  function resetConversation(): void {
    if (sending.value) stop()
    conversationId.value = null
    turns.value = []
    errorText.value = ''
    activeMessageId = null
  }

  function clearForAuthChange(): void {
    resetConversation()
    catalog.value = null
    catalogError.value = ''
    selectedModelKey.value = ''
  }

  async function send(rawText: string): Promise<void> {
    const text = rawText.trim()
    if (!text || sending.value) return
    if (!options.isLoggedIn()) {
      errorText.value = '请先登录账号后再使用 AI 对话服务'
      return
    }

    errorText.value = ''
    if (!catalog.value) {
      await loadCatalog()
    }

    const modelKey = activeModel.value?.key || selectedModelKey.value || undefined
    const effort = catalog.value?.defaultEffort || undefined

    sending.value = true
    activeMessageId = null
    callbacks.onThinking?.()

    try {
      if (conversationId.value == null) {
        const created = await api.createConversation({ modelKey, effort })
        conversationId.value = created.id
      }
    } catch (err) {
      sending.value = false
      const msg = messageOf(err)
      errorText.value = msg
      callbacks.onError?.(msg)
      return
    }

    const userTurn: PetChatTurn = {
      key: `u-${++seq}`,
      role: 'user',
      content: text,
      thinkingLine: '',
      status: 'done',
    }
    turns.value.push(userTurn)

    turns.value.push({
      key: `a-${++seq}`,
      role: 'assistant',
      content: '',
      thinkingLine: '',
      status: 'streaming',
    })
    const assistantTurn = turns.value[turns.value.length - 1]

    const localController = new AbortController()
    controller = localController

    let rejectedOrErrored = false

    const handlers: StreamHandlers = {
      onMeta(meta) {
        activeMessageId = meta.messageId || null
        assistantTurn.id = meta.messageId || undefined
      },
      onThoughtStep(step) {
        if (step && assistantTurn.status === 'streaming') {
          assistantTurn.thinkingLine = step
        }
      },
      onThoughtEnd() {
        assistantTurn.thinkingLine = ''
      },
      onDelta(delta) {
        if (!delta) return
        assistantTurn.thinkingLine = ''
        assistantTurn.content += delta
      },
      onDone() {
        assistantTurn.thinkingLine = ''
        if (assistantTurn.status === 'streaming') {
          assistantTurn.status = 'done'
        }
      },
      onError(err) {
        rejectedOrErrored = true
        assistantTurn.thinkingLine = ''
        assistantTurn.status = 'failed'
        const msg = err.msg || '生成回复失败，请稍后重试'
        assistantTurn.errorText = msg
        errorText.value = msg
        callbacks.onError?.(msg)
      },
      onReject(msg) {
        rejectedOrErrored = true
        assistantTurn.thinkingLine = ''
        assistantTurn.status = 'failed'
        const textMsg = msg || '请求被 AI 服务拒绝'
        assistantTurn.errorText = textMsg
        errorText.value = textMsg
        callbacks.onError?.(textMsg)
      },
    }

    try {
      await api.streamChat(
        {
          conversationId: conversationId.value,
          content: text,
          modelKey,
          effort,
          clientMsgId: api.newClientMsgId(),
          useRag: useRag.value,
        },
        handlers,
        options.getToken(),
        localController.signal,
      )
      if (assistantTurn.status === 'streaming') {
        assistantTurn.status = rejectedOrErrored ? 'failed' : 'done'
      }
      if (!rejectedOrErrored && assistantTurn.status === 'done') {
        callbacks.onReplied?.(buildPetBubbleExcerpt(assistantTurn.content))
      }
    } catch (err) {
      if (isAbortError(err)) {
        if (assistantTurn.status === 'streaming') {
          assistantTurn.status = 'stopped'
        }
      } else {
        rejectedOrErrored = true
        assistantTurn.thinkingLine = ''
        assistantTurn.status = 'failed'
        const msg = messageOf(err)
        assistantTurn.errorText = msg
        errorText.value = msg
        callbacks.onError?.(msg)
      }
    } finally {
      if (controller === localController) controller = null
      activeMessageId = null
      sending.value = false
    }
  }

  return {
    open,
    anchor,
    catalog,
    catalogLoading,
    catalogError,
    models,
    activeModel,
    selectedModelKey,
    useRag,
    conversationId,
    turns,
    sending,
    errorText,
    loadCatalog,
    openPopover,
    closePopover,
    send,
    stop,
    resetConversation,
    clearForAuthChange,
  }
}
