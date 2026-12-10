<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ShinyText from '../text/ShinyText.vue'
import Antigravity from '../vuebits/Antigravity.vue'
import Lanyard from '../vuebits/Lanyard.vue'
import type { Theme } from '../../composables/useTheme'
import {
  AUTHOR_PROFILE,
  SHOWCASE_ACTS,
  getShowcaseThemePalette,
} from './homeShowcaseData'
import { useAppleScrollReveal } from './useAppleScrollReveal'
import { useLazyMount } from './useViewportActivation'

const props = defineProps<{
  theme: Theme
}>()

const act = SHOWCASE_ACTS[4]!
const sectionRef = ref<HTMLElement | null>(null)
const { mounted } = useLazyMount(sectionRef, {
  preMountMargin: '420px 0px',
  resetMargin: '1100px 0px',
  resetOnExit: true,
})
useAppleScrollReveal(sectionRef, 1)

const palette = computed(() => getShowcaseThemePalette(props.theme))
const shinyHead = computed(() =>
  props.theme === 'dark'
    ? { color: '#d4d4d8', shineColor: '#ffffff', eyebrow: '#c084fc' }
    : { color: '#27272a', shineColor: '#7c3aed', eyebrow: '#6d28d9' },
)

const frontBadgeUrl = ref<string>('')
const backBadgeUrl = ref<string>('')
let cachedPortrait: HTMLImageElement | null = null
let portraitRequested = false
let paintedTheme: Theme | null = null
let paintedWithPortrait = false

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

function encodeCanvas(canvas: HTMLCanvasElement): string {
  const webp = canvas.toDataURL('image/webp', 0.9)
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png')
}

