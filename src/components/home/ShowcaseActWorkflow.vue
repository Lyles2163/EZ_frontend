<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import ShinyText from '../text/ShinyText.vue'
import Antigravity from '../vuebits/Antigravity.vue'
import BorderGlow from '../vuebits/BorderGlow.vue'
import ElasticMesh from '../vuebits/ElasticMesh.vue'
import ElectricLogo from '../vuebits/ElectricLogo.vue'
import type { Theme } from '../../composables/useTheme'
import {
  SHOWCASE_ACTS,
  WORKFLOW_STEPS,
  buildWorkflowStepSvg,
  getShowcaseThemePalette,
} from './homeShowcaseData'
import { useAppleScrollReveal } from './useAppleScrollReveal'
import { useLazyMount } from './useViewportActivation'

const props = defineProps<{
  theme: Theme
}>()

const router = useRouter()
const act = SHOWCASE_ACTS[3]!
const sectionRef = ref<HTMLElement | null>(null)
const { mounted, revealed } = useLazyMount(sectionRef, {
  preMountMargin: '420px 0px',
  resetMargin: '1100px 0px',
  resetOnExit: true,
})
useAppleScrollReveal(sectionRef, WORKFLOW_STEPS.length)

const activeStepIndex = ref(0)
const isPaused = ref(false)
let timer: ReturnType<typeof setInterval> | null = null

const activeStep = computed(() => WORKFLOW_STEPS[activeStepIndex.value] ?? WORKFLOW_STEPS[0]!)
const activeLogoSrc = computed(() => buildWorkflowStepSvg(activeStep.value.iconKey))
const palette = computed(() => getShowcaseThemePalette(props.theme))

const electricColor = computed(() =>
  props.theme === 'dark' ? activeStep.value.accentDark : activeStep.value.accentLight,
)
const electricGlow = computed(() =>
  props.theme === 'dark' ? activeStep.value.glowDark : activeStep.value.glowLight,
)

const shinyHead = computed(() =>
  props.theme === 'dark'
    ? { color: '#d4d4d8', shineColor: '#ffffff' }
    : { color: '#27272a', shineColor: electricGlow.value },
)

const STEP_HSL = ['272 88 74', '188 86 62', '172 78 60', '234 86 74']

const selectStep = (idx: number) => {
  activeStepIndex.value = idx
}

onMounted(() => {
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (reducedMotion) return

  timer = setInterval(() => {
    if (!isPaused.value && revealed.value) {
      activeStepIndex.value = (activeStepIndex.value + 1) % WORKFLOW_STEPS.length
    }
  }, 4600)
})

onBeforeUnmount(() => {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
})
</script>

