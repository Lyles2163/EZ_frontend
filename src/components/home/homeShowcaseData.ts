import type { Theme } from '../../composables/useTheme'

export interface ShowcaseActMeta {
  id: string
  index: string
  label: string
  eyebrow: string
  title: string
  subtitle: string
}

export interface IntroHighlightItem {
  badge: string
  title: string
  description: string
}

export type BentoVisualType =
  | 'analytics'
  | 'dashboard'
  | 'collaboration'
  | 'automation'
  | 'integration'
  | 'security'

export interface MagicBentoCardConfig {
  id: string
  label: string
  title: string
  description: string
  visual: BentoVisualType
  route: string
  colSpan?: number
  rowSpan?: number
}

export interface FallingScenarioPillsConfig {
  words: string[]
  highlights: string[]
  text: string
}

export type HoloPresetName = 'shards' | 'cosmos' | 'stars' | 'bursts' | 'swirl'

export interface HoloFeatureCardItem {
  id: 'practice' | 'knowledge' | 'community'
  tag: string
  title: string
  subtitle: string
  summary: string
  preset: HoloPresetName
  accentDark: string
  accentLight: string
  foilDark: string
  foilLight: string
  frontBadges: string[]
  backPoints: [string, string, string]
  ctaLabel: string
  route: string
}

export type CrystalPresetName = 'nebula' | 'aurora' | 'plasma' | 'frost'

export interface AiCoachFeatureItem {
  id: string
  badge: string
  title: string
  description: string
  promptExample: string
  preset: CrystalPresetName
  colorDark: string
  colorLight: string
}

export type WorkflowIconKey = 'library' | 'drill' | 'insight' | 'trophy'

export interface WorkflowStepItem {
  id: string
  stepNo: string
  title: string
  description: string
  iconKey: WorkflowIconKey
  ctaLabel: string
  route: string
  accentDark: string
  glowDark: string
  accentLight: string
  glowLight: string
}

export interface FinaleActionItem {
  id: string
  label: string
  route: string
  primary?: boolean
}

export interface AuthorProfileConfig {
  name: string
  handle: string
  school: string
  grade: string
  title: string
  status: string
  avatarUrl: string
  githubLabel: string
  githubUrl: string
  contactText: string
  phone: string
}

export const SHOWCASE_ACTS: readonly ShowcaseActMeta[] = [
  {
    id: 'act-intro',
    index: '01',
    label: '学习理念',
    eyebrow: '01 / 核心理念',
    title: '刷题有记忆 · 答疑有出处 · 成长有同伴',
    subtitle:
      '把题库训练、在线代码实操、教材考点查证、随身 AI 陪练与班级互助装进同一个清爽空间，让每一次练习都算数。',
  },
  {
    id: 'act-cards',
    index: '02',
    label: '三大空间',
    eyebrow: '02 / 核心学习空间',
    title: '三张全息卡，串起日常备考的每一环',
    subtitle:
      '悬停感受光影流转，点击卡片即可翻面查看真实学习场景，并一键进入对应模块。',
  },
  {
    id: 'act-coach',
    index: '03',
    label: 'AI 陪练',
    eyebrow: '03 / 随身 AI 学习教练',
    title: '不只给答案，更陪你把薄弱点逐个击破',
    subtitle:
      '能摊开解题思路、能主动翻出你的易错题、能画图辅助理解，还有屏幕一角的桌面萌宠全程给你打气。',
  },
  {
    id: 'act-workflow',
    index: '04',
    label: '四步闭环',
    eyebrow: '04 / 高效养成节奏',
    title: '从第一道题到融会贯通，只需顺滑四步',
    subtitle:
      '点击左侧任一阶段切换电光符号，看平台如何帮你把零散刷题变成有反馈的正向循环。',
  },
  {
    id: 'act-finale',
    index: '05',
    label: '关于作者',
    eyebrow: '05 / 关于开发者',
    title: '开发者名片',
    subtitle:
      '移动鼠标感受 3D 视差全息光效，欢迎访问 GitHub 主页或点击查看联系方式与我交流。',
  },
]