function paintAuthorBadges(portrait: HTMLImageElement | null, theme: Theme) {
  if (typeof document === 'undefined') return
  const hasPortrait = Boolean(portrait && portrait.naturalWidth > 0)
  if (paintedTheme === theme && paintedWithPortrait === hasPortrait && frontBadgeUrl.value) return
  paintedTheme = theme
  paintedWithPortrait = hasPortrait

  const isDark = theme === 'dark'
  // 逻辑坐标系仍为 1024×1440，物理像素降采到 720×1012（3D 挂牌上肉眼无损，像素量减半、编码快 ~4 倍）
  const W = 1024
  const H = 1440
  const PW = 720
  const PH = 1012
  const font = "system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif"

  // ========== 正面：完整人像工牌（contain 底对齐留顶距，完整展示头发、面部、衬衫与领带） ==========
  const front = document.createElement('canvas')
  front.width = PW
  front.height = PH
  const fctx = front.getContext('2d')
  if (fctx) {
    fctx.scale(PW / W, PH / H)
    const bg = fctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, isDark ? '#1a1826' : '#ffffff')
    bg.addColorStop(1, isDark ? '#0e0d15' : '#f1f2f7')
    fctx.fillStyle = bg
    fctx.fillRect(0, 0, W, H)

    const aura = fctx.createRadialGradient(W / 2, 540, 40, W / 2, 540, 560)
    aura.addColorStop(0, isDark ? 'rgba(168, 85, 247, 0.28)' : 'rgba(124, 58, 237, 0.16)')
    aura.addColorStop(1, 'rgba(168, 85, 247, 0)')
    fctx.fillStyle = aura
    fctx.fillRect(0, 0, W, H)

    // 眉标（位于挂扣穿孔槽下方）
    fctx.fillStyle = isDark ? '#c084fc' : '#7c3aed'
    fctx.font = `700 26px ${font}`
    fctx.textAlign = 'center'
    fctx.fillText('EZ-UP · CREATOR PASS', W / 2, 178)

    // 人像视窗 (y=208..1108, 高 900px)
    const px = 72
    const py = 208
    const pw = W - px * 2
    const ph = 900
    fctx.save()
    roundRectPath(fctx, px, py, pw, ph, 42)
    fctx.fillStyle = isDark ? '#23242a' : '#e8e9f0'
    fctx.fill()
    fctx.clip()

    const innerGlow = fctx.createRadialGradient(W / 2, py + ph * 0.44, 30, W / 2, py + ph * 0.44, 480)
    innerGlow.addColorStop(0, isDark ? 'rgba(192, 132, 252, 0.22)' : 'rgba(124, 58, 237, 0.14)')
    innerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)')
    fctx.fillStyle = innerGlow
    fctx.fillRect(px, py, pw, ph)

    if (portrait && portrait.naturalWidth > 0) {
      // 使用 contain 比例并预留顶部 32px 安全净空，保证头顶发丝到领带双肩 100% 完整呈现不裁切
      const topPad = 32
      const scale = Math.min(pw / portrait.naturalWidth, (ph - topPad) / portrait.naturalHeight)
      const dw = portrait.naturalWidth * scale
      const dh = portrait.naturalHeight * scale
      fctx.drawImage(portrait, px + (pw - dw) / 2, py + ph - dh, dw, dh)
    }

    const scrim = fctx.createLinearGradient(0, py + ph - 140, 0, py + ph)
    scrim.addColorStop(0, 'rgba(0,0,0,0)')
    scrim.addColorStop(1, isDark ? 'rgba(10,10,16,0.45)' : 'rgba(20,20,28,0.14)')
    fctx.fillStyle = scrim
    fctx.fillRect(px, py + ph - 140, pw, 140)
    fctx.restore()

    fctx.strokeStyle = isDark ? 'rgba(255,255,255,0.15)' : 'rgba(24,24,27,0.12)'
    fctx.lineWidth = 3
    roundRectPath(fctx, px, py, pw, ph, 42)
    fctx.stroke()

    // 姓名与学校信息
    fctx.textAlign = 'left'
    fctx.fillStyle = isDark ? '#fafafa' : '#18181b'
    fctx.font = `800 72px ${font}`
    fctx.fillText(AUTHOR_PROFILE.name, 84, 1204)

    fctx.fillStyle = isDark ? '#c4b5fd' : '#6d28d9'
    fctx.font = `600 38px ${font}`
    fctx.fillText(AUTHOR_PROFILE.title, 84, 1268)

    fctx.fillStyle = '#22c55e'
    fctx.beginPath()
    fctx.arc(100, 1344, 10, 0, Math.PI * 2)
    fctx.fill()

    fctx.fillStyle = isDark ? '#a1a1aa' : '#52525b'
    fctx.font = `600 30px ${font}`
    fctx.fillText(`@${AUTHOR_PROFILE.handle} · Online`, 124, 1354)

    fctx.textAlign = 'right'
    fctx.fillStyle = isDark ? 'rgba(255,255,255,0.34)' : 'rgba(24,24,27,0.35)'
    fctx.font = `700 26px monospace`
    fctx.fillText('ID // 2163', W - 84, 1354)

    frontBadgeUrl.value = encodeCanvas(front)
  }

  // ========== 背面：开发者通行证 ==========
  const back = document.createElement('canvas')
  back.width = PW
  back.height = PH
  const bctx = back.getContext('2d')
  if (bctx) {
    bctx.scale(PW / W, PH / H)
    const bg = bctx.createLinearGradient(0, 0, W, H)
    bg.addColorStop(0, isDark ? '#161522' : '#ffffff')
    bg.addColorStop(1, isDark ? '#0b0b12' : '#eef0f6')
    bctx.fillStyle = bg
    bctx.fillRect(0, 0, W, H)

    bctx.strokeStyle = isDark ? 'rgba(192,132,252,0.28)' : 'rgba(124,58,237,0.22)'
    bctx.lineWidth = 3
    roundRectPath(bctx, 56, 160, W - 112, H - 224, 42)
    bctx.stroke()

    bctx.textAlign = 'center'
    bctx.fillStyle = isDark ? '#c084fc' : '#7c3aed'
    bctx.font = `700 30px ${font}`
    bctx.fillText('DEVELOPER CREDENTIALS', W / 2, 270)

    bctx.fillStyle = isDark ? '#fafafa' : '#18181b'
    bctx.font = `800 84px ${font}`
    bctx.fillText(AUTHOR_PROFILE.name, W / 2, 470)

    bctx.fillStyle = isDark ? '#d4d4d8' : '#3f3f46'
    bctx.font = `600 44px ${font}`
    bctx.fillText(AUTHOR_PROFILE.school, W / 2, 570)
    bctx.fillText(AUTHOR_PROFILE.grade, W / 2, 636)

    bctx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)'
    bctx.beginPath()
    bctx.moveTo(180, 730)
    bctx.lineTo(W - 180, 730)
    bctx.stroke()

    bctx.fillStyle = isDark ? '#a1a1aa' : '#52525b'
    bctx.font = `600 34px ${font}`
    bctx.fillText('GitHub', W / 2, 830)
    bctx.fillStyle = isDark ? '#e9d5ff' : '#6d28d9'
    bctx.font = `700 36px monospace`
    bctx.fillText('github.com/Lyles2163', W / 2, 892)

    bctx.fillStyle = '#71717a'
    bctx.font = `500 28px ${font}`
    bctx.fillText('按住拖拽挂牌体验 3D 物理摆动复原', W / 2, 1180)
    bctx.fillText('轻点牌面即可 180° 翻转回人像正面', W / 2, 1232)

    backBadgeUrl.value = encodeCanvas(back)
  }
}

function ensureBadgesReady() {
  paintAuthorBadges(cachedPortrait, props.theme)
  if (portraitRequested || typeof Image === 'undefined') return
  portraitRequested = true
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => {
    cachedPortrait = img
    paintAuthorBadges(img, props.theme)
  }
  img.src = AUTHOR_PROFILE.avatarUrl
}

// 延迟到章节真正接近视口时再绘制高分工牌贴图，避免首页首屏加载阶段阻塞主线程
watch(
  mounted,
  (isMounted) => {
    if (isMounted) ensureBadgesReady()
  },
  { immediate: true },
)

