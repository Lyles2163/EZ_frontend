<script setup lang="ts">
/**
 * AI 回复左侧晶球头像：
 * - 最新或正在生成的回复挂载真实 WebGL2 CrystalizedBall，并根据流式内容到达节奏实时调制
 *   半径、电弧、辉光、粒子速度与外圈声波环，模拟“像真的在说话”的呼吸与语调起伏。
 * - 较早的历史回复退化为同视觉语言的轻量 2D Canvas 晶球，避免长对话超过浏览器 WebGL 上下文上限。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import CrystalizedBall from '../vuebits/CrystalizedBall.vue'
import type { Theme } from '../../composables/useTheme'

export type VoiceOrbState = 'idle' | 'thinking' | 'speaking'

const props = withDefaults(
  defineProps<{
    state: VoiceOrbState
    /** 文本长度变化作为语音脉冲触发器，每次流式增量都会推动声纹包络 */
    signal?: number
    theme?: Theme
    /** true 时使用实时 WebGL2 CrystalizedBall；历史旧消息传 false 省 WebGL 上下文 */
    useWebgl?: boolean
    size?: number
  }>(),
  {
    signal: 0,
    theme: 'dark',
    useWebgl: true,
    size: 52,
  }
)

// ========== 实时声纹包络（speaking / thinking 动态能量） ==========
const energy = ref(0)
let targetEnergy = 0
let lastImpulseAt = 0
let rafId = 0
let phase = Math.random() * Math.PI * 2

const stopEnvelope = () => {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
}

const tickEnvelope = (now: number) => {
  rafId = 0
  const t = now / 1000

  if (props.state === 'speaking') {
    const sinceImpulse = now - lastImpulseAt
    // 正在流式吐字时保持饱满语调波峰，若短暂停顿则自然衰减成微幅韵律起伏
    const freshBoost = sinceImpulse < 420 ? 1 : Math.max(0.45, Math.exp(-(sinceImpulse - 420) / 900))
    const syllable =
      0.52 +
      0.24 * Math.sin(t * 11.4 + phase) +
      0.16 * Math.sin(t * 17.8 + phase * 1.7) +
      0.08 * Math.cos(t * 26.3)
    const desired = Math.max(0.18, Math.min(1, (targetEnergy * 0.52 + syllable * 0.58) * freshBoost))
    energy.value += (desired - energy.value) * 0.24
    targetEnergy *= 0.92
    rafId = requestAnimationFrame(tickEnvelope)
    return
  }

  if (props.state === 'thinking') {
    // 思考态：平稳而深邃的周期性呼吸脉动
    const breath = 0.28 + 0.22 * (0.5 + 0.5 * Math.sin(t * 3.1 + phase))
    energy.value += (breath - energy.value) * 0.12
    rafId = requestAnimationFrame(tickEnvelope)
    return
  }

  // 空闲态：平滑回落到 0 后自动停帧省电
  energy.value *= 0.86
  if (energy.value > 0.006) {
    rafId = requestAnimationFrame(tickEnvelope)
  } else {
    energy.value = 0
  }
}

const ensureLoop = () => {
  if (!rafId && typeof requestAnimationFrame !== 'undefined') {
    rafId = requestAnimationFrame(tickEnvelope)
  }
}

watch(
  () => props.signal,
  (next, prev) => {
    const delta = Math.abs((next ?? 0) - (prev ?? 0))
    if (delta > 0 && (props.state === 'speaking' || props.state === 'thinking')) {
      lastImpulseAt = performance.now()
      // 单次增量字符越多，激发的“重音”能量越强
      const kick = Math.min(1, 0.42 + Math.min(delta, 24) / 28)
      targetEnergy = Math.max(targetEnergy, kick)
      ensureLoop()
    }
  }
)

watch(
  () => props.state,
  next => {
    if (next === 'speaking') {
      lastImpulseAt = performance.now()
      targetEnergy = Math.max(targetEnergy, 0.78)
    }
    ensureLoop()
  },
  { immediate: true }
)

// ========== CrystalizedBall 动态 GPU 参数（不改 particleCount，零重建缓冲） ==========
const orbColor = computed(() => {
  const dark = props.theme === 'dark'
  if (props.state === 'speaking') return dark ? '#7dd3fc' : '#2563eb'
  if (props.state === 'thinking') return dark ? '#a78bfa' : '#6366f1'
  return dark ? '#818cf8' : '#4f46e5'
})

const orbMotion = computed<'rise' | 'orbit' | 'drift'>(() => {
  if (props.state === 'speaking') return 'rise'
  if (props.state === 'thinking') return 'orbit'
  return 'drift'
})

