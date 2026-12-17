<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import CrystalizedBall from '../vuebits/CrystalizedBall.vue'
import { useHomeReadiness } from '../../composables/useHomeReadiness'
import type { Theme } from '../../composables/useTheme'
import ApplePillButton from './ApplePillButton.vue'
import { AI_COACH_FEATURES, SHOWCASE_ACTS } from './homeShowcaseData'
import { useAppleScrollReveal } from './useAppleScrollReveal'

const props = defineProps<{
  theme: Theme
}>()

const router = useRouter()
const act = SHOWCASE_ACTS[2]!
const sectionRef = ref<HTMLElement | null>(null)
const homeReadiness = useHomeReadiness()
homeReadiness?.register('act-coach-crystal-ball')
useAppleScrollReveal(sectionRef, AI_COACH_FEATURES.length)

const activeIndex = ref(0)
const activeFeature = computed(() => AI_COACH_FEATURES[activeIndex.value] ?? AI_COACH_FEATURES[0]!)
const activeColor = computed(() =>
  props.theme === 'dark' ? activeFeature.value.colorDark : activeFeature.value.colorLight,
)

const selectFeature = (idx: number) => {
  activeIndex.value = idx
}
</script>

<template>
  <section
    :id="act.id"
    ref="sectionRef"
    class="apple-act act-coach"
    :style="{ '--coach-accent': activeColor }"
  >
    <!-- 苹果官网级柔和主题光晕：随当前激活 AI 能力联动变色，随滚屏柔和视差漂移 -->
    <div class="stage-ambient-layer" aria-hidden="true">
      <div class="stage-ambient-orb stage-ambient-orb--coach" data-apple-motion="ambient" />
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

      <div class="coach-stage">
        <!-- 左侧：无框悬浮晶球 + 极简留白引言（移至视口中央时自左下方大幅汇聚） -->
        <div class="orb-sanctuary" data-apple-motion="split-left" data-apple-trigger="center">
          <div class="orb-canvas-wrap">
            <div class="orb-orbit-ring" aria-hidden="true" />
            <div class="orb-soft-glow" aria-hidden="true" />
            <CrystalizedBall
              :preset="activeFeature.preset"
              :color="activeColor"
              :theme="theme"
              :size="0.82"
              :particle-count="1100"
              :hover-strength="0.82"
              :interactive="true"
              :intro="false"
              @ready="homeReadiness?.markReady('act-coach-crystal-ball')"
            />
          </div>

          <div class="orb-quote-block">
            <span class="orb-quote-rule" aria-hidden="true" />
            <span class="orb-quote-kicker">
              <span class="orb-live-dot" aria-hidden="true" />
              {{ activeFeature.badge }} · 滑入扰动星尘
            </span>
            <Transition name="quote-fade" mode="out-in">
              <p :key="activeFeature.id" class="orb-quote-text">
                {{ activeFeature.promptExample }}
              </p>
            </Transition>
          </div>
        </div>

        <!-- 右侧：苹果级极简 1px 分割线四行能力索引（零杂乱灰盒，移至中心自右下方大幅滑入） -->
        <div class="coach-index" data-apple-motion="split-right" data-apple-trigger="center">
          <div class="feature-list" role="tablist" aria-label="AI 学习教练核心能力">
            <button
              v-for="(feat, idx) in AI_COACH_FEATURES"
              :key="feat.id"
              type="button"
              role="tab"
              :aria-selected="idx === activeIndex"
              class="feature-row"
              :class="{ 'is-active': idx === activeIndex }"
              :style="{ '--row-accent': theme === 'dark' ? feat.colorDark : feat.colorLight }"
              @mouseenter="selectFeature(idx)"
              @focus="selectFeature(idx)"
              @click="selectFeature(idx)"
            >
              <span class="feature-row__filament" aria-hidden="true" />
              <div class="feature-row__meta">
                <span class="feature-row__index">0{{ idx + 1 }}</span>
                <span class="feature-row__badge">{{ feat.badge }}</span>
              </div>
              <h3 class="feature-row__title">{{ feat.title }}</h3>
              <p class="feature-row__desc">{{ feat.description }}</p>
            </button>
          </div>

          <div class="coach-actions">
            <ApplePillButton
              :theme="theme"
              variant="primary"
              size="md"
              :accent-color="activeColor"
              @click="router.push('/ai')"
            >
              开启 AI 学习教练
            </ApplePillButton>

            <ApplePillButton
              :theme="theme"
              variant="ghost"
              size="md"
              :accent-color="activeColor"
              @click="router.push('/ai/images')"
            >
              进入 AI 灵感画室
            </ApplePillButton>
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
  top: 14%;
  width: min(1100px, 124vw);
  height: 680px;
  margin-left: calc(min(1100px, 124vw) * -0.5);
  border-radius: 50%;
}

.stage-ambient-orb--coach {
  background: radial-gradient(
    ellipse 48% 54% at 30% 52%,
    color-mix(in srgb, var(--coach-accent) 16%, transparent) 0%,
    transparent 68%
  );
  transition: background 0.55s ease;
}

