// src/components/practice/choiceLayout.ts

export type ChoiceLayoutMode = 'compact-2' | 'wide-2' | 'stack'

export const COMPACT_2_MAX_WIDTH = 16
export const WIDE_2_MAX_WIDTH = 36

function isWideChar(ch: string): boolean {
  const code = ch.codePointAt(0) ?? 0
  return (
    (code >= 0x2e80 && code <= 0xa4cf)
    || (code >= 0xac00 && code <= 0xd7af)
    || (code >= 0xf900 && code <= 0xfaff)
    || (code >= 0xfe10 && code <= 0xfe6f)
    || (code >= 0xff00 && code <= 0xff60)
    || (code >= 0xffe0 && code <= 0xffe6)
    || code >= 0x20000
  )
}

/** 估算选项文本的水平视觉宽度：中日韩及全角字符计 2，其余半角字符计 1。 */
export function visualTextWidth(text: string): number {
  const trimmed = text.trim()
  let width = 0
  for (const ch of trimmed) {
    width += isWideChar(ch) ? 2 : 1
  }
  return width
}

/**
 * 按选项内容视觉宽度与是否换行决定布局形态：
 * - compact-2：极短选项（单词、短词、数字）用受控宽度 2 列网格，避免拉出大片留白；
 * - wide-2：中短选项用等宽 2 列网格，减少纵向高度；
 * - stack：长句、含换行或选项数不足 2 时保持单列全宽。
 */
export function resolveChoiceLayout(
  options: ReadonlyArray<{ content: string }>,
): ChoiceLayoutMode {
  if (options.length < 2) return 'stack'

  let maxWidth = 0
  for (const option of options) {
    if (/[\r\n]/.test(option.content)) return 'stack'
    const w = visualTextWidth(option.content)
    if (w > maxWidth) maxWidth = w
  }

  if (maxWidth <= COMPACT_2_MAX_WIDTH) return 'compact-2'
  if (maxWidth <= WIDE_2_MAX_WIDTH) return 'wide-2'
  return 'stack'
}
