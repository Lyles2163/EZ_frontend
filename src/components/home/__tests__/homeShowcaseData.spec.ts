import { describe, expect, it } from 'vitest'
import {
  AI_COACH_FEATURES,
  AUTHOR_PROFILE,
  FALLING_SCENARIO_PILLS,
  FINALE_ACTIONS,
  HOLO_FEATURE_CARDS,
  INTRO_HIGHLIGHTS,
  MAGIC_BENTO_CARDS,
  SHOWCASE_ACTS,
  WORKFLOW_STEPS,
  buildAiChromaCardSvg,
  buildHoloCardSvg,
  buildProfileHoloPatternSvg,
  buildWorkflowStepSvg,
  getShowcaseThemePalette,
} from '../homeShowcaseData'

const FORBIDDEN_BACKEND_JARGON = [
  /spring\s*(boot|ai)/i,
  /openfeign/i,
  /\bfeign\b/i,
  /\bmcp\b/i,
  /\bbm25\b/i,
  /\bknn\b/i,
  /\brrf\b/i,
  /rabbitmq/i,
  /aes-gcm/i,
  /\bssrf\b/i,
  /\bminio\b/i,
  /\bsse\b/i,
  /mybatis/i,
  /elasticsearch/i,
  /\bjwt\b/i,
  /loggingmodule/i,
  /aimodule/i,
  /practicemodule/i,
  /usermodule/i,
  /pojo/i,
  /ooxml/i,
]

function collectAllUserCopy(): string[] {
  const bucket: string[] = []
  for (const act of SHOWCASE_ACTS) {
    bucket.push(act.label, act.eyebrow, act.title, act.subtitle)
  }
  for (const item of INTRO_HIGHLIGHTS) {
    bucket.push(item.badge, item.title, item.description)
  }
  for (const bento of MAGIC_BENTO_CARDS) {
    bucket.push(bento.label, bento.title, bento.description)
  }
  bucket.push(...FALLING_SCENARIO_PILLS.words)
  for (const card of HOLO_FEATURE_CARDS) {
    bucket.push(
      card.tag,
      card.title,
      card.subtitle,
      card.summary,
      card.ctaLabel,
      ...card.frontBadges,
      ...card.backPoints,
    )
  }
  for (const feat of AI_COACH_FEATURES) {
    bucket.push(feat.badge, feat.title, feat.description, feat.promptExample)
  }
  for (const step of WORKFLOW_STEPS) {
    bucket.push(step.stepNo, step.title, step.description, step.ctaLabel)
  }
  for (const action of FINALE_ACTIONS) {
    bucket.push(action.label)
  }
  bucket.push(
    AUTHOR_PROFILE.name,
    AUTHOR_PROFILE.title,
    AUTHOR_PROFILE.school,
    AUTHOR_PROFILE.grade,
    AUTHOR_PROFILE.contactText,
  )
  return bucket
}

describe('homeShowcaseData — 五幕结构与用户视角文案契约', () => {
  it('完整定义五幕章节元数据且 ID 唯一', () => {
    expect(SHOWCASE_ACTS).toHaveLength(5)
    const ids = SHOWCASE_ACTS.map((a) => a.id)
    expect(new Set(ids).size).toBe(5)
    for (const act of SHOWCASE_ACTS) {
      expect(act.label.trim().length).toBeGreaterThan(0)
      expect(act.title.trim().length).toBeGreaterThan(0)
      expect(act.subtitle.trim().length).toBeGreaterThan(0)
    }
  })

  it('覆盖三大全息卡、四项 AI 教练能力、四步学习流与收尾入口且路由全部合法', () => {
    expect(INTRO_HIGHLIGHTS).toHaveLength(3)
    expect(HOLO_FEATURE_CARDS).toHaveLength(3)
    expect(AI_COACH_FEATURES).toHaveLength(4)
    expect(WORKFLOW_STEPS).toHaveLength(4)
    expect(FINALE_ACTIONS.length).toBeGreaterThanOrEqual(3)

    for (const card of HOLO_FEATURE_CARDS) {
      expect(card.route.startsWith('/')).toBe(true)
      expect(card.frontBadges.length).toBeGreaterThanOrEqual(3)
      expect(card.backPoints).toHaveLength(3)
    }
    for (const step of WORKFLOW_STEPS) {
      expect(step.route.startsWith('/')).toBe(true)
    }
    for (const action of FINALE_ACTIONS) {
      expect(action.route.startsWith('/')).toBe(true)
    }
  })

  it('所有面向用户的展示文案严禁出现后端架构与底层协议名词', () => {
    const texts = collectAllUserCopy()
    expect(texts.length).toBeGreaterThan(30)
    for (const text of texts) {
      expect(text.trim().length).toBeGreaterThan(0)
      for (const pattern of FORBIDDEN_BACKEND_JARGON) {
        expect(text).not.toMatch(pattern)
      }
    }
  })
})

