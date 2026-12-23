// src/utils/chatTools.ts
/**
 * AI 问答主界面的纯工具集：
 * - 解析内联 <think>...</think> 思考段（MessageItem 与 Markdown 导出共用唯一口径）
 * - 提取单条 AI 回复的完整复制文本
 * - 剪贴板复制（优先 navigator.clipboard，非 HTTPS/权限受限时自动回退 textarea + execCommand）
 * - 将当前问答整理为结构化 Markdown (.md) 并触发本地下载
 */
import type { RagCitation } from '../api/sse'
import type { ChatTurn } from '../composables/useChat'

export interface ParsedInlineThought {
  steps: string[]
  open: boolean
  body: string
}

/**
 * 兼容两类思考内容来源：
 * 1. 后端标准 SSE `thought_step` 帧（优先，存于 turn.steps）
 * 2. 部分自建 OpenAI 兼容端点直接在正文中输出 `<think>...</think>`（无 thought_step 时自动拆出）
 */
export function parseInlineThought(
  raw: string,
  hasExternalSteps: boolean,
  settled: boolean
): ParsedInlineThought {
  if (hasExternalSteps || !raw) {
    return { steps: [], open: false, body: raw }
  }
  const openMatch = /^\s*<think>\s*/i.exec(raw)
  if (!openMatch) {
    return { steps: [], open: false, body: raw }
  }
  const afterOpen = raw.slice(openMatch[0].length)
  const closeIdx = afterOpen.search(/<\/think>/i)
  if (closeIdx === -1) {
    const lines = afterOpen
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean)
    return { steps: lines, open: !settled, body: '' }
  }
  const thoughtText = afterOpen.slice(0, closeIdx)
  const body = afterOpen.slice(closeIdx).replace(/^<\/think>\s*/i, '')
  const lines = thoughtText
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean)
  return { steps: lines, open: false, body }
}

export function formatCitationLine(c: RagCitation): string {
  const parts = [`《${c.book || '未命名文档'}》`]
  if (c.chapterPath) parts.push(c.chapterPath)
  if (c.title) parts.push(c.title)
  const suffix = c.pageNo != null ? `（第 ${c.pageNo} 页）` : ''
  return `${c.index}. ${parts.join(' · ')}${suffix}`
}

function buildImageSummaryLines(turn: ChatTurn): string[] {
  const job = turn.imageGeneration
  if (!job) return []
  const lines: string[] = [
    `图片生成提示词：${job.prompt}`,
    `生图模型：${job.modelName || job.modelKey}`,
    `尺寸与数量：${job.size || '上游默认'} · ${job.count} 张`,
  ]
  if (job.status === 'generating') {
    lines.push('状态：生成中')
  } else if (job.status === 'failed') {
    lines.push(`状态：生成失败（${job.error || '未知错误'}）`)
  } else if (job.record) {
    lines.push(`状态：已生成 ${job.record.images.length} 张（耗时 ${(job.record.latencyMs / 1000).toFixed(1)} 秒）`)
    job.record.images.forEach((img, idx) => {
      const fileName = img.objectKey.split('/').pop() || `image-${idx + 1}.png`
      lines.push(`- 图片 ${idx + 1}：${fileName}`)
    })
  }
  return lines
}

/**
 * 提取一条 AI 回复的完整可复制内容：
 * - 普通对话/文件导题：剔除内联 `<think>` 包装后的完整 Markdown 正文；若有 RAG 引用，附带参考资料列表
 * - 生图回复：正文与生图摘要一并保留
 */
export function getReplyCopyText(turn: ChatTurn): string {
  const parsed = parseInlineThought(turn.content, turn.steps.length > 0, turn.settled)
  const body = parsed.body.trim()
  const sections: string[] = []

  if (body) {
    sections.push(parsed.body.trimEnd())
  }

  if (turn.imageGeneration) {
    const summary = buildImageSummaryLines(turn).join('\n')
    if (summary) sections.push(summary)
  }

  if (turn.citations.length > 0) {
    const citeLines = ['---', '参考资料：', ...turn.citations.map(formatCitationLine)]
    sections.push(citeLines.join('\n'))
  }

  return sections.join('\n\n').trim()
}

/**
 * 复制文本到剪贴板：
 * 1. 优先使用现代 Clipboard API；
 * 2. 若浏览器处于非安全上下文或拒绝 Clipboard API，自动回退隐藏 textarea + execCommand('copy')；
 * 3. 均失败时抛出明确错误，便于页面展示失败反馈。
 */