watch(
  () => props.theme,
  (nextTheme) => {
    if (mounted.value || frontBadgeUrl.value) {
      paintAuthorBadges(cachedPortrait, nextTheme)
    }
  },
)
</script>

<template>
  <section :id="act.id" ref="sectionRef" class="apple-act act-finale">
    <!-- 章节专属 Antigravity 胶囊磁吸粒子场背景 -->
    <div class="section-ambient-bg" aria-hidden="true">
      <Antigravity
        v-if="mounted"
        :count="115"
        :magnet-radius="9.5"
        :ring-radius="11.2"
        :wave-speed="0.42"
        :wave-amplitude="0.88"
        :particle-size="1.4"
        particle-shape="capsule"
        color-mode="conic"
        :colors="palette.antigravity.colors"
        :light-mode="palette.antigravity.lightMode"
        :opacity="theme === 'dark' ? 0.46 : 0.36"
        :max-device-pixel-ratio="1.25"
        :interactive="true"
        :click-burst="true"
        :auto-animate="true"
      />
    </div>

    <div class="act-foreground">
      <header class="apple-header">
        <p class="apple-eyebrow">
          <ShinyText
            :text="act.eyebrow"
            :color="shinyHead.eyebrow"
            shine-color="#ffffff"
            :speed="2.8"
            :spread="110"
          />
        </p>
        <h2 class="apple-headline">
          <ShinyText
            :text="act.title"
            :color="shinyHead.color"
            :shine-color="shinyHead.shineColor"
            :speed="3.4"
            :spread="108"
          />
        </h2>
        <p class="apple-lead">
          按住拖拽 3D 全息工牌体验真实摆动与回弹复原，轻点牌面可 180° 翻转查看背面；底部页脚可直达 GitHub 或查看联系电话。
        </p>
      </header>

      <!-- 放大舞台尺寸 + 缩短挂绳长度 (strapLength=0.18, size=0.68)，让整张人像工牌完整居中呈现 -->
      <div class="lanyard-theatre">
        <Lanyard
          v-if="mounted"
          :front-image="frontBadgeUrl"
          :back-image="backBadgeUrl"
          image-fit="contain"
          orientation="portrait"
          finish="holographic"
          metal="silver"
          :card-color="theme === 'dark' ? '#15141f' : '#f4f4f8'"
          :strap-color="theme === 'dark' ? '#1c1b29' : '#27272a'"
          :size="0.68"
          :strap-length="0.18"
          :breeze="0.48"
          :elasticity="0.55"
          :interactive="true"
          :intro="true"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.apple-act {
  width: 100%;
  position: relative;
  padding: 112px 28px 96px;
  scroll-margin-top: 96px;
  box-sizing: border-box;
  border-top: 1px solid var(--apple-hairline);
  overflow: hidden;
  contain: layout paint;
}

.section-ambient-bg {
  position: absolute;
  inset: 0;
  z-index: 0;
}

.act-foreground {
  position: relative;
  z-index: 1;
  max-width: 1180px;
  margin: 0 auto;
  pointer-events: none;
}

.apple-header,
.lanyard-theatre {
  pointer-events: auto;
}

.apple-header {
  max-width: 740px;
  margin: 0 auto 8px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.apple-eyebrow {
  margin: 0;
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  opacity: var(--sr-head, 1);
  transform: translate3d(0, calc((1 - var(--sr-head, 1)) * 26px), 0);
  will-change: transform, opacity;
}

.apple-headline {
  margin: 0;
  font-size: clamp(32px, 4.8vw, 54px);
  font-weight: 700;
  line-height: 1.14;
  letter-spacing: -0.035em;
  opacity: var(--sr-head, 1);
  transform: translate3d(0, calc((1 - var(--sr-head, 1)) * 42px), 0)
    scale(calc(0.965 + 0.035 * var(--sr-head, 1)));
  will-change: transform, opacity;
}

.apple-lead {
  margin: 0;
  max-width: 640px;
  font-size: clamp(15.5px, 1.9vw, 18px);
  line-height: 1.65;
  color: var(--apple-sub);
  opacity: var(--sr-sub, 1);
  transform: translate3d(0, calc((1 - var(--sr-sub, 1)) * 34px), 0);
  will-change: transform, opacity;
}

.lanyard-theatre {
  width: 100%;
  max-width: 1120px;
  height: clamp(640px, 78vh, 760px);
  margin: 0 auto;
  cursor: grab;
  opacity: var(--sr-stage, 1);
  transform: translate3d(0, calc((1 - var(--sr-stage, 1)) * 52px), 0)
    scale(calc(0.93 + 0.07 * var(--sr-stage, 1)));
  will-change: transform, opacity;
}

.lanyard-theatre:active {
  cursor: grabbing;
}

@media (max-width: 767px) {
  .apple-act {
    padding: 80px 18px 64px;
  }
  .lanyard-theatre {
    height: 540px;
  }
}
</style>