export const INTRO_HIGHLIGHTS: readonly IntroHighlightItem[] = [
  {
    badge: '记忆与权重',
    title: '懂进度的智能刷题',
    description: '覆盖单选、多选、填空、简答与在线写代码，自动记住上次题号并优先巩固易错题。',
  },
  {
    badge: '有据可查',
    title: '带教材出处的知识问答',
    description: '遇到模糊概念随手一问，解答直接对应到教材章节与讲义原文，复习踏实不靠猜。',
  },
  {
    badge: '陪伴成长',
    title: 'AI 教练与班级共学',
    description: '一句话调出未掌握错题针对讲透，搭配班级共享题单、学习时长统计与专属称号激励。',
  },
]

export const MAGIC_BENTO_CARDS: readonly MagicBentoCardConfig[] = [
  {
    id: 'bento-progress',
    label: '进度记忆',
    title: '断点与错题加权',
    description: '自动记住上次题号，并根据易错程度智能调整出题重心。',
    visual: 'analytics',
    route: '/practice',
  },
  {
    id: 'bento-coding',
    label: '代码实练',
    title: '在线编辑器即写即验',
    description: '多语言语法高亮与实时运行反馈，把算法思路当场跑通。',
    visual: 'dashboard',
    route: '/practice/oj',
  },
  {
    id: 'bento-community',
    label: '班级与圈子',
    title: '题单共享，难题共解',
    description: '老师一键向全班下发专题练习，同学发帖碰撞解题巧思，让备考不再孤军奋战。',
    visual: 'collaboration',
    route: '/community',
    colSpan: 2,
    rowSpan: 2,
  },
  {
    id: 'bento-ai-coach',
    label: '随身 AI 教练',
    title: '主动调阅错题，推导逐步摊开',
    description: '聊天中一句话翻出你未掌握的薄弱题，结合分步思路拆解与灵感配图把考点彻底吃透。',
    visual: 'automation',
    route: '/ai',
    colSpan: 2,
    rowSpan: 2,
  },
  {
    id: 'bento-knowledge',
    label: '考点知识库',
    title: '回答直达教材原章节',
    description: '讲义、大纲与历年真题集中沉淀，每次解答都附清晰出处。',
    visual: 'integration',
    route: '/ai/rag',
  },
  {
    id: 'bento-personal',
    label: '专属空间',
    title: '自建题单与荣誉称号',
    description: '自由导入维护个人题库，累计专注刷题时长解锁阶段称号。',
    visual: 'security',
    route: '/user',
  },
]

const FALLING_WORDS = [
  '单选多选填空',
  '断点记忆续刷',
  '在线代码实操',
  '教材原章溯源',
  '错题自动复盘',
  '分步推导拆解',
  '班级共享题库',
  '桌宠陪伴打气',
  '专属学习称号',
]

export const FALLING_SCENARIO_PILLS: FallingScenarioPillsConfig = {
  words: FALLING_WORDS,
  highlights: ['断点记忆续刷', '教材原章溯源', '错题自动复盘'],
  text: FALLING_WORDS.join(' '),
}

