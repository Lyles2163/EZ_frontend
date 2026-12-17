<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import ElectricLogo from '../vuebits/ElectricLogo.vue'
import { useHomeReadiness } from '../../composables/useHomeReadiness'
import type { Theme } from '../../composables/useTheme'
import {
  SHOWCASE_ACTS,
  WORKFLOW_STEPS,
  buildWorkflowStepSvg,
  getShowcaseThemePalette,
} from './homeShowcaseData'
import { useAppleScrollReveal } from './useAppleScrollReveal'
import { useSectionVisibility } from './useViewportActivation'

const props = defineProps<{
  theme: Theme
}>()

const router = useRouter()
const act = SHOWCASE_ACTS[3]!
const sectionRef = ref<HTMLElement | null>(null)
const revealed = useSectionVisibility(sectionRef)
const homeReadiness = useHomeReadiness()
homeReadiness?.register('act-workflow-electric-logo')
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
    <!-- 极简工作室主题光晕：随当前阶段自然流转色相 -->
    <div class="stage-ambient-layer" aria-hidden="true">
      <div class="stage-ambient-orb stage-ambient-orb--workflow" data-apple-motion="ambient" />
    </div>

    <div class="act-hairline" data-apple-motion="divider" aria-hidden="true" />

    <div class="act-foreground">
      <header class="apple-header">
        <p class="apple-eyebrow" data-apple-motion="eyebrow" data-apple-trigger="center">
          {{ act.eyebrow }}
        </p>
        <h2 class="apple-headline" data-apple-motion="headline" data-apple-trigger="center">
          {{ act.title }}
        </h2>
        <p class="apple-lead" data-apple-motion="lead" data-apple-trigger="center">
          {{ act.subtitle }}
        </p>
      </header>

      <div class="workflow-split">
        <!-- 左侧：苹果级无框极简纵轴导轨（移至视口中央时自左下方逐项大幅滑入） -->
        <div class="timeline-rail">
          <div
            v-for="(step, idx) in WORKFLOW_STEPS"
            :key="step.id"
            class="timeline-cell"
            data-apple-motion="step"
            data-apple-trigger="center"
            :data-apple-index="idx"
            :data-apple-total="WORKFLOW_STEPS.length"
            :style="{ '--cell-glow': theme === 'dark' ? step.glowDark : step.glowLight }"
          >
            <div
              role="button"
              tabindex="0"
              class="timeline-item"
              :class="{ 'is-active': idx === activeStepIndex }"
              @mouseenter="selectStep(idx)"
              @click="selectStep(idx)"
              @keydown.enter.prevent="selectStep(idx)"
              @keydown.space.prevent="selectStep(idx)"
            >
              <span class="timeline-spine-glow" aria-hidden="true" />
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
          </div>
        </div>

        <!-- 右侧：美术馆级开放电光形态舞台（移至视口中央时自右下方大幅汇聚） -->
        <div class="electric-theatre" data-apple-motion="split-right" data-apple-trigger="center">
          <div class="electric-canvas-wrap">
            <div class="electric-orbit" aria-hidden="true" />
            <div class="electric-aura" aria-hidden="true" />
            <ElectricLogo
              :src="activeLogoSrc"
              :color="electricColor"
              :glow-color="electricGlow"
              :theme="palette.electric.theme"
              :scale="0.64"
              :intensity="0.92"
              :glow="0.78"
              :thickness="1.35"
              :strands="3"
              :arcs="1"
              :speed="2.1"
              :interactive="true"
              :intro="false"
              @ready="homeReadiness?.markReady('act-workflow-electric-logo')"
            />
          </div>

          <div class="electric-meta">
            <div class="electric-progress" role="tablist" aria-label="切换学习阶段">
              <button
                v-for="(step, idx) in WORKFLOW_STEPS"
                :key="step.id"
                type="button"
                role="tab"
                :aria-selected="idx === activeStepIndex"
                :aria-label="`${step.stepNo} ${step.title}`"
                class="progress-bar"
                :class="{ 'is-on': idx === activeStepIndex }"
                @click="selectStep(idx)"
              />
            </div>
            <span class="electric-whisper">
              0{{ activeStepIndex + 1 }} / 0{{ WORKFLOW_STEPS.length }} · {{ activeStep.title }}（轻点画布激发电弧）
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
  padding: 148px 28px 168px;
  scroll-margin-top: 96px;
  box-sizing: border-box;
  overflow-x: clip;
  contain: layout style;
}

.apple-act[data-motion-active='true'] [data-apple-motion] {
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
  top: 16%;
  width: min(1120px, 126vw);
  height: 660px;
  margin-left: calc(min(1120px, 126vw) * -0.5);
  border-radius: 50%;
}

.stage-ambient-orb--workflow {
  background: radial-gradient(
    ellipse 46% 52% at 72% 54%,
    color-mix(in srgb, var(--step-glow) 16%, transparent) 0%,
    transparent 68%
  );
  transition: background 0.55s ease;
}

:global([data-showcase-theme='light']) .stage-ambient-orb--workflow {
  background: radial-gradient(
    ellipse 46% 52% at 72% 54%,
    color-mix(in srgb, var(--step-glow) 9.5%, transparent) 0%,
    transparent 68%
  );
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
    color-mix(in srgb, var(--step-glow) 52%, var(--apple-hairline-strong)) 50%,
    var(--apple-hairline-strong) 78%,
    transparent 100%
  );
}

.act-foreground {
  position: relative;
  z-index: 1;
  max-width: 1120px;
  margin: 0 auto;
}

