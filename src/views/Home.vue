<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AeroShards from '../components/background/AeroShards.vue'
import SpecularButton from '../components/button/SpecularButton.vue'
import HomeFeatureShowcase from '../components/home/HomeFeatureShowcase.vue'
import { useAppleHeroChoreography } from '../components/home/useAppleScrollReveal'
import { useScrollActivity } from '../components/home/useViewportActivation'
import TechText from '../components/vuebits/TechText.vue'
import { useTheme } from '../composables/useTheme'
import { useAuthStore } from '../stores/auth'

const router = useRouter()
const theme = useTheme()
const auth = useAuthStore()

// 首屏背景是 position: fixed 铺满视口，滚动到下方不透明章节后已被完全遮挡；
// 观察 .hero 是否仍在视口内，滚离后暂停并隐藏首屏 AeroShards WebGPU 图层，避免在后台白耗 GPU 与合成带宽。
const heroRef = ref<HTMLElement | null>(null)
const heroBgRef = ref<HTMLElement | null>(null)
const heroTitleRef = ref<HTMLElement | null>(null)
const heroSubRef = ref<HTMLElement | null>(null)
const heroActionsRef = ref<HTMLElement | null>(null)
const heroVisible = ref(true)
const isScrolling = useScrollActivity()
let heroObserver: IntersectionObserver | null = null

useAppleHeroChoreography({
  titleRef: heroTitleRef,
  subRef: heroSubRef,
  actionsRef: heroActionsRef,
  bgRef: heroBgRef,
})

onMounted(() => {
  const el = heroRef.value
  if (!el || typeof IntersectionObserver === 'undefined') return
  heroObserver = new IntersectionObserver(
    ([entry]) => {
      heroVisible.value = Boolean(entry?.isIntersecting)
    },
    { rootMargin: '20px 0px' },
  )
  heroObserver.observe(el)
})

onBeforeUnmount(() => {
  heroObserver?.disconnect()
  heroObserver = null
})

// AeroShards 默认是深紫皮肤，这里按当前主题把三组色值当 props 传进去，组件内部零改动。
// 亮色走「纸上石墨」的中性灰，组件会按 backgroundLuma 自行降曝光，浅底是它支持的路径。
// scrim 是下半屏的压暗渐变，保证往后加的章节始终有对比度。
const palette = computed(() =>
  theme.value === 'dark'
    ? { background: '#120F17', shard: '#896ABD', accent: '#A855F7', scrim: 'rgba(9, 9, 11, 0.72)' }
    : { background: '#f4f4f5', shard: '#71717a', accent: '#18181b', scrim: 'rgba(244, 244, 245, 0.78)' },
)

const pageStyle = computed(() => ({ '--home-scrim': palette.value.scrim }))

// 首屏主标题 TechText 与双 SpecularButton 的亮/暗主题联动配色
const heroTechPalette = computed(() =>
  theme.value === 'dark'
    ? { color: '#fafafa', accentColor: '#c084fc' }
    : { color: '#18181b', accentColor: '#7c3aed' },
)

const primaryBtnSpec = computed(() =>
  theme.value === 'dark'
    ? {
        tint: '#8b5cf6',
        tintOpacity: 0.34,
        blur: 10,
        textColor: '#ffffff',
        lineColor: '#f5d0fe',
        baseColor: '#7c3aed',
      }
    : {
        tint: '#18181b',
        tintOpacity: 0.9,
        blur: 10,
        textColor: '#ffffff',
        lineColor: '#e9d5ff',
        baseColor: '#52525b',
      },
)

const ghostBtnSpec = computed(() =>
  theme.value === 'dark'
    ? {
        tint: '#ffffff',
        tintOpacity: 0.08,
        blur: 10,
        textColor: '#f4f4f5',
        lineColor: '#e4e4e7',
        baseColor: '#52525b',
      }
    : {
        tint: '#ffffff',
        tintOpacity: 0.72,
        blur: 10,
        textColor: '#18181b',
        lineColor: '#7c3aed',
        baseColor: '#a1a1aa',
      },
)
</script>