describe('getShowcaseThemePalette — 亮暗双主题色板映射', () => {
  it('随亮/暗主题切换 TechText、ElectricLogo 与 Antigravity 配色且保持模块微光区分', () => {
    const dark = getShowcaseThemePalette('dark')
    const light = getShowcaseThemePalette('light')

    expect(dark.techText.color).not.toBe(light.techText.color)
    expect(dark.antigravity.lightMode).toBe(false)
    expect(light.antigravity.lightMode).toBe(true)
    expect(dark.antigravity.colors.length).toBeGreaterThanOrEqual(3)
    expect(light.antigravity.colors.length).toBeGreaterThanOrEqual(3)
    expect(dark.electric.theme).toBe('dark')
    expect(light.electric.theme).toBe('light')
  })
})

describe('buildHoloCardSvg & buildWorkflowStepSvg — 动态矢量 Data-URI 生成', () => {
  it('为三张全息卡在亮/暗双主题下生成合法的正反面 SVG Data-URI 且包含标题文案', () => {
    for (const theme of ['dark', 'light'] as const) {
      for (const card of HOLO_FEATURE_CARDS) {
        const frontUri = buildHoloCardSvg(card, 'front', theme)
        const backUri = buildHoloCardSvg(card, 'back', theme)

        expect(frontUri.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true)
        expect(backUri.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true)

        const frontSvg = decodeURIComponent(frontUri.replace('data:image/svg+xml;charset=utf-8,', ''))
        const backSvg = decodeURIComponent(backUri.replace('data:image/svg+xml;charset=utf-8,', ''))

        expect(frontSvg).toContain('<svg')
        expect(frontSvg).toContain('</svg>')
        expect(frontSvg).toContain(card.title)

        expect(backSvg).toContain('<svg')
        expect(backSvg).toContain('</svg>')
        expect(backSvg).toContain(card.backPoints[0])
      }
    }
  })

  it('为四步学习流生成互不相同的纯白矢量图形 Data-URI 供 ElectricLogo 电光变形', () => {
    const uris = WORKFLOW_STEPS.map((step) => buildWorkflowStepSvg(step.iconKey))
    expect(new Set(uris).size).toBe(4)

    for (const uri of uris) {
      expect(uri.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true)
      const svg = decodeURIComponent(uri.replace('data:image/svg+xml;charset=utf-8,', ''))
      expect(svg).toContain('<svg')
      expect(svg).toContain('viewBox="0 0 128 128"')
      expect(svg).toContain('#ffffff')
    }
  })

  it('完整配置作者信息卡字段与全息背景暗纹 Data-URI', () => {
    expect(AUTHOR_PROFILE.name).toBe('Lyles2163')
    expect(AUTHOR_PROFILE.handle).toBe('Lyles2163')
    expect(AUTHOR_PROFILE.title).toContain('广东东软学院')
    expect(AUTHOR_PROFILE.title).toContain('大三在读')
    expect(AUTHOR_PROFILE.githubUrl).toBe('https://github.com/Lyles2163')
    expect(AUTHOR_PROFILE.githubLabel).toBe('Lyles2163')
    expect(AUTHOR_PROFILE.phone).toBe('13631155285')
    expect(AUTHOR_PROFILE.avatarUrl).toBe('/author-portrait.png')

    expect(MAGIC_BENTO_CARDS).toHaveLength(6)
    for (const card of MAGIC_BENTO_CARDS) {
      expect(card.route.startsWith('/')).toBe(true)
    }
    expect(FALLING_SCENARIO_PILLS.words.length).toBeGreaterThanOrEqual(6)
    expect(FALLING_SCENARIO_PILLS.highlights.length).toBeGreaterThanOrEqual(2)

    const patternUri = buildProfileHoloPatternSvg()
    expect(patternUri.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true)
    const svg = decodeURIComponent(patternUri.replace('data:image/svg+xml;charset=utf-8,', ''))
    expect(svg).toContain('<svg')

    const aiChromaUri = buildAiChromaCardSvg(AI_COACH_FEATURES[0]!, 0, 'dark')
    expect(aiChromaUri.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true)
    expect(decodeURIComponent(aiChromaUri)).toContain(AI_COACH_FEATURES[0]!.title)
  })
})
