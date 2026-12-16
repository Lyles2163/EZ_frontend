<!-- src/components/common/RouteTransitionVeil.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { ROUTE_TRANSITION_TIMING, useRouteTransition } from '../../composables/useRouteTransition'
import { useTheme } from '../../composables/useTheme'

const transition = useRouteTransition()
const theme = useTheme()

const accent = computed(() =>
  theme.value === 'dark'
    ? transition.activeModule.value.accentDark
    : transition.activeModule.value.accentLight,
)

const isShown = computed(() => transition.veilPhase.value !== 'idle')
const isLeaving = computed(() => transition.veilPhase.value === 'leaving')

const veilStyle = computed(() => {
  const totalMs = transition.cycleDurationMs.value
  const singleMs = Math.min(totalMs, ROUTE_TRANSITION_TIMING.VEIL_SINGLE_CYCLE_MS)
  const cycles = Math.max(1, Math.round(totalMs / Math.max(1, singleMs)))
  return {
    '--veil-accent': accent.value,
    '--veil-cycle': `${totalMs}ms`,
    '--veil-single-cycle': `${singleMs}ms`,
    '--veil-min-cycles': String(cycles),
  }
})

const beamFillStyle = computed(() => ({
  transform: `scaleX(${Math.max(0, Math.min(100, transition.beamProgress.value)) / 100})`,
}))

const captionText = computed(() => {
  if (transition.settling.value || isLeaving.value) return 'WORKSPACE READY'
  if (transition.slowMode.value) return 'LOADING MODULE RESOURCES...'
  return 'ENTERING MODULE'
})

const materialLabel = computed(() => (theme.value === 'dark' ? 'OBSIDIAN GLASS' : 'ALABASTER GLASS'))
</script>

<template>
  <!-- 顶部 2px 镜面流光细丝：顶层切换与子页面切换共用，位于 Header（top: 24px）之上的视口顶缘 -->
  <div
    class="ez-top-beam"
    :class="{ 'is-visible': transition.beamVisible.value }"
    :style="veilStyle"
    aria-hidden="true"
  >
    <div class="ez-top-beam-fill" :style="beamFillStyle" />
  </div>

  <!-- 方案 A+：棱镜星环幕布（z-index: 95，严格位于所有视图之上、悬浮 AppHeader 100 之下） -->
  <div
    v-if="isShown"
    class="ez-route-veil"
    :class="{
      'is-leaving': isLeaving,
      'is-slow': transition.slowMode.value,
      'is-ready': transition.routeReady.value || transition.settling.value || isLeaving,
      'is-settling': transition.settling.value,
      'is-light': theme === 'light',
    }"
    :style="veilStyle"
    role="status"
    aria-live="polite"
    :aria-label="`正在切换至${transition.activeModule.value.title}`"
  >
    <div class="ez-veil-noise" aria-hidden="true" />
    <div class="ez-veil-grid" aria-hidden="true" />
    <div class="ez-veil-aura" aria-hidden="true" />

    <div class="ez-veil-corner ez-veil-corner--bl" aria-hidden="true">
      <span>◈</span>
      <span>{{ materialLabel }}</span>
    </div>
    <div class="ez-veil-corner ez-veil-corner--br" aria-hidden="true">
      {{ transition.activeModule.value.code }}
    </div>

    <!-- 以 cycleKey 为 key，确保每次切换都重新奏响一次完整的 360° 编排周期 -->
    <div :key="transition.cycleKey.value" class="ez-veil-stack">
      <svg class="ez-prism-svg" width="76" height="76" viewBox="0 0 80 80" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="ezVeilArcGrad" x1="0" y1="0" x2="80" y2="80" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="var(--veil-accent)" stop-opacity="0" />
            <stop offset="55%" stop-color="var(--veil-accent)" stop-opacity="0.92" />
            <stop offset="100%" stop-color="var(--text-primary)" stop-opacity="1" />
          </linearGradient>
        </defs>

        <!-- 外圈建筑游标细环 -->
        <circle
          class="ez-prism-outer"
          cx="40"
          cy="40"
          r="35"
          stroke="var(--glass-border-strong)"
          stroke-width="1"
          stroke-dasharray="2 6"
        />
        <!-- 内轨基准细环 -->
        <circle cx="40" cy="40" r="27" stroke="var(--glass-border)" stroke-width="1" />
        <!-- 镜面扫光弧：第一周期完整转满 360°，若仍在加载则从 0deg 无缝转入巡航 -->
        <circle
          class="ez-prism-arc"
          cx="40"
          cy="40"
          r="27"
          stroke="url(#ezVeilArcGrad)"
          stroke-width="1.9"
          stroke-linecap="round"
          stroke-dasharray="58 112"
        />
        <!-- 中央晶菱核 -->
        <g class="ez-prism-core">
          <polygon
            points="40,22 54,40 40,58 26,40"
            class="ez-prism-diamond-outer"
            stroke="var(--veil-accent)"
            stroke-width="1.25"
          />
          <polygon
            points="40,28 49,40 40,52 31,40"
            class="ez-prism-diamond-inner"
            stroke="var(--text-primary)"
            stroke-width="0.9"
            stroke-opacity="0.72"
          />
          <circle cx="40" cy="40" r="2.2" fill="var(--text-primary)" />
        </g>
      </svg>

      <span class="ez-veil-eyebrow">{{ transition.activeModule.value.eyebrow }}</span>
      <div class="ez-veil-title">{{ transition.activeModule.value.title }}</div>

      <div class="ez-veil-track" aria-hidden="true">
        <div class="ez-veil-track-base" />
        <div class="ez-veil-track-cap" />
        <div v-if="transition.slowMode.value && !transition.settling.value && !isLeaving" class="ez-veil-track-shimmer" />
      </div>

      <span class="ez-veil-caption">{{ captionText }}</span>
    </div>
  </div>