<template>
  <div class="home-page" :style="pageStyle">
    <div ref="heroBgRef" class="home-bg" :class="{ 'is-dormant': !heroVisible }">
      <AeroShards
          :background-color="palette.background"
          :shard-color="palette.shard"
          :accent-color="palette.accent"
          placement="full"
          detail="balanced"
          :density="0.64"
          :paused="!heroVisible || isScrolling"
      />
    </div>

    <div class="home-scrim" :class="{ 'is-dormant': !heroVisible }" aria-hidden="true" />

    <div class="home-content">
      <section ref="heroRef" class="hero">
        <h1 ref="heroTitleRef" class="hero-title" aria-label="EZ-Up">
          <div class="hero-title-stage">
            <TechText
                text="EZ-Up"
                font-family="ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
                :font-weight="700"
                :font-size="128"
                :letter-spacing="-0.035"
                :color="heroTechPalette.color"
                :accent-color="heroTechPalette.accentColor"
                reveal="area"
                :reach="175"
                :softness="0.72"
                :stroke-width="1.6"
                line-style="dashed"
                :specks="18"
                :guides="false"
                :labels="true"
                :draggable="true"
                :click-kick="true"
                :sweep="true"
                intro="assemble"
                :intro-duration="1.5"
            />
          </div>
        </h1>
        <p ref="heroSubRef" class="hero-sub">刷题 · AI · 圈子</p>
        <div ref="heroActionsRef" class="hero-actions">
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
              :auto-animate="heroVisible && !isScrolling"
              @click="router.push('/practice')"
          >
            开始刷题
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
              :thickness="1.1"
              :speed="0.32"
              follow-mouse
              :proximity="260"
              :auto-animate="heroVisible && !isScrolling"
              @click="router.push(auth.isLoggedIn ? '/user' : '/login')"
          >
            {{ auth.isLoggedIn ? auth.userName : '登录' }}
          </SpecularButton>
        </div>
      </section>

      <section class="slot">
        <p v-if="false" class="slot-note">后续内容待填充</p>
        <HomeFeatureShowcase :theme="theme" />
      </section>
    </div>
  </div>
</template>

<style scoped>
/* position: relative 不会成为 fixed 后代的包含块，所以 .home-bg 仍然贴着视口 */
.home-page {
  position: relative;
}

/* AeroShards 根节点是 w-full h-full，需要这一层给它确定的视口尺寸 */
.home-bg {
  position: fixed;
  inset: 0;
  z-index: 0;
  transform-origin: center center;
}

.home-scrim {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background: linear-gradient(to bottom, transparent 35%, var(--home-scrim) 100%);
}

.home-bg.is-dormant,
.home-scrim.is-dormant {
  visibility: hidden;
  pointer-events: none;
}

.home-content {
  position: relative;
  z-index: 1;
}

.hero {
  min-height: calc(100vh - 96px);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 0 20px;
  text-align: center;
}

.hero-title {
  margin: 0;
  width: 100%;
  display: flex;
  justify-content: center;
  color: var(--text-primary);
}

.hero-title-stage {
  width: min(680px, 92vw);
  height: clamp(144px, 22vw, 206px);
}

.hero-sub {
  margin: 0;
  font-size: clamp(13px, 2.4vw, 16px);
  letter-spacing: 0.2em;
  color: var(--text-secondary);
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 16px;
  margin-top: 20px;
}

.btn {
  appearance: none;
  border: 1px solid transparent;
  border-radius: 999px;
  padding: 11px 24px;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
  transition: transform 0.15s ease, background 0.2s ease, border-color 0.2s ease;
}

.btn:active {
  transform: scale(0.97);
}

.btn-primary {
  background: var(--primary-500);
  color: var(--primary-contrast);
}

.btn-ghost {
  background: var(--glass-bg);
  color: var(--text-primary);
  border-color: var(--glass-border-strong);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.slot {
  min-height: 70vh;
  display: grid;
  place-items: center;
  padding: 40px 20px;
}

.slot-note {
  margin: 0;
  padding: 18px 26px;
  border: 1px dashed var(--glass-border-strong);
  border-radius: 14px;
  font-size: 13px;
  color: var(--text-muted);
}

@media (max-width: 767px) {
  .hero {
    min-height: calc(100vh - 80px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .btn {
    transition: none;
  }
}
</style>