<template>
  <section
    :id="act.id"
    ref="sectionRef"
    class="apple-act act-workflow"
    :style="{ '--step-glow': electricGlow }"
    @mouseenter="isPaused = true"
    @mouseleave="isPaused = false"
  >
    <!-- 章节专属 Antigravity 球形磁吸粒子场背景 -->
    <div class="section-ambient-bg" aria-hidden="true">
      <Antigravity
        v-if="mounted"
        :count="100"
        :magnet-radius="8.5"
        :ring-radius="10.8"
        :wave-speed="0.38"
        :wave-amplitude="0.8"
        :particle-size="1.25"
        particle-shape="sphere"
        color-mode="radial"
        :colors="[electricGlow, '#c084fc', '#38bdf8']"
        :light-mode="palette.antigravity.lightMode"
        :opacity="theme === 'dark' ? 0.36 : 0.28"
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
            :color="electricGlow"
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

      <!-- ElasticMesh 3D 液态金属弹性铭牌：按住拖拽拉伸或戳击凹陷，松手即刻阻尼回弹复原 -->
      <div class="elastic-banner">
        <div class="elastic-canvas-box">
          <ElasticMesh
            v-if="mounted"
            text="EZ · LOOP"
            material="chrome"
            :color="electricGlow"
            :theme="theme"
            :inflate="0.72"
            :stiffness="0.52"
            :wobble="0.58"
            :grab-radius="0.16"
            :stretch="1"
            :press="0.85"
            :shadow="0.36"
            :intro="true"
          />
        </div>
        <p class="elastic-whisper">按住拖拽或轻戳上方液态金属字形，松开鼠标体验弹性回弹复原</p>
      </div>

      <div class="workflow-split">
        <!-- 左侧 BorderGlow 锥形边缘追光步骤卡 -->
        <div class="timeline-stack">
          <div
            v-for="(step, idx) in WORKFLOW_STEPS"
            :key="step.id"
            class="timeline-cell"
            :style="{ '--item-p': `var(--sr-${idx}, 1)` }"
          >
            <BorderGlow
              class-name="timeline-glow-card"
              :background-color="
                idx === activeStepIndex
                  ? theme === 'dark'
                    ? '#14131d'
                    : '#ffffff'
                  : theme === 'dark'
                    ? '#0c0c12'
                    : '#f5f5f7'
              "
              :border-radius="20"
              :glow-radius="32"
              :glow-color="STEP_HSL[idx] ?? '272 88 74'"
              :colors="[step.glowDark, '#c084fc', '#38bdf8']"
              :glow-intensity="idx === activeStepIndex ? 1.0 : 0.78"
              :fill-opacity="0.3"
              :animated="mounted && idx === activeStepIndex"
            >
              <div
                role="button"
                tabindex="0"
                class="timeline-item"
                :class="{ 'is-active': idx === activeStepIndex }"
                @click="selectStep(idx)"
                @keydown.enter.prevent="selectStep(idx)"
                @keydown.space.prevent="selectStep(idx)"
              >
                <div class="timeline-item__top">
                  <span class="timeline-no">{{ step.stepNo }}</span>
                  <button
                    type="button"
                    class="apple-chevron-link"
                    @click.stop="router.push(step.route)"
                  >
                    <span>{{ step.ctaLabel }}</span>
                    <span class="chevron" aria-hidden="true">›</span>
                  </button>
                </div>
                <h3 class="timeline-title">{{ step.title }}</h3>
                <p class="timeline-desc">{{ step.description }}</p>
              </div>
            </BorderGlow>
          </div>
        </div>

        <!-- 右侧开放式电光形态舞台 -->
        <div class="electric-theatre">
          <div class="electric-aura" aria-hidden="true" />

          <div class="electric-canvas-wrap">
            <ElectricLogo
              v-if="mounted"
              :src="activeLogoSrc"
              :color="electricColor"
              :glow-color="electricGlow"
              :theme="palette.electric.theme"
              :scale="0.66"
              :intensity="1.06"
              :glow="0.96"
              :thickness="1.55"
              :strands="4"
              :arcs="1"
              :speed="2.3"
              :interactive="true"
            />
          </div>

          <div class="electric-meta">
            <div class="electric-progress" aria-hidden="true">
              <span
                v-for="(step, idx) in WORKFLOW_STEPS"
                :key="step.id"
                class="progress-bar"
                :class="{ 'is-on': idx === activeStepIndex }"
              />
            </div>
            <span class="electric-whisper">
              {{ activeStep.stepNo }} · {{ activeStep.title }}（轻点画布可激发电弧）
            </span>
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
}

.act-foreground {
  position: relative;
  z-index: 1;
  max-width: 1140px;
  margin: 0 auto;
  pointer-events: none;
}

.apple-header,
.elastic-banner,
.workflow-split {
  pointer-events: auto;
}

