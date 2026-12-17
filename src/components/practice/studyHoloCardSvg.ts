// src/components/practice/studyHoloCardSvg.ts
import { difficultyText, formatStudyAnswer } from '../../api/practice/study'
import type { StudyQuestion } from '../../api/practice/types'
import type { Theme } from '../../composables/useTheme'

export interface StudyHoloCardSvgResult {
  frontUri: string
  backUri: string
  truncated: boolean
  svgHeight: number
}

export interface StudyHoloCardRenderOptions {
  hideOptions: boolean
  mastered: boolean
  cardPosition: number
  totalCards: number
  /** 纯净无条纹模式：去掉点阵网纹、虚线内框、四角准星与渐变光晕，呈现干净平整的阅读卡面 */
  plain?: boolean
  /** 沉静黑白极简模式：全卡面采用高对比度黑白墨纸色板，去除彩色强调 */
  monochrome?: boolean
}

const SVG_W = 1200
const SVG_H = 700
const FONT_STACK =
  "system-ui, -apple-system, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif"
const MONO_STACK = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"

export function escapeSvgText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function charDisplayWidth(ch: string): number {
  const code = ch.codePointAt(0) ?? 0
  // CJK、全角标点与常用中文引号/破折号按 2 宽度计，英文数字半角按 1.05 计
  if (
    (code >= 0x2e80 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7af) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe10 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xffef) ||
    (code >= 0x3000 && code <= 0x303f) ||
    (code >= 0x2014 && code <= 0x2026) ||
    code >= 0x20000
  ) {
    return 2
  }
  return 1.05
}

function measureDisplayUnits(text: string): number {
  let units = 0
  for (const ch of Array.from(text ?? '')) {
    if (ch === '\n' || ch === '\r') continue
    units += charDisplayWidth(ch)
  }
  return units
}

/** 按视觉等宽折行，保留原换行并在超出 maxLines 时截断并标注 truncated */
export function wrapDisplayLines(
  raw: string,
  maxUnits: number,
  maxLines: number,
): { lines: string[]; truncated: boolean } {
  const normalized = (raw ?? '').replace(/\r\n/g, '\n').trim()
  if (!normalized) return { lines: [], truncated: false }

  const out: string[] = []
  let truncated = false
  const paragraphs = normalized.split('\n')

  for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
    const para = paragraphs[pIdx]!.trim()
    if (!para) continue

    let line = ''
    let units = 0
    for (const ch of Array.from(para)) {
      const w = charDisplayWidth(ch)
      if (units + w > maxUnits && line.length > 0) {
        out.push(line)
        if (out.length >= maxLines) {
          truncated = true
          break
        }
        line = ch === ' ' ? '' : ch
        units = ch === ' ' ? 0 : w
      } else {
        line += ch
        units += w
      }
    }
    if (truncated) break
    if (line.length > 0) {
      out.push(line)
      if (out.length >= maxLines && pIdx < paragraphs.length - 1) {
        truncated = true
        break
      }
    }
  }

  if (truncated && out.length > 0) {
    const last = out[out.length - 1]!
    out[out.length - 1] = last.length > 1 ? `${last.slice(0, -1)}…` : `${last}…`
  }
  return { lines: out, truncated }
}

function toDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function diffColors(difficulty: number | null, isDark: boolean, monochrome = false): { bg: string; fg: string } {
  if (monochrome) {
    return isDark
      ? { bg: 'rgba(255,255,255,0.09)', fg: '#d4d4d8' }
      : { bg: 'rgba(9,9,11,0.06)', fg: '#3f3f46' }
  }
  if (difficulty === 1) {
    return isDark
      ? { bg: 'rgba(34,197,94,0.18)', fg: '#4ade80' }
      : { bg: 'rgba(22,163,74,0.12)', fg: '#15803d' }
  }
  if (difficulty === 3) {
    return isDark
      ? { bg: 'rgba(248,113,113,0.18)', fg: '#fca5a5' }
      : { bg: 'rgba(220,38,38,0.11)', fg: '#b91c1c' }
  }
  return isDark
    ? { bg: 'rgba(251,191,36,0.18)', fg: '#fcd34d' }
    : { bg: 'rgba(217,119,6,0.12)', fg: '#b45309' }
}