export const HOLO_FEATURE_CARDS: readonly HoloFeatureCardItem[] = [
  {
    id: 'practice',
    tag: 'PRACTICE · 刷题与编程',
    title: '智能题库与代码实操',
    subtitle: '客观题秒判 · 简答题自评 · 编程题在线跑通',
    summary: '自动记住刷题断点与错题情况，也支持上传打理你的专属个人题单。',
    preset: 'shards',
    accentDark: '#c084fc',
    accentLight: '#7c3aed',
    foilDark: '#a855f7',
    foilLight: '#8b5cf6',
    frontBadges: ['单选 / 多选 / 填空', '简答自评', '在线代码练习', '错题与收藏本'],
    backPoints: [
      '断点续刷与智能强化：随时接着上次题号继续，自动提高薄弱题出现频率',
      '个人专属题库：自由上传、编辑与分类整理自己的复习题单',
      '在线写代码实练：内置多语言编辑器，写完即刻检验思路是否正确',
    ],
    ctaLabel: '去刷题训练',
    route: '/practice',
  },
  {
    id: 'knowledge',
    tag: 'KNOWLEDGE · 考点溯源',
    title: '教材与考点知识库',
    subtitle: '讲义 · 考试大纲 · 历年真题随问随查',
    summary: '不只告诉你是什么，更标明知识点来自哪一章哪一节，方便随时翻回原文对照。',
    preset: 'cosmos',
    accentDark: '#38bdf8',
    accentLight: '#0284c7',
    foilDark: '#38bdf8',
    foilLight: '#0ea5e9',
    frontBadges: ['教材章节定位', '讲义真题汇总', '概念追问拆解', '出处清晰可查'],
    backPoints: [
      '直达教材原章节：每个回答都附带参考资料来源，告别似是而非的答案',
      '收纳多类学习资料：课程讲义、复习提纲与真题解析集中沉淀，查找更省心',
      '由点到面串联考点：顺着一道题的疑问，把背后的整块核心概念一次理清',
    ],
    ctaLabel: '查考点知识库',
    route: '/ai/rag',
  },
  {
    id: 'community',
    tag: 'COMMUNITY · 圈子与成长',
    title: '班级圈子与荣誉进阶',
    subtitle: '班级题单共享 · 讨论互助 · 专注称号解锁',
    summary: '老师轻松下发班级练习，同学围绕难题碰撞思路，每一点坚持都被清晰记录。',
    preset: 'stars',
    accentDark: '#818cf8',
    accentLight: '#4f46e5',
    foilDark: '#818cf8',
    foilLight: '#6366f1',
    frontBadges: ['班级共享题库', '解题帖子互动', '周刷题量统计', '专属称号点亮'],
    backPoints: [
      '班级题库一键共享：老师分发的专题练习，全班同学打开就能同步开练',
      '轻松友好的讨论氛围：分享巧妙解法、点赞收藏干货帖，备考路上不孤单',
      '看得见的成长轨迹：自动累计专注刷题时长与每周题量，一步步解锁荣耀称号',
    ],
    ctaLabel: '逛学习圈子',
    route: '/community',
  },
]

export const AI_COACH_FEATURES: readonly AiCoachFeatureItem[] = [
  {
    id: 'reasoning',
    badge: '透明解题思路',
    title: '推导过程一步步摊开给你看',
    description:
      '遇到绕弯的难题，AI 不会只丢给你一个冷冰冰的选项，而是把审题切入点、排除依据和每一步推导清晰展开，卡在哪一步一眼就能看明白。',
    promptExample: '示例提问：「这道多线程题为什么不能选 B？把每一步判断过程讲给我听」',
    preset: 'nebula',
    colorDark: '#a855f7',
    colorLight: '#7c3aed',
  },
  {
    id: 'wrong-book',
    badge: '联动你的错题本',
    title: '一句话帮你揪出还没掌握的薄弱题',
    description:
      '不用自己来回翻错题记录——直接在聊天里问一句，AI 就能自动调出你近期还没彻底拿下的错题，对照你的原答案和正确解析做针对性复盘。',
    promptExample: '示例提问：「帮我看看最近哪些错题还没掌握，挑最典型的两道带我重做一遍」',
    preset: 'aurora',
    colorDark: '#2dd4bf',
    colorLight: '#0d9488',
  },
  {
    id: 'creative-studio',
    badge: '图文辅助与自由模型',
    title: '配图灵感生成，回答深度随心调',
    description:
      '既能在独立画室里把抽象概念变成直观配图，也能按题目难易自由切换快速作答或深度思考，还支持在设置里接入自己顺手的模型服务。',
    promptExample: '示例场景：「为今天的复习笔记生成一张清爽的视觉封面，或切换深度思考攻克压轴题」',
    preset: 'plasma',
    colorDark: '#60a5fa',
    colorLight: '#2563eb',
  },
  {
    id: 'pet-companion',
    badge: '桌面萌宠陪伴',
    title: '枯燥刷题路上，总有小伙伴为你喝彩',
    description:
      '屏幕角落的灵动桌宠会实时感知你的学习节奏：连续答对时欢呼庆祝，遇到瓶颈时温柔打气，随时点开还能和它轻松聊上几句。',
    promptExample: '互动彩蛋：「拖拽或点击右下角桌宠，在刷题间隙收获即时鼓励」',
    preset: 'frost',
    colorDark: '#38bdf8',
    colorLight: '#0284c7',
  },
]

