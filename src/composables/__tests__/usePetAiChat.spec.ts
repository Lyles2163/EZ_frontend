import { describe, expect, it, vi } from 'vitest'
import {
  buildPetBubbleExcerpt,
  computePopoverPosition,
  usePetAiChat,
} from '../usePetAiChat'
import type { ModelCatalog, StreamHandlers } from '../../api/chat'

const SAMPLE_CATALOG: ModelCatalog = {
  defaultModel: 'deepseek-chat',
  defaultEffort: 'medium',
  efforts: ['low', 'medium', 'high'],
  models: [
    { key: 'deepseek-chat', name: 'DeepSeek Chat', supportsThinking: false },
    { key: 'u:1:gpt-4o', name: 'My Custom GPT', tag: '自定义', supportsThinking: true },
  ],
}

describe('usePetAiChat — 桌宠接入 EZ-Up AI 服务', () => {
  it('buildPetBubbleExcerpt 剥离 Markdown/代码块并优雅截断为气泡短句', () => {
    const md = '### 结论\n**多线程**里 `volatile` 不保证原子性。\n```java\ncount++;\n```\n详见 [文档](https://example.com)。'
    const excerpt = buildPetBubbleExcerpt(md, 24)
    expect(excerpt).not.toContain('```')
    expect(excerpt).not.toContain('**')
    expect(excerpt).not.toContain('https://')
    expect(excerpt.length).toBeLessThanOrEqual(24)
    expect(excerpt.endsWith('…')).toBe(true)

    expect(buildPetBubbleExcerpt('   ')).toContain('对话卡片')
  })

  it('computePopoverPosition 优先摆在桌宠左侧并在视口边缘安全夹取', () => {
    const leftSide = computePopoverPosition(
      { x: 1100, y: 620, width: 120, height: 150 },
      { width: 1440, height: 900 },
    )
    expect(leftSide.left).toBeLessThan(1100)
    expect(leftSide.top).toBeGreaterThanOrEqual(92)
    expect(leftSide.top + 448).toBeLessThanOrEqual(900 - 14)

    // 桌宠贴在屏幕最左侧时自动翻到右侧且不越界
    const rightSide = computePopoverPosition(
      { x: 20, y: 120, width: 120, height: 150 },
      { width: 1440, height: 900 },
    )
    expect(rightSide.left).toBeGreaterThan(140)
    expect(rightSide.top).toBeGreaterThanOrEqual(92)
  })

  it('未登录时拦截发送并给出明确提示，不请求后端', async () => {
    const fetchCatalogMock = vi.fn()
    const createConvMock = vi.fn()
    const streamMock = vi.fn()

    const chat = usePetAiChat({
      getToken: () => null,
      isLoggedIn: () => false,
      api: {
        fetchModelCatalog: fetchCatalogMock,
        createConversation: createConvMock,
        streamChat: streamMock,
      },
    })

    await chat.send('你好')
    expect(chat.errorText.value).toContain('登录')
    expect(fetchCatalogMock).not.toHaveBeenCalled()
    expect(createConvMock).not.toHaveBeenCalled()
    expect(streamMock).not.toHaveBeenCalled()
  })

  it('登录后懒建会话、复用多轮上下文，并联动桌宠思考与气泡回复回调', async () => {
    const fetchCatalogMock = vi.fn(async () => SAMPLE_CATALOG)
    const createConvMock = vi.fn(async () => ({
      id: 42,
      title: '新对话',
      modelKey: 'deepseek-chat',
      effort: 'medium',
      messageCount: 0,
      lastPreview: '',
      updateTime: Date.now(),
    }))
    const streamMock = vi.fn(async (_payload: unknown, handlers: StreamHandlers, _token: string | null) => {
      handlers.onMeta?.({
        conversationId: 42,
        messageId: 101,
        modelKey: 'deepseek-chat',
        effort: 'medium',
        supportsThinking: false,
      })
      handlers.onDelta?.('你好呀，')
      handlers.onDelta?.('我是接入了 EZ-Up AI 的桌宠！')
      handlers.onDone?.('stop')
    })

    const onThinking = vi.fn()
    const onReplied = vi.fn()
    const onError = vi.fn()

    const chat = usePetAiChat({
      getToken: () => 'jwt-token-123',
      isLoggedIn: () => true,
      api: {
        fetchModelCatalog: fetchCatalogMock,
        createConversation: createConvMock,
        streamChat: streamMock,
        newClientMsgId: () => 'cid-1',
      },
      callbacks: { onThinking, onReplied, onError },
    })

    await chat.send('帮我讲下死锁的四个条件')
    expect(createConvMock).toHaveBeenCalledTimes(1)
    expect(streamMock).toHaveBeenCalledTimes(1)
    expect(streamMock.mock.calls[0]?.[2]).toBe('jwt-token-123')
    expect(chat.conversationId.value).toBe(42)
    expect(chat.turns.value).toHaveLength(2)
    expect(chat.turns.value[1]?.content).toBe('你好呀，我是接入了 EZ-Up AI 的桌宠！')
    expect(chat.turns.value[1]?.status).toBe('done')
    expect(onThinking).toHaveBeenCalledTimes(1)
    expect(onReplied).toHaveBeenCalledWith('你好呀，我是接入了 EZ-Up AI 的桌宠！')
    expect(onError).not.toHaveBeenCalled()

    // 第二轮复用同一个 conversationId，不再新建空会话
    await chat.send('继续展开第一个条件')
    expect(createConvMock).toHaveBeenCalledTimes(1)
    expect(streamMock).toHaveBeenCalledTimes(2)
    expect(chat.turns.value).toHaveLength(4)

    // 重置对话清空历史并复位 conversationId
    chat.resetConversation()
    expect(chat.conversationId.value).toBeNull()
    expect(chat.turns.value).toHaveLength(0)
  })

  it('后端拒绝或流报错时正确落盘错误并通知桌宠', async () => {
    const onError = vi.fn()
    const chat = usePetAiChat({
      getToken: () => 'jwt-token',
      isLoggedIn: () => true,
      api: {
        fetchModelCatalog: async () => SAMPLE_CATALOG,
        createConversation: async () => ({
          id: 7,
          title: '',
          modelKey: 'deepseek-chat',
          effort: 'medium',
          messageCount: 0,
          lastPreview: '',
          updateTime: Date.now(),
        }),
        streamChat: async (_payload, handlers) => {
          handlers.onReject?.('当前模型配额已用尽')
        },
        newClientMsgId: () => 'cid-err',
      },
      callbacks: { onError },
    })

    await chat.send('测试报错')
    expect(chat.errorText.value).toBe('当前模型配额已用尽')
    expect(chat.turns.value[1]?.status).toBe('failed')
    expect(onError).toHaveBeenCalledWith('当前模型配额已用尽')
  })
})
