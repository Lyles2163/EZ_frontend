<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import ShinyText from '../text/ShinyText.vue'
import Antigravity from '../vuebits/Antigravity.vue'
import FallingText from '../vuebits/FallingText.vue'
import MagicBento, { type MagicBentoItem } from '../vuebits/MagicBento.vue'
import ParticleText from '../vuebits/ParticleText.vue'
import TechText from '../vuebits/TechText.vue'
import type { Theme } from '../../composables/useTheme'
import {
  FALLING_SCENARIO_PILLS,
  MAGIC_BENTO_CARDS,
  SHOWCASE_ACTS,
  getShowcaseThemePalette,
} from './homeShowcaseData'
import { useAppleScrollReveal } from './useAppleScrollReveal'
import { useLazyMount } from './useViewportActivation'

const props = defineProps<{
  theme: Theme
}>()

const router = useRouter()
const act = SHOWCASE_ACTS[0]!
const sectionRef = ref<HTMLElement | null>(null)
const { mounted } = useLazyMount(sectionRef, {
  preMountMargin: '220px 0px',
  resetMargin: '640px 0px',
  resetOnExit: true,
})
useAppleScrollReveal(sectionRef, 2)

const palette = computed(() => getShowcaseThemePalette(props.theme))

const shinySub = computed(() =>
  props.theme === 'dark'
    ? { color: '#a1a1aa', shineColor: '#ffffff', eyebrowColor: '#c084fc', eyebrowShine: '#ffffff' }
    : { color: '#52525b', shineColor: '#18181b', eyebrowColor: '#7c3aed', eyebrowShine: '#c084fc' },
)

const bentoItems = computed<MagicBentoItem[]>(() =>
  MAGIC_BENTO_CARDS.map((card) => ({
    id: card.id,
    label: card.label,
    title: card.title,
    description: card.description,
    visual: card.visual,
    colSpan: card.colSpan,
    rowSpan: card.rowSpan,
    onClick: () => {
      void router.push(card.route)
    },
  })),
)
</script>

<template>
  <section :id="act.id" ref="sectionRef" class="apple-act act-intro">
    <!-- 第一幕专属本地 Antigravity 磁吸粒子场背景（在纯黑不透底色之上渲染，不透出首屏背景） -->
    <div class="section-ambient-bg" aria-hidden="true">
      <Antigravity
        v-if="mounted"
        :count="180"
        :magnet-radius="8.5"
        :ring-radius="11"
        :wave-speed="0.36"
        :wave-amplitude="0.75"
        :particle-size="1.2"
        particle-shape="box"
        color-mode="conic"
        :colors="palette.antigravity.colors"
        :light-mode="palette.antigravity.lightMode"
        :opacity="theme === 'dark' ? 0.34 : 0.26"
        :interactive="true"
        :click-burst="true"
        :auto-animate="true"
      />
    </div>

    <div class="act-foreground">
    <!-- Selection 2：章节头部采用文字特效组件（ShinyText 流光眉标/副标 + ParticleText 粒子聚拢互动主标题） -->
    <header class="apple-header">
      <p class="apple-eyebrow">
        <ShinyText
          :text="act.eyebrow"
          :color="shinySub.eyebrowColor"
          :shine-color="shinySub.eyebrowShine"
          :speed="2.8"
          :spread="110"
        />
      </p>

      <div class="header-particle-title" role="heading" aria-level="2" :aria-label="act.title">
        <ParticleText
          v-if="mounted"
          :text="act.title"
          :particle-size="1.75"
          :density="2"
          :color="palette.techText.color"
          :highlight-color="palette.techText.accentColor"
          highlight-mode="motion"
          shape="circle"
          intro="gather"
          :scatter="150"
          :gather-duration="1400"
          :stagger="340"
          :click-burst="true"
          :burst-strength="0.95"
          :pointer-repel="42"
          :repel-radius="115"
          :idle-drift="0.45"
          font-size="clamp(1.45rem, 3.2vw, 2.5rem)"
          :font-weight="800"
          :glow="true"
        />
      </div>

      <p class="apple-lead">
        <ShinyText
          :text="act.subtitle"
          :color="shinySub.color"
          :shine-color="shinySub.shineColor"
          :speed="4"
          :spread="115"
        />
      </p>
    </header>

    <!-- Selection 1：LEARN · SOLVE · EVOLVE 恢复原本的 TechText 标尺透视与拖拽弹跳特效 -->
    <div class="manifesto-stage">
      <div class="manifesto-canvas">
        <TechText
          v-if="mounted"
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
          :specks="14"
          :guides="true"
          :labels="true"
          :draggable="true"
          :click-kick="true"
          :sweep="true"
          intro="metrics"
          :intro-duration="1.6"
        />
      </div>
      <p class="stage-whisper">移动鼠标透视字形结构标尺 · 点击或拖拽任意字母体验弹性复原</p>
    </div>

    <!-- MagicBento 磁吸追光矩阵 -->
    <div class="bento-stage" :style="{ '--item-p': 'var(--sr-0, 1)' }">
      <MagicBento
        v-if="mounted"
        :items="bentoItems"
        :columns="4"
        :row-height="196"
        :gap="14"
        :radius="22"
        :theme="theme"
        :glow-color="theme === 'dark' ? '#c084fc' : '#7c3aed'"
        :text-auto-hide="false"
        :enable-border-glow="true"
        :enable-spotlight="true"
        :spotlight-radius="320"
        :enable-stars="true"
        :particle-count="22"
        :enable-tilt="true"
        :enable-magnetism="true"
        :click-effect="true"
        :intro="true"
      />
      <div v-else class="bento-placeholder" aria-hidden="true" />
    </div>

    <!-- FallingText 物理碰撞与自动归位胶囊带 -->
    <div class="falling-arena" :style="{ '--item-p': 'var(--sr-1, 1)' }">
      <div class="falling-arena__head">
        <span class="falling-kicker">INTERACTIVE TAGS · 鼠标滑入碰落标签（可拖拽抛掷），移开鼠标自动弹簧复原</span>
      </div>
      <div class="falling-box">
        <FallingText
          v-if="mounted"
          :text="FALLING_SCENARIO_PILLS.text"
          :highlight-words="FALLING_SCENARIO_PILLS.highlights"
          variant="tiles"
          split="words"
          trigger="hover"
          order="center"
          :gravity="0.95"
          :bounciness="0.38"
          :scatter="0.55"
          :cursor-push="0.7"
          :restore-delay="1.1"
          font-size="0.92rem"
          :accent-color="theme === 'dark' ? '#a855f7' : '#7c3aed'"
          :theme="theme"
        />
      </div>
    </div>
    </div>
  </section>
