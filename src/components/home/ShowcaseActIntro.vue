<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import ShinyText from '../text/ShinyText.vue'
import type { MagicBentoItem } from '../vuebits/MagicBento.vue'
import TechText from '../vuebits/TechText.vue'
import { useRouteTransition } from '../../composables/useRouteTransition'
import type { Theme } from '../../composables/useTheme'
import {
  MAGIC_BENTO_CARDS,
  SHOWCASE_ACTS,
  getShowcaseThemePalette,
} from './homeShowcaseData'
import { useAppleScrollReveal } from './useAppleScrollReveal'
import { useViewportOnce } from './useViewportActivation'

// 01 核心理念中的重型交互画布按需异步分包并随视口懒加载，不阻塞首屏就绪屏障
const ParticleText = defineAsyncComponent(() => import('../vuebits/ParticleText.vue'))
const MagicBento = defineAsyncComponent(() => import('../vuebits/MagicBento.vue'))

const props = defineProps<{
  theme: Theme
}>()

const router = useRouter()
const routeTransition = useRouteTransition()
const act = SHOWCASE_ACTS[0]!
const sectionRef = ref<HTMLElement | null>(null)
const headlineRef = ref<HTMLElement | null>(null)
const manifestoRef = ref<HTMLElement | null>(null)
const bentoRef = ref<HTMLElement | null>(null)

// 等待开屏/切页幕布退出遮挡后，才允许 01 核心理念的懒加载视口观察生效
const pageRevealed = computed(
  () =>
    routeTransition.bootSplashPhase.value !== 'active' &&
    routeTransition.veilPhase.value !== 'active',
)

// 用户真正下滑到对应区块时才按需挂载并播放各自入场动效（不注册 homeReadiness）
const particleMounted = useViewportOnce(headlineRef, {
  rootMargin: '0px 0px -12% 0px',
  threshold: 0.1,
  enabled: pageRevealed,
})
const techMounted = useViewportOnce(manifestoRef, {
  rootMargin: '0px 0px -12% 0px',
  threshold: 0.15,
  enabled: pageRevealed,
})
const bentoMounted = useViewportOnce(bentoRef, {
  rootMargin: '0px 0px -10% 0px',
  threshold: 0.08,
  enabled: pageRevealed,
})

useAppleScrollReveal(sectionRef, 1)

const palette = computed(() => getShowcaseThemePalette(props.theme))

const shinySub = computed(() =>
  props.theme === 'dark'
    ? { color: '#a1a1aa', shineColor: '#ffffff', eyebrowColor: '#c084fc', eyebrowShine: '#ffffff' }
    : { color: '#515154', shineColor: '#1d1d1f', eyebrowColor: '#6d28d9', eyebrowShine: '#a855f7' },
)

const viewportWidth = ref(typeof window === 'undefined' ? 1440 : window.innerWidth)
const isPhone = computed(() => viewportWidth.value < 640)
const isTablet = computed(() => viewportWidth.value >= 640 && viewportWidth.value < 960)

function onViewportResize(): void {
  if (typeof window !== 'undefined') {
    viewportWidth.value = window.innerWidth
  }
}

onMounted(() => {
  onViewportResize()
  window.addEventListener('resize', onViewportResize, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onViewportResize)
})

const bentoColumns = computed(() => (isPhone.value ? 1 : isTablet.value ? 2 : 4))
const bentoRowHeight = computed(() => (isPhone.value ? 156 : isTablet.value ? 176 : 196))
const bentoGap = computed(() => (isPhone.value ? 12 : 14))
const bentoRowCount = computed(() => (isPhone.value ? MAGIC_BENTO_CARDS.length : 3))
const bentoPlaceholderHeight = computed(
  () => bentoRowCount.value * bentoRowHeight.value + (bentoRowCount.value - 1) * bentoGap.value,
)

const bentoItems = computed<MagicBentoItem[]>(() =>
  MAGIC_BENTO_CARDS.map((card) => ({
    id: card.id,
    label: card.label,
    title: card.title,
    description: card.description,
    visual: card.visual,
    colSpan: isPhone.value || isTablet.value ? 1 : card.colSpan,
    rowSpan: isPhone.value || isTablet.value ? 1 : card.rowSpan,
    onClick: () => {
      void router.push(card.route)
    },
  })),
)
</script>

