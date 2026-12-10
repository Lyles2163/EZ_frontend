<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AeroShards from '../background/AeroShards.vue'
import SpecularButton from '../button/SpecularButton.vue'
import ShinyText from '../text/ShinyText.vue'
import ChromaGrid, { type ChromaItem } from '../vuebits/ChromaGrid.vue'
import CrystalizedBall from '../vuebits/CrystalizedBall.vue'
import ElectricBorder from '../vuebits/ElectricBorder.vue'
import type { Theme } from '../../composables/useTheme'
import {
  AI_COACH_FEATURES,
  SHOWCASE_ACTS,
  buildAiChromaCardSvg,
} from './homeShowcaseData'
import { useAppleScrollReveal } from './useAppleScrollReveal'
import { useLazyMount } from './useViewportActivation'

const props = defineProps<{
  theme: Theme
}>()

const router = useRouter()
const act = SHOWCASE_ACTS[2]!
const sectionRef = ref<HTMLElement | null>(null)
const chromaWrapRef = ref<HTMLDivElement | null>(null)
const { mounted } = useLazyMount(sectionRef, {
  preMountMargin: '420px 0px',
  resetMargin: '1100px 0px',
  resetOnExit: true,
})
useAppleScrollReveal(sectionRef, 2)

const activeIndex = ref(0)
const activeFeature = computed(() => AI_COACH_FEATURES[activeIndex.value] ?? AI_COACH_FEATURES[0]!)
const activeColor = computed(() =>
  props.theme === 'dark' ? activeFeature.value.colorDark : activeFeature.value.colorLight,
)

const shinyHead = computed(() =>
  props.theme === 'dark'
    ? { color: '#d4d4d8', shineColor: '#ffffff' }
    : { color: '#27272a', shineColor: activeColor.value },
)

const ribbonBg = computed(() =>
  props.theme === 'dark'
    ? { background: '#07060c', shard: '#4c3b78', accent: activeColor.value }
    : { background: '#f5f5f8', shard: '#a1a1aa', accent: activeColor.value },
)

const chromaItems = computed<ChromaItem[]>(() =>
  AI_COACH_FEATURES.map((feat, idx) => ({
    image: buildAiChromaCardSvg(feat, idx, props.theme),
    title: feat.title,
    subtitle: feat.badge,
    accent: props.theme === 'dark' ? feat.colorDark : feat.colorLight,
    alt: feat.title,
  })),
)

const syncActiveFromChromaEvent = (event: Event) => {
  const wrap = chromaWrapRef.value
  const target = event.target as HTMLElement | null
  if (!wrap || !target) return
  const card = target.closest('.chroma-card') as HTMLElement | null
  if (!card) return
  const cards = Array.from(wrap.querySelectorAll('.chroma-card'))
  const idx = cards.indexOf(card)
  if (idx >= 0 && idx < AI_COACH_FEATURES.length) {
    activeIndex.value = idx
  }
}

const primaryBtnSpec = computed(() =>
  props.theme === 'dark'
    ? {
        tint: activeColor.value,
        tintOpacity: 0.34,
        blur: 10,
        textColor: '#ffffff',
        lineColor: '#ffffff',
        baseColor: activeColor.value,
      }
    : {
        tint: '#18181b',
        tintOpacity: 0.9,
        blur: 10,
        textColor: '#ffffff',
        lineColor: activeColor.value,
        baseColor: '#52525b',
      },
)

const ghostBtnSpec = computed(() =>
  props.theme === 'dark'
    ? {
        tint: '#ffffff',
        tintOpacity: 0.08,
        blur: 10,
        textColor: '#f4f4f5',
        lineColor: activeColor.value,
        baseColor: '#52525b',
      }
    : {
        tint: '#ffffff',
        tintOpacity: 0.76,
        blur: 10,
        textColor: '#18181b',
        lineColor: activeColor.value,
        baseColor: '#a1a1aa',
      },
)
</script>