const orbSize = computed(() => {
  if (props.state === 'speaking') return 0.74 + energy.value * 0.17
  if (props.state === 'thinking') return 0.75 + energy.value * 0.08
  return 0.76
})

const orbSpeed = computed(() => {
  if (props.state === 'speaking') return 1.15 + energy.value * 2.1
  if (props.state === 'thinking') return 1.1 + energy.value * 0.8
  return 0.65
})

const orbCrackle = computed(() => {
  if (props.state === 'speaking') return Math.min(1, 0.56 + energy.value * 0.44)
  if (props.state === 'thinking') return 0.62 + energy.value * 0.22
  return 0.42
})

const orbFlares = computed(() => {
  if (props.state === 'speaking') return Math.min(1, 0.45 + energy.value * 0.55)
  if (props.state === 'thinking') return 0.52 + energy.value * 0.25
  return 0.34
})

const orbGlow = computed(() => {
  if (props.state === 'speaking') return 0.92 + energy.value * 0.72
  if (props.state === 'thinking') return 0.88 + energy.value * 0.35
  return 0.76
})

const orbSparks = computed(() => {
  if (props.state === 'speaking') return Math.min(1, 0.42 + energy.value * 0.58)
  if (props.state === 'thinking') return 0.45 + energy.value * 0.25
  return 0.26
})

const orbDustSpeed = computed(() => {
  if (props.state === 'speaking') return 1.2 + energy.value * 2.2
  if (props.state === 'thinking') return 1.15 + energy.value * 0.75
  return 0.58
})

const wrapperStyle = computed(() => ({
  '--orb-px': `${props.size}px`,
  '--voice-level': energy.value.toFixed(3),
}))

// ========== 历史消息轻量 2D 晶球（与 CrystalizedBall 同款光环 + 晶尘视觉） ==========
const canvasRef = ref<HTMLCanvasElement | null>(null)

const drawFallbackOrb = () => {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const side = props.size
  canvas.width = Math.round(side * dpr)
  canvas.height = Math.round(side * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, side, side)

  const cx = side / 2
  const cy = side / 2
  const r = side * 0.37
  const dark = props.theme === 'dark'

  // 外圈柔和光晕
  const halo = ctx.createRadialGradient(cx, cy, r * 0.55, cx, cy, r * 1.32)
  halo.addColorStop(0, dark ? 'rgba(129, 140, 248, 0.14)' : 'rgba(79, 70, 229, 0.12)')
  halo.addColorStop(0.68, dark ? 'rgba(99, 102, 241, 0.22)' : 'rgba(79, 70, 229, 0.16)')
  halo.addColorStop(1, 'rgba(99, 102, 241, 0)')
  ctx.fillStyle = halo
  ctx.beginPath()
  ctx.arc(cx, cy, r * 1.32, 0, Math.PI * 2)
  ctx.fill()

  // 球体内部深邃径向底色
  const core = ctx.createRadialGradient(cx, cy - r * 0.2, r * 0.1, cx, cy, r)
  core.addColorStop(0, dark ? 'rgba(30, 38, 78, 0.72)' : 'rgba(238, 242, 255, 0.92)')
  core.addColorStop(0.75, dark ? 'rgba(15, 20, 44, 0.88)' : 'rgba(199, 210, 254, 0.72)')
  core.addColorStop(1, dark ? 'rgba(129, 140, 248, 0.55)' : 'rgba(79, 70, 229, 0.45)')
  ctx.fillStyle = core
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()

  // 内部晶尘微粒（与 CrystalizedBall 方块星尘风格一致）
  let seed = 4219
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  for (let i = 0; i < 42; i++) {
    const angle = rand() * Math.PI * 2
    const dist = Math.sqrt(rand()) * (r * 0.88)
    const px = cx + Math.cos(angle) * dist
    const py = cy + Math.sin(angle) * dist + (rand() - 0.32) * r * 0.16
    const sz = 0.8 + rand() * 1.4
    const alpha = 0.25 + (py / side) * 0.65
    ctx.fillStyle = dark
      ? `rgba(219, 234, 254, ${Math.min(0.95, alpha).toFixed(2)})`
      : `rgba(79, 70, 229, ${Math.min(0.85, alpha).toFixed(2)})`
    ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz)
  }

  // 标志性高亮电浆圆环
  ctx.save()
  ctx.shadowBlur = dark ? 10 : 6
  ctx.shadowColor = dark ? '#a5b4fc' : '#6366f1'
  ctx.strokeStyle = dark ? '#eef2ff' : '#4f46e5'
  ctx.lineWidth = 1.7
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

onMounted(() => {
  if (!props.useWebgl) drawFallbackOrb()
})