<template>
  <section :id="act.id" ref="sectionRef" class="apple-act act-intro">
    <!-- 零 WebGL 苹果级工作室体积光场：随上下滑动平滑视差漂移与呼吸 -->
    <div class="stage-ambient-layer" aria-hidden="true">
      <div class="stage-ambient-orb stage-ambient-orb--intro" data-apple-motion="ambient" />
    </div>

    <div class="act-hairline" data-apple-motion="divider" aria-hidden="true" />

    <div class="act-foreground">
      <!-- 章节头部：ShinyText 流光眉标/副标 + ParticleText 粒子聚拢互动主标题 -->
      <header class="apple-header">
        <p class="apple-eyebrow" data-apple-motion="eyebrow">
          <ShinyText
            :text="act.eyebrow"
            :color="shinySub.eyebrowColor"
            :shine-color="shinySub.eyebrowShine"
            :speed="3.2"
            :spread="110"
          />
        </p>

        <div
          ref="headlineRef"
          class="header-particle-title"
          role="heading"
          aria-level="2"
          :aria-label="act.title"
          data-apple-motion="headline"
        >
          <ParticleText
            v-if="particleMounted && !isPhone"
            :text="act.title"
            :particle-size="1.85"
            :density="3"
            :color="palette.techText.color"
            :highlight-color="palette.techText.accentColor"
            highlight-mode="motion"
            shape="circle"
            intro="gather"
            :scatter="150"
            :gather-duration="1350"
            :stagger="320"
            :click-burst="true"
            :burst-strength="0.95"
            :pointer-repel="42"
            :repel-radius="115"
            :idle-drift="0.4"
            font-size="clamp(1.45rem, 3.2vw, 2.5rem)"
            :font-weight="800"
            :glow="false"
          />
          <span v-else class="title-fallback" :class="{ 'title-fallback--solid': isPhone }">{{ act.title }}</span>
        </div>

        <p class="apple-lead" data-apple-motion="lead">
          <ShinyText
            :text="act.subtitle"
            :color="shinySub.color"
            :shine-color="shinySub.shineColor"
            :speed="4.2"
            :spread="115"
          />
        </p>
      </header>

      <!-- LEARN · SOLVE · EVOLVE 标尺透视与拖拽弹跳特效（下滑到此处时懒加载挂载并播 metrics 动效） -->
      <div ref="manifestoRef" class="manifesto-stage" data-apple-motion="stage">
        <div class="manifesto-canvas">
          <TechText
            v-if="techMounted"
            text="LEARN · SOLVE · EVOLVE"
            font-family="ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
            :font-weight="700"
            :font-size="114"
            :letter-spacing="-0.03"
            :color="palette.techText.color"
            :accent-color="palette.techText.accentColor"
            reveal="area"
            :reach="195"
            :softness="0.72"
            :stroke-width="1.5"
            line-style="dashed"
            :specks="12"
            :guides="true"
            :labels="true"
            :draggable="true"
            :click-kick="true"
            :sweep="true"
            intro="metrics"
            :intro-duration="1.5"
          />
          <span v-else class="sr-only">LEARN · SOLVE · EVOLVE</span>
        </div>
        <p class="stage-whisper" :class="{ 'is-visible': techMounted }">
          移动鼠标透视字形结构标尺 · 点击或拖拽任意字母体验弹性复原
        </p>
      </div>

      <!-- MagicBento 磁吸追光矩阵（下滑到此处时懒加载挂载并播错峰入场） -->
      <div ref="bentoRef" class="bento-stage" data-apple-motion="stage">
        <MagicBento
          v-if="bentoMounted"
          :items="bentoItems"
          :columns="bentoColumns"
          :row-height="bentoRowHeight"
          :gap="bentoGap"
          :radius="isPhone ? 18 : 22"
          :theme="theme"
          :glow-color="theme === 'dark' ? '#c084fc' : '#7c3aed'"
          :text-auto-hide="false"
          :enable-border-glow="true"
          :enable-spotlight="true"
          :spotlight-radius="300"
          :enable-stars="true"
          :particle-count="8"
          :enable-tilt="true"
          :enable-magnetism="true"
          :click-effect="true"
          :intro="true"
        />
        <div
          v-else
          class="bento-placeholder"
          :style="{ minHeight: `${bentoPlaceholderHeight}px` }"
          aria-hidden="true"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.apple-act {
  width: 100%;
  padding: 112px 28px 136px;
  scroll-margin-top: 96px;
  box-sizing: border-box;
  position: relative;
  overflow: hidden;
  contain: layout style paint;
}