</template>

<style scoped>
.apple-act {
  width: 100%;
  padding: 112px 28px 148px;
  scroll-margin-top: 96px;
  box-sizing: border-box;
  position: relative;
  overflow: hidden;
}

.section-ambient-bg {
  position: absolute;
  inset: 0;
  z-index: 0;
}

.act-foreground {
  position: relative;
  z-index: 1;
  max-width: 1140px;
  margin: 0 auto;
  pointer-events: none;
}

.apple-header,
.manifesto-stage,
.bento-stage,
.falling-arena {
  pointer-events: auto;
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
  opacity: var(--sr-head, 1);
  transform: translate3d(0, calc((1 - var(--sr-head, 1)) * 26px), 0);
  will-change: transform, opacity;
}

.header-particle-title {
  width: 100%;
  height: 124px;
  opacity: var(--sr-head, 1);
  transform: translate3d(0, calc((1 - var(--sr-head, 1)) * 40px), 0)
    scale(calc(0.96 + 0.04 * var(--sr-head, 1)));
  will-change: transform, opacity;
}

.header-particle-title :deep(.particle-text) {
  min-height: 124px;
}

.apple-lead {
  margin: 0;
  max-width: 660px;
  font-size: clamp(15.5px, 1.9vw, 18.5px);
  line-height: 1.7;
  letter-spacing: -0.005em;
  opacity: var(--sr-sub, 1);
  transform: translate3d(0, calc((1 - var(--sr-sub, 1)) * 32px), 0);
  will-change: transform, opacity;
}

.manifesto-stage {
  position: relative;
  margin-bottom: 52px;
  opacity: var(--sr-stage, 1);
  transform: translate3d(0, calc((1 - var(--sr-stage, 1)) * 52px), 0)
    scale(calc(0.94 + 0.06 * var(--sr-stage, 1)));
  will-change: transform, opacity;
}

.manifesto-canvas {
  width: 100%;
  height: clamp(152px, 22vw, 228px);
}

.stage-whisper {
  margin: 8px 0 0;
  text-align: center;
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--apple-muted);
}

.bento-stage {
  width: 100%;
  opacity: var(--item-p, 1);
  transform: translate3d(0, calc((1 - var(--item-p, 1)) * 48px), 0)
    scale(calc(0.96 + 0.04 * var(--item-p, 1)));
  will-change: transform, opacity;
}

.bento-placeholder {
  width: 100%;
  min-height: 580px;
  border-radius: 22px;
  background: var(--apple-surface);
}

.falling-arena {
  margin-top: 36px;
  padding-top: 28px;
  border-top: 1px solid var(--apple-hairline);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  opacity: var(--item-p, 1);
  transform: translate3d(0, calc((1 - var(--item-p, 1)) * 38px), 0);
  will-change: transform, opacity;
}

.falling-arena__head {
  text-align: center;
}

.falling-kicker {
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.1em;
  color: var(--apple-muted);
}

.falling-box {
  width: 100%;
  max-width: 880px;
  height: 152px;
  border-radius: 20px;
  position: relative;
}

@media (max-width: 767px) {
  .apple-act {
    padding: 84px 18px 104px;
  }
  .falling-box {
    height: 184px;
  }
}
</style>
