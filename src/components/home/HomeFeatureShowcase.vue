<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import type { Theme } from '../../composables/useTheme'
import ApplePillButton from './ApplePillButton.vue'
import { AUTHOR_PROFILE, SHOWCASE_ACTS } from './homeShowcaseData'
import { useApplePageChrome, useAppleScrollReveal } from './useAppleScrollReveal'
import { useActiveSection } from './useViewportActivation'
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

const progressBarRef = ref<HTMLElement | null>(null)
const railRef = ref<HTMLElement | null>(null)
const scrollCueRef = ref<HTMLElement | null>(null)
const footerRef = ref<HTMLElement | null>(null)

useApplePageChrome({
  progressBarRef,
  railRef,
  scrollCueRef,
})
useAppleScrollReveal(footerRef, 1)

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

onBeforeUnmount(() => {
  if (copyTimer) {
    clearTimeout(copyTimer)
    copyTimer = null
  }
})
</script>

<template>
  <div class="home-showcase" :data-showcase-theme="theme">
    <!-- 顶部 2px 苹果风流光阅读进度丝（纯 scale3d 合成层，零重排） -->
    <div class="scroll-progress-track" aria-hidden="true">
      <div ref="progressBarRef" class="scroll-progress-fill" />
    </div>

    <div ref="scrollCueRef" class="scroll-cue-wrap">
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

    <!-- 渐入纯实色底幕：下滑后 100% 遮挡首屏固定 AeroShards 背景，平滑转场至沉浸影院画布 -->
    <div class="cinema-curtain" aria-hidden="true" />

    <div class="cinema-body">
      <nav ref="railRef" class="chapter-rail" aria-label="首页功能章节导航">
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

      <!-- 页面最底部页脚：纯 CSS 精密金属描边卡片（零 WebGL 上下文） -->
      <footer ref="footerRef" class="site-footer">
        <div class="site-footer__container" data-apple-motion="footer">
          <div class="footer-surface">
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
                <ApplePillButton
                  :theme="theme"
                  variant="primary"
                  size="sm"
                  :accent-color="theme === 'dark' ? '#a855f7' : '#6d28d9'"
                  @click="openGithub"
                >
                  GitHub · {{ AUTHOR_PROFILE.githubLabel }}
                </ApplePillButton>

                <ApplePillButton
                  :theme="theme"
                  variant="ghost"
                  size="sm"
                  :accent-color="theme === 'dark' ? '#38bdf8' : '#7c3aed'"
                  @click="togglePhoneReveal"
                >
                  {{ contactBtnLabel }}
                </ApplePillButton>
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
          </div>
        </div>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.home-showcase {
  /* Apple 官网级深空曜黑 / 廊白双主题基座，100% 不透明以完全遮挡首屏固定画布 */
  --apple-bg: #050507;
  --apple-surface: #0c0c11;
  --apple-surface-elevated: #14141d;
  --apple-hairline: rgba(255, 255, 255, 0.08);
  --apple-hairline-strong: rgba(255, 255, 255, 0.17);
  --apple-specular: rgba(255, 255, 255, 0.12);
  --apple-ink: #f5f5f7;
  --apple-sub: #a1a1aa;
  --apple-muted: #71717a;
  --apple-accent: #c084fc;
  --apple-cta-bg: #f5f5f7;
  --apple-cta-ink: #050507;
  --apple-headline-grad: linear-gradient(180deg, #ffffff 18%, #a1a1aa 100%);
  --apple-card-shadow: 0 24px 54px -28px rgba(0, 0, 0, 0.85);

  width: 100%;
  margin: 0;
  overflow-x: clip;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  color: var(--apple-ink);
}

.home-showcase[data-showcase-theme='light'] {
  --apple-bg: #f5f5f7;
  --apple-surface: #ffffff;
  --apple-surface-elevated: #ffffff;
  --apple-hairline: rgba(0, 0, 0, 0.07);
  --apple-hairline-strong: rgba(0, 0, 0, 0.14);
  --apple-specular: rgba(255, 255, 255, 0.96);
  --apple-ink: #1d1d1f;
  --apple-sub: #515154;
  --apple-muted: #6e6e73;
  --apple-accent: #6d28d9;
  --apple-cta-bg: #1d1d1f;
  --apple-cta-ink: #ffffff;
  --apple-headline-grad: linear-gradient(180deg, #1d1d1f 25%, #424245 100%);
  --apple-card-shadow: 0 22px 48px -28px rgba(15, 23, 42, 0.18);
}

.scroll-progress-track {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  z-index: 108;
  pointer-events: none;
}

.scroll-progress-fill {
  width: 100%;
  height: 100%;
  transform-origin: 0% 50%;
  transform: scale3d(0, 1, 1);
  opacity: 0;
  background: linear-gradient(90deg, #a855f7 0%, #38bdf8 52%, #818cf8 100%);
  transition: opacity 0.25s ease;
}

.scroll-cue-wrap {
  display: flex;
  justify-content: center;
  margin-top: clamp(-68px, -7vh, -44px);
  margin-bottom: 12px;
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
  opacity: 0.8;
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
  height: 120px;
  pointer-events: none;
  background: linear-gradient(
    180deg,
    transparent 0%,
    color-mix(in srgb, var(--apple-bg) 78%, transparent) 58%,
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
  transform: translate3d(14px, -50%, 0);
  opacity: 0;
  pointer-events: none;
  z-index: 40;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 12px;
  padding: 12px 8px;
  border-radius: 999px;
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
  opacity: 0.42;
  transition:
    width 0.32s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.25s ease,
    background-color 0.25s ease;
}

.rail-item:hover .rail-tick,
.rail-item.is-active .rail-tick {
  width: 28px;
  opacity: 1;
  background: var(--apple-ink);
}

.rail-item.is-active .rail-tick {
  background: linear-gradient(90deg, var(--apple-accent), var(--apple-ink));
}

.rail-label {
  position: absolute;
  right: calc(100% + 10px);
  white-space: nowrap;
  padding: 5px 11px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 500;
  letter-spacing: 0.04em;
  background: var(--apple-surface-elevated);
  color: var(--apple-ink);
  border: 1px solid var(--apple-hairline-strong);
  box-shadow: 0 8px 24px -10px rgba(0, 0, 0, 0.4);
  opacity: 0;
  transform: translateX(6px);
  pointer-events: none;
  transition: opacity 0.2s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.rail-item:hover .rail-label,
.rail-item:focus-visible .rail-label {
  opacity: 1;
  transform: translateX(0);
}

/* ========== 页面最底部页脚 ========== */
.site-footer {
  width: 100%;
  position: relative;
  border-top: 1px solid var(--apple-hairline);
  background-color: var(--apple-bg);
  padding: 40px 28px 56px;
  box-sizing: border-box;
}

.site-footer__container {
  max-width: 1140px;
  margin: 0 auto;
}

.footer-surface {
  position: relative;
  width: 100%;
  border-radius: 24px;
  background: var(--apple-surface);
  border: 1px solid var(--apple-hairline-strong);
  box-shadow:
    inset 0 1px 0 var(--apple-specular),
    var(--apple-card-shadow);
  transition: border-color 0.28s ease;
}

.footer-surface:hover {
  border-color: color-mix(in srgb, var(--apple-accent) 42%, var(--apple-hairline-strong));
}

.site-footer__inner {
  padding: 22px 30px;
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
  gap: 14px;
  min-height: 38px;
}

.footer-phone-row {
  width: 100%;
  padding: 12px 18px;
  border-radius: 14px;
  background: var(--apple-surface-elevated);
  border: 1px solid var(--apple-hairline-strong);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 12px;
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
    margin-top: clamp(-54px, -6vh, -32px);
  }
  .cinema-curtain {
    height: 72px;
  }
  .site-footer {
    padding: 28px 16px 40px;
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
  .footer-phone-row {
    justify-content: center;
    padding: 12px 14px;
  }
  .footer-phone-row__num {
    margin: 0;
    font-size: 16px;
  }
}

@media (max-height: 680px) {
  .scroll-cue-wrap {
    margin-top: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .scroll-cue__chevron {
    animation: none;
  }
  .scroll-cue,
  .rail-tick,
  .rail-label,
  .footer-surface {
    transition: none;
  }
}
</style>
