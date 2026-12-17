<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ShinyText from '../text/ShinyText.vue'
import LogoLoop from '../logo/LogoLoop.vue'
import Lanyard from '../vuebits/Lanyard.vue'
import { useHomeReadiness } from '../../composables/useHomeReadiness'
import type { Theme } from '../../composables/useTheme'
import { buildDeveloperTechLogos } from './developerTechLogos'
import {
  AUTHOR_PROFILE,
  SHOWCASE_ACTS,
} from './homeShowcaseData'
import { useAppleScrollReveal } from './useAppleScrollReveal'

const props = defineProps<{
  theme: Theme
}>()

const act = SHOWCASE_ACTS[4]!
const sectionRef = ref<HTMLElement | null>(null)
const homeReadiness = useHomeReadiness()
homeReadiness?.register('act-finale-lanyard')
useAppleScrollReveal(sectionRef, 1)

const shinyHead = computed(() =>
  props.theme === 'dark'
    ? { color: '#d4d4d8', shineColor: '#ffffff', eyebrow: '#c084fc' }
    : { color: '#1d1d1f', shineColor: '#7c3aed', eyebrow: '#6d28d9' },
)

const techLogos = computed(() => buildDeveloperTechLogos(props.theme))

const frontBadgeUrl = ref<string>('')
const backBadgeUrl = ref<string>('')
const badgesReady = ref(false)
let cachedPortrait: HTMLImageElement | null = null
let portraitSettled = false
let paintedTheme: Theme | null = null
let paintedWithPortrait = false
let paintToken = 0
let unmounted = false
const createdObjectUrls: string[] = []

function revokeOldUrl(url: string, delayMs = 0) {
  if (!url.startsWith('blob:') || typeof URL === 'undefined') return
  const doRevoke = () => {
    const idx = createdObjectUrls.indexOf(url)
    if (idx >= 0) createdObjectUrls.splice(idx, 1)
    URL.revokeObjectURL(url)
  }
  if (delayMs > 0 && typeof window !== 'undefined') {
    window.setTimeout(doRevoke, delayMs)
  } else {
    doRevoke()
  }
}

function encodeCanvasAsync(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            const url = URL.createObjectURL(blob)
            createdObjectUrls.push(url)
            resolve(url)
            return
          }
          resolve(canvas.toDataURL('image/png'))
        },
        'image/webp',
        0.88,
      )
      return
    }
    const webp = canvas.toDataURL('image/webp', 0.88)
    resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png'))
  })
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

function paintAuthorBadges(portrait: HTMLImageElement | null, theme: Theme) {
  if (typeof document === 'undefined') return
  const hasPortrait = Boolean(portrait && portrait.naturalWidth > 0)
  if (paintedTheme === theme && paintedWithPortrait === hasPortrait && frontBadgeUrl.value) return
  paintedTheme = theme
  paintedWithPortrait = hasPortrait
  const token = ++paintToken

  const isDark = theme === 'dark'
  const W = 1024
  const H = 1440
  const PW = 640
  const PH = 900
  const font = "system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif"

  // ========== 正面：完整人像工牌 ==========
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

    fctx.fillStyle = isDark ? '#c084fc' : '#7c3aed'
    fctx.font = `700 26px ${font}`
    fctx.textAlign = 'center'
    fctx.fillText('EZ-UP · CREATOR PASS', W / 2, 178)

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
      const pad = 56
      const scale = Math.min((pw - pad * 2) / portrait.naturalWidth, (ph - pad * 2) / portrait.naturalHeight)
      const dw = portrait.naturalWidth * scale
      const dh = portrait.naturalHeight * scale
      fctx.drawImage(portrait, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh)
    }

    const scrim = fctx.createLinearGradient(0, py + ph - 96, 0, py + ph)
    scrim.addColorStop(0, 'rgba(0,0,0,0)')
    scrim.addColorStop(1, isDark ? 'rgba(10,10,16,0.24)' : 'rgba(20,20,28,0.08)')
    fctx.fillStyle = scrim
    fctx.fillRect(px, py + ph - 96, pw, 96)
    fctx.restore()

    fctx.strokeStyle = isDark ? 'rgba(255,255,255,0.15)' : 'rgba(24,24,27,0.12)'
    fctx.lineWidth = 3
    roundRectPath(fctx, px, py, pw, ph, 42)
    fctx.stroke()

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
  }

  void Promise.all([encodeCanvasAsync(front), encodeCanvasAsync(back)]).then(([frontUrl, backUrl]) => {
    if (unmounted || token !== paintToken) {
      revokeOldUrl(frontUrl)
      revokeOldUrl(backUrl)
      return
    }
    const prevFront = frontBadgeUrl.value
    const prevBack = backBadgeUrl.value
    frontBadgeUrl.value = frontUrl
    backBadgeUrl.value = backUrl
    if (portraitSettled) {
      badgesReady.value = true
    }
    if (prevFront) revokeOldUrl(prevFront, 1500)
    if (prevBack) revokeOldUrl(prevBack, 1500)
  })
}