:global([data-showcase-theme='light']) .stage-ambient-orb--coach {
  background: radial-gradient(
    ellipse 48% 54% at 30% 52%,
    color-mix(in srgb, var(--coach-accent) 10%, transparent) 0%,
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
    color-mix(in srgb, var(--coach-accent) 52%, var(--apple-hairline-strong)) 50%,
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
  color: var(--coach-accent);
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

.coach-stage {
  display: grid;
  grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);
  gap: clamp(36px, 5.5vw, 84px);
  align-items: center;
}

/* ========== 左侧：无框纯净悬浮晶球 ========== */
.orb-sanctuary {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 28px;
}

.orb-canvas-wrap {
  width: 100%;
  max-width: 420px;
  height: clamp(300px, 34vw, 400px);
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}

.orb-orbit-ring {
  position: absolute;
  width: 78%;
  aspect-ratio: 1;
  border-radius: 50%;
  border: 1px solid color-mix(in srgb, var(--coach-accent) 20%, var(--apple-hairline));
  pointer-events: none;
  transition: border-color 0.45s ease;
}

.orb-soft-glow {
  position: absolute;
  inset: 14%;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--coach-accent) 16%, transparent) 0%,
    transparent 68%
  );
  pointer-events: none;
  transition: background 0.45s ease;
}

.orb-quote-block {
  max-width: 390px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
}

.orb-quote-rule {
  width: 28px;
  height: 1px;
  background: color-mix(in srgb, var(--coach-accent) 65%, var(--apple-hairline-strong));
  transition: background-color 0.4s ease;
}

.orb-quote-kicker {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.08em;
  color: var(--apple-muted);
}

.orb-live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--coach-accent);
  box-shadow: 0 0 10px var(--coach-accent);
  transition: background-color 0.35s ease, box-shadow 0.35s ease;
}

.orb-quote-text {
  margin: 0;
  min-height: 44px;
  font-size: 14px;
  line-height: 1.7;
  color: var(--apple-sub);
}

.quote-fade-enter-active,
.quote-fade-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.quote-fade-enter-from {
  opacity: 0;
  transform: translateY(5px);
}

.quote-fade-leave-to {
  opacity: 0;
  transform: translateY(-5px);
}

/* ========== 右侧：苹果级极简 1px 线列索引 ========== */
.coach-index {
  display: flex;
  flex-direction: column;
  gap: 36px;
}

.feature-list {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--apple-hairline);
}

.feature-row {
  appearance: none;
  position: relative;
  width: 100%;
  border: none;
  border-bottom: 1px solid var(--apple-hairline);
  background: transparent;
  padding: 22px 12px 22px 24px;
  text-align: left;
  font: inherit;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: background-color 0.28s ease;
}

.feature-row:hover {
  background: color-mix(in srgb, var(--apple-ink) 2.5%, transparent);
}

.feature-row.is-active {
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--row-accent) 7%, transparent) 0%,
    transparent 76%
  );
}

.feature-row:focus-visible {
  outline: 2px solid var(--row-accent);
  outline-offset: -2px;
}

.feature-row__filament {
  position: absolute;
  left: 0;
  top: 18px;
  bottom: 18px;
  width: 2px;
  border-radius: 2px;
  background: var(--row-accent);
  opacity: 0;
  transform: scaleY(0.25);
  transition:
    opacity 0.28s ease,
    transform 0.34s cubic-bezier(0.22, 1, 0.36, 1);
}

.feature-row.is-active .feature-row__filament {
  opacity: 1;
  transform: scaleY(1);
}

.feature-row__meta {
  display: flex;
  align-items: center;
  gap: 10px;
}

.feature-row__index {
  font-size: 11.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.12em;
  color: var(--apple-muted);
  transition: color 0.28s ease;
}

.feature-row.is-active .feature-row__index {
  color: var(--row-accent);
}

.feature-row__badge {
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.04em;
  color: var(--apple-muted);
  transition: color 0.28s ease;
}

.feature-row.is-active .feature-row__badge {
  color: var(--apple-sub);
}

.feature-row__title {
  margin: 0;
  font-size: 18.5px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.35;
  color: var(--apple-sub);
  transition: color 0.26s ease, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}

.feature-row:hover .feature-row__title,
.feature-row.is-active .feature-row__title {
  color: var(--apple-ink);
}

.feature-row.is-active .feature-row__title {
  transform: translateX(2px);
}

.feature-row__desc {
  margin: 2px 0 0;
  font-size: 13.5px;
  line-height: 1.68;
  color: var(--apple-muted);
  transition: color 0.26s ease;
}

.feature-row.is-active .feature-row__desc {
  color: var(--apple-sub);
}

.coach-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
}

@media (max-width: 959px) {
  .apple-act {
    padding: 96px 20px 112px;
  }
  .apple-header {
    margin-bottom: 48px;
  }
  .coach-stage {
    grid-template-columns: 1fr;
    gap: 36px;
  }
  .orb-canvas-wrap {
    max-width: min(360px, 88vw);
    height: clamp(220px, 56vw, 330px);
  }
  .coach-actions {
    justify-content: center;
  }
}

@media (max-width: 639px) {
  .apple-act {
    padding: 64px 16px 76px;
  }
  .apple-header {
    margin-bottom: 32px;
  }
  .feature-row {
    padding: 16px 10px 16px 16px;
  }
  .feature-row__title {
    font-size: 16.5px;
  }
}
</style>