.apple-header {
  max-width: 780px;
  margin: 0 auto 36px;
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

.elastic-banner {
  margin: 0 auto 52px;
  max-width: 760px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  opacity: var(--sr-stage, 1);
  transform: translate3d(0, calc((1 - var(--sr-stage, 1)) * 44px), 0)
    scale(calc(0.94 + 0.06 * var(--sr-stage, 1)));
  will-change: transform, opacity;
}

.elastic-canvas-box {
  width: 100%;
  height: clamp(128px, 17vw, 176px);
  cursor: grab;
}

.elastic-canvas-box:active {
  cursor: grabbing;
}

.elastic-whisper {
  margin: 0;
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--apple-muted);
  text-align: center;
}

.workflow-split {
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.96fr);
  gap: 56px;
  align-items: center;
}

.timeline-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.timeline-cell {
  opacity: var(--item-p, 1);
  transform: translate3d(0, calc((1 - var(--item-p, 1)) * 38px), 0);
  will-change: transform, opacity;
}

:deep(.timeline-glow-card) {
  width: 100%;
}

.timeline-item {
  padding: 20px 22px;
  cursor: pointer;
  outline: none;
  display: flex;
  flex-direction: column;
  gap: 7px;
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.timeline-item:hover {
  transform: translateX(4px);
}

.timeline-item__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.timeline-no {
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.16em;
  color: var(--apple-muted);
  transition: color 0.28s ease;
}

.timeline-item.is-active .timeline-no {
  color: var(--step-glow);
}

.timeline-title {
  margin: 0;
  font-size: 18.5px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--apple-sub);
  transition: color 0.25s ease;
}

.timeline-item:hover .timeline-title,
.timeline-item.is-active .timeline-title {
  color: var(--apple-ink);
}

.timeline-desc {
  margin: 0;
  font-size: 14px;
  line-height: 1.68;
  color: var(--apple-muted);
  transition: color 0.25s ease;
}

.timeline-item.is-active .timeline-desc {
  color: var(--apple-sub);
}

.apple-chevron-link {
  appearance: none;
  border: none;
  background: transparent;
  padding: 2px 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font: inherit;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--step-glow);
  cursor: pointer;
  opacity: 0.85;
  transition: opacity 0.2s ease, color 0.35s ease;
}

.apple-chevron-link:hover {
  opacity: 1;
  text-decoration: underline;
  text-underline-offset: 4px;
}

.chevron {
  font-size: 16px;
  line-height: 1;
  transition: transform 0.2s ease;
}

.apple-chevron-link:hover .chevron {
  transform: translateX(3px);
}

.electric-theatre {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  opacity: var(--sr-stage, 1);
  transform: translate3d(0, calc((1 - var(--sr-stage, 1)) * 56px), 0)
    scale(calc(0.92 + 0.08 * var(--sr-stage, 1)));
  will-change: transform, opacity;
}

.electric-aura {
  position: absolute;
  inset: 12%;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--step-glow) 18%, transparent) 0%,
    transparent 70%
  );
  pointer-events: none;
  transition: background 0.4s ease;
}

.electric-canvas-wrap {
  width: 100%;
  height: clamp(320px, 36vw, 420px);
  position: relative;
}

.electric-meta {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.electric-progress {
  display: inline-flex;
  gap: 8px;
}

.progress-bar {
  width: 22px;
  height: 2px;
  border-radius: 999px;
  background: var(--apple-hairline-strong);
  transition: width 0.3s cubic-bezier(0.22, 1, 0.36, 1), background 0.3s ease;
}

.progress-bar.is-on {
  width: 40px;
  background: var(--step-glow);
}

.electric-whisper {
  font-size: 12.5px;
  color: var(--apple-muted);
  text-align: center;
}

@media (max-width: 960px) {
  .workflow-split {
    grid-template-columns: 1fr;
    gap: 32px;
  }
  .electric-theatre {
    order: -1;
  }
}

@media (max-width: 767px) {
  .apple-act {
    padding: 88px 20px 108px;
  }
  .apple-header {
    margin-bottom: 28px;
  }
  .timeline-item {
    padding: 18px;
  }
}
</style>
