<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import JellyRadio, { type JellyRadioItem } from '../components/JellyRadio.vue'
import SpecularButton from '../components/button/SpecularButton.vue'
import { useMinimalMode } from '../composables/useMinimalMode'
import { usePetSize } from '../composables/usePetSize'
import { useUserAvatar } from '../composables/useUserAvatar'
import { prefetchTopModule } from '../router'
import { useAuthStore } from '../stores/auth'

const props = defineProps<{
  theme: 'light' | 'dark'
}>()

const emit = defineEmits<{
  (e: 'toggle-theme'): void
}>()

const router = useRouter()
const route = useRoute()

type NavItem = Extract<JellyRadioItem, { value: string }>

const navigationItems: NavItem[] = [
  { value: '/', label: '首页' },
  { value: '/user', label: '用户' },
  { value: '/practice', label: '刷题' },
  { value: '/ai', label: 'AI' },
  { value: '/community', label: '圈子' },
  { value: '/message-wall', label: '留言墙' },
]

const activePath = computed(() =>
  navigationItems.find(item => route.path === item.value || route.path.startsWith(`${item.value}/`))?.value
    ?? '/',
)

const navigateTo = (path: string) => {
  mobileMenuOpen.value = false
  if (path !== route.path) router.push(path)
}

/** 鼠标悬停或键盘聚焦导航项时，静默预热对应顶层模块异步分包 */
const onNavIntent = (event: Event) => {
  const target = event.target as HTMLElement | null
  const btn = target?.closest('button[role="radio"]')
  if (!btn || !btn.parentElement) return
  const buttons = Array.from(btn.parentElement.querySelectorAll('button[role="radio"]'))
  const idx = buttons.indexOf(btn)
  const item = navigationItems[idx]
  if (item) prefetchTopModule(item.value)
}

const auth = useAuthStore()
const { petHidden, togglePetHidden } = usePetSize()
const { avatarObjectUrl, avatarBroken, markUserAvatarBroken } = useUserAvatar()
const hasAvatarPhoto = computed(() => Boolean(avatarObjectUrl.value) && !avatarBroken.value)

// ========== 极简模式开关与排除页提示 ==========
const { minimalPreference, isExcludedRoute, isMinimalActive, toggleMinimalMode } = useMinimalMode()
const excludedNotice = ref<string | null>(null)
let noticeTimer: ReturnType<typeof setTimeout> | null = null

const minimalTooltip = computed(() => {
  if (!minimalPreference.value) {
    return '开启极简模式（去背景、减少按钮，保留全部功能）'
  }
  if (isExcludedRoute.value) {
    return '极简模式已开启（首页 / 登录 / 留言墙保持原视觉，切至刷题/AI/用户/圈子生效）'
  }
  return '关闭极简模式，恢复完整视觉'
})

function onToggleMinimal(): void {
  const next = toggleMinimalMode()
  if (noticeTimer) {
    clearTimeout(noticeTimer)
    noticeTimer = null
  }
  if (next && isExcludedRoute.value) {
    excludedNotice.value = '已开启极简模式，将在刷题 / AI / 用户 / 圈子页生效'
    noticeTimer = setTimeout(() => {
      excludedNotice.value = null
      noticeTimer = null
    }, 2800)
  } else {
    excludedNotice.value = null
  }
}

// ========== 响应式断点和移动端抽屉 ==========
const mobileMenuOpen = ref(false)
const isTabletViewport = ref(false)
let tabletMq: MediaQueryList | null = null

function syncViewport(): void {
  if (typeof window === 'undefined') return
  isTabletViewport.value = window.innerWidth >= 768 && window.innerWidth < 1024
  if (window.innerWidth >= 768 && mobileMenuOpen.value) {
    mobileMenuOpen.value = false
  }
}

function onWindowKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape' && mobileMenuOpen.value) {
    mobileMenuOpen.value = false
  }
}

watch(
  () => route.fullPath,
  () => {
    mobileMenuOpen.value = false
    if (!isExcludedRoute.value) {
      excludedNotice.value = null
    }
  },
)

onMounted(() => {
  syncViewport()
  if (typeof window !== 'undefined') {
    tabletMq = window.matchMedia('(min-width: 768px) and (max-width: 1023px)')
    tabletMq.addEventListener?.('change', syncViewport)
    window.addEventListener('resize', syncViewport, { passive: true })
    window.addEventListener('keydown', onWindowKeydown)
  }
})

