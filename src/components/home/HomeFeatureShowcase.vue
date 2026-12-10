<script setup lang="ts">
import { computed, ref } from 'vue'
import SpecularButton from '../button/SpecularButton.vue'
import BorderGlow from '../vuebits/BorderGlow.vue'
import type { Theme } from '../../composables/useTheme'
import { AUTHOR_PROFILE, SHOWCASE_ACTS } from './homeShowcaseData'
import { useActiveSection, useLazyMount } from './useViewportActivation'
import ShowcaseActAiCoach from './ShowcaseActAiCoach.vue'
import ShowcaseActCards from './ShowcaseActCards.vue'
import ShowcaseActFinale from './ShowcaseActFinale.vue'
import ShowcaseActIntro from './ShowcaseActIntro.vue'
import ShowcaseActWorkflow from './ShowcaseActWorkflow.vue'

const props = defineProps<{
  theme: Theme
}>()

const actIds = SHOWCASE_ACTS.map((act) => act.id)
const { activeId } = useActiveSection(actIds)
const footerRef = ref<HTMLElement | null>(null)
const { mounted: footerMounted } = useLazyMount(footerRef, {
  preMountMargin: '360px 0px',
  resetMargin: '1000px 0px',
  resetOnExit: true,
})

const scrollToSection = (id: string) => {
  if (typeof document === 'undefined') return
  const target = document.getElementById(id)
  target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// ========== 页面底部页脚：GitHub 跳转 & 点击显示手机号 ==========
const showPhone = ref(false)
const copied = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | null = null

const contactBtnLabel = computed(() =>
  showPhone.value ? '收起联系方式' : AUTHOR_PROFILE.contactText,
)

const openGithub = () => {
  if (typeof window !== 'undefined') {
    window.open(AUTHOR_PROFILE.githubUrl, '_blank', 'noopener,noreferrer')
  }
}

const togglePhoneReveal = () => {
  showPhone.value = !showPhone.value
  if (!showPhone.value) copied.value = false
}

const copyPhone = async () => {
  try {
    await navigator.clipboard?.writeText(AUTHOR_PROFILE.phone)
    copied.value = true
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch {
    copied.value = false
  }
}

const ghBtnSpec = computed(() =>
  props.theme === 'dark'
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

const phoneBtnSpec = computed(() =>
  props.theme === 'dark'
    ? {
        tint: '#ffffff',
        tintOpacity: 0.1,
        blur: 10,
        textColor: '#f4f4f5',
        lineColor: '#38bdf8',
        baseColor: '#52525b',
      }
    : {
        tint: '#ffffff',
        tintOpacity: 0.78,
        blur: 10,
        textColor: '#18181b',
        lineColor: '#7c3aed',
        baseColor: '#a1a1aa',
      },
)
</script>

<template>
  <div class="home-showcase" :data-showcase-theme="theme">
    <div class="scroll-cue-wrap">
      <button
        type="button"
        class="scroll-cue"
        aria-label="向下滚动浏览项目功能介绍"
        @click="scrollToSection(SHOWCASE_ACTS[0]!.id)"
      >
        <span class="scroll-cue__text">向下滑动探索</span>
        <svg
          class="scroll-cue__chevron"
          viewBox="0 0 20 20"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m5 7.5 5 5 5-5" />
        </svg>
      </button>
    </div>

    <!-- 渐入纯实色底幕：下滑后 100% 遮挡住首屏固定的 AeroShards 背景，让各章节独立呈现自己的动态背景 -->
    <div class="cinema-curtain" aria-hidden="true" />

    <div class="cinema-body">
      <nav class="chapter-rail" aria-label="首页功能章节导航">
        <button
          v-for="act in SHOWCASE_ACTS"
          :key="act.id"
          type="button"
          class="rail-item"
          :class="{ 'is-active': activeId === act.id }"
          :aria-label="`${act.index} ${act.label}`"
          :aria-current="activeId === act.id ? 'true' : undefined"
          @click="scrollToSection(act.id)"
        >
          <span class="rail-tick" aria-hidden="true" />
          <span class="rail-label">{{ act.index }} · {{ act.label }}</span>
        </button>
      </nav>

      <ShowcaseActIntro :theme="theme" />
      <ShowcaseActCards :theme="theme" />
      <ShowcaseActAiCoach :theme="theme" />
      <ShowcaseActWorkflow :theme="theme" />
      <ShowcaseActFinale :theme="theme" />

      <!-- 页面最底部页脚：开发者信息、GitHub 跳转与点击展开手机号 -->
      <footer ref="footerRef" class="site-footer">
        <div class="site-footer__container">
          <BorderGlow
            class-name="footer-glow-bar"
            :background-color="theme === 'dark' ? '#0c0b13' : '#ffffff'"
            :border-radius="24"
            :glow-radius="34"
            glow-color="272 88 74"
            :colors="['#c084fc', '#38bdf8', '#818cf8']"
            :glow-intensity="0.92"
            :fill-opacity="0.28"
          >
            <div class="site-footer__inner">
              <div class="site-footer__brand">
                <div class="brand-line">
                  <span class="brand-logo">EZ-Up</span>
                  <span class="brand-sep" aria-hidden="true">·</span>
                  <strong class="brand-author">{{ AUTHOR_PROFILE.name }}</strong>
                </div>
                <p class="brand-school">{{ AUTHOR_PROFILE.title }} · 刷题 · AI · 圈子</p>
              </div>

              <div class="site-footer__actions">
                <template v-if="footerMounted">
                  <SpecularButton
                    size="sm"
                    :radius="999"
                    :tint="ghBtnSpec.tint"
                    :tint-opacity="ghBtnSpec.tintOpacity"
                    :blur="ghBtnSpec.blur"
                    :text-color="ghBtnSpec.textColor"
                    :line-color="ghBtnSpec.lineColor"
                    :base-color="ghBtnSpec.baseColor"
                    :intensity="1.2"
                    :shine-size="15"
                    :shine-fade="42"
                    :thickness="1.2"
                    follow-mouse
                    :auto-animate="true"
                    @click="openGithub"
                  >
                    GitHub · {{ AUTHOR_PROFILE.githubLabel }}
                  </SpecularButton>

                  <SpecularButton
                    size="sm"
                    :radius="999"
                    :tint="phoneBtnSpec.tint"
                    :tint-opacity="phoneBtnSpec.tintOpacity"
                    :blur="phoneBtnSpec.blur"
                    :text-color="phoneBtnSpec.textColor"
                    :line-color="phoneBtnSpec.lineColor"
                    :base-color="phoneBtnSpec.baseColor"
                    :intensity="1.1"
                    :shine-size="14"
                    :shine-fade="42"
                    :thickness="1.15"
                    follow-mouse
                    :auto-animate="true"
                    @click="togglePhoneReveal"
                  >
                    {{ contactBtnLabel }}
                  </SpecularButton>
                </template>
                <template v-else>
                  <button type="button" class="footer-btn-fallback" @click="openGithub">
                    GitHub · {{ AUTHOR_PROFILE.githubLabel }}
                  </button>
                  <button type="button" class="footer-btn-fallback" @click="togglePhoneReveal">
                    {{ contactBtnLabel }}
                  </button>
                </template>
              </div>

              <Transition name="phone-drawer">
                <div v-if="showPhone" class="footer-phone-row" role="region" aria-label="作者手机号">
                  <span class="footer-phone-row__label">联系电话</span>
                  <a class="footer-phone-row__num" :href="`tel:${AUTHOR_PROFILE.phone}`">
                    {{ AUTHOR_PROFILE.phone }}
                  </a>
                  <button type="button" class="footer-phone-row__copy" @click="copyPhone">
                    {{ copied ? '已复制 ✓' : '复制号码' }}
                  </button>
                </div>
              </Transition>
            </div>
          </BorderGlow>
        </div>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.home-showcase {
  /* 100% 不透明实色基座，确保下滑后完全挡住首屏 fixed 的 AeroShards 背景 */
  --apple-bg: #07060c;
  --apple-surface: #0e0e14;
  --apple-surface-elevated: #16161f;
  --apple-hairline: rgba(255, 255, 255, 0.09);
  --apple-hairline-strong: rgba(255, 255, 255, 0.18);
  --apple-ink: #f5f5f7;
  --apple-sub: #a1a1aa;
  --apple-muted: #71717a;
  --apple-accent: #c084fc;
  --apple-cta-bg: #f5f5f7;
  --apple-cta-ink: #050507;
  --apple-headline-grad: linear-gradient(180deg, #ffffff 18%, #a1a1aa 100%);

  width: calc(100% + 40px);
  margin-left: -20px;
  margin-right: -20px;
  margin-bottom: -40px;
  overflow-x: clip;
  justify-self: stretch;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  color: var(--apple-ink);
}

.home-showcase[data-showcase-theme='light'] {
  --apple-bg: #f6f6fa;
  --apple-surface: #ffffff;
  --apple-surface-elevated: #ffffff;
  --apple-hairline: rgba(0, 0, 0, 0.08);
  --apple-hairline-strong: rgba(0, 0, 0, 0.16);
  --apple-ink: #1d1d1f;
  --apple-sub: #52525b;
  --apple-muted: #71717a;
  --apple-accent: #6d28d9;
  --apple-cta-bg: #1d1d1f;
  --apple-cta-ink: #ffffff;
  --apple-headline-grad: linear-gradient(180deg, #1d1d1f 25%, #424245 100%);
}

.scroll-cue-wrap {
  display: flex;
  justify-content: center;
  margin-top: -110px;
  margin-bottom: 18px;
  padding: 0 16px;
  position: relative;
  z-index: 2;
}

.scroll-cue {
  appearance: none;
  border: none;
  background: transparent;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 6px 14px;
  color: var(--text-secondary);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.16em;
  cursor: pointer;
  opacity: 0.78;
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.scroll-cue:hover {
  opacity: 1;
  transform: translateY(2px);
}

.scroll-cue__chevron {
  animation: apple-chevron 2.2s cubic-bezier(0.45, 0, 0.55, 1) infinite;
}

@keyframes apple-chevron {
  0%,
  100% {
    transform: translateY(0);
    opacity: 0.55;
  }
  50% {
    transform: translateY(5px);
    opacity: 1;
  }
}

.cinema-curtain {
  width: 100%;
  height: 112px;
  pointer-events: none;
  background: linear-gradient(
    180deg,
    transparent 0%,
    color-mix(in srgb, var(--apple-bg) 82%, transparent) 62%,
    var(--apple-bg) 100%
  );
}

.cinema-body {
  width: 100%;
  background-color: var(--apple-bg);
  position: relative;
  z-index: 2;
  transition: background-color 0.35s ease;
}

.chapter-rail {
  position: fixed;
  right: 26px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 40;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 12px;
}

.rail-item {
  appearance: none;
  position: relative;
  border: none;
  background: transparent;
  height: 18px;
  padding: 0 4px;
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  cursor: pointer;
}

.rail-tick {
  width: 14px;
  height: 2px;
  border-radius: 999px;
  background: var(--apple-muted);
  opacity: 0.45;
  transition: width 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease, background 0.25s ease;
}

.rail-item:hover .rail-tick,
.rail-item.is-active .rail-tick {
  width: 26px;
  opacity: 1;
  background: var(--apple-ink);
}

.rail-label {
  position: absolute;
  right: calc(100% + 10px);
  white-space: nowrap;
  padding: 4px 10px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 500;
  letter-spacing: 0.04em;
  background: var(--apple-surface-elevated);
  color: var(--apple-ink);
  border: 1px solid var(--apple-hairline-strong);
  opacity: 0;
  transform: translateX(6px);
  pointer-events: none;
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.rail-item:hover .rail-label,
.rail-item:focus-visible .rail-label {
  opacity: 1;
  transform: translateX(0);
}

/* ========== 页面最底部页脚 ========== */
.site-footer {
  width: 100%;
  border-top: 1px solid var(--apple-hairline);
  background-color: var(--apple-bg);
  padding: 36px 28px 52px;
  box-sizing: border-box;
}

.site-footer__container {
  max-width: 1140px;
  margin: 0 auto;
}

:deep(.footer-glow-bar) {
  width: 100%;
}

.site-footer__inner {
  padding: 20px 28px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.site-footer__brand {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.brand-line {
  display: flex;
  align-items: center;
  gap: 10px;
}

.brand-logo {
  font-size: 17px;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--apple-ink);
}

.brand-sep {
  color: var(--apple-muted);
}

.brand-author {
  font-size: 16px;
  font-weight: 700;
  color: var(--apple-accent);
}

.brand-school {
  margin: 0;
  font-size: 13.5px;
  color: var(--apple-sub);
}

.site-footer__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
  min-height: 40px;
}

.footer-btn-fallback {
  appearance: none;
  border: 1px solid var(--apple-hairline-strong);
  background: var(--apple-surface-elevated);
  color: var(--apple-ink);
  border-radius: 999px;
  padding: 10px 22px;
  font: inherit;
  font-size: 0.85rem;
  font-weight: 500;
  cursor: pointer;
}

.footer-phone-row {
  width: 100%;
  padding: 12px 18px;
  border-radius: 14px;
  background: var(--apple-surface-elevated);
  border: 1px solid var(--apple-hairline-strong);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.footer-phone-row__label {
  font-size: 12.5px;
  color: var(--apple-muted);
}

.footer-phone-row__num {
  font-size: 17px;
  font-weight: 700;
  letter-spacing: 0.06em;
  font-variant-numeric: tabular-nums;
  color: var(--apple-ink);
  text-decoration: none;
  margin-right: auto;
  margin-left: 10px;
}

.footer-phone-row__num:hover {
  text-decoration: underline;
}

.footer-phone-row__copy {
  appearance: none;
  border: 1px solid var(--apple-hairline-strong);
  background: var(--apple-surface);
  color: var(--apple-ink);
  border-radius: 999px;
  padding: 6px 14px;
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.15s ease, opacity 0.18s ease;
}

.footer-phone-row__copy:hover {
  opacity: 0.9;
}

.footer-phone-row__copy:active {
  transform: scale(0.96);
}

.phone-drawer-enter-active,
.phone-drawer-leave-active {
  transition: opacity 0.22s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

.phone-drawer-enter-from,
.phone-drawer-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@media (max-width: 1220px) {
  .chapter-rail {
    display: none;
  }
}

@media (max-width: 767px) {
  .scroll-cue-wrap {
    margin-top: -90px;
  }
  .cinema-curtain {
    height: 84px;
  }
  .site-footer {
    padding: 28px 18px 44px;
  }
  .site-footer__inner {
    flex-direction: column;
    align-items: stretch;
    text-align: center;
    padding: 18px 16px;
  }
  .brand-line {
    justify-content: center;
  }
  .site-footer__actions {
    justify-content: center;
  }
}

@media (prefers-reduced-motion: reduce) {
  .scroll-cue__chevron {
    animation: none;
  }
  .scroll-cue,
  .rail-tick,
  .rail-label {
    transition: none;
  }
}
</style>