function loadPortraitAndPaintBadges() {
  if (typeof document === 'undefined') {
    homeReadiness?.markReady('act-finale-lanyard')
    return
  }
  if (typeof Image === 'undefined') {
    portraitSettled = true
    paintAuthorBadges(null, props.theme)
    return
  }
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.decoding = 'async'
  const finish = (loaded: HTMLImageElement | null) => {
    if (unmounted) return
    cachedPortrait = loaded
    portraitSettled = true
    paintAuthorBadges(loaded, props.theme)
  }
  img.onload = () => finish(img)
  img.onerror = () => finish(null)
  img.src = AUTHOR_PROFILE.avatarUrl
}

function handleLanyardReady(payload: {
  frontImage?: string
  backImage?: string
  webglFallback?: boolean
}) {
  if (payload.webglFallback) {
    homeReadiness?.markReady('act-finale-lanyard')
    return
  }
  if (
    badgesReady.value &&
    Boolean(frontBadgeUrl.value) &&
    payload.frontImage === frontBadgeUrl.value &&
    payload.backImage === backBadgeUrl.value
  ) {
    homeReadiness?.markReady('act-finale-lanyard')
  }
}

onMounted(() => {
  loadPortraitAndPaintBadges()
})

watch(
  () => props.theme,
  (nextTheme) => {
    if (portraitSettled || frontBadgeUrl.value) {
      paintAuthorBadges(cachedPortrait, nextTheme)
    }
  },
)

onBeforeUnmount(() => {
  unmounted = true
  paintToken += 1
  while (createdObjectUrls.length > 0) {
    const url = createdObjectUrls.pop()
    if (url) URL.revokeObjectURL(url)
  }
})
</script>

<template>
  <section :id="act.id" ref="sectionRef" class="apple-act act-finale">
    <div class="act-hairline" data-apple-motion="divider" aria-hidden="true" />

    <div class="act-foreground">
      <header class="apple-header">
        <p class="apple-eyebrow" data-apple-motion="eyebrow">
          <ShinyText
            :text="act.eyebrow"
            :color="shinyHead.eyebrow"
            shine-color="#ffffff"
            :speed="3.2"
            :spread="110"
          />
        </p>
        <h2 class="apple-headline" data-apple-motion="headline">
          <ShinyText
            :text="act.title"
            :color="shinyHead.color"
            :shine-color="shinyHead.shineColor"
            :speed="3.8"
            :spread="108"
          />
        </h2>
        <p class="apple-lead" data-apple-motion="lead">
          按住拖拽 3D 全息工牌体验真实摆动与回弹复原，轻点牌面可 180° 翻转查看背面；底部页脚可直达 GitHub 或查看联系电话。
        </p>
      </header>

      <!-- 3D 挂牌舞台：顺应悬垂直觉，下滑时自上方垂落入画、上滑时轻盈收回 -->
      <div class="lanyard-theatre" data-apple-motion="stage-drop">
        <Lanyard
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
          :breeze="0.88"
          :damping="0.32"
          :elasticity="0.58"
          :interactive="true"
          :intro="false"
          @ready="handleLanyardReady"
        />
      </div>

      <!-- 前后端技术栈与 AI 生态单轨滚动条 -->
      <div class="tech-loop-band">
        <div class="tech-loop-head">
          <span class="tech-loop-line" aria-hidden="true" />
          <p class="tech-loop-kicker">TECH STACK &amp; AI ECOSYSTEM</p>
          <span class="tech-loop-line" aria-hidden="true" />
        </div>

        <LogoLoop
          :logos="techLogos"
          :speed="52"
          direction="left"
          :logo-height="32"
          :gap="52"
          :fade-out="true"
          :fade-out-width="0.14"
          :scale-on-hover="true"
          :pause-on-hover="true"
          :muted="0.42"
          labels="hover"
          :draggable="true"
          :scroll-boost="0.16"
          :intro="false"
          aria-label="项目前后端技术栈与 AI 模型生态"
          class-name="developer-logo-loop"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.apple-act {
  width: 100%;
  position: relative;
  padding: 112px 28px 64px;
  scroll-margin-top: 96px;
  box-sizing: border-box;
  overflow: hidden;
  contain: layout style paint;
}

