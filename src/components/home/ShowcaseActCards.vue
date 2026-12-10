<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import ShinyText from '../text/ShinyText.vue'
import Antigravity from '../vuebits/Antigravity.vue'
import BorderGlow from '../vuebits/BorderGlow.vue'
import HoloCard from '../vuebits/HoloCard.vue'
import type { Theme } from '../../composables/useTheme'
import {
  HOLO_FEATURE_CARDS,
  SHOWCASE_ACTS,
  buildHoloCardSvg,
  getShowcaseThemePalette,
} from './homeShowcaseData'
import { useAppleScrollReveal } from './useAppleScrollReveal'
import { useLazyMount } from './useViewportActivation'

const props = defineProps<{
  theme: Theme
}>()

const router = useRouter()
const act = SHOWCASE_ACTS[1]!
const sectionRef = ref<HTMLElement | null>(null)
const { mounted } = useLazyMount(sectionRef, {
  preMountMargin: '420px 0px',
  resetMargin: '1100px 0px',
  resetOnExit: true,
})
useAppleScrollReveal(sectionRef, HOLO_FEATURE_CARDS.length)

const palette = computed(() => getShowcaseThemePalette(props.theme))
const shinyTitle = computed(() =>
  props.theme === 'dark'
    ? { color: '#d4d4d8', shineColor: '#ffffff', eyebrow: '#c084fc' }
    : { color: '#27272a', shineColor: '#7c3aed', eyebrow: '#6d28d9' },
)

const CARD_GLOW_HSL: Record<string, string> = {
  practice: '272 88 74',
  knowledge: '199 92 66',
  community: '234 86 74',
}

const renderedCards = computed(() =>
  HOLO_FEATURE_CARDS.map((card) => ({
    ...card,
    accent: props.theme === 'dark' ? card.accentDark : card.accentLight,
    foil: props.theme === 'dark' ? card.foilDark : card.foilLight,
    glowHsl: CARD_GLOW_HSL[card.id] ?? '265 85 72',
    glowColors: [card.accentDark, card.foilDark, '#38bdf8'],
    frontSvg: buildHoloCardSvg(card, 'front', props.theme),
    backSvg: buildHoloCardSvg(card, 'back', props.theme),
  })),
)
</script>

<template>
  <section :id="act.id" ref="sectionRef" class="apple-act act-cards">
    <!-- 章节专属 Antigravity 磁吸四面体粒子背景场：随鼠标移动产生环波并在移开后平滑复原 -->
    <div class="section-ambient-bg" aria-hidden="true">
      <Antigravity
        v-if="mounted"
        :count="105"
        :magnet-radius="9"
        :ring-radius="11.5"
        :wave-speed="0.4"
        :wave-amplitude="0.85"
        :particle-size="1.3"
        particle-shape="tetrahedron"
        color-mode="conic"
        :colors="palette.antigravity.colors"
        :light-mode="palette.antigravity.lightMode"
        :opacity="theme === 'dark' ? 0.42 : 0.34"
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
            :color="shinyTitle.eyebrow"
            shine-color="#ffffff"
            :speed="2.8"
            :spread="110"
          />
        </p>
        <h2 class="apple-headline">
          <ShinyText
            :text="act.title"
            :color="shinyTitle.color"
            :shine-color="shinyTitle.shineColor"
            :speed="3.4"
            :spread="108"
          />
        </h2>
        <p class="apple-lead">{{ act.subtitle }}</p>
      </header>

      <div class="holo-gallery">
        <article
          v-for="(card, idx) in renderedCards"
          :key="card.id"
          class="holo-unit"
          :style="{
            '--card-accent': card.accent,
            '--item-p': `var(--sr-${idx}, 1)`,
          }"
        >
          <div class="holo-pedestal">
            <HoloCard
              v-if="mounted"
              :image="card.frontSvg"
              :back-image="card.backSvg"
              :alt="`${card.title}（点击翻面查看功能细节）`"
              :preset="card.preset"
              :foil-color="card.foil"
              :intensity="theme === 'dark' ? 0.85 : 0.6"
              :glare="theme === 'dark' ? 0.5 : 0.34"
              :edge-sparkle="0.82"
              :width="322"
              :radius="20"
              :tilt-max="13"
              :hover-scale="1.03"
            />
            <div v-else class="holo-placeholder" aria-hidden="true" />
          </div>

          <BorderGlow
            class-name="holo-dock"
            :background-color="theme === 'dark' ? '#0c0c12' : '#f5f5f7'"
            :border-radius="18"
            :glow-radius="28"
            :glow-color="card.glowHsl"
            :colors="card.glowColors"
            :glow-intensity="0.9"
            :fill-opacity="0.28"
            :animated="mounted"
          >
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
          </BorderGlow>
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
  max-width: 1140px;
  margin: 0 auto;
  pointer-events: none;
}

.holo-unit,
.apple-header {
  pointer-events: auto;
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
  font-size: clamp(16px, 2vw, 19px);
  line-height: 1.65;
  letter-spacing: -0.01em;
  color: var(--apple-sub);
  opacity: var(--sr-sub, 1);
  transform: translate3d(0, calc((1 - var(--sr-sub, 1)) * 34px), 0);
  will-change: transform, opacity;
}

.holo-gallery {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 36px;
  align-items: start;
}

.holo-unit {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
  opacity: var(--item-p, 1);
  transform: translate3d(0, calc((1 - var(--item-p, 1)) * 58px), 0)
    scale(calc(0.93 + 0.07 * var(--item-p, 1)));
  will-change: transform, opacity;
}

.holo-pedestal {
  width: 100%;
  display: flex;
  justify-content: center;
  position: relative;
}

.holo-placeholder {
  width: 322px;
  max-width: 100%;
  aspect-ratio: 0.716;
  border-radius: 20px;
  background: var(--apple-surface);
}

:deep(.holo-dock) {
  width: 100%;
  max-width: 322px;
}

.holo-caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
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

@media (max-width: 1080px) {
  .holo-gallery {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .apple-act {
    padding: 88px 20px 108px;
  }
  .apple-header {
    margin-bottom: 44px;
  }
  .holo-gallery {
    grid-template-columns: 1fr;
    gap: 44px;
  }
}
</style>
