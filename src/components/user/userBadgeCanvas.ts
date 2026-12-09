// src/components/user/userBadgeCanvas.ts
/**
 * 为个人中心 3D Lanyard 工牌动态绘制高分辨率双面证卡纹理（1024 × 1440）。
 * - 顶部居中（x=390..634, y=0..145）为挂绳金属夹与穿孔槽；
 * - 最左上角（x=56, y=58）专属展示彩色工牌等级标签（D浅白 / C浅绿 / B中蓝 / A紫 / S红 / SSR金）；
 * - 中央圆形视窗优先绘制用户上传的真实头像，未上传时回退为雕纹首字母徽章。
 */
import type { ActivitySummary, UserProfile } from '../../api/user'
import type { Theme } from '../../composables/useTheme'
import {
  formatCompactDuration,
  formatDateOnlyZh,
  getBadgeTierStyle,
  maskPhone,
  resolveLearnerRankFromSummary,
} from './heatmapUtils'

export interface UserBadgeInput {
  profile: UserProfile
  summary: ActivitySummary
  subjectCount: number
  theme: Theme
  avatarImage?: HTMLImageElement | null
}

export interface UserBadgeTextures {
  frontUrl: string
  backUrl: string
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function statusLabel(status: number): { text: string; color: string } {
  switch (status) {
    case 1:
      return { text: 'ACTIVE · 正常在籍', color: '#34d399' }
    case 2:
      return { text: 'FROZEN · 账号冻结', color: '#f59e0b' }
    case 0:
      return { text: 'DISABLED · 已停用', color: '#f87171' }
    default:
      return { text: 'MEMBER · 在线', color: '#34d399' }
  }
}

function roleLabel(roleId: string): string {
  const upper = (roleId || 'USER').trim().toUpperCase()
  if (upper.includes('ADMIN') || upper === '0') return 'ADMINISTRATOR'
  if (upper.includes('TEACHER') || upper === '2') return 'INSTRUCTOR'
  return 'EZ-UP SCHOLAR'
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text
  return `${text.slice(0, maxLen - 1)}…`
}

export function renderUserBadgeTextures(input: UserBadgeInput): UserBadgeTextures {
  if (typeof document === 'undefined') {
    return { frontUrl: '', backUrl: '' }
  }

  const { profile, summary, subjectCount, theme, avatarImage } = input
  const isDark = theme === 'dark'
  const W = 1024
  const H = 1440
  const font = "'Plus Jakarta Sans', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif"
  const mono = "'JetBrains Mono', 'Cascadia Mono', ui-monospace, monospace"
  const rank = resolveLearnerRankFromSummary(summary)
  const badgeStyle = getBadgeTierStyle(rank.badgeGroup, theme)
  const status = statusLabel(profile.status)
  const displayName = profile.nickname?.trim() || profile.username || 'EZ Scholar'
  const initial = displayName.slice(0, 1).toUpperCase()
  const accuracyPct = `${Math.round((summary.accuracyRate || 0) * 100)}%`
  const uidTag = profile.userId !== null ? String(profile.userId).padStart(4, '0') : 'LIVE'
  const schoolLine = [profile.school?.trim(), profile.major?.trim()].filter(Boolean).join(' · ')

  // ======================== 正面：学者身份工牌 ========================
  const front = document.createElement('canvas')
  front.width = W
  front.height = H
  const f = front.getContext('2d')
  let frontUrl = ''

  if (f) {
    // 基底渐变
    const bg = f.createLinearGradient(0, 0, W, H)
    bg.addColorStop(0, isDark ? '#141624' : '#ffffff')
    bg.addColorStop(0.55, isDark ? '#0e101b' : '#f6f7fb')
    bg.addColorStop(1, isDark ? '#080910' : '#eceef6')
    f.fillStyle = bg
    f.fillRect(0, 0, W, H)

    // 工牌色系环境光晕
    const glow1 = f.createRadialGradient(W * 0.18, 220, 30, W * 0.18, 220, 520)
    glow1.addColorStop(0, badgeStyle.glow)
    glow1.addColorStop(1, 'rgba(0,0,0,0)')
    f.fillStyle = glow1
    f.fillRect(0, 0, W, H)

    const glow2 = f.createRadialGradient(W * 0.84, 960, 40, W * 0.84, 960, 520)
    glow2.addColorStop(0, isDark ? 'rgba(56, 189, 248, 0.18)' : 'rgba(2, 132, 199, 0.12)')
    glow2.addColorStop(1, 'rgba(0,0,0,0)')
    f.fillStyle = glow2
    f.fillRect(0, 0, W, H)

    // 细微精密网格纹理
    f.strokeStyle = isDark ? 'rgba(255,255,255,0.032)' : 'rgba(24,24,27,0.04)'
    f.lineWidth = 1.5
    for (let x = 64; x < W; x += 64) {
      f.beginPath()
      f.moveTo(x, 148)
      f.lineTo(x, H - 56)
      f.stroke()
    }
    for (let y = 180; y < H - 56; y += 64) {
      f.beginPath()
      f.moveTo(56, y)
      f.lineTo(W - 56, y)
      f.stroke()
    }

    // 主卡面内框
    f.strokeStyle = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(24,24,27,0.12)'
    f.lineWidth = 3
    roundRectPath(f, 44, 152, W - 88, H - 200, 44)
    f.stroke()

    // ========== 最左上角：彩色工牌等级角标（D浅白/C浅绿/B中蓝/A紫/S红/SSR金） ==========
    const tagX = 52
    const tagY = 52
    const tagW = rank.badgeTier === 'SSR' ? 204 : 176
    const tagH = 78
    const tagGrad = f.createLinearGradient(tagX, tagY, tagX + tagW, tagY + tagH)
    tagGrad.addColorStop(0, badgeStyle.canvasFillStart)
    tagGrad.addColorStop(1, badgeStyle.canvasFillEnd)

    f.save()
    f.shadowColor = badgeStyle.glow
    f.shadowBlur = rank.badgeGroup === 'SSR' ? 28 : 18
    roundRectPath(f, tagX, tagY, tagW, tagH, 24)
    f.fillStyle = tagGrad
    f.fill()
    f.restore()

    f.strokeStyle = badgeStyle.canvasStroke
    f.lineWidth = 3.5
    roundRectPath(f, tagX, tagY, tagW, tagH, 24)
    f.stroke()

    // 角标文字（等级主字 + 极小 RANK 副标）
    f.textAlign = 'center'
    f.textBaseline = 'middle'
    f.fillStyle = badgeStyle.canvasText
    f.font = `900 ${rank.badgeTier === 'SSR' ? 40 : 44}px ${mono}`
    f.fillText(rank.badgeTier, tagX + tagW / 2, tagY + tagH / 2 + 2)
    f.textBaseline = 'alphabetic'

    // 右上角对称编号
    f.textAlign = 'right'
    f.fillStyle = isDark ? 'rgba(255,255,255,0.58)' : 'rgba(24,24,27,0.58)'
    f.font = `700 26px ${mono}`
    f.fillText(`NO.${uidTag}`, W - 58, 102)

    // 卡内顶部通行证眉标
    f.textAlign = 'left'
    f.fillStyle = isDark ? '#38bdf8' : '#0284c7'
    f.font = `700 22px ${mono}`
    f.fillText('EZ-UP // MEMBER PASS', 84, 212)

    f.textAlign = 'right'
    f.fillStyle = badgeStyle.text
    f.font = `700 22px ${mono}`
    f.fillText(`RANK ${rank.badgeTier}`, W - 84, 212)

    // 中央全息头像圆盘（优先真实头像，未上传时用雕纹首字母）
    const cx = W / 2
    const cy = 442
    const outerR = 148
    const innerR = outerR - 14

    const ringGrad = f.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR)
    ringGrad.addColorStop(0, badgeStyle.canvasStroke)
    ringGrad.addColorStop(0.5, '#38bdf8')
    ringGrad.addColorStop(1, badgeStyle.canvasFillStart)

    f.strokeStyle = ringGrad
    f.lineWidth = 7
    f.beginPath()
    f.arc(cx, cy, outerR, 0, Math.PI * 2)
    f.stroke()

    if (avatarImage && avatarImage.naturalWidth > 0 && avatarImage.naturalHeight > 0) {
      f.save()
      f.beginPath()
      f.arc(cx, cy, innerR, 0, Math.PI * 2)
      f.clip()
      const diameter = innerR * 2
      const scale = Math.max(diameter / avatarImage.naturalWidth, diameter / avatarImage.naturalHeight)
      const dw = avatarImage.naturalWidth * scale
      const dh = avatarImage.naturalHeight * scale
      f.drawImage(avatarImage, cx - dw / 2, cy - dh / 2, dw, dh)
      f.restore()
    } else {
      const discGrad = f.createRadialGradient(cx - 30, cy - 30, 12, cx, cy, innerR)
      discGrad.addColorStop(0, isDark ? '#25283d' : '#ffffff')
      discGrad.addColorStop(1, isDark ? '#11131f' : '#e4e7f2')
      f.fillStyle = discGrad
      f.beginPath()
      f.arc(cx, cy, innerR, 0, Math.PI * 2)
      f.fill()

      f.textAlign = 'center'
      f.textBaseline = 'middle'
      f.fillStyle = isDark ? '#fafafa' : '#18181b'
      f.font = `800 132px ${font}`
      f.fillText(initial, cx, cy + 6)
      f.textBaseline = 'alphabetic'
    }

    // 1~10 级成长等级胶囊
    const badgeW = 340
    const badgeH = 54
    const badgeX = cx - badgeW / 2
    const badgeY = 626
    roundRectPath(f, badgeX, badgeY, badgeW, badgeH, 27)
    f.fillStyle = badgeStyle.bg
    f.fill()
    f.strokeStyle = badgeStyle.border
    f.lineWidth = 2.5
    f.stroke()

    f.textAlign = 'center'
    f.fillStyle = badgeStyle.text
    f.font = `700 26px ${font}`
    f.fillText(`${rank.code} · ${rank.title}`, cx, badgeY + 36)

    // 显示名称主标题
    f.fillStyle = isDark ? '#fafafa' : '#111116'
    f.font = `800 68px ${font}`
    f.fillText(truncateText(displayName, 16), cx, 772)

    // 副标：学校专业或角色身份
    f.fillStyle = isDark ? '#a1a1aa' : '#52525b'
    f.font = `600 27px ${schoolLine ? font : mono}`
    f.fillText(truncateText(schoolLine || roleLabel(profile.roleId), 26), cx, 826)

    // 分割线
    f.strokeStyle = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(24,24,27,0.1)'
    f.lineWidth = 2
    f.beginPath()
    f.moveTo(96, 884)
    f.lineTo(W - 96, 884)
    f.stroke()

    // 四宫格核心数据
    const stats = [
      { label: '累计刷题', value: `${summary.totalAnswered}` },
      { label: '学习时长', value: formatCompactDuration(summary.totalDurationSeconds) },
      { label: '综合正确率', value: accuracyPct },
      { label: '连续打卡', value: `${summary.currentStreak} 天` },
    ]
    const cardW = 408
    const cardH = 146
    const startX = 92
    const startY = 924
    const gapX = 24
    const gapY = 24

    stats.forEach((item, idx) => {
      const col = idx % 2
      const row = Math.floor(idx / 2)
      const x = startX + col * (cardW + gapX)
      const y = startY + row * (cardH + gapY)

      roundRectPath(f, x, y, cardW, cardH, 26)
      f.fillStyle = isDark ? 'rgba(255,255,255,0.04)' : 'rgba(24,24,27,0.035)'
      f.fill()
      f.strokeStyle = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(24,24,27,0.09)'
      f.lineWidth = 2
      f.stroke()

      f.textAlign = 'left'
      f.fillStyle = isDark ? '#9ca3af' : '#64748b'
      f.font = `600 24px ${font}`
      f.fillText(item.label, x + 28, y + 48)

      f.fillStyle = isDark ? '#ffffff' : '#09090b'
      f.font = `800 46px ${mono}`
      f.fillText(item.value, x + 28, y + 112)
    })

    // 底部状态行
    f.fillStyle = status.color
    f.beginPath()
    f.arc(106, 1326, 10, 0, Math.PI * 2)
    f.fill()

    f.textAlign = 'left'
    f.fillStyle = isDark ? '#d4d4d8' : '#3f3f46'
    f.font = `600 24px ${mono}`
    f.fillText(status.text, 130, 1334)

    f.textAlign = 'right'
    f.fillStyle = isDark ? 'rgba(255,255,255,0.4)' : 'rgba(24,24,27,0.45)'
    f.font = `600 22px ${mono}`
    f.fillText(`JOIN ${formatDateOnlyZh(profile.createdAt)}`, W - 92, 1334)

    frontUrl = front.toDataURL('image/png')
  }