onBeforeUnmount(() => {
  if (noticeTimer) {
    clearTimeout(noticeTimer)
    noticeTimer = null
  }
  tabletMq?.removeEventListener?.('change', syncViewport)
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', syncViewport)
    window.removeEventListener('keydown', onWindowKeydown)
  }
})

const toggleFullscreen = () => {
  mobileMenuOpen.value = false
  if (typeof document === 'undefined') return
  if (!document.fullscreenElement) {
    void document.documentElement.requestFullscreen?.().catch(() => {})
  } else {
    void document.exitFullscreen?.().catch(() => {})
  }
}

const goLogin = () => {
  mobileMenuOpen.value = false
  if (route.path !== '/login') router.push('/login')
}

const signOut = async () => {
  mobileMenuOpen.value = false
  await auth.logout()
  if (route.path !== '/login') router.replace('/login')
}

// ========== SpecularButton 黑白主题配色 ==========
const specularProps = computed(() => {
  if (props.theme === 'light') {
    return {
      tint: '#000000',
      textColor: '#ffffff',
      lineColor: '#ffffff',
      baseColor: '#18181b',
      backgroundColor: '#18181b',
    }
  } else {
    return {
      tint: '#ffffff',
      textColor: '#09090b',
      lineColor: '#18181b',
      baseColor: '#fafafa',
      backgroundColor: '#fafafa',
    }
  }
})
</script>

