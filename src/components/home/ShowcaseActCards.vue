<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import ShinyText from '../text/ShinyText.vue'
import HoloCard from '../vuebits/HoloCard.vue'
import type { Theme } from '../../composables/useTheme'
import {
  HOLO_FEATURE_CARDS,
  SHOWCASE_ACTS,
  buildHoloCardSvg,
} from './homeShowcaseData'
import { useAppleScrollReveal } from './useAppleScrollReveal'
import { useLazyMount } from './useViewportActivation'

const props = defineProps<{
  theme: Theme
}>()

const router = useRouter()
const act = SHOWCASE_ACTS[1]!
const sectionRef = ref<HTMLElement | null>(null)
// 滚动空闲时分三拍逐张预热三枚全息卡 WebGL 上下文，永不边滚边编着色器
const { mountStage } = useLazyMount(sectionRef, {
  preMountMargin: '420px 0px',
  resetOnExit: false,
  staggerCount: HOLO_FEATURE_CARDS.length,
})
useAppleScrollReveal(sectionRef, HOLO_FEATURE_CARDS.length)

const shinyTitle = computed(() =>
  props.theme === 'dark'
    ? { color: '#d4d4d8', shineColor: '#ffffff', eyebrow: '#c084fc' }
    : { color: '#1d1d1f', shineColor: '#7c3aed', eyebrow: '#6d28d9' },
)

const viewportWidth = ref(typeof window === 'undefined' ? 1440 : window.innerWidth)
const cardWidth = computed(() => {
  if (viewportWidth.value >= 1180) return 322
  if (viewportWidth.value >= 1040) return 286
  return Math.min(336, Math.max(248, viewportWidth.value - 44))
})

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

const renderedCards = computed(() =>
  HOLO_FEATURE_CARDS.map((card) => ({
    ...card,
    accent: props.theme === 'dark' ? card.accentDark : card.accentLight,
    foil: props.theme === 'dark' ? card.foilDark : card.foilLight,
    frontSvg: buildHoloCardSvg(card, 'front', props.theme),
    backSvg: buildHoloCardSvg(card, 'back', props.theme),
  })),
)
</script>

<template>
  <section :id="act.id" ref="sectionRef" class="apple-act act-cards">
    <!-- 零 WebGL 苹果级双色工作室环境光场：随上下滑动平滑视差扫过 -->
    <div class="stage-ambient-layer" aria-hidden="true">
      <div class="stage-ambient-orb stage-ambient-orb--cards" data-apple-motion="ambient" />
    </div>

    <div class="act-hairline" data-apple-motion="divider" aria-hidden="true" />

    <div class="act-foreground">
      <header class="apple-header">
        <p class="apple-eyebrow" data-apple-motion="eyebrow">
          <ShinyText
            :text="act.eyebrow"
            :color="shinyTitle.eyebrow"
            shine-color="#ffffff"
            :speed="3.2"
            :spread="110"
          />
        </p>
        <h2 class="apple-headline" data-apple-motion="headline">
          <ShinyText
            :text="act.title"
            :color="shinyTitle.color"
            :shine-color="shinyTitle.shineColor"
            :speed="3.8"
            :spread="108"
          />
        </h2>
        <p class="apple-lead" data-apple-motion="lead">{{ act.subtitle }}</p>
      </header>

      <div class="holo-gallery">
        <article
          v-for="(card, idx) in renderedCards"
          :key="card.id"
          class="holo-unit"
          :class="{
            'is-deck-top': idx === 1,
            'is-deck-mid': idx === 0,
            'is-deck-back': idx === 2,
          }"
          data-apple-motion="card"
          data-apple-trigger="center"
          :data-apple-index="idx"
          :data-apple-total="renderedCards.length"
          :style="{ '--card-accent': card.accent }"
        >
          <div class="holo-pedestal">
            <HoloCard
              v-if="mountStage >= idx + 1"
              :image="card.frontSvg"
              :back-image="card.backSvg"
              :alt="`${card.title}（点击翻面查看功能细节）`"
              :preset="card.preset"
              :foil-color="card.foil"
              :intensity="theme === 'dark' ? 0.85 : 0.6"
              :glare="theme === 'dark' ? 0.5 : 0.34"
              :edge-sparkle="0.82"
              :width="cardWidth"
              :radius="20"
              :tilt-max="13"
              :hover-scale="1.03"
              :idle="false"
            />
            <div v-else class="holo-placeholder" aria-hidden="true" />
          </div>

          <div class="holo-dock" data-apple-dock>
            <div class="holo-caption">
              <span class="holo-flip-note">点击卡面 180° 翻转</span>
              <button
                type="button"
                class="apple-chevron-link"
                @click="router.push(card.route)"
              >
                <span>{{ card.ctaLabel }}</span>
                <span class="chevron" aria-hidden="true">›</span>
              </button>
            </div>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped>