watch([() => props.useWebgl, () => props.theme, () => props.size], () => {
  if (!props.useWebgl) {
    requestAnimationFrame(drawFallbackOrb)
  }
})

onBeforeUnmount(() => {
  stopEnvelope()
})
</script>

<template>
  <div
    class="voice-orb"
    :class="[`is-${state}`, `theme-${theme}`]"
    :style="wrapperStyle"
    aria-hidden="true"
  >
    <!-- 说话 / 思考时的外圈声波共振环 -->
    <span class="voice-ring voice-ring--outer" />
    <span class="voice-ring voice-ring--inner" />

    <div class="orb-core">
      <CrystalizedBall
        v-if="useWebgl"
        preset="aurora"
        :color="orbColor"
        :theme="theme"
        :size="orbSize"
        :speed="orbSpeed"
        :crackle="orbCrackle"
        :flares="orbFlares"
        :glow="orbGlow"
        :sparks="orbSparks"
        :dust-speed="orbDustSpeed"
        :motion="orbMotion"
        :particle-count="1500"
        :hover-strength="0.55"
        :interactive="true"
        :intro="false"
      />
      <canvas v-else ref="canvasRef" class="orb-fallback" />
    </div>
  </div>
</template>

<style scoped>
.voice-orb {
  position: relative;
  width: var(--orb-px, 52px);
  height: var(--orb-px, 52px);
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 50%;
}

.orb-core {
  position: relative;
  z-index: 2;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--ai-accent, #818cf8) 34%, var(--border));
  background: radial-gradient(
    circle at 38% 32%,
    color-mix(in srgb, var(--ai-accent, #818cf8) 18%, transparent),
    rgba(8, 11, 24, 0.72) 76%
  );
  box-shadow:
    0 0 calc(10px + var(--voice-level, 0) * 18px) -2px
      color-mix(in srgb, var(--ai-accent, #818cf8) calc(34% + var(--voice-level, 0) * 44%), transparent),
    inset 0 0 12px color-mix(in srgb, var(--ai-accent, #818cf8) 18%, transparent);
  transform: scale(calc(1 + var(--voice-level, 0) * 0.085));
  transition: border-color 0.25s ease;
}

.voice-orb.theme-light .orb-core {
  background: radial-gradient(
    circle at 38% 32%,
    rgba(238, 242, 255, 0.92),
    rgba(224, 231, 255, 0.78) 78%
  );
}

.voice-orb.is-speaking .orb-core {
  border-color: color-mix(in srgb, #7dd3fc 68%, var(--ai-accent, #818cf8));
  box-shadow:
    0 0 calc(14px + var(--voice-level, 0) * 24px) -1px
      rgba(125, 211, 252, calc(0.28 + var(--voice-level, 0) * 0.52)),
    0 0 calc(8px + var(--voice-level, 0) * 14px) 0px
      rgba(129, 140, 248, calc(0.25 + var(--voice-level, 0) * 0.45));
}

.orb-fallback {
  display: block;
  width: 100%;
  height: 100%;
}

/* ===================== 外圈声波共振环 ===================== */
.voice-ring {
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  pointer-events: none;
  opacity: 0;
  border: 1px solid color-mix(in srgb, var(--ai-accent, #818cf8) 55%, transparent);
  transform: scale(1);
}

.voice-orb.is-thinking .voice-ring--inner {
  opacity: calc(0.25 + var(--voice-level, 0) * 0.55);
  transform: scale(calc(1.04 + var(--voice-level, 0) * 0.14));
  border-color: color-mix(in srgb, #a78bfa 62%, transparent);
}

.voice-orb.is-thinking .voice-ring--outer {
  inset: -7px;
  border-style: dashed;
  opacity: calc(0.18 + var(--voice-level, 0) * 0.35);
  animation: orb-spin 8s linear infinite;
}

.voice-orb.is-speaking .voice-ring--inner {
  opacity: calc(0.32 + var(--voice-level, 0) * 0.65);
  transform: scale(calc(1.04 + var(--voice-level, 0) * 0.24));
  border-color: rgba(125, 211, 252, 0.78);
  box-shadow: 0 0 12px rgba(125, 211, 252, 0.35);
}

.voice-orb.is-speaking .voice-ring--outer {
  inset: -6px;
  opacity: calc(0.18 + var(--voice-level, 0) * 0.52);
  transform: scale(calc(1.08 + var(--voice-level, 0) * 0.38));
  border-color: rgba(129, 140, 248, 0.65);
}

@keyframes orb-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 640px) {
  .voice-orb {
    width: 40px;
    height: 40px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .orb-core,
  .voice-ring {
    transform: none !important;
    animation: none !important;
  }
}
</style>