export const WORKFLOW_STEPS: readonly WorkflowStepItem[] = [
  {
    id: 'step-1',
    stepNo: 'STEP 01',
    title: '选定科目或整理专属题单',
    description:
      '从已有科目直接开练，或者把自己的课堂试卷、复习资料导入打理成个人题库，打造最贴合当前目标的练习清单。',
    iconKey: 'library',
    ctaLabel: '挑科目开练',
    route: '/practice/subject',
    accentDark: '#e9d5ff',
    glowDark: '#a855f7',
    accentLight: '#581c87',
    glowLight: '#9333ea',
  },
  {
    id: 'step-2',
    stepNo: 'STEP 02',
    title: '断点续刷与在线代码实操',
    description:
      '无论是碎片时间刷几道选择填空，还是打开代码编辑器动手写算法，系统都会稳稳记住你的进度与答题轨迹。',
    iconKey: 'drill',
    ctaLabel: '进入练习场',
    route: '/practice/oj',
    accentDark: '#cffafe',
    glowDark: '#22d3ee',
    accentLight: '#164e63',
    glowLight: '#0891b2',
  },
  {
    id: 'step-3',
    stepNo: 'STEP 03',
    title: '错题本联动 AI 教练逐题吃透',
    description:
      '答错的题目自动沉淀归档；随时唤起 AI 教练调阅错题、结合教材知识库查清来龙去脉，直到真正举一反三。',
    iconKey: 'insight',
    ctaLabel: '唤起 AI 教练',
    route: '/ai',
    accentDark: '#ccfbf1',
    glowDark: '#2dd4bf',
    accentLight: '#134e4a',
    glowLight: '#0d9488',
  },
  {
    id: 'step-4',
    stepNo: 'STEP 04',
    title: '圈子交流互助，点亮成长称号',
    description:
      '在班级圈子里同步老师分享的练习、和同学交流解题巧思，见证每周刷题时长攀升并解锁属于你的阶段荣誉。',
    iconKey: 'trophy',
    ctaLabel: '走进学习圈子',
    route: '/community',
    accentDark: '#e0e7ff',
    glowDark: '#818cf8',
    accentLight: '#312e81',
    glowLight: '#6366f1',
  },
]

export const FINALE_ACTIONS: readonly FinaleActionItem[] = [
  { id: 'go-practice', label: '立即开始刷题', route: '/practice', primary: true },
  { id: 'go-ai', label: '问问 AI 教练', route: '/ai' },
  { id: 'go-rag', label: '查考点知识库', route: '/ai/rag' },
  { id: 'go-community', label: '逛逛学习圈子', route: '/community' },
]

export const AUTHOR_PROFILE: AuthorProfileConfig = {
  name: 'Lyles2163',
  handle: 'Lyles2163',
  school: '广东东软学院',
  grade: '大三在读',
  title: '广东东软学院 · 大三在读',
  status: 'Online',
  avatarUrl: '/author-portrait.png',
  githubLabel: 'Lyles2163',
  githubUrl: 'https://github.com/Lyles2163',
  contactText: '联系方式',
  phone: '13631155285',
}

export interface ShowcaseThemePalette {
  techText: {
    color: string
    accentColor: string
  }
  electric: {
    theme: Theme
  }
  antigravity: {
    lightMode: boolean
    colors: string[]
    opacity: number
  }
}