.apple-act[data-motion-active='true'] [data-apple-motion] {
  will-change: transform, opacity;
}

.act-hairline {
  position: absolute;
  top: 0;
  left: 8%;
  right: 8%;
  height: 1px;
  z-index: 1;
  pointer-events: none;
  transform-origin: 50% 50%;
  background: linear-gradient(
    90deg,
    transparent 0%,
    var(--apple-hairline-strong) 22%,
    color-mix(in srgb, var(--apple-accent) 48%, var(--apple-hairline-strong)) 50%,
    var(--apple-hairline-strong) 78%,
    transparent 100%
  );
}

.act-foreground {
  position: relative;
  z-index: 1;
  max-width: 1180px;
  margin: 0 auto;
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
}

.apple-headline {
  margin: 0;
  font-size: clamp(32px, 4.8vw, 54px);
  font-weight: 700;
  line-height: 1.14;
  letter-spacing: -0.035em;
}

.apple-lead {
  margin: 0;
  max-width: 640px;
  font-size: clamp(15.5px, 1.9vw, 18px);
  line-height: 1.65;
  color: var(--apple-sub);
}

.lanyard-theatre {
  width: 100%;
  max-width: 1120px;
  height: clamp(380px, 60vh, 660px);
  margin: 0 auto;
  cursor: grab;
}

.lanyard-theatre:active {
  cursor: grabbing;
}

.tech-loop-band {
  width: 100%;
  max-width: 1080px;
  margin: 18px auto 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
}

.tech-loop-head {
  width: 100%;
  max-width: 520px;
  display: flex;
  align-items: center;
  gap: 14px;
}

.tech-loop-line {
  flex: 1;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent 0%,
    var(--apple-hairline-strong) 50%,
    transparent 100%
  );
}

.tech-loop-kicker {
  margin: 0;
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--apple-muted);
  white-space: nowrap;
}

.tech-loop-band :deep(.developer-logo-loop) {
  color: var(--apple-ink);
}

.tech-loop-band :deep(.developer-logo-loop a.logoloop__content) {
  border-bottom: none;
}

.tech-loop-band :deep(.developer-logo-loop .logoloop__node svg) {
  display: block;
}

.tech-loop-band :deep(.developer-logo-loop .logoloop__tip) {
  font-weight: 600;
  letter-spacing: 0.01em;
}

.tech-loop-band :deep(.developer-logo-loop .logoloop__item[data-color]:hover .logoloop__tip),
.tech-loop-band :deep(.developer-logo-loop .logoloop__item[data-color]:focus-within .logoloop__tip),
.tech-loop-band :deep(.developer-logo-loop .logoloop__item[data-color][data-active] .logoloop__tip) {
  color: var(--logoloop-item-color);
  opacity: 1;
}

@media (max-width: 959px) {
  .apple-act {
    padding: 88px 20px 56px;
  }
  .lanyard-theatre {
    height: clamp(360px, 56vh, 520px);
  }
}

@media (max-width: 639px) {
  .apple-act {
    padding: 64px 16px 40px;
  }
  .lanyard-theatre {
    height: clamp(340px, 50vh, 430px);
  }
  .tech-loop-band {
    margin-top: 12px;
    gap: 14px;
  }
  .tech-loop-kicker {
    letter-spacing: 0.12em;
    font-size: 10px;
  }
}
</style>