.apple-act {
  width: 100%;
  position: relative;
  padding: 132px 28px 156px;
  scroll-margin-top: 96px;
  box-sizing: border-box;
  overflow-x: clip;
  contain: layout style;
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
  top: 14%;
  width: min(820px, 104vw);
  height: 480px;
  margin-left: calc(min(820px, 104vw) * -0.5);
  border-radius: 50%;
}

.stage-ambient-orb--cards {
  background:
    radial-gradient(ellipse 42% 46% at 24% 48%, rgba(168, 85, 247, 0.13) 0%, transparent 70%),
    radial-gradient(ellipse 42% 46% at 50% 42%, rgba(56, 189, 248, 0.11) 0%, transparent 70%),
    radial-gradient(ellipse 42% 46% at 76% 52%, rgba(129, 140, 248, 0.13) 0%, transparent 70%);
}

:global([data-showcase-theme='light']) .stage-ambient-orb--cards {
  background:
    radial-gradient(ellipse 42% 46% at 24% 48%, rgba(124, 58, 237, 0.075) 0%, transparent 70%),
    radial-gradient(ellipse 42% 46% at 50% 42%, rgba(2, 132, 199, 0.065) 0%, transparent 70%),
    radial-gradient(ellipse 42% 46% at 76% 52%, rgba(79, 70, 229, 0.075) 0%, transparent 70%);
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
    rgba(56, 189, 248, 0.42) 50%,
    var(--apple-hairline-strong) 78%,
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
  max-width: 780px;
  margin: 0 auto 72px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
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
  font-size: clamp(16px, 2vw, 19px);
  line-height: 1.65;
  letter-spacing: -0.01em;
  color: var(--apple-sub);
}

.holo-gallery {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: clamp(18px, 2.6vw, 36px);
  align-items: start;
  position: relative;
}

.holo-unit {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
  transform-origin: 50% 62%;
}

/* 卡堆前后物理层序：中卡居卡堆最上方，左卡居中层，右卡居底层；悬停时自动置顶 */
.holo-unit.is-deck-top {
  z-index: 3;
}

.holo-unit.is-deck-mid {
  z-index: 2;
}

.holo-unit.is-deck-back {
  z-index: 1;
}

.holo-unit:hover {
  z-index: 6;
}

.holo-pedestal {
  width: 100%;
  display: flex;
  justify-content: center;
  position: relative;
}

.holo-pedestal :deep(.holo-card) {
  max-width: 100%;
}

.holo-placeholder {
  width: 322px;
  max-width: 100%;
  aspect-ratio: 0.716;
  border-radius: 20px;
  background: var(--apple-surface);
  border: 1px solid var(--apple-hairline);
}

/* 精密金属高光底座：替代重型 13 层阴影 + mask-composite 的 BorderGlow，保持极简高级感与零掉帧 */
.holo-dock {
  width: 100%;
  max-width: min(336px, 100%);
  border-radius: 18px;
  background: var(--apple-surface);
  border: 1px solid var(--apple-hairline-strong);
  box-shadow:
    inset 0 1px 0 var(--apple-specular),
    var(--apple-card-shadow);
  transition:
    border-color 0.28s ease,
    transform 0.28s cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 0.28s ease;
}

.holo-unit:hover .holo-dock {
  border-color: color-mix(in srgb, var(--card-accent) 48%, var(--apple-hairline-strong));
  transform: translateY(-2px);
  box-shadow:
    inset 0 1px 0 var(--apple-specular),
    0 18px 36px -22px color-mix(in srgb, var(--card-accent) 50%, rgba(0, 0, 0, 0.6));
}

.holo-caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 18px;
}

.holo-flip-note {
  font-size: 12.5px;
  color: var(--apple-muted);
}

.apple-chevron-link {
  appearance: none;
  border: none;
  background: transparent;
  padding: 2px 0;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  color: var(--card-accent);
  cursor: pointer;
  white-space: nowrap;
}

.apple-chevron-link:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}

.chevron {
  font-size: 18px;
  line-height: 1;
  transition: transform 0.2s ease;
}

.apple-chevron-link:hover .chevron {
  transform: translateX(3px);
}

@media (max-width: 1039px) {
  .apple-act {
    padding: 92px 20px 108px;
  }
  .apple-header {
    margin-bottom: 48px;
  }
  .holo-gallery {
    grid-template-columns: 1fr;
    gap: 40px;
  }
}

@media (max-width: 639px) {
  .apple-act {
    padding: 64px 16px 76px;
  }
  .apple-header {
    margin-bottom: 34px;
  }
  .holo-gallery {
    gap: 32px;
  }
  .holo-caption {
    padding: 12px 14px;
  }
}
</style>