.apple-act[data-motion-active='true'] [data-apple-motion]:not([data-apple-motion='ambient']) {
  will-change: transform, opacity;
}

.stage-ambient-layer {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  overflow: hidden;
}

.stage-ambient-orb {
  position: absolute;
  left: 50%;
  top: 10%;
  width: min(760px, 100vw);
  height: 460px;
  margin-left: calc(min(760px, 100vw) * -0.5);
  border-radius: 50%;
}

.stage-ambient-orb--intro {
  background:
    radial-gradient(ellipse 62% 52% at 38% 36%, rgba(168, 85, 247, 0.14) 0%, transparent 68%),
    radial-gradient(ellipse 52% 48% at 68% 58%, rgba(56, 189, 248, 0.09) 0%, transparent 70%);
}

:global([data-showcase-theme='light']) .stage-ambient-orb--intro {
  background:
    radial-gradient(ellipse 62% 52% at 38% 36%, rgba(124, 58, 237, 0.085) 0%, transparent 68%),
    radial-gradient(ellipse 52% 48% at 68% 58%, rgba(14, 165, 233, 0.06) 0%, transparent 70%);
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
    var(--apple-hairline-strong) 25%,
    color-mix(in srgb, var(--apple-accent) 45%, var(--apple-hairline-strong)) 50%,
    var(--apple-hairline-strong) 75%,
    transparent 100%
  );
}

.act-foreground {
  position: relative;
  z-index: 1;
  max-width: 1140px;
  margin: 0 auto;
}

.apple-header {
  max-width: 980px;
  margin: 0 auto 36px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.apple-eyebrow {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}

.header-particle-title {
  width: 100%;
  min-height: clamp(80px, 11vw, 124px);
  display: flex;
  align-items: center;
  justify-content: center;
}

.title-fallback {
  font-size: clamp(1.45rem, 3.2vw, 2.5rem);
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.24;
  color: var(--apple-ink);
  opacity: 0;
  pointer-events: none;
  user-select: none;
}

.title-fallback--solid {
  opacity: 1;
  pointer-events: auto;
  user-select: auto;
  background: var(--apple-headline-grad);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.header-particle-title :deep(.particle-text) {
  min-height: clamp(80px, 11vw, 124px);
}

.apple-lead {
  margin: 0;
  max-width: 660px;
  font-size: clamp(15.5px, 1.9vw, 18.5px);
  line-height: 1.7;
  letter-spacing: -0.005em;
}

.manifesto-stage {
  position: relative;
  margin-bottom: 52px;
}

.manifesto-canvas {
  width: 100%;
  height: clamp(88px, 17vw, 206px);
}

.stage-whisper {
  margin: 8px 0 0;
  text-align: center;
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--apple-muted);
  opacity: 0;
  transition: opacity 0.45s ease;
}

.stage-whisper.is-visible {
  opacity: 1;
}

.bento-stage {
  width: 100%;
}

.bento-placeholder {
  width: 100%;
  border-radius: 22px;
  background: var(--apple-surface);
  border: 1px solid var(--apple-hairline);
  opacity: 0.45;
}

@media (max-width: 959px) {
  .apple-act {
    padding: 88px 20px 104px;
  }
  .manifesto-stage {
    margin-bottom: 36px;
  }
}

@media (max-width: 639px) {
  .apple-act {
    padding: 64px 16px 76px;
  }
  .apple-header {
    margin-bottom: 24px;
  }
  .header-particle-title {
    min-height: auto;
    padding: 4px 0;
  }
  .stage-whisper {
    font-size: 11.5px;
    letter-spacing: 0.03em;
    line-height: 1.5;
  }
}
</style>