.apple-header {
  max-width: 760px;
  margin: 0 auto 84px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.apple-eyebrow {
  margin: 0;
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--step-glow);
  transition: color 0.4s ease;
}

.apple-headline {
  margin: 0;
  font-size: clamp(32px, 4.6vw, 54px);
  font-weight: 700;
  line-height: 1.14;
  letter-spacing: -0.038em;
  background: var(--apple-headline-grad);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.apple-lead {
  margin: 0;
  max-width: 600px;
  font-size: clamp(15.5px, 1.8vw, 18.5px);
  line-height: 1.68;
  letter-spacing: -0.01em;
  color: var(--apple-sub);
}

.workflow-split {
  display: grid;
  grid-template-columns: minmax(0, 1.06fr) minmax(0, 0.94fr);
  gap: clamp(36px, 5.5vw, 84px);
  align-items: center;
}

/* ========== 左侧：极简纵轴导轨，零厚重卡片框 ========== */
.timeline-rail {
  position: relative;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--apple-hairline);
}

.timeline-cell {
  border-bottom: 1px solid var(--apple-hairline);
}

.timeline-cell:last-child {
  border-bottom: none;
}

.timeline-item {
  position: relative;
  padding: 24px 12px 24px 28px;
  cursor: pointer;
  outline: none;
  display: flex;
  flex-direction: column;
  gap: 7px;
  transition: background-color 0.28s ease;
}

.timeline-item:hover {
  background: color-mix(in srgb, var(--apple-ink) 2.2%, transparent);
}

.timeline-item.is-active {
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--cell-glow) 7.5%, transparent) 0%,
    transparent 74%
  );
}

.timeline-item:focus-visible {
  outline: 2px solid var(--cell-glow);
  outline-offset: -2px;
}

.timeline-spine-glow {
  position: absolute;
  left: -1.5px;
  top: 18px;
  bottom: 18px;
  width: 2.5px;
  border-radius: 2px;
  background: var(--cell-glow);
  box-shadow: 0 0 12px color-mix(in srgb, var(--cell-glow) 65%, transparent);
  opacity: 0;
  transform: scaleY(0.2);
  transition:
    opacity 0.28s ease,
    transform 0.34s cubic-bezier(0.22, 1, 0.36, 1);
}

.timeline-item.is-active .timeline-spine-glow {
  opacity: 1;
  transform: scaleY(1);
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
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.16em;
  color: var(--apple-muted);
  transition: color 0.28s ease;
}

.timeline-item.is-active .timeline-no {
  color: var(--cell-glow);
}

.timeline-title {
  margin: 0;
  font-size: 19px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.35;
  color: var(--apple-sub);
  transition: color 0.26s ease, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}

.timeline-item:hover .timeline-title,
.timeline-item.is-active .timeline-title {
  color: var(--apple-ink);
}

.timeline-item.is-active .timeline-title {
  transform: translateX(2px);
}

.timeline-desc {
  margin: 0;
  font-size: 13.8px;
  line-height: 1.68;
  color: var(--apple-muted);
  transition: color 0.26s ease;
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
  font-size: 13px;
  font-weight: 600;
  color: var(--cell-glow);
  cursor: pointer;
  opacity: 0.65;
  transition: opacity 0.22s ease, color 0.35s ease;
}

.timeline-item.is-active .apple-chevron-link,
.apple-chevron-link:hover {
  opacity: 1;
}

.apple-chevron-link:hover {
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

/* ========== 右侧：极简轨道电光舞台 ========== */
.electric-theatre {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
}

.electric-canvas-wrap {
  width: 100%;
  max-width: 420px;
  height: clamp(310px, 35vw, 410px);
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}

.electric-orbit {
  position: absolute;
  width: 82%;
  aspect-ratio: 1;
  border-radius: 50%;
  border: 1px solid color-mix(in srgb, var(--step-glow) 20%, var(--apple-hairline));
  pointer-events: none;
  transition: border-color 0.45s ease;
}

.electric-aura {
  position: absolute;
  inset: 14%;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--step-glow) 15%, transparent) 0%,
    transparent 68%
  );
  pointer-events: none;
  transition: background 0.45s ease;
}

.electric-meta {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.electric-progress {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.progress-bar {
  appearance: none;
  border: none;
  padding: 0;
  width: 22px;
  height: 2.5px;
  border-radius: 999px;
  background: var(--apple-hairline-strong);
  cursor: pointer;
  transition: width 0.32s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.3s ease;
}

.progress-bar:hover {
  background: var(--apple-sub);
}

.progress-bar.is-on {
  width: 44px;
  background: var(--step-glow);
}

.electric-whisper {
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.03em;
  color: var(--apple-muted);
  text-align: center;
}

@media (max-width: 959px) {
  .apple-act {
    padding: 96px 20px 112px;
  }
  .apple-header {
    margin-bottom: 48px;
  }
  .workflow-split {
    grid-template-columns: 1fr;
    gap: 36px;
  }
  .electric-theatre {
    order: -1;
  }
  .electric-canvas-wrap {
    max-width: min(360px, 88vw);
    height: clamp(220px, 56vw, 330px);
  }
}

@media (max-width: 639px) {
  .apple-act {
    padding: 64px 16px 76px;
  }
  .apple-header {
    margin-bottom: 32px;
  }
  .timeline-item {
    padding: 16px 8px 16px 18px;
  }
  .timeline-title {
    font-size: 17px;
  }
}
</style>