<template>
  <section
    :id="act.id"
    ref="sectionRef"
    class="apple-act act-coach"
    :style="{ '--coach-accent': activeColor }"
  >
    <!-- 章节专属 AeroShards 丝带流背景：随当前激活 AI 能力联动强调色 -->
    <div class="section-ambient-bg" aria-hidden="true">
      <AeroShards
        v-if="mounted"
        :background-color="ribbonBg.background"
        :shard-color="ribbonBg.shard"
        :accent-color="ribbonBg.accent"
        placement="right"
        flow="ribbon"
        material="satin"
        detail="bold"
        :density="0.65"
      />
    </div>

    <div class="act-foreground">
      <header class="apple-header">
        <p class="apple-eyebrow">
          <ShinyText
            :text="act.eyebrow"
            :color="activeColor"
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
        <p class="apple-lead">{{ act.subtitle }}</p>
      </header>

      <div class="coach-split">
        <!-- 左侧：悬浮晶球 + ElectricBorder 电弧脉冲提示框 -->
        <div class="orb-theatre">
          <div class="orb-canvas-wrap">
            <CrystalizedBall
              v-if="mounted"
              :preset="activeFeature.preset"
              :color="activeColor"
              :theme="theme"
              :size="0.78"
              :particle-count="1400"
              :hover-strength="0.82"
              :interactive="true"
            />
          </div>

          <ElectricBorder
            v-if="mounted"
            :color="activeColor"
            :speed="0.85"
            :chaos="0.08"
            :border-radius="20"
            class-name="orb-electric-box"
          >
            <div class="orb-caption">
              <span class="orb-caption__kicker">
                <span class="orb-live-dot" aria-hidden="true" />
                {{ activeFeature.badge }} · 滑入扰动星尘，移开自动归位
              </span>
              <p class="orb-caption__quote">{{ activeFeature.promptExample }}</p>
            </div>
          </ElectricBorder>
        </div>

        <!-- 右侧：ChromaGrid 聚光灯色彩显影网格（鼠标扫过显影炫彩、移开复原单色）+ 双 SpecularButton -->
        <div class="chroma-column" :style="{ '--item-p': 'var(--sr-0, 1)' }">
          <div
            ref="chromaWrapRef"
            class="chroma-host"
            @pointerover="syncActiveFromChromaEvent"
            @click="syncActiveFromChromaEvent"
          >
            <ChromaGrid
              v-if="mounted"
              :items="chromaItems"
              :columns="2"
              :min-card-width="210"
              :gap="14"
              :radius="250"
              :softness="0.62"
              :damping="0.42"
              :fade-out="0.6"
              :grayscale="0.92"
              :dim="0.1"
              :glow="0.6"
              :border-glow="1"
              reveal="spotlight"
              aspect-ratio="16 / 10"
              :card-radius="20"
              :show-info="true"
              :frame="true"
              :theme="theme"
            />
          </div>

          <div class="coach-actions" :style="{ '--item-p': 'var(--sr-1, 1)' }">
            <template v-if="mounted">
              <SpecularButton
                size="md"
                :radius="999"
                :tint="primaryBtnSpec.tint"
                :tint-opacity="primaryBtnSpec.tintOpacity"
                :blur="primaryBtnSpec.blur"
                :text-color="primaryBtnSpec.textColor"
                :line-color="primaryBtnSpec.lineColor"
                :base-color="primaryBtnSpec.baseColor"
                :intensity="1.2"
                :shine-size="16"
                :shine-fade="44"
                :thickness="1.25"
                :speed="0.45"
                follow-mouse
                :proximity="280"
                :auto-animate="true"
                @click="router.push('/ai')"
              >
                开启 AI 学习教练
              </SpecularButton>

              <SpecularButton
                size="md"
                :radius="999"
                :tint="ghostBtnSpec.tint"
                :tint-opacity="ghostBtnSpec.tintOpacity"
                :blur="ghostBtnSpec.blur"
                :text-color="ghostBtnSpec.textColor"
                :line-color="ghostBtnSpec.lineColor"
                :base-color="ghostBtnSpec.baseColor"
                :intensity="1.05"
                :shine-size="14"
                :shine-fade="42"
                :thickness="1.15"
                :speed="0.34"
                follow-mouse
                :proximity="260"
                :auto-animate="true"
                @click="router.push('/ai/images')"
              >
                进入 AI 灵感画室
              </SpecularButton>
            </template>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.apple-act {
  width: 100%;
  position: relative;
  padding: 136px 28px 160px;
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
  opacity: 0.42;
  pointer-events: none;
}

.act-foreground {
  position: relative;
  z-index: 1;
  max-width: 1160px;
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

.coach-split {
  display: grid;
  grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.18fr);
  gap: 44px;
  align-items: center;
}

.orb-theatre {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  opacity: var(--sr-stage, 1);
  transform: translate3d(0, calc((1 - var(--sr-stage, 1)) * 56px), 0)
    scale(calc(0.92 + 0.08 * var(--sr-stage, 1)));
  will-change: transform, opacity;
}

.orb-canvas-wrap {
  width: 100%;
  height: clamp(320px, 35vw, 410px);
  position: relative;
}

:deep(.orb-electric-box) {
  width: 100%;
  max-width: 440px;
}

.orb-caption {
  padding: 16px 20px;
  border-radius: 20px;
  background: var(--apple-surface);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.orb-caption__kicker {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--apple-muted);
}

.orb-live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--coach-accent);
  box-shadow: 0 0 10px var(--coach-accent);
  transition: background 0.35s ease, box-shadow 0.35s ease;
}

.orb-caption__quote {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--apple-ink);
}

.chroma-column {
  display: flex;
  flex-direction: column;
  gap: 28px;
  opacity: var(--item-p, 1);
  transform: translate3d(0, calc((1 - var(--item-p, 1)) * 46px), 0)
    scale(calc(0.95 + 0.05 * var(--item-p, 1)));
  will-change: transform, opacity;
}

.chroma-host {
  width: 100%;
  cursor: pointer;
}

.coach-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 18px;
  min-height: 50px;
  opacity: var(--item-p, 1);
}

@media (max-width: 980px) {
  .coach-split {
    grid-template-columns: 1fr;
    gap: 40px;
  }
}

@media (max-width: 767px) {
  .apple-act {
    padding: 88px 20px 108px;
  }
  .apple-header {
    margin-bottom: 40px;
  }
}
</style>