</template>

<style scoped>
/* ==================== 顶部 2px 镜面流光细丝 ==================== */
.ez-top-beam {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  z-index: 110;
  pointer-events: none;
  opacity: 0;
  transition: opacity 200ms ease;
}

.ez-top-beam.is-visible {
  opacity: 1;
}

.ez-top-beam-fill {
  width: 100%;
  height: 100%;
  transform-origin: left center;
  background: linear-gradient(
    90deg,
    transparent 0%,
    var(--veil-accent) 55%,
    var(--text-primary) 100%
  );
  box-shadow: 0 0 12px color-mix(in srgb, var(--veil-accent) 70%, transparent);
  transition: transform 300ms cubic-bezier(0.22, 1, 0.36, 1);
}

/* ==================== 方案 A+ 棱镜星环幕布 ==================== */
.ez-route-veil {
  position: fixed;
  inset: 0;
  z-index: 95;
  display: grid;
  place-items: center;
  padding-top: 56px;
  overflow: hidden;
  background: rgba(9, 9, 11, 0.96);
  backdrop-filter: blur(22px) saturate(150%);
  -webkit-backdrop-filter: blur(22px) saturate(150%);
  animation: ez-veil-enter 130ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  /* 只过渡 opacity，绝不过渡 backdrop-filter */
  transition: opacity 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ez-route-veil.is-light {
  background: rgba(244, 244, 245, 0.965);
}

.ez-route-veil.is-leaving {
  opacity: 0;
  pointer-events: none;
}

@supports not (backdrop-filter: blur(1px)) {
  .ez-route-veil {
    background: var(--bg-base);
  }
}

.ez-veil-noise {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0.04;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}

.ez-veil-grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    linear-gradient(to right, rgba(255, 255, 255, 0.04) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(255, 255, 255, 0.04) 1px, transparent 1px);
  background-size: 56px 56px;
  -webkit-mask-image: radial-gradient(circle at center, rgba(0, 0, 0, 0.56) 0%, transparent 72%);
  mask-image: radial-gradient(circle at center, rgba(0, 0, 0, 0.56) 0%, transparent 72%);
}

.ez-route-veil.is-light .ez-veil-grid {
  background-image:
    linear-gradient(to right, rgba(0, 0, 0, 0.045) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(0, 0, 0, 0.045) 1px, transparent 1px);
}

.ez-veil-aura {
  position: absolute;
  width: min(440px, 84vw);
  height: min(440px, 84vw);
  border-radius: 50%;
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--veil-accent) 26%, transparent) 0%,
    color-mix(in srgb, var(--veil-accent) 6%, transparent) 44%,
    transparent 70%
  );
  filter: blur(22px);
  pointer-events: none;
  animation: ez-aura-pulse 2.6s ease-in-out infinite;
}

.ez-route-veil.is-light .ez-veil-aura {
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--veil-accent) 18%, transparent) 0%,
    color-mix(in srgb, var(--veil-accent) 4%, transparent) 44%,
    transparent 70%
  );
}

/* ==================== 居中棱镜演出堆叠 ==================== */
.ez-veil-stack {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 13px;
  animation: ez-stack-enter 220ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease;
}

.ez-route-veil.is-leaving .ez-veil-stack {
  transform: scale(1.032) translateY(-4px);
  opacity: 0;
}

.ez-prism-svg {
  display: block;
  overflow: visible;
}

.ez-prism-outer {
  transform-origin: 40px 40px;
  animation: ez-orbit-ccw 14s linear infinite;
}

.ez-prism-arc {
  transform-origin: 40px 40px;
  animation: ez-prism-single-cycle var(--veil-single-cycle, 560ms) cubic-bezier(0.65, 0, 0.35, 1) var(--veil-min-cycles, 2) forwards;
}

/* 超过最少周期后从 0deg (= 360deg×N) 无缝切入巡航，零角度跳变 */
.ez-route-veil.is-slow .ez-prism-arc {
  animation: ez-prism-cruise 920ms cubic-bezier(0.55, 0.08, 0.45, 0.92) infinite;
}

.ez-prism-core {
  transform-origin: 40px 40px;
  animation: ez-core-single-cycle var(--veil-single-cycle, 560ms) ease-in-out var(--veil-min-cycles, 2) forwards;
  transition: transform 140ms cubic-bezier(0.22, 1, 0.36, 1), filter 140ms ease;
}

