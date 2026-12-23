import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ChatTurn } from '../../composables/useChat'
import {
  buildConversationMarkdown,
  buildMarkdownFilename,
  copyTextToClipboard,
  deriveConversationTitle,
  downloadTextFile,
  getReplyCopyText,
  parseInlineThought,
} from '../chatTools'

function makeTurn(overrides: Partial<ChatTurn>): ChatTurn {
  return {
    key: 't-1',
    role: 'assistant',
    content: '',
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
    ...overrides,
  }
}

describe('chatTools', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('parseInlineThought 正确拆分内联 <think> 标签并在存在外部 steps 时保持原文', () => {
    const parsed = parseInlineThought('<think>\n第一步分析\n第二步验证\n</think>\n最终回答内容', false, true)
    expect(parsed.steps).toEqual(['第一步分析', '第二步验证'])
    expect(parsed.open).toBe(false)
    expect(parsed.body).toBe('最终回答内容')

    const streaming = parseInlineThought('<think>思考中', false, false)
    expect(streaming.steps).toEqual(['思考中'])
    expect(streaming.open).toBe(true)
    expect(streaming.body).toBe('')

    const withExternal = parseInlineThought('<think>保留原文</think>正文', true, true)
    expect(withExternal.steps).toEqual([])
    expect(withExternal.body).toBe('<think>保留原文</think>正文')
  })

  it('getReplyCopyText 提取完整回复内容：去 <think>、附带参考资料与生图摘要', () => {
    const plain = makeTurn({ content: '## 标题\n\n- 要点 1\n- 要点 2' })
    expect(getReplyCopyText(plain)).toBe('## 标题\n\n- 要点 1\n- 要点 2')

    const withThinkAndCitations = makeTurn({
      content: '<think>先想一下</think>核心结论如下 [1]。',
      citations: [
        {
          index: 1,
          docId: 10,
          chunkId: 20,
          title: '虚拟内存',
          book: '操作系统导论',
          chapterPath: '第 15 章',
          pageNo: 128,
          cosine: 0.91,
        },
      ],
    })
    expect(getReplyCopyText(withThinkAndCitations)).toBe(
      '核心结论如下 [1]。\n\n---\n参考资料：\n1. 《操作系统导论》 · 第 15 章 · 虚拟内存（第 128 页）'
    )

    const imageTurn = makeTurn({
      imageGeneration: {
        mode: 'standalone',
        roundId: 'round-1',
        triggerSource: 'explicit',
        status: 'done',
        prompt: '赛博朋克雨夜霓虹街道',
        modelKey: 'u:1:2',
        modelName: 'Flux Pro',
        size: '1024x1024',
        count: 1,
        error: null,
        record: {
          id: 'rec-1',
          prompt: '赛博朋克雨夜霓虹街道',
          modelKey: 'u:1:2',
          modelName: 'Flux Pro',
          size: '1024x1024',
          createdAt: 1700000000000,
          latencyMs: 12500,
          images: [
            {
              id: 'img-1',
              objectKey: 'u1/20261222/demo.png',
              url: 'blob:demo',
              bytes: 204800,
              contentType: 'image/png',
            },
          ],
        },
      },
    })
    const summary = getReplyCopyText(imageTurn)
    expect(summary).toContain('图片生成提示词：赛博朋克雨夜霓虹街道')
    expect(summary).toContain('生图模型：Flux Pro')
    expect(summary).toContain('demo.png')
  })

  it('copyTextToClipboard 优先调用 Clipboard API，失败时自动回退 execCommand', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })

    await copyTextToClipboard('完整回复')
    expect(writeText).toHaveBeenCalledWith('完整回复')

    // 模拟 Clipboard API 被拒，回退到 textarea + execCommand
    const rejectedWrite = vi.fn().mockRejectedValue(new Error('Permission denied'))
    vi.stubGlobal('navigator', { clipboard: { writeText: rejectedWrite } })

    const fakeTextarea = {
      value: '',
      style: {} as Record<string, string>,
      setAttribute: vi.fn(),
      focus: vi.fn(),
      select: vi.fn(),
      setSelectionRange: vi.fn(),
      remove: vi.fn(),
    }
    const execCommand = vi.fn().mockReturnValue(true)
    vi.stubGlobal('document', {
      activeElement: null,
      body: { appendChild: vi.fn() },
      createElement: vi.fn().mockReturnValue(fakeTextarea),
      execCommand,
    })

    await copyTextToClipboard('回退文本')
    expect(execCommand).toHaveBeenCalledWith('copy')
    expect(fakeTextarea.value).toBe('回退文本')
    expect(fakeTextarea.remove).toHaveBeenCalledTimes(1)

    // 两者均失败时抛出明确错误
    execCommand.mockReturnValue(false)
    await expect(copyTextToClipboard('失败文本')).rejects.toThrow('剪贴板')
    await expect(copyTextToClipboard('')).rejects.toThrow('没有可复制的内容')
  })

  it('buildConversationMarkdown 整理完整问答、思考步骤、引用与生图结果', () => {
    const messages: ChatTurn[] = [
      makeTurn({
        key: 'u-1',
        role: 'user',
        content: '分页和分段有什么区别？',
      }),
      makeTurn({
        key: 'a-1',
        role: 'assistant',
        steps: ['比较内存管理粒度', '整理对比表格'],
        elapsed: 2.4,
        content: '分页按固定大小切分，分段按逻辑模块划分。\n\n```ts\nconst pageSize = 4096\n```',
        citations: [
          {
            index: 1,
            docId: 1,
            chunkId: 2,
            title: '内存管理',
            book: 'CSAPP',
            chapterPath: null,
            pageNo: 88,
            cosine: null,
          },
        ],
      }),
      makeTurn({
        key: 'u-img-1',
        role: 'user',
        content: '🎨 生成图片：晨光下的橘猫',
      }),
      makeTurn({
        key: 'a-img-1',
        role: 'assistant',
        imageGeneration: {
          mode: 'standalone',
          roundId: 'round-2',
          triggerSource: 'default',
          status: 'done',
          prompt: '晨光下的橘猫',
          modelKey: 'u:1:9',
          modelName: 'Seedream',
          size: '1024x1024',
          count: 1,
          error: null,
          record: {
            id: 'r-1',
            prompt: '晨光下的橘猫',
            modelKey: 'u:1:9',
            modelName: 'Seedream',
            size: '1024x1024',
            createdAt: 1700000000000,
            latencyMs: 9200,
            images: [
              {
                id: 'i-1',
                objectKey: 'u/20261222/cat.png',
                url: 'blob:cat',
                bytes: 120000,
                contentType: 'image/png',
              },
            ],
          },
        },
      }),
    ]

    const md = buildConversationMarkdown({
      title: '操作系统复习',
      modelName: 'DeepSeek R1',
      exportedAt: new Date(2026, 11, 22, 11, 45, 9),
      messages,
    })

    expect(md).toContain('# 操作系统复习')
    expect(md).toContain('- 导出时间：2026-12-22 11:45:09')
    expect(md).toContain('- 消息统计：共 4 条（提问 2 条 / 回复 2 条）')
    expect(md).toContain('- 当前模型：DeepSeek R1')
    expect(md).toContain('## 1. 用户提问')
    expect(md).toContain('## 2. EZ-AI 回复')
    expect(md).toContain('> **思考过程（耗时 2.4 秒）**')
    expect(md).toContain('```ts\nconst pageSize = 4096\n```')
    expect(md).toContain('### 参考资料')
    expect(md).toContain('1. 《CSAPP》 · 内存管理（第 88 页）')
    expect(md).toContain('### 生成图片结果')
    expect(md).toContain('`cat.png`（image/png）')
  })

  it('deriveConversationTitle 与 buildMarkdownFilename 过滤非法文件名字符并附带时间戳', () => {
    const derived = deriveConversationTitle([
      makeTurn({ role: 'user', content: '什么是 TCP/IP: 三次握手?*<>' }),
    ])
    expect(derived).toBe('什么是 TCP/IP: 三次握手?*<>')

    const filename = buildMarkdownFilename(derived, new Date(2026, 11, 22, 9, 5, 3))
    expect(filename).toBe('什么是-TCP-IP-三次握手-20261222-090503.md')
    expect(filename).not.toMatch(/[\\/:*?"<>|]/)

    const fallback = buildMarkdownFilename('   ???   ', new Date(2026, 11, 22, 9, 5, 3))
    expect(fallback).toBe('ez-ai-chat-20261222-090503.md')
  })

  it('downloadTextFile 生成 Blob URL、触发点击并在延迟后释放 URL', () => {
    vi.useFakeTimers()
    const createObjectURL = vi.fn().mockReturnValue('blob:mock-md')
    const revokeObjectURL = vi.fn()
    const click = vi.fn()
    const remove = vi.fn()
    const fakeAnchor = {
      href: '',
      download: '',
      style: {} as Record<string, string>,
      click,
      remove,
    }
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    vi.stubGlobal('document', {
      body: { appendChild: vi.fn() },
      createElement: vi.fn().mockReturnValue(fakeAnchor),
    })

    downloadTextFile('# Demo', 'demo.md')
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(fakeAnchor.href).toBe('blob:mock-md')
    expect(fakeAnchor.download).toBe('demo.md')
    expect(click).toHaveBeenCalledTimes(1)
    expect(remove).toHaveBeenCalledTimes(1)
    expect(revokeObjectURL).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1000)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-md')
  })
})