  // ======================== 背面：详细学习履历与账号信息 ========================
  const back = document.createElement('canvas')
  back.width = W
  back.height = H
  const b = back.getContext('2d')
  let backUrl = ''

  if (b) {
    const bg = b.createLinearGradient(0, 0, W, H)
    bg.addColorStop(0, isDark ? '#121422' : '#ffffff')
    bg.addColorStop(1, isDark ? '#080910' : '#eceef6')
    b.fillStyle = bg
    b.fillRect(0, 0, W, H)

    b.strokeStyle = badgeStyle.border
    b.lineWidth = 3
    roundRectPath(b, 48, 152, W - 96, H - 204, 44)
    b.stroke()

    b.textAlign = 'center'
    b.fillStyle = badgeStyle.text
    b.font = `700 26px ${mono}`
    b.fillText(`EZ-UP // ${rank.badgeTier} CREDENTIAL`, W / 2, 236)

    b.fillStyle = isDark ? '#fafafa' : '#18181b'
    b.font = `800 52px ${font}`
    b.fillText(truncateText(displayName, 16), W / 2, 318)

    b.fillStyle = isDark ? '#a1a1aa' : '#52525b'
    b.font = `500 26px ${font}`
    b.fillText(truncateText(profile.bio?.trim() || rank.subtitle, 28), W / 2, 372)

    const rows = [
      { k: '工牌评级 / 等级', v: `${rank.badgeTier} · ${rank.code} (${rank.title})` },
      { k: '登录账号 / ID', v: `@${profile.username} (#${profile.userId ?? 'LIVE'})` },
      { k: '学校 / 专业', v: truncateText(schoolLine || '未填写', 20) },
      { k: '绑定手机', v: maskPhone(profile.phone) },
      { k: '成长积分 / 连签', v: `${rank.growthScore} 分 · 最长 ${summary.longestStreak} 天` },
      { k: '科目 / 模拟考', v: `${subjectCount} 科 · ${summary.examSubmittedCount} 场` },
      { k: 'OJ 通过 / 错题', v: `AC ${summary.ojSolvedCount} · 待复习 ${summary.wrongUnmasteredCount}` },
      { k: '最近登录 IP', v: profile.lastLoginIp || '—' },
    ]

    let rowY = 456
    for (const row of rows) {
      b.textAlign = 'left'
      b.fillStyle = isDark ? '#9ca3af' : '#64748b'
      b.font = `500 26px ${font}`
      b.fillText(row.k, 102, rowY)

      b.textAlign = 'right'
      b.fillStyle = isDark ? '#f4f4f5' : '#18181b'
      b.font = `700 26px ${mono}`
      b.fillText(row.v, W - 102, rowY)

      b.strokeStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(24,24,27,0.08)'
      b.lineWidth = 1.5
      b.beginPath()
      b.moveTo(102, rowY + 25)
      b.lineTo(W - 102, rowY + 25)
      b.stroke()

      rowY += 86
    }

    b.textAlign = 'center'
    b.fillStyle = '#71717a'
    b.font = `500 24px ${font}`
    b.fillText('按住拖拽体验 3D 物理摆动 · 轻点牌面 180° 翻转', W / 2, 1264)
    b.fillStyle = badgeStyle.text
    b.font = `700 22px ${mono}`
    b.fillText('VERIFIED BY EZ-UP PRACTICE ENGINE', W / 2, 1316)

    backUrl = back.toDataURL('image/png')
  }

  return { frontUrl, backUrl }
}