export async function copyTextToClipboard(text: string): Promise<void> {
  if (!text) {
    throw new Error('没有可复制的内容')
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // 某些 HTTP 内网环境或权限受限时 clipboard.writeText 会抛异常，回落到 execCommand
    }
  }

  if (typeof document === 'undefined' || !document.body) {
    throw new Error('当前环境不支持剪贴板复制')
  }

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.top = '-9999px'
  textarea.style.left = '-9999px'
  textarea.style.opacity = '0'

  const activeEl =
    typeof HTMLElement !== 'undefined' && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
  document.body.appendChild(textarea)
  try {
    textarea.focus()
    textarea.select()
    textarea.setSelectionRange(0, textarea.value.length)
    const ok = typeof document.execCommand === 'function' && document.execCommand('copy')
    if (!ok) {
      throw new Error('浏览器拒绝了剪贴板写入，请检查权限或手动复制')
    }
  } finally {
    textarea.remove()
    activeEl?.focus?.()
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatExportDateTime(date: Date): string {
  return (
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ` +
    `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
  )
}

export function formatFilenameStamp(date: Date): string {
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}-` +
    `${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`
  )
}

export function deriveConversationTitle(messages: ChatTurn[], explicitTitle?: string): string {
  const cleanedExplicit = explicitTitle?.trim()
  if (cleanedExplicit) return cleanedExplicit

  const firstUser = messages.find(m => m.role === 'user' && m.content.trim())
  if (firstUser) {
    const firstLine = firstUser.content
      .replace(/^🎨\s*生成图片[:：]\s*/, '')
      .replace(/^📎\s*\*\*(.+?)\*\*\s*/, '$1 ')
      .split(/\r?\n/)[0]
      .replace(/\s+/g, ' ')
      .trim()
    if (firstLine) {
      return firstLine.length > 40 ? `${firstLine.slice(0, 40)}…` : firstLine
    }
  }
  return 'EZ-AI 问答记录'
}

export function buildMarkdownFilename(title?: string, date: Date = new Date()): string {
  const safeBase = (title ?? '')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42)
  const prefix = safeBase || 'ez-ai-chat'
  return `${prefix}-${formatFilenameStamp(date)}.md`
}

export interface ConversationMarkdownOptions {
  title?: string
  modelName?: string
  exportedAt?: Date
  messages: ChatTurn[]
}

/**
 * 将当前会话问答整理为结构清晰的 Markdown 文档。
 */
export function buildConversationMarkdown(options: ConversationMarkdownOptions): string {
  const exportedAt = options.exportedAt ?? new Date()
  const title = deriveConversationTitle(options.messages, options.title)
  const userCount = options.messages.filter(m => m.role === 'user').length
  const assistantCount = options.messages.filter(m => m.role === 'assistant').length

  const lines: string[] = [
    `# ${title}`,
    '',
    `- 导出时间：${formatExportDateTime(exportedAt)}`,
    `- 消息统计：共 ${options.messages.length} 条（提问 ${userCount} 条 / 回复 ${assistantCount} 条）`,
  ]
  if (options.modelName?.trim()) {
    lines.push(`- 当前模型：${options.modelName.trim()}`)
  }

  options.messages.forEach((turn, idx) => {
    lines.push('', '---', '')
    const roleLabel = turn.role === 'user' ? '用户提问' : 'EZ-AI 回复'
    lines.push(`## ${idx + 1}. ${roleLabel}`, '')

    if (turn.role === 'user') {
      lines.push(turn.content.trim() || '（空消息）')
      return
    }

    const parsed = parseInlineThought(turn.content, turn.steps.length > 0, turn.settled)
    const steps = turn.steps.length > 0 ? turn.steps : parsed.steps
    const body = parsed.body.trim()

    if (steps.length > 0) {
      const elapsedSuffix = turn.elapsed != null ? `（耗时 ${turn.elapsed.toFixed(1)} 秒）` : ''
      lines.push(`> **思考过程${elapsedSuffix}**`)
      steps.forEach(step => {
        lines.push(`> - ${step.replace(/\r?\n/g, ' ')}`)
      })
      lines.push('')
    }

    if (body) {
      lines.push(parsed.body.trimEnd())
    } else if (turn.imageGeneration) {
      // 图片生成卡片不重复输出「无正文」占位
    } else if (turn.status === 'truncated') {
      lines.push('_（回答在此中断）_')
    } else if (!turn.settled && !turn.failed) {
      lines.push('_（正在生成中…）_')
    } else if (turn.failed) {
      lines.push('_（该条回复生成失败）_')
    } else {
      lines.push('_（无文本内容）_')
    }

    if (turn.imageGeneration) {
      const job = turn.imageGeneration
      lines.push('', '### 生成图片结果', '')
      lines.push(`- 提示词：${job.prompt}`)
      lines.push(`- 模型：${job.modelName || job.modelKey}`)
      lines.push(`- 尺寸：${job.size || '上游默认'}`)
      lines.push(`- 数量：${job.count} 张`)
      if (job.status === 'generating') {
        lines.push('- 状态：生成中（尚未完成）')
      } else if (job.status === 'failed') {
        lines.push(`- 状态：生成失败（${job.error || '未知错误'}）`)
      } else if (job.record) {
        lines.push(`- 耗时：${(job.record.latencyMs / 1000).toFixed(1)} 秒`)
        job.record.images.forEach((img, imgIdx) => {
          const name = img.objectKey.split('/').pop() || `image-${imgIdx + 1}.png`
          lines.push(`- 成图 ${imgIdx + 1}：\`${name}\`（${img.contentType}）`)
        })
      }
    }

    if (turn.citations.length > 0) {
      lines.push('', '### 参考资料', '')
      turn.citations.forEach(c => {
        lines.push(formatCitationLine(c))
      })
    }

    if (turn.importReceipt) {
      const r = turn.importReceipt
      lines.push(
        '',
        `> 已入库回执：科目「${r.subjectName}」，共写入 ${r.savedCount} 题（来源文件：${r.fileName}）`
      )
    }

    if (!turn.imageGeneration) {
      if (!turn.settled && !turn.failed && body) {
        lines.push('', '> 注：导出时该条回复仍在生成中。')
      } else if (turn.status === 'truncated' && body) {
        lines.push('', '> 注：该条回复在生成过程中已中断。')
      } else if (turn.failed && body) {
        lines.push('', '> 注：该条回复未能完整生成。')
      }
    }
  })

  lines.push('')
  return lines.join('\n')
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType = 'text/markdown;charset=utf-8'
): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    throw new Error('当前环境不支持文件下载')
  }
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  try {
    link.click()
  } finally {
    link.remove()
    setTimeout(() => {
      URL.revokeObjectURL(url)
    }, 1000)
  }
}