function measurePillWidth(text: string, fontSize: number, padX = 28): number {
  let units = 0
  for (const ch of Array.from(text)) units += charDisplayWidth(ch)
  return Math.round(units * (fontSize * 0.56) + padX)
}

/**
 * 为背题翻卡生成高清 1200×700（横版 12:7）正反面 SVG Data-URI，
 * 供 `HoloCard` WebGL 全息卡组件渲染 3D 指针倾斜、全息镀膜与 180° 弹簧翻面。
 */
export function buildStudyHoloCardSvg(
  card: StudyQuestion,
  theme: Theme,
  opts: StudyHoloCardRenderOptions,
): StudyHoloCardSvgResult {
  const isDark = theme === 'dark'
  const isMono = Boolean(opts.monochrome)
  const isPlain = Boolean(opts.plain || isMono)
  const palette = isMono
    ? isDark
      ? {
          bgTop: '#111111',
          bgMid: '#111111',
          bgBottom: '#111111',
          accent: '#fafafa',
          accent2: '#a1a1aa',
          accentSoft: 'rgba(255,255,255,0.10)',
          accentBorder: 'rgba(255,255,255,0.34)',
          frameOuter: 'rgba(255,255,255,0.18)',
          frameInner: 'rgba(255,255,255,0.12)',
          gridDot: 'rgba(255,255,255,0.04)',
          panel: 'rgba(255,255,255,0.04)',
          panelBorder: 'rgba(255,255,255,0.16)',
          divider: 'rgba(255,255,255,0.12)',
          ink: '#fafafa',
          inkSub: '#d4d4d8',
          inkMuted: '#8a8a93',
          spotlightBg: 'rgba(255,255,255,0.07)',
          spotlightBorder: 'rgba(255,255,255,0.32)',
        }
      : {
          bgTop: '#ffffff',
          bgMid: '#ffffff',
          bgBottom: '#ffffff',
          accent: '#09090b',
          accent2: '#52525b',
          accentSoft: 'rgba(9,9,11,0.07)',
          accentBorder: 'rgba(9,9,11,0.28)',
          frameOuter: 'rgba(9,9,11,0.15)',
          frameInner: 'rgba(9,9,11,0.08)',
          gridDot: 'rgba(9,9,11,0.035)',
          panel: '#f8f8f7',
          panelBorder: 'rgba(9,9,11,0.12)',
          divider: 'rgba(9,9,11,0.10)',
          ink: '#09090b',
          inkSub: '#27272a',
          inkMuted: '#71717a',
          spotlightBg: '#f4f4f5',
          spotlightBorder: 'rgba(9,9,11,0.26)',
        }
    : isDark
      ? {
          bgTop: '#1d2942',
          bgMid: '#162036',
          bgBottom: '#111a2c',
          accent: '#34d399',
          accent2: '#38bdf8',
          accentSoft: 'rgba(52,211,153,0.20)',
          accentBorder: 'rgba(52,211,153,0.52)',
          frameOuter: 'rgba(203,213,225,0.26)',
          frameInner: 'rgba(52,211,153,0.34)',
          gridDot: 'rgba(226,232,240,0.09)',
          panel: 'rgba(255,255,255,0.085)',
          panelBorder: 'rgba(148,163,184,0.30)',
          divider: 'rgba(148,163,184,0.22)',
          ink: '#f8fafc',
          inkSub: '#e2e8f0',
          inkMuted: '#b8c7dc',
          spotlightBg: 'rgba(16,185,129,0.20)',
          spotlightBorder: 'rgba(52,211,153,0.56)',
        }
      : {
          bgTop: '#ffffff',
          bgMid: '#f9fcfb',
          bgBottom: '#eef7f4',
          accent: '#059669',
          accent2: '#0284c7',
          accentSoft: 'rgba(5,150,105,0.11)',
          accentBorder: 'rgba(5,150,105,0.34)',
          frameOuter: 'rgba(15,23,42,0.13)',
          frameInner: 'rgba(5,150,105,0.24)',
          gridDot: 'rgba(15,23,42,0.055)',
          panel: 'rgba(255,255,255,0.82)',
          panelBorder: 'rgba(15,23,42,0.11)',
          divider: 'rgba(15,23,42,0.09)',
          ink: '#0f172a',
          inkSub: '#334155',
          inkMuted: '#64748b',
          spotlightBg: 'rgba(16,185,129,0.10)',
          spotlightBorder: 'rgba(5,150,105,0.36)',
        }

  const indexStr = `#${String(card.index).padStart(2, '0')}`
  const posStr = `${opts.cardPosition} / ${opts.totalCards}`
  const diffLabel = difficultyText(card.difficulty)
  const diffTone = diffColors(card.difficulty, isDark, isMono)
  let anyTruncated = false

  // ===================== 共用底框（支持动态高度 + 纯净无条纹 / 全息精装双形态） =====================
  const buildShell = (sideId: string, topAccent: string, body: string, svgH: number) => {
    if (isPlain) {
      const solidBg = isMono ? palette.bgTop : isDark ? '#162036' : '#ffffff'
      return `
<svg xmlns="http://www.w3.org/2000/svg" width="${SVG_W}" height="${svgH}" viewBox="0 0 ${SVG_W} ${svgH}">
  <rect width="${SVG_W}" height="${svgH}" rx="28" fill="${solidBg}" />
  <rect x="14" y="14" width="${SVG_W - 28}" height="${svgH - 28}" rx="22" fill="none" stroke="${palette.frameOuter}" stroke-width="1.4" />

  ${body}
</svg>`.trim()
    }

    return `
<svg xmlns="http://www.w3.org/2000/svg" width="${SVG_W}" height="${svgH}" viewBox="0 0 ${SVG_W} ${svgH}">
  <defs>
    <linearGradient id="bg-${sideId}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.bgTop}" />
      <stop offset="55%" stop-color="${palette.bgMid}" />
      <stop offset="100%" stop-color="${palette.bgBottom}" />
    </linearGradient>
    <radialGradient id="aura-${sideId}" cx="${sideId === 'front' ? '86%' : '14%'}" cy="10%" r="58%">
      <stop offset="0%" stop-color="${topAccent}" stop-opacity="${isDark ? '0.24' : '0.16'}" />
      <stop offset="60%" stop-color="${palette.accent2}" stop-opacity="${isDark ? '0.08' : '0.05'}" />
      <stop offset="100%" stop-color="${topAccent}" stop-opacity="0" />
    </radialGradient>
    <pattern id="dots-${sideId}" width="28" height="28" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.2" fill="${palette.gridDot}" />
    </pattern>
  </defs>

  <rect width="${SVG_W}" height="${svgH}" rx="28" fill="url(#bg-${sideId})" />
  <rect width="${SVG_W}" height="${svgH}" rx="28" fill="url(#aura-${sideId})" />
  <rect x="26" y="26" width="${SVG_W - 52}" height="${svgH - 52}" rx="22" fill="url(#dots-${sideId})" />

  <!-- 全息卡外框与精密四角准星 -->
  <rect x="18" y="18" width="${SVG_W - 36}" height="${svgH - 36}" rx="24" fill="none" stroke="${palette.frameOuter}" stroke-width="1.6" />
  <rect x="28" y="28" width="${SVG_W - 56}" height="${svgH - 56}" rx="18" fill="none" stroke="${palette.frameInner}" stroke-width="1" stroke-dasharray="8 8" />
  <path d="M46 42 H74 M46 42 V70 M${SVG_W - 46} 42 H${SVG_W - 74} M${SVG_W - 46} 42 V70 M46 ${svgH - 42} H74 M46 ${svgH - 42} V${svgH - 70} M${SVG_W - 46} ${svgH - 42} H${SVG_W - 74} M${SVG_W - 46} ${svgH - 42} V${svgH - 70}"
        stroke="${topAccent}" stroke-opacity="0.55" stroke-width="2.2" stroke-linecap="round" fill="none" />

  ${body}
</svg>`.trim()
  }

  // ===================== 正面：自适应完整题干 + 动态高度选项 =====================
  let badgeX = 64
  const frontPills: string[] = []
  const pushPill = (label: string, bg: string, fg: string, border = 'none', mono = false) => {
    const w = measurePillWidth(label, 17, 30)
    frontPills.push(`
      <g transform="translate(${badgeX} 56)">
        <rect width="${w}" height="36" rx="18" fill="${bg}" ${border !== 'none' ? `stroke="${border}" stroke-width="1.2"` : ''} />
        <text x="${w / 2}" y="24" text-anchor="middle" fill="${fg}" font-family="${mono ? MONO_STACK : FONT_STACK}" font-size="16" font-weight="700">${escapeSvgText(label)}</text>
      </g>
    `)
    badgeX += w + 10
  }

  pushPill('题目正面', palette.panel, palette.inkMuted, palette.panelBorder)
  pushPill(card.typeName || '题目', palette.accentSoft, palette.accent, palette.accentBorder)
  pushPill(indexStr, palette.panel, palette.inkSub, palette.panelBorder, true)
  if (diffLabel) pushPill(diffLabel, diffTone.bg, diffTone.fg)
  if (opts.mastered) pushPill('✓ 已记牢', palette.accentSoft, palette.accent, palette.accentBorder)

  const rightStatus = `${card.favorited ? '★ 已收藏  ·  ' : ''}${posStr}`

  // 题干排版：根据视觉宽度动态匹配字号并取消 3 行硬截断，长题自动纵向延展卡片高度
  const hasChoices = (card.type === 1 || card.type === 2) && card.options.length > 0
  const stemVisualUnits = measureDisplayUnits(card.title)
  const stemSpec =
    stemVisualUnits <= 56
      ? { units: 44, fontSize: 34, lineHeight: 49 }
      : stemVisualUnits <= 130
        ? { units: 52, fontSize: 29, lineHeight: 43 }
        : stemVisualUnits <= 260
          ? { units: 60, fontSize: 25, lineHeight: 38 }
          : { units: 68, fontSize: 22, lineHeight: 34 }

  const stemWrapped = wrapDisplayLines(card.title, stemSpec.units, 40)
  if (stemWrapped.truncated) anyTruncated = true
  const stemFontSize = stemSpec.fontSize
  const stemLineHeight = stemSpec.lineHeight
  const stemStartY = hasChoices ? (stemWrapped.lines.length > 4 ? 162 : 174) : (stemWrapped.lines.length > 4 ? 172 : 204)

  const stemMarkup = stemWrapped.lines
    .map(
      (line, idx) =>
        `<text x="68" y="${stemStartY + idx * stemLineHeight}" fill="${palette.ink}" font-family="${FONT_STACK}" font-size="${stemFontSize}" font-weight="700">${escapeSvgText(line)}</text>`,
    )
    .join('')

  const afterStemY =
    stemStartY + Math.max(0, stemWrapped.lines.length - 1) * stemLineHeight + Math.round(stemFontSize * 0.55) + 16

  // 知识点标签行（自动换行，防止多标签溢出右侧边框）
  const visibleTags = (card.tags ?? []).slice(0, 8)
  let tagX = 68
  let tagY = afterStemY
  const tagMaxRight = SVG_W - 68
  const tagsMarkup = visibleTags
    .map(tag => {
      const w = Math.min(measurePillWidth(tag, 15, 26), SVG_W - 136)
      if (tagX > 68 && tagX + w > tagMaxRight) {
        tagX = 68
        tagY += 38
      }
      const g = `
        <g transform="translate(${tagX} ${tagY})">
          <rect width="${w}" height="30" rx="15" fill="${palette.panel}" stroke="${palette.panelBorder}" stroke-width="1" />
          <text x="${w / 2}" y="20" text-anchor="middle" fill="${palette.inkMuted}" font-family="${FONT_STACK}" font-size="14.5" font-weight="600">${escapeSvgText(tag)}</text>
        </g>
      `
      tagX += w + 8
      return g
    })
    .join('')

  const optionsTopY = visibleTags.length > 0 ? tagY + 46 : afterStemY + 6
  let lowerFrontMarkup = ''
  let frontBottomY = optionsTopY

  if (hasChoices) {
    if (opts.hideOptions) {
      lowerFrontMarkup = `
        <g transform="translate(68 ${optionsTopY})">
          <rect width="${SVG_W - 136}" height="156" rx="20" fill="${palette.panel}" stroke="${palette.accentBorder}" stroke-width="1.5" stroke-dasharray="10 8" />
          <text x="${(SVG_W - 136) / 2}" y="72" text-anchor="middle" fill="${palette.accent}" font-family="${FONT_STACK}" font-size="22" font-weight="700">主动回忆模式 · 选项已隐藏</text>
          <text x="${(SVG_W - 136) / 2}" y="110" text-anchor="middle" fill="${palette.inkMuted}" font-family="${FONT_STACK}" font-size="18">先在脑海中回忆关键结论，再点击卡面或按 Space 翻面核对答案</text>
        </g>
      `
      frontBottomY = optionsTopY + 156
    } else {
      const visibleOpts = card.options
      const hasMultiLineOpt = visibleOpts.some(o => /[\r\n]/.test(o.content))
      const maxOptUnits = Math.max(0, ...visibleOpts.map(o => measureDisplayUnits(o.content)))
      const useSingleCol = hasMultiLineOpt || visibleOpts.length > 6 || maxOptUnits > 40
      const cols = useSingleCol ? 1 : 2
      const gapX = 18
      const gapY = 14
      const boxW = cols === 2 ? Math.floor((SVG_W - 136 - gapX) / 2) : SVG_W - 136
      const optUnits = cols === 2 ? 36 : 74
      const optFontSize = 20
      const optLineHeight = 28

      const wrappedOpts = visibleOpts.map(opt => {
        const wrapped = wrapDisplayLines(opt.content, optUnits, 16)
        if (wrapped.truncated) anyTruncated = true
        return { opt, lines: wrapped.lines.length > 0 ? wrapped.lines : [''] }
      })

      const rowCount = Math.ceil(wrappedOpts.length / cols)
      const availStandardH = Math.max(0, SVG_H - 96 - optionsTopY)
      const standardRowH =
        rowCount > 0 ? Math.min(useSingleCol ? 68 : 108, Math.floor((availStandardH - (rowCount - 1) * gapY) / rowCount)) : 68

      let cursorY = optionsTopY
      const optChunks: string[] = []
      for (let r = 0; r < rowCount; r++) {
        const rowItems = wrappedOpts.slice(r * cols, (r + 1) * cols)
        const maxLinesInRow = Math.max(1, ...rowItems.map(item => item.lines.length))
        const contentMinH = maxLinesInRow * optLineHeight + 30
        const rowH = Math.max(useSingleCol ? 62 : 76, standardRowH, contentMinH)

        rowItems.forEach((item, col) => {
          const x = 68 + col * (boxW + gapX)
          const textBlockH = (item.lines.length - 1) * optLineHeight
          const firstBaselineY = Math.round((rowH - textBlockH) / 2 + optFontSize * 0.34)
          const badgeCy = item.lines.length <= 2 ? Math.round(rowH / 2) : 34
          const linesSvg = item.lines
            .map(
              (line, li) =>
                `<text x="68" y="${firstBaselineY + li * optLineHeight}" fill="${palette.ink}" font-family="${FONT_STACK}" font-size="${optFontSize}" font-weight="500">${escapeSvgText(line)}</text>`,
            )
            .join('')
          optChunks.push(`
            <g transform="translate(${x} ${cursorY})">
              <rect width="${boxW}" height="${rowH}" rx="16" fill="${palette.panel}" stroke="${palette.panelBorder}" stroke-width="1.4" />
              <circle cx="34" cy="${badgeCy}" r="18" fill="${palette.accentSoft}" stroke="${palette.accentBorder}" stroke-width="1.3" />
              <text x="34" y="${badgeCy + 6}" text-anchor="middle" fill="${palette.accent}" font-family="${MONO_STACK}" font-size="16" font-weight="800">${escapeSvgText(item.opt.optionKey)}</text>
              ${linesSvg}
            </g>
          `)
        })
        cursorY += rowH + (r < rowCount - 1 ? gapY : 0)
      }
      lowerFrontMarkup = optChunks.join('')
      frontBottomY = cursorY
    }
  } else {
    const promptNote =
      card.type === 3
        ? '判断题 · 请先判断正误，再点击卡面翻转核对解析'
        : card.type === 4
          ? '填空题 · 请先在脑中回想各空关键词，再翻转核对标准答案'
          : '简答题 · 请先梳理核心作答要点，再翻转查看参考答案与精解'
    const noteY = optionsTopY + 12
    lowerFrontMarkup = `
      <g transform="translate(68 ${noteY})">
        <rect width="${SVG_W - 136}" height="82" rx="18" fill="${palette.panel}" stroke="${palette.panelBorder}" stroke-width="1.2" />
        <circle cx="34" cy="41" r="6" fill="${palette.accent}" />
        <text x="56" y="48" fill="${palette.inkSub}" font-family="${FONT_STACK}" font-size="19" font-weight="500">${escapeSvgText(promptNote)}</text>
      </g>
    `
    frontBottomY = noteY + 82
  }

  const frontNeededH = Math.max(SVG_H, frontBottomY + 104)

  // ===================== 背面：完整标准答案 + 完整深度解析 =====================
  const formatted = formatStudyAnswer(card)
  const stemBriefLines = wrapDisplayLines(card.title, 76, 2).lines
  const stemBriefY = 144
  const stemBriefMarkup = stemBriefLines
    .map(
      (line, idx) =>
        `<text x="68" y="${stemBriefY + idx * 26}" fill="${palette.inkMuted}" font-family="${FONT_STACK}" font-size="18.5" font-weight="500">${escapeSvgText(line)}</text>`,
    )
    .join('')

  const spotlightTopY = stemBriefLines.length > 1 ? 188 : 172
  const detailSource =
    formatted.details.length > 0 ? formatted.details.join('\n') : ''
  const detailWrapped = wrapDisplayLines(detailSource, 66, 20)
  if (detailWrapped.truncated) anyTruncated = true

  const spotlightH = Math.max(
    118,
    92 + detailWrapped.lines.length * 30 + (detailWrapped.lines.length > 0 ? 22 : 0),
  )
  const spotlightDetailsSvg = detailWrapped.lines
    .map(
      (line, idx) =>
        `<text x="96" y="${spotlightTopY + 90 + idx * 30}" fill="${palette.ink}" font-family="${FONT_STACK}" font-size="20.5" font-weight="500">${escapeSvgText(line)}</text>`,
    )
    .join('')

  const analysisTopY = spotlightTopY + spotlightH + 22
  const analysisRaw =
    card.analysis?.trim() || '该题暂未补充文字解析，可结合上方标准答案与知识点标签复盘巩固。'
  const analysisWrapped = wrapDisplayLines(analysisRaw, 66, 48)
  if (analysisWrapped.truncated) anyTruncated = true

  const analysisMinContentH = Math.max(150, 74 + Math.max(1, analysisWrapped.lines.length) * 31 + 22)
  const backNeededH = Math.max(SVG_H, analysisTopY + analysisMinContentH + 104)

  // 正反面统一高度，保证 HoloCard 180° 翻转时两面等比例严丝合缝
  const svgH = Math.max(SVG_H, frontNeededH, backNeededH)
  const analysisBoxH = Math.max(analysisMinContentH, svgH - 96 - analysisTopY)

  const frontFooterText = isPlain
    ? '↻  点击卡面或按 Space 翻转查看标准答案与解析'
    : '↻  点击全息卡面或按 Space 翻转查看标准答案与解析  ·  HOLO STUDY CARD'

  const frontBody = `
    ${frontPills.join('')}
    <text x="${SVG_W - 68}" y="80" text-anchor="end" fill="${palette.inkMuted}" font-family="${FONT_STACK}" font-size="17" font-weight="600">${escapeSvgText(rightStatus)}</text>
    <line x1="64" y1="114" x2="${SVG_W - 64}" y2="114" stroke="${palette.divider}" stroke-width="1.2" />

    ${stemMarkup}
    ${tagsMarkup}
    ${lowerFrontMarkup}

    <line x1="64" y1="${svgH - 76}" x2="${SVG_W - 64}" y2="${svgH - 76}" stroke="${palette.divider}" stroke-width="1" />
    <text x="${SVG_W / 2}" y="${svgH - 42}" text-anchor="middle" fill="${palette.inkMuted}" font-family="${FONT_STACK}" font-size="16" font-weight="600" letter-spacing="0.8">${escapeSvgText(frontFooterText)}</text>
  `

  const analysisLinesSvg = analysisWrapped.lines
    .map(
      (line, idx) =>
        `<text x="98" y="${analysisTopY + 72 + idx * 31}" fill="${palette.inkSub}" font-family="${FONT_STACK}" font-size="20.5" font-weight="400">${escapeSvgText(line)}</text>`,
    )
    .join('')

  const backHeadline = wrapDisplayLines(formatted.headline, 44, 1).lines[0] ?? formatted.headline

  const backBody = `
    <g transform="translate(64 54)">
      <rect width="152" height="36" rx="18" fill="${palette.accentSoft}" stroke="${palette.accentBorder}" stroke-width="1.3" />
      <text x="76" y="24" text-anchor="middle" fill="${palette.accent}" font-family="${FONT_STACK}" font-size="16" font-weight="800">答案与精解</text>
    </g>
    <g transform="translate(226 54)">
      <rect width="102" height="36" rx="18" fill="${palette.panel}" stroke="${palette.panelBorder}" stroke-width="1.2" />
      <text x="51" y="24" text-anchor="middle" fill="${palette.inkSub}" font-family="${FONT_STACK}" font-size="15.5" font-weight="700">${escapeSvgText(card.typeName || '题目')}</text>
    </g>
    <text x="${SVG_W - 68}" y="78" text-anchor="end" fill="${palette.inkMuted}" font-family="${MONO_STACK}" font-size="17" font-weight="700">${escapeSvgText(`${indexStr}  ·  ${posStr}`)}</text>
    <line x1="64" y1="108" x2="${SVG_W - 64}" y2="108" stroke="${palette.divider}" stroke-width="1.2" />

    <!-- 题干回顾 -->
    ${stemBriefMarkup}

    <!-- 标准答案高亮区 -->
    <rect x="64" y="${spotlightTopY}" width="${SVG_W - 128}" height="${spotlightH}" rx="20" fill="${palette.spotlightBg}" stroke="${palette.spotlightBorder}" stroke-width="1.6" />
    <text x="96" y="${spotlightTopY + 34}" fill="${palette.accent}" font-family="${FONT_STACK}" font-size="15" font-weight="800" letter-spacing="1.6">STANDARD ANSWER · 标准答案</text>
    <text x="96" y="${spotlightTopY + (detailWrapped.lines.length > 0 ? 68 : 82)}" fill="${palette.ink}" font-family="${FONT_STACK}" font-size="${detailWrapped.lines.length > 0 ? 30 : 38}" font-weight="800">${escapeSvgText(backHeadline)}</text>
    ${spotlightDetailsSvg}

    <!-- 深度解析面板 -->
    <rect x="64" y="${analysisTopY}" width="${SVG_W - 128}" height="${analysisBoxH}" rx="20" fill="${palette.panel}" stroke="${palette.panelBorder}" stroke-width="1.3" />
    <rect x="64" y="${analysisTopY + 18}" width="5" height="${analysisBoxH - 36}" rx="3" fill="${palette.accent}" />
    <text x="98" y="${analysisTopY + 36}" fill="${palette.inkMuted}" font-family="${FONT_STACK}" font-size="15" font-weight="700" letter-spacing="1.2">ANALYSIS · 深度解析</text>
    ${analysisLinesSvg}

    <line x1="64" y1="${svgH - 74}" x2="${SVG_W - 64}" y2="${svgH - 74}" stroke="${palette.divider}" stroke-width="1" />
    <text x="${SVG_W / 2}" y="${svgH - 40}" text-anchor="middle" fill="${palette.inkMuted}" font-family="${FONT_STACK}" font-size="16" font-weight="600" letter-spacing="0.8">↻  再次点击卡面翻回题目正面  ·  下方可标记「已记牢」或切题</text>
  `

  return {
    frontUri: toDataUri(buildShell('front', palette.accent, frontBody, svgH)),
    backUri: toDataUri(buildShell('back', palette.accent, backBody, svgH)),
    truncated: anyTruncated,
    svgHeight: svgH,
  }
}