.ez-route-veil.is-slow .ez-prism-core {
  animation: ez-core-breathe 1.6s ease-in-out infinite;
}

.ez-route-veil.is-settling .ez-prism-core {
  transform: scale(1.12);
  filter: drop-shadow(0 0 10px color-mix(in srgb, var(--veil-accent) 85%, transparent));
}

.ez-prism-diamond-outer {
  fill: color-mix(in srgb, var(--veil-accent) 18%, transparent);
}

.ez-prism-diamond-inner {
  fill: color-mix(in srgb, var(--text-primary) 14%, transparent);
}

.ez-veil-eyebrow {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--veil-accent);
}

.ez-veil-title {
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 0.1em;
  padding-left: 0.1em;
  line-height: 1.2;
  background: linear-gradient(
    112deg,
    var(--text-primary) 30%,
    var(--veil-accent) 49%,
    var(--text-primary) 68%
  );
  background-size: 240% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: ez-title-shine var(--veil-single-cycle, 560ms) cubic-bezier(0.4, 0, 0.2, 1) var(--veil-min-cycles, 2) forwards;
}

.ez-route-veil.is-slow .ez-veil-title {
  animation: ez-title-shine 1.9s linear infinite;
}

/* ==================== 居中镜面进度丝（两段无重启无缝衔接：0→88% + 88%→100%） ==================== */
.ez-veil-track {
  position: relative;
  width: 156px;
  height: 1.5px;
  border-radius: 999px;
  background: var(--glass-border);
  overflow: hidden;
}

.ez-veil-track-base {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 88%;
  border-radius: 999px 0 0 999px;
  transform-origin: left center;
  background: linear-gradient(90deg, var(--veil-accent) 0%, color-mix(in srgb, var(--veil-accent) 55%, var(--text-primary)) 100%);
  animation: ez-track-base calc(var(--veil-cycle, 1120ms) * 0.86) cubic-bezier(0.22, 1, 0.36, 1) 1 forwards;
}

.ez-veil-track-cap {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 88%;
  width: 12%;
  border-radius: 0 999px 999px 0;
  transform-origin: left center;
  transform: scaleX(0);
  background: linear-gradient(90deg, color-mix(in srgb, var(--veil-accent) 55%, var(--text-primary)) 0%, var(--text-primary) 100%);
  transition: transform 120ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ez-route-veil.is-settling .ez-veil-track-cap,
.ez-route-veil.is-leaving .ez-veil-track-cap {
  transform: scaleX(1);
}

.ez-veil-track-shimmer {
  position: absolute;
  inset: 0;
  width: 46%;
  border-radius: 999px;
  background: linear-gradient(90deg, transparent, var(--text-primary), transparent);
  opacity: 0.72;
  animation: ez-track-shimmer 1.1s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}

.ez-veil-caption {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  letter-spacing: 0.18em;
  color: var(--text-muted);
}

/* ==================== 底部角落建筑微标 ==================== */
.ez-veil-corner {
  position: absolute;
  bottom: 22px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  letter-spacing: 0.18em;
  color: var(--text-muted);
  opacity: 0.48;
  pointer-events: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.ez-veil-corner--bl { left: 28px; }
.ez-veil-corner--br { right: 28px; }

/* ==================== Keyframes（纯 transform / opacity / background-position） ==================== */
@keyframes ez-veil-enter {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes ez-stack-enter {
  from {
    opacity: 0;
    transform: scale(0.96) translateY(7px);
  }
  to {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}

@keyframes ez-prism-single-cycle {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes ez-prism-cruise {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes ez-orbit-ccw {
  from { transform: rotate(360deg); }
  to { transform: rotate(0deg); }
}

@keyframes ez-core-single-cycle {
  0% { transform: scale(0.86); opacity: 0.72; }
  58% { transform: scale(1.08); opacity: 1; }
  100% { transform: scale(1); opacity: 0.96; }
}

@keyframes ez-core-breathe {
  0%, 100% { transform: scale(0.93); opacity: 0.82; }
  50% { transform: scale(1.06); opacity: 1; }
}

@keyframes ez-aura-pulse {
  0%, 100% { transform: scale(0.94); opacity: 0.6; }
  50% { transform: scale(1.07); opacity: 0.92; }
}

@keyframes ez-title-shine {
  0% { background-position: 135% 0; }
  100% { background-position: -35% 0; }
}

@keyframes ez-track-base {
  0% { transform: scaleX(0.04); }
  100% { transform: scaleX(1); }
}

@keyframes ez-track-shimmer {
  0% { transform: translateX(-120%); }
  100% { transform: translateX(260%); }
}

@media (max-width: 640px) {
  .ez-veil-corner {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ez-route-veil,
  .ez-veil-stack,
  .ez-prism-outer,
  .ez-prism-arc,
  .ez-prism-core,
  .ez-veil-aura,
  .ez-veil-title,
  .ez-veil-track-base,
  .ez-veil-track-shimmer {
    animation: none !important;
  }
  .ez-route-veil {
    transition-duration: 120ms;
  }
  .ez-veil-track-base,
  .ez-veil-track-cap {
    transform: scaleX(1);
  }
}
</style>