<template>
  <header class="app-header glass" :class="{ 'is-minimal': isMinimalActive }">
    <div class="header-container">
      <button type="button" class="logo" aria-label="返回首页" @click="navigateTo('/')">
        EZ-Up
      </button>

      <!-- 桌面/平板导航：极简态使用直白扁平标签，正常态使用 JellyRadio -->
      <nav v-if="isMinimalActive" class="minimal-nav" aria-label="主导航">
        <button
          v-for="item in navigationItems"
          :key="item.value"
          type="button"
          class="minimal-nav-btn"
          :class="{ 'is-active': activePath === item.value }"
          :aria-current="activePath === item.value ? 'page' : undefined"
          @pointerenter="prefetchTopModule(item.value)"
          @click="navigateTo(item.value)"
        >
          {{ item.label }}
        </button>
      </nav>

      <div v-else class="nav-wrapper" @pointerover="onNavIntent" @focusin="onNavIntent">
        <JellyRadio
          :items="navigationItems"
          :value="activePath"
          aria-label="主导航"
          :size="isTabletViewport ? 'sm' : 'md'"
          :gap="isTabletViewport ? 4 : 8"
          :radius="10"
          chip-color="transparent"
          active-color="var(--primary-500)"
          text-color="var(--text-primary)"
          active-text-color="var(--primary-contrast)"
          :swell="0.2"
          :barge="4"
          :jelly="1"
          @change="navigateTo"
        />
      </div>

      <div class="actions">
        <!-- 极简模式切换按钮（全端常驻一眼可见） -->
        <button
          type="button"
          class="minimal-toggle glass-lite"
          :class="{ 'is-active': minimalPreference }"
          :aria-pressed="minimalPreference"
          :aria-label="minimalTooltip"
          :title="minimalTooltip"
          @click="onToggleMinimal"
        >
          <svg
            class="icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
            <path d="M8 9.5h8" />
            <path d="M8 14h5" />
          </svg>
          <span class="minimal-toggle-text">极简</span>
        </button>

        <!-- 桌宠开关：桌面/平板且非极简态显示（极简态已自动隐藏桌宠） -->
        <button
          v-if="!isMinimalActive"
          type="button"
          class="icon-btn glass-lite desktop-only"
          :class="{ 'is-muted': petHidden }"
          :aria-label="petHidden ? '显示桌宠' : '隐藏桌宠'"
          :aria-pressed="!petHidden"
          :title="petHidden ? '显示桌宠' : '隐藏桌宠'"
          @click="togglePetHidden"
        >
          <svg
            class="icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M5 10V5.5L8.6 8.1a8.2 8.2 0 0 1 6.8 0L19 5.5V10c0 4.6-3 8.5-7 8.5S5 14.6 5 10Z" />
            <template v-if="!petHidden">
              <circle cx="9.4" cy="12.2" r="0.95" fill="currentColor" stroke="none" />
              <circle cx="14.6" cy="12.2" r="0.95" fill="currentColor" stroke="none" />
            </template>
            <path v-else d="M3.5 3.5 20.5 20.5" />
          </svg>
        </button>

        <button
          type="button"
          class="icon-btn glass-lite desktop-only"
          aria-label="全屏"
          title="全屏切换"
          @click="toggleFullscreen"
        >
          ⛶
        </button>

        <button
          type="button"
          class="icon-btn glass-lite"
          :aria-label="theme === 'light' ? '切换到暗色模式' : '切换到亮色模式'"
          :title="theme === 'light' ? '切换到暗色模式' : '切换到亮色模式'"
          @click="emit('toggle-theme')"
        >
          <svg
            v-if="theme === 'light'"
            class="icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
          </svg>
          <svg
            v-else
            class="icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
          </svg>
        </button>

        <template v-if="auth.isLoggedIn">
          <button
            type="button"
            class="user-chip glass-lite desktop-only"
            :title="auth.userName"
            @pointerenter="prefetchTopModule('/user')"
            @click="navigateTo('/user')"
          >
            <span class="user-avatar" :class="{ 'has-photo': hasAvatarPhoto }" aria-hidden="true">
              <img
                v-if="hasAvatarPhoto"
                :src="avatarObjectUrl!"
                :alt="auth.userName"
                class="user-avatar-img"
                @error="markUserAvatarBroken"
              />
              <template v-else>{{ auth.userName.slice(0, 1).toUpperCase() }}</template>
            </span>
            <span class="user-name">{{ auth.userName }}</span>
          </button>
          <button
            type="button"
            class="icon-btn glass-lite desktop-only"
            aria-label="退出登录"
            title="退出登录"
            @click="signOut"
          >
            <svg
              class="icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="m16 17 5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
          </button>
        </template>

        <template v-else>
          <button
            v-if="isMinimalActive"
            type="button"
            class="minimal-login-btn desktop-only"
            @pointerenter="prefetchTopModule('/login')"
            @click="goLogin"
          >
            登录
          </button>
          <SpecularButton
            v-else
            class="desktop-only"
            size="sm"
            :radius="40"
            :tint="specularProps.tint"
            :tint-opacity="1"
            :blur="3"
            :text-color="specularProps.textColor"
            :line-color="specularProps.lineColor"
            :base-color="specularProps.baseColor"
            :intensity="1"
            :shine-size="12"
            :shine-fade="40"
            :thickness="1"
            :speed="0.35"
            follow-mouse
            :proximity="250"
            :auto-animate="false"
            :background-color="specularProps.backgroundColor"
            @pointerenter="prefetchTopModule('/login')"
            @click="goLogin"
          >
            登录
          </SpecularButton>
        </template>

        <!-- 手机端菜单按钮 -->
        <button
          type="button"
          class="icon-btn glass-lite mobile-menu-btn"
          :aria-expanded="mobileMenuOpen"
          aria-label="打开导航菜单"
          @click="mobileMenuOpen = !mobileMenuOpen"
        >
          <svg
            v-if="!mobileMenuOpen"
            class="icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.9"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
          <svg
            v-else
            class="icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.9"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
    </div>

    <!-- 在首页/登录/留言墙开启极简模式时的轻提示 -->
    <Transition name="notice-fade">
      <div v-if="excludedNotice" class="minimal-notice" role="status" aria-live="polite">
        {{ excludedNotice }}
      </div>
    </Transition>
  </header>

  <!-- 手机端抽屉导航（<768px） -->
  <Transition name="mobile-drawer">
    <div v-if="mobileMenuOpen" class="mobile-drawer-backdrop" @click="mobileMenuOpen = false">
      <div
        class="mobile-drawer"
        :class="{ 'is-minimal': isMinimalActive }"
        role="dialog"
        aria-label="移动端主菜单"
        @click.stop
      >
        <nav class="mobile-drawer-nav" aria-label="主导航">
          <button
            v-for="item in navigationItems"
            :key="item.value"
            type="button"
            class="mobile-nav-link"
            :class="{ 'is-active': activePath === item.value }"
            @click="navigateTo(item.value)"
          >
            <span>{{ item.label }}</span>
            <span v-if="activePath === item.value" class="mobile-nav-dot" aria-hidden="true" />
          </button>
        </nav>

        <div class="mobile-drawer-divider" />

        <div class="mobile-drawer-tools">
          <button
            v-if="!isMinimalActive"
            type="button"
            class="mobile-tool-btn"
            @click="togglePetHidden"
          >
            {{ petHidden ? '显示桌宠' : '隐藏桌宠' }}
          </button>
          <button type="button" class="mobile-tool-btn" @click="toggleFullscreen">
            全屏切换
          </button>
          <template v-if="auth.isLoggedIn">
            <button type="button" class="mobile-tool-btn" @click="navigateTo('/user')">
              个人中心（{{ auth.userName }}）
            </button>
            <button type="button" class="mobile-tool-btn is-danger" @click="signOut">
              退出登录
            </button>
          </template>
          <button v-else type="button" class="mobile-tool-btn is-primary" @click="goLogin">
            登录 / 注册
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.app-header {
  position: fixed;
  top: 24px;
  left: 50%;
  transform: translateX(-50%);
  width: min(92vw, 960px);
  height: 60px;
  border-radius: 999px;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
}