export function getShowcaseThemePalette(theme: Theme): ShowcaseThemePalette {
  if (theme === 'dark') {
    return {
      techText: {
        color: '#f4f4f5',
        accentColor: '#c084fc',
      },
      electric: {
        theme: 'dark',
      },
      antigravity: {
        lightMode: false,
        colors: ['#a855f7', '#38bdf8', '#818cf8', '#2dd4bf'],
        opacity: 0.92,
      },
    }
  }

  return {
    techText: {
      color: '#18181b',
      accentColor: '#7c3aed',
    },
    electric: {
      theme: 'light',
    },
    antigravity: {
      lightMode: true,
      colors: ['#6d28d9', '#0284c7', '#4f46e5', '#0d9488'],
      opacity: 0.85,
    },
  }
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function wrapTextLines(text: string, maxChars: number): string[] {
  const chars = Array.from(text)
  const lines: string[] = []
  for (let i = 0; i < chars.length; i += maxChars) {
    lines.push(chars.slice(i, i + maxChars).join(''))
  }
  return lines
}

function renderCardEmblem(id: HoloFeatureCardItem['id'], accent: string, inkSoft: string): string {
  if (id === 'practice') {
    return `
      <g transform="translate(320 278)">
        <circle r="92" fill="none" stroke="${accent}" stroke-opacity="0.28" stroke-width="1.5" stroke-dasharray="6 6" />
        <rect x="-64" y="-64" width="128" height="128" rx="28" fill="${accent}" fill-opacity="0.12" stroke="${accent}" stroke-width="2" />
        <path d="M-28 -18 L-48 0 L-28 18 M28 -18 L48 0 L28 18" fill="none" stroke="${inkSoft}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M6 -28 L-12 4 H10 L-6 30" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
      </g>
    `
  }
  if (id === 'knowledge') {
    return `
      <g transform="translate(320 278)">
        <circle r="94" fill="none" stroke="${accent}" stroke-opacity="0.26" stroke-width="1.5" />
        <circle r="66" fill="${accent}" fill-opacity="0.11" stroke="${accent}" stroke-width="2" />
        <path d="M-42 -22 C-20 -32, -4 -26, 0 -16 C4 -26, 20 -32, 42 -22 V30 C20 20, 4 26, 0 36 C-4 26, -20 20, -42 30 Z" fill="none" stroke="${inkSoft}" stroke-width="4" stroke-linejoin="round" />
        <line x1="0" y1="-16" x2="0" y2="36" stroke="${accent}" stroke-width="3.5" stroke-linecap="round" />
        <circle cx="0" cy="-42" r="6" fill="${accent}" />
      </g>
    `
  }
  return `
    <g transform="translate(320 278)">
      <circle r="94" fill="none" stroke="${accent}" stroke-opacity="0.26" stroke-width="1.5" stroke-dasharray="10 6" />
      <polygon points="0,-72 64,-36 64,36 0,72 -64,36 -64,-36" fill="${accent}" fill-opacity="0.12" stroke="${accent}" stroke-width="2" />
      <circle cx="0" cy="-24" r="14" fill="none" stroke="${inkSoft}" stroke-width="4" />
      <circle cx="-28" cy="18" r="11" fill="none" stroke="${accent}" stroke-width="3.5" />
      <circle cx="28" cy="18" r="11" fill="none" stroke="${accent}" stroke-width="3.5" />
      <path d="M-11 -13 L-21 8 M11 -13 L21 8 M-17 18 H17" stroke="${inkSoft}" stroke-opacity="0.7" stroke-width="3" stroke-linecap="round" />
    </g>
  `
}

export function buildHoloCardSvg(
  card: HoloFeatureCardItem,
  side: 'front' | 'back',
  theme: Theme,
): string {
  const isDark = theme === 'dark'
  const accent = isDark ? card.accentDark : card.accentLight
  const bgTop = isDark ? '#14131d' : '#ffffff'
  const bgBottom = isDark ? '#0b0b10' : '#f4f4f7'
  const panelFill = isDark ? 'rgba(255,255,255,0.045)' : 'rgba(24,24,27,0.035)'
  const borderStroke = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(24,24,27,0.14)'
  const gridStroke = isDark ? 'rgba(255,255,255,0.045)' : 'rgba(24,24,27,0.045)'
  const inkPrimary = isDark ? '#fafafa' : '#18181b'
  const inkSecondary = isDark ? '#b4b4be' : '#52525b'
  const inkMuted = isDark ? '#7d7d8a' : '#71717a'
  const fontStack =
    "system-ui, -apple-system, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif"

  let bodyMarkup = ''

  if (side === 'front') {
    const badgesMarkup = card.frontBadges
      .slice(0, 4)
      .map((badge, idx) => {
        const col = idx % 2
        const row = Math.floor(idx / 2)
        const x = col === 0 ? 56 : 328
        const y = 664 + row * 62
        return `
          <g transform="translate(${x} ${y})">
            <rect width="256" height="46" rx="23" fill="${panelFill}" stroke="${borderStroke}" stroke-width="1.2" />
            <circle cx="24" cy="23" r="4.5" fill="${accent}" />
            <text x="40" y="29" fill="${inkPrimary}" font-family="${fontStack}" font-size="18" font-weight="500">${escapeXml(badge)}</text>
          </g>
        `
      })
      .join('')

    const summaryLines = wrapTextLines(card.summary, 22)
    const summaryMarkup = summaryLines
      .map(
        (line, i) =>
          `<text x="320" y="${586 + i * 30}" text-anchor="middle" fill="${inkSecondary}" font-family="${fontStack}" font-size="20">${escapeXml(line)}</text>`,
      )
      .join('')

    bodyMarkup = `
      <g>
        <rect x="48" y="48" width="544" height="44" rx="22" fill="${panelFill}" stroke="${borderStroke}" stroke-width="1" />
        <circle cx="74" cy="70" r="5" fill="${accent}" />
        <text x="92" y="76" fill="${inkSecondary}" font-family="${fontStack}" font-size="16" font-weight="600" letter-spacing="1.6">${escapeXml(card.tag)}</text>
        <text x="568" y="76" text-anchor="end" fill="${inkMuted}" font-family="${fontStack}" font-size="15" font-weight="600">EZ-UP</text>
      </g>

      ${renderCardEmblem(card.id, accent, inkPrimary)}

      <text x="320" y="468" text-anchor="middle" fill="${inkPrimary}" font-family="${fontStack}" font-size="40" font-weight="700" letter-spacing="-0.5">${escapeXml(card.title)}</text>
      <text x="320" y="512" text-anchor="middle" fill="${accent}" font-family="${fontStack}" font-size="20" font-weight="600">${escapeXml(card.subtitle)}</text>
      <line x1="180" y1="542" x2="460" y2="542" stroke="${borderStroke}" stroke-width="1.2" />
      ${summaryMarkup}

      ${badgesMarkup}

      <text x="320" y="838" text-anchor="middle" fill="${inkMuted}" font-family="${fontStack}" font-size="16" letter-spacing="1.5">点击卡片翻面查看场景 · CLICK TO FLIP</text>
    `
  } else {
    const pointsMarkup = card.backPoints
      .map((point, index) => {
        const sepIdx = point.indexOf('：')
        const heading = sepIdx >= 0 ? point.slice(0, sepIdx) : `亮点 0${index + 1}`
        const detail = sepIdx >= 0 ? point.slice(sepIdx + 1) : point
        const detailLines = wrapTextLines(detail, 24)
        const baseY = 232 + index * 178
        const detailSvg = detailLines
          .map(
            (line, lineIdx) =>
              `<text x="80" y="${baseY + 108 + lineIdx * 28}" fill="${inkSecondary}" font-family="${fontStack}" font-size="18.5" font-weight="400">${escapeXml(line)}</text>`,
          )
          .join('')
        return `
          <g>
            <desc>${escapeXml(point)}</desc>
            <rect x="52" y="${baseY}" width="536" height="154" rx="22" fill="${panelFill}" stroke="${borderStroke}" stroke-width="1.2" />
            <text x="80" y="${baseY + 34}" fill="${accent}" font-family="${fontStack}" font-size="14" font-weight="700" letter-spacing="2">SCENE 0${index + 1}</text>
            <text x="80" y="${baseY + 70}" fill="${inkPrimary}" font-family="${fontStack}" font-size="22" font-weight="700">${escapeXml(heading)}</text>
            ${detailSvg}
          </g>
        `
      })
      .join('')

    bodyMarkup = `
      <text x="56" y="88" fill="${accent}" font-family="${fontStack}" font-size="16" font-weight="700" letter-spacing="2">${escapeXml(card.tag)}</text>
      <text x="56" y="138" fill="${inkPrimary}" font-family="${fontStack}" font-size="34" font-weight="700">${escapeXml(card.title)} · 实用体验</text>
      <text x="56" y="176" fill="${inkSecondary}" font-family="${fontStack}" font-size="19">为你日常学习省下折腾时间的三处细节：</text>
      <line x1="56" y1="202" x2="584" y2="202" stroke="${borderStroke}" stroke-width="1.2" />

      ${pointsMarkup}

      <text x="320" y="836" text-anchor="middle" fill="${inkMuted}" font-family="${fontStack}" font-size="16" letter-spacing="1.4">再次点击翻回正面 · 下方按钮可直达体验</text>
    `
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="894" viewBox="0 0 640 894">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${bgTop}" />
        <stop offset="100%" stop-color="${bgBottom}" />
      </linearGradient>
      <radialGradient id="aura" cx="50%" cy="28%" r="58%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="${isDark ? '0.28' : '0.16'}" />
        <stop offset="100%" stop-color="${accent}" stop-opacity="0" />
      </radialGradient>
      <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
        <path d="M 40 0 L 0 0 0 40" fill="none" stroke="${gridStroke}" stroke-width="1" />
      </pattern>
    </defs>
    <rect width="640" height="894" rx="28" fill="url(#bg)" />
    <rect width="640" height="894" rx="28" fill="url(#grid)" />
    <rect width="640" height="894" rx="28" fill="url(#aura)" />
    <rect x="18" y="18" width="604" height="858" rx="22" fill="none" stroke="${borderStroke}" stroke-width="1.5" />
    ${bodyMarkup}
  </svg>`

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export function buildWorkflowStepSvg(iconKey: WorkflowIconKey): string {
  let shape = ''

  if (iconKey === 'library') {
    // 书卷与题单符号
    shape = `
      <path d="M22 30 C38 22, 54 25, 64 34 C74 25, 90 22, 106 30 V96 C90 88, 74 91, 64 100 C54 91, 38 88, 22 96 Z" fill="none" stroke="#ffffff" stroke-width="9" stroke-linejoin="round" />
      <line x1="64" y1="34" x2="64" y2="100" stroke="#ffffff" stroke-width="8" stroke-linecap="round" />
      <line x1="35" y1="50" x2="52" y2="53" stroke="#ffffff" stroke-width="6" stroke-linecap="round" />
      <line x1="35" y1="68" x2="52" y2="71" stroke="#ffffff" stroke-width="6" stroke-linecap="round" />
      <line x1="93" y1="50" x2="76" y2="53" stroke="#ffffff" stroke-width="6" stroke-linecap="round" />
      <line x1="93" y1="68" x2="76" y2="71" stroke="#ffffff" stroke-width="6" stroke-linecap="round" />
    `
  } else if (iconKey === 'drill') {
    // 代码括号 + 核心闪电靶心
    shape = `
      <path d="M36 38 L16 64 L36 90" fill="none" stroke="#ffffff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M92 38 L112 64 L92 90" fill="none" stroke="#ffffff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M70 20 L44 66 H64 L56 108 L84 60 H64 Z" fill="#ffffff" />
    `
  } else if (iconKey === 'insight') {
    // 智慧星芒与轨迹环
    shape = `
      <circle cx="64" cy="64" r="44" fill="none" stroke="#ffffff" stroke-width="7" stroke-dasharray="18 10" stroke-linecap="round" />
      <path d="M64 24 L74 54 L104 64 L74 74 L64 104 L54 74 L24 64 L54 54 Z" fill="#ffffff" />
    `
  } else {
    // 荣耀奖杯与星章
    shape = `
      <path d="M38 24 H90 V52 C90 68, 78 80, 64 80 C50 80, 38 68, 38 52 Z" fill="none" stroke="#ffffff" stroke-width="8.5" stroke-linejoin="round" />
      <path d="M38 34 H22 C22 52, 28 60, 39 62 M90 34 H106 C106 52, 100 60, 89 62" fill="none" stroke="#ffffff" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round" />
      <line x1="64" y1="80" x2="64" y2="100" stroke="#ffffff" stroke-width="8.5" stroke-linecap="round" />
      <line x1="44" y1="102" x2="84" y2="102" stroke="#ffffff" stroke-width="9" stroke-linecap="round" />
      <circle cx="64" cy="50" r="9" fill="#ffffff" />
    `
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">${shape}</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/**
 * 为 ProfileCard 的 iconUrl 生成像素阶梯代码纹样遮罩（与参考图暗底全息肌理一致）
 */
export function buildProfileHoloPatternSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
    <g fill="#ffffff" fill-opacity="0.72">
      <path d="M36 44 h12 v12 h-12 v12 h-12 v12 h12 v12 h12 v12 h-12 v-12 h-12 v-12 h-12 v-12 h12 v-12 h12 z" />
      <path d="M172 28 h36 v36 h-12 v-24 h-24 z M164 48 l12 -12 l24 24 l-12 12 z" />
      <path d="M188 156 h12 v12 h12 v12 h-12 v12 h-12 v12 h-12 v-12 h12 v-12 h12 v-12 h-12 z" />
      <path d="M32 168 h36 v12 h-24 v24 h-12 z M52 184 l20 20 l-10 10 l-20 -20 z" />
    </g>
  </svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/**
 * 为第三幕 ChromaGrid 生成 16:10 视觉插画封面 Data-URI（鼠标聚光灯扫过时从单色显影为炫彩微光）
 */
export function buildAiChromaCardSvg(
  feature: AiCoachFeatureItem,
  index: number,
  theme: Theme,
): string {
  const isDark = theme === 'dark'
  const accent = isDark ? feature.colorDark : feature.colorLight
  const bg0 = isDark ? '#151421' : '#ffffff'
  const bg1 = isDark ? '#0c0c13' : '#f1f3f8'
  const ink = isDark ? '#fafafa' : '#18181b'
  const sub = isDark ? '#a1a1aa' : '#52525b'
  const line = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(24,24,27,0.12)'
  const fontStack =
    "system-ui, -apple-system, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif"

  let motif = ''
  if (index === 0) {
    motif = `
      <circle cx="480" cy="145" r="76" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2" />
      <path d="M432 145 H468 L484 118 L502 170 L518 145 H534" fill="none" stroke="${accent}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" />
    `
  } else if (index === 1) {
    motif = `
      <rect x="418" y="82" width="126" height="126" rx="28" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2" />
      <circle cx="474" cy="138" r="28" fill="none" stroke="${accent}" stroke-width="4.5" />
      <line x1="495" y1="159" x2="520" y2="184" stroke="${ink}" stroke-width="5" stroke-linecap="round" />
    `
  } else if (index === 2) {
    motif = `
      <polygon points="480,72 548,145 480,218 412,145" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2" />
      <path d="M480 98 L492 133 L527 145 L492 157 L480 192 L468 157 L433 145 L468 133 Z" fill="${accent}" />
    `
  } else {
    motif = `
      <circle cx="480" cy="145" r="72" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2" stroke-dasharray="10 7" />
      <path d="M480 182 C448 160, 434 140, 434 122 C434 108, 445 98, 458 98 C468 98, 475 104, 480 112 C485 104, 492 98, 502 98 C515 98, 526 108, 526 122 C526 140, 512 160, 480 182 Z" fill="${accent}" />
    `
  }

  const descLines = wrapTextLines(feature.description, 17).slice(0, 3)
  const descSvg = descLines
    .map(
      (l, i) =>
        `<text x="44" y="${178 + i * 32}" fill="${sub}" font-family="${fontStack}" font-size="21">${escapeXml(l)}</text>`,
    )
    .join('')

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="340" viewBox="0 0 600 340">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg0}" />
        <stop offset="100%" stop-color="${bg1}" />
      </linearGradient>
      <radialGradient id="r" cx="82%" cy="38%" r="55%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.34" />
        <stop offset="100%" stop-color="${accent}" stop-opacity="0" />
      </radialGradient>
    </defs>
    <rect width="600" height="340" rx="22" fill="url(#g)" />
    <rect width="600" height="340" rx="22" fill="url(#r)" />
    <rect x="12" y="12" width="576" height="316" rx="16" fill="none" stroke="${line}" stroke-width="1.2" />
    <text x="44" y="66" fill="${accent}" font-family="${fontStack}" font-size="18" font-weight="700" letter-spacing="2">0${index + 1} · ${escapeXml(feature.badge)}</text>
    <text x="44" y="122" fill="${ink}" font-family="${fontStack}" font-size="29" font-weight="700">${escapeXml(feature.title)}</text>
    ${descSvg}
    ${motif}
  </svg>`

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