.app-header.is-minimal {
  top: 0;
  left: 0;
  transform: none;
  width: 100%;
  max-width: none;
  height: 56px;
  border-radius: 0;
  background: var(--bg-elevated) !important;
  border: none !important;
  border-bottom: 1px solid var(--min-border) !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

.header-container {
  width: 100%;
  padding: 0 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
}

.app-header.is-minimal .header-container {
  max-width: 1440px;
  padding: 0 20px;
}

.logo {
  appearance: none;
  border: none;
  background: transparent;
  font: inherit;
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
  white-space: nowrap;
  padding: 4px 6px;
  cursor: pointer;
  flex-shrink: 0;
}

.nav-wrapper {
  flex: 1;
  min-width: 0;
  display: flex;
  justify-content: center;
  overflow-x: auto;
  scrollbar-width: none;
}
.nav-wrapper::-webkit-scrollbar {
  display: none;
}

/* 极简态直白扁平导航 */
.minimal-nav {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: safe center;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;
}

.minimal-nav::-webkit-scrollbar {
  display: none;
}

.minimal-nav-btn {
  appearance: none;
  border: none;
  background: transparent;
  height: 34px;
  padding: 0 12px;
  border-radius: 7px;
  color: var(--text-secondary);
  font: inherit;
  font-size: 13.5px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.minimal-nav-btn:hover {
  background: var(--min-surface-hover);
  color: var(--text-primary);
}

.minimal-nav-btn.is-active {
  background: var(--min-accent-soft);
  color: var(--text-primary);
  font-weight: 600;
}

.actions {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
}

.minimal-toggle {
  appearance: none;
  height: 34px;
  padding: 0 11px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
  color: var(--text-primary);
  transition: background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease, transform 0.16s ease;
}

.app-header.is-minimal .minimal-toggle {
  border-radius: 8px;
}

.minimal-toggle:hover {
  background: var(--glass-bg-hover);
}

.minimal-toggle.is-active {
  background: var(--primary-500) !important;
  color: var(--primary-contrast) !important;
  border-color: var(--primary-500) !important;
}

.minimal-toggle .icon {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
}

.minimal-login-btn {
  appearance: none;
  height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid var(--min-accent);
  background: var(--min-accent);
  color: var(--min-accent-contrast);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.icon-btn {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-size: 14px;
  outline: none;
  border: none;
  color: var(--text-primary);
  background: transparent;
  transition: all 0.2s ease;
  flex-shrink: 0;
}

.app-header.is-minimal .icon-btn {
  border-radius: 8px;
}

.icon-btn:hover {
  background: var(--glass-bg-hover);
  transform: scale(1.04);
}

.app-header.is-minimal .icon-btn:hover {
  transform: none;
}

.icon-btn.is-muted {
  opacity: 0.56;
}
.icon-btn.is-muted:hover {
  opacity: 1;
}
.icon-btn:focus-visible,
.minimal-toggle:focus-visible {
  outline: 2px solid var(--glass-border-strong);
  outline-offset: 2px;
}
.icon-btn .icon {
  width: 16px;
  height: 16px;
}

.user-chip {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 34px;
  padding: 0 12px 0 4px;
  border-radius: 999px;
  color: var(--text-primary);
  cursor: pointer;
}

.app-header.is-minimal .user-chip {
  border-radius: 8px;
}

.user-chip:hover {
  background: var(--glass-bg-hover);
  border-color: var(--glass-border-strong);
}

.user-avatar {
  width: 26px;
  height: 26px;
  flex-shrink: 0;
  border-radius: 50%;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
  background: var(--primary-500);
  color: var(--primary-contrast);
}

.user-avatar.has-photo {
  background: transparent;
}

.user-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.user-name {
  max-width: 108px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
}

.mobile-menu-btn {
  display: none;
}

/* 排除页切换极简提示气泡 */
.minimal-notice {
  position: absolute;
  top: calc(100% + 10px);
  right: 14px;
  max-width: min(340px, calc(100vw - 24px));
  padding: 8px 14px;
  border-radius: 10px;
  border: 1px solid var(--glass-border-strong);
  background: var(--bg-elevated);
  color: var(--text-primary);
  font-size: 12.5px;
  line-height: 1.45;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.16);
  pointer-events: none;
  z-index: 120;
}

.notice-fade-enter-active,
.notice-fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.notice-fade-enter-from,
.notice-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

/* 手机抽屉菜单 */
.mobile-drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 95;
  background: rgba(0, 0, 0, 0.36);
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: 72px 12px 16px;
}

.mobile-drawer {
  width: 100%;
  max-width: 420px;
  max-height: calc(100vh - 88px);
  max-height: calc(100dvh - 88px);
  overflow-y: auto;
  overscroll-behavior: contain;
  border-radius: 16px;
  border: 1px solid var(--glass-border-strong);
  background: var(--bg-elevated);
  color: var(--text-primary);
  padding: 12px;
  box-shadow: 0 20px 44px rgba(0, 0, 0, 0.28);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.mobile-drawer.is-minimal {
  margin-top: -12px;
  border-radius: 12px;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.12);
}

.mobile-drawer-nav {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.mobile-nav-link {
  appearance: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--glass-border);
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}

.mobile-nav-link.is-active {
  background: var(--primary-500);
  border-color: var(--primary-500);
  color: var(--primary-contrast);
  font-weight: 600;
}

.mobile-nav-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.mobile-drawer-divider {
  height: 1px;
  background: var(--divider);
}

.mobile-drawer-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.mobile-tool-btn {
  appearance: none;
  flex: 1 1 calc(50% - 4px);
  min-width: 120px;
  max-width: 100%;
  padding: 9px 12px;
  border-radius: 9px;
  border: 1px solid var(--glass-border-strong);
  background: transparent;
  color: var(--text-primary);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mobile-tool-btn.is-primary {
  background: var(--primary-500);
  border-color: var(--primary-500);
  color: var(--primary-contrast);
  font-weight: 600;
}

.mobile-tool-btn.is-danger {
  color: #dc2626;
}

.mobile-drawer-enter-active,
.mobile-drawer-leave-active {
  transition: opacity 0.18s ease;
}

.mobile-drawer-enter-from,
.mobile-drawer-leave-to {
  opacity: 0;
}

/* 平板与浏览器半屏分屏（768px - 1023px） */
@media (max-width: 1023px) and (min-width: 768px) {
  .app-header:not(.is-minimal) {
    top: 16px;
    width: min(96vw, 940px);
    height: 56px;
  }
  .header-container {
    padding: 0 10px;
    gap: 6px;
  }
  .logo {
    font-size: 15px;
    padding: 4px;
  }
  .actions {
    gap: 5px;
  }
  .minimal-toggle {
    width: 34px;
    padding: 0;
    justify-content: center;
    font-size: 12px;
  }
  .minimal-toggle-text {
    display: none;
  }
  .minimal-nav-btn {
    padding: 0 9px;
    font-size: 13px;
  }
  .user-name {
    display: none;
  }
  .user-chip {
    padding: 0 4px;
  }
}

/* 手机竖屏（< 768px） */
@media (max-width: 767px) {
  .app-header:not(.is-minimal) {
    top: 10px;
    width: calc(100vw - 20px);
    max-width: none;
    height: 52px;
  }
  .app-header.is-minimal .header-container {
    padding: 0 12px;
  }
  .header-container {
    padding: 0 10px;
  }
  .nav-wrapper,
  .minimal-nav,
  .desktop-only {
    display: none !important;
  }
  .mobile-menu-btn {
    display: flex;
  }
  .minimal-toggle {
    height: 32px;
    padding: 0 10px;
    font-size: 12px;
  }
  .icon-btn {
    width: 32px;
    height: 32px;
  }
  .minimal-notice {
    right: 8px;
    left: 8px;
    max-width: none;
    text-align: center;
  }
}
</style>
