<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AeroShards from '../../components/background/AeroShards.vue'
import LineSidebar from '../../components/bar/LineSidebar.vue'
import SpecularButton from '../../components/button/SpecularButton.vue'
import MinimalMoreMenu from '../../components/common/MinimalMoreMenu.vue'
import SubpageLoadingOverlay from '../../components/common/SubpageLoadingOverlay.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import BorderGlow from '../../components/vuebits/BorderGlow.vue'
import ConversationList from '../../components/AI/ConversationList.vue'
import { useMinimalMode } from '../../composables/useMinimalMode'
import { useTheme } from '../../composables/useTheme'
import { useChat } from '../../composables/useChat'
import { useAuthStore } from '../../stores/auth'

type NavItem = {
  key: string
  label: string
  icon: string
  to?: string
  external?: boolean
}

const theme = useTheme()
const { isMinimalActive } = useMinimalMode()
const collapsed = ref(false)
const route = useRoute()
const router = useRouter()
const chat = useChat()

const ICONS: Record<string, string> = {
  plus: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
  image: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="9" cy="9" r="1.8"/><path d="m21 15-3.6-3.6a2 2 0 0 0-2.8 0L6 21"/></svg>',
  plug: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/></svg>',
  database: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/><path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3"/></svg>',
  fileBank: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><path d="m9 15 2 2 4-4"/></svg>',
  circle: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
  help: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.2 9a3 3 0 0 1 5.7 1c0 2-3 2.5-3 4"/><path d="M12 17h.01"/></svg>',
  gear: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/></svg>',
  panel: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M9 3v18"/></svg>',
  history: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  external: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>'
}

const navItems: NavItem[] = [
  { key: 'chat',     label: 'New chat',              icon: 'plus',     to: '/ai' },
  { key: 'images',   label: 'Images',                icon: 'image',    to: '/ai/images' },
  { key: 'plugins',  label: 'Plugins',               icon: 'plug',     to: '/ai/plugins' },
  { key: 'rag',             label: 'RAG',                   icon: 'database', to: '/ai/rag' },
  { key: 'question-import', label: '智能导题',               icon: 'fileBank', to: '/ai/question-import' },
  { key: 'plans',    label: 'See plans and pricing', icon: 'circle',   external: true },
  { key: 'help',     label: 'Help',                  icon: 'help',     external: true },
  { key: 'settings', label: 'Settings',              icon: 'gear',     to: '/ai/settings' }
]

const coreNavItems = navItems.filter(item => !item.external)
const externalNavItems = navItems.filter(item => item.external)
const coreNavLabels = coreNavItems.map(item => item.label)

const MINIMAL_LABELS: Record<string, string> = {
  chat: '新建对话',
  images: '灵感画室',
  plugins: '扩展插件',
  rag: '个人知识库',
  'question-import': '智能导题',
  settings: '模型与设置',
  plans: '套餐说明',
  help: '帮助中心',
}

const minimalFeatureItems = computed(() =>
  ['images', 'question-import', 'rag', 'plugins', 'settings']
    .map(key => coreNavItems.find(item => item.key === key))
    .filter((item): item is NavItem => Boolean(item)),
)

const minimalMobileItems = computed(() =>
  ['chat', 'images', 'question-import', 'rag', 'plugins', 'settings']
    .map(key => coreNavItems.find(item => item.key === key))
    .filter((item): item is NavItem => Boolean(item)),
)

function displayLabel(item: NavItem): string {
  return isMinimalActive.value ? (MINIMAL_LABELS[item.key] ?? item.label) : item.label
}

const activeKey = computed(() => navItems.find(item => item.to === route.path)?.key ?? '')
const activeCoreIndex = computed(() => {
  const idx = coreNavItems.findIndex(item => item.to === route.path)
  return idx >= 0 ? idx : 0
})

const auth = useAuthStore()

/** 会话列表只属于对话模块：其它 /ai/* 页面挂着它没有意义。 */
const isChatRoute = computed(() => route.path === '/ai')
const showConversations = computed(() => isChatRoute.value && !collapsed.value && auth.isLoggedIn)
const mobileHistoryOpen = ref(false)

function openMobileHistory(): void {
  mobileHistoryOpen.value = true
  if (auth.isLoggedIn && !chat.conversations.value.length) {
    void chat.loadConversations()
  }
}

function selectMobileConversation(id: number): void {
  mobileHistoryOpen.value = false
  void chat.openConversation(id)
}

watch(
  () => route.path,
  () => {
    mobileHistoryOpen.value = false
  },
)

// 进 /ai 就把列表拉一次；Chat.vue 里每轮结束也会刷。空列表才拉，避免来回切页面就打接口。
watch(
  showConversations,
  visible => {
    if (visible && !chat.conversations.value.length) void chat.loadConversations()
  },
  { immediate: true }
)

const goLogin = () => {
  if (route.path !== '/login') router.push('/login')
}

const handleNav = (item: NavItem) => {
  if (item.external) {
    console.log('open external:', item.key)
    return
  }
  if (item.key === 'chat') {
    // 「New chat」是开一轮新的，不是重进页面：先清视图再跳，已经在 /ai 时也要有反应
    chat.newConversation()
    if (route.path !== '/ai') router.push('/ai')
    return
  }
  if (item.to && item.to !== route.path) router.push(item.to)
}

const onLineSidebarClick = (index: number) => {
  const target = coreNavItems[index]
  if (target) handleNav(target)
}

/** AI 工作室专属星穹靛青氛围背景：暗色曜石星穹 / 亮色雪花石膏冷银 */
const bgPalette = computed(() =>
  theme.value === 'dark'
    ? { background: '#060811', shard: '#4f46e5', accent: '#38bdf8' }
    : { background: '#f4f6fb', shard: '#94a3b8', accent: '#4f46e5' }
)

const sidebarPalette = computed(() =>
  theme.value === 'dark'
    ? { accent: '#818cf8', text: '#a1a1aa', marker: '#3f3f52' }
    : { accent: '#4f46e5', text: '#52525b', marker: '#cbd5e1' }
)

const brandShine = computed(() =>
  theme.value === 'dark'
    ? { color: '#e2e8f0', shineColor: '#818cf8' }
    : { color: '#111827', shineColor: '#4f46e5' }
)

const ctaGlow = computed(() =>
  theme.value === 'dark'
    ? { bg: '#0e1323', glowColor: '235 86 72', colors: ['#818cf8', '#38bdf8', '#c084fc'] }
    : { bg: '#ffffff', glowColor: '238 78 58', colors: ['#4f46e5', '#0284c7', '#7c3aed'] }
)

const loginSpecular = computed(() => {
  if (theme.value === 'light') {
    return {
      tint: '#18181b',
      textColor: '#ffffff',
      lineColor: '#818cf8',
      baseColor: '#18181b',
      backgroundColor: '#18181b',
    }
  }
  return {
    tint: '#ffffff',
    textColor: '#09090b',
    lineColor: '#818cf8',
    baseColor: '#fafafa',
    backgroundColor: '#fafafa',
  }
})
</script>

<template>
  <div
    class="chatgpt-shell ai-shell"
    :class="{
      collapsed,
      dark: theme === 'dark',
      'is-dark': theme === 'dark',
      'is-light': theme === 'light',
      'is-minimal': isMinimalActive,
    }"
  >
    <!-- AI 工作室专属 WebGL 棱镜流光氛围背景 + 柔和可读性压暗罩层（极简模式直接卸载） -->
    <div v-if="!isMinimalActive" class="ai-bg-stage" aria-hidden="true">
      <AeroShards
        :background-color="bgPalette.background"
        :shard-color="bgPalette.shard"
        :accent-color="bgPalette.accent"
        placement="right"
        flow="stream"
        material="chrome"
        detail="fine"
        interaction="none"
        :speed="0.2"
        :density="0.4"
        :glow="0.4"
        :bloom="0.22"
      />
    </div>
    <div v-if="!isMinimalActive" class="ai-bg-scrim" aria-hidden="true" />

    <!-- ===================== 侧边栏 ===================== -->
    <aside class="sidebar">
      <div class="sidebar-top">
        <div class="brand-row">
          <div v-if="!collapsed" class="brand-stack">
            <span v-if="!isMinimalActive" class="brand-eyebrow">NEURAL ATELIER</span>
            <span class="brand">
              <span v-if="isMinimalActive" class="brand-plain">AI 工作台</span>
              <ShinyText
                v-else
                text="EZ-AI"
                :color="brandShine.color"
                :shine-color="brandShine.shineColor"
                :speed="3.6"
                :spread="112"
              />
            </span>
          </div>
          <button
            class="icon-btn"
            type="button"
            aria-label="Toggle sidebar"
            :title="collapsed ? '展开侧边栏' : '收起侧边栏'"
            @click="collapsed = !collapsed"
          >
            <span v-html="ICONS.panel" />
          </button>
        </div>

        <!-- 极简模式桌面导航：醒目「+ 新建对话」+ 全中文直白功能清单 -->
        <div v-if="!collapsed && isMinimalActive" class="minimal-desktop-nav">
          <button
            type="button"
            class="min-new-chat-btn"
            @click="handleNav(navItems[0]!)"
          >
            <span class="nav-icon" v-html="ICONS.plus" />
            <span>新建对话</span>
          </button>

          <nav class="min-ai-list" aria-label="AI 功能导航">
            <button
              v-for="item in minimalFeatureItems"
              :key="item.key"
              type="button"
              class="min-ai-item"
              :class="{ 'is-active': activeKey === item.key }"
              @click="handleNav(item)"
            >
              <span class="nav-icon" v-html="ICONS[item.icon]" />
              <span class="nav-label">{{ displayLabel(item) }}</span>
            </button>
          </nav>

          <div class="min-ext-row">
            <MinimalMoreMenu label="其他" align="left" compact>
              <template #default="{ close }">
                <button
                  v-for="item in externalNavItems"
                  :key="item.key"
                  type="button"
                  class="min-menu-item"
                  @click="close(); handleNav(item)"
                >
                  <span>{{ displayLabel(item) }}</span>
                  <span class="min-menu-meta">↗</span>
                </button>
              </template>
            </MinimalMoreMenu>
          </div>
        </div>

        <!-- 桌面展开态：LineSidebar 磁吸刻度主导航 + 次级外部链接 -->
        <div v-else-if="!collapsed" class="desktop-nav">
          <div class="line-nav-wrap">
            <LineSidebar
              :items="coreNavLabels"
              :default-active="activeCoreIndex"
              :accent-color="sidebarPalette.accent"
              :text-color="sidebarPalette.text"
              :marker-color="sidebarPalette.marker"
              :show-index="true"
              :show-marker="true"
              :marker-length="20"
              :marker-gap="8"
              :max-shift="10"
              :proximity-radius="80"
              :item-gap="13"
              :font-size="0.9"
              :smoothing="90"
              @item-click="onLineSidebarClick"
            />
          </div>

          <div class="sidebar-divider" />

          <nav class="ext-nav" aria-label="更多资源">
            <button
              v-for="item in externalNavItems"
              :key="item.key"
              type="button"
              class="nav-item nav-item--subtle"
              @click="handleNav(item)"
            >
              <span class="nav-icon" v-html="ICONS[item.icon]" />
              <span class="nav-label">{{ item.label }}</span>
              <span class="nav-ext" v-html="ICONS.external" />
            </button>
          </nav>
        </div>

        <!-- 收起态：精简图标轨道 -->
        <nav v-else class="rail-nav" aria-label="AI 模块导航">
          <button
            v-for="item in (isMinimalActive ? minimalMobileItems : navItems)"
            :key="item.key"
            type="button"
            class="rail-item"
            :data-active="activeKey === item.key ? '' : undefined"
            :title="displayLabel(item)"
            :aria-label="displayLabel(item)"
            @click="handleNav(item)"
          >
            <span class="nav-icon" v-html="ICONS[item.icon]" />
          </button>
        </nav>

        <!-- 移动端横向胶囊导航 -->
        <nav class="mobile-nav" aria-label="AI 移动端导航">
          <button
            v-if="isChatRoute && auth.isLoggedIn"
            type="button"
            class="mobile-pill mobile-pill--history"
            :data-active="mobileHistoryOpen ? '' : undefined"
            @click="openMobileHistory"
          >
            <span class="mobile-pill-icon" v-html="ICONS.history" />
            <span>历史</span>
          </button>
          <button
            v-for="item in (isMinimalActive ? minimalMobileItems : navItems)"
            :key="item.key"
            type="button"
            class="mobile-pill"
            :data-active="activeKey === item.key ? '' : undefined"
            @click="handleNav(item)"
          >
            <span class="mobile-pill-icon" v-html="ICONS[item.icon]" />
            <span>{{ displayLabel(item) }}</span>
          </button>
        </nav>
      </div>

      <ConversationList
        v-if="showConversations"
        :items="chat.conversations.value"
        :active-id="chat.activeId.value"
        :has-more="!!chat.nextCursor.value"
        @select="chat.openConversation"
        @more="chat.moreConversations"
      />

      <!-- /ai 已要求登录，登录态下再挂着「Log in」引导就是错内容 -->
      <div v-if="!collapsed && !auth.isLoggedIn" class="sidebar-bottom">
        <BorderGlow
          :background-color="ctaGlow.bg"
          :glow-color="ctaGlow.glowColor"
          :colors="ctaGlow.colors"
          :border-radius="16"
          :glow-radius="24"
          :glow-intensity="theme === 'dark' ? 0.78 : 0.55"
          :fill-opacity="theme === 'dark' ? 0.28 : 0.18"
          class-name="cta-glow"
        >
          <div class="cta-card">
            <p class="cta-title">Get responses tailored to you</p>
            <p class="cta-body">
              Log in to get answers based on saved chats, plus create images and upload files.
            </p>

            <SpecularButton
              size="md"
              :radius="999"
              :tint="loginSpecular.tint"
              :tint-opacity="1"
              :blur="3"
              :text-color="loginSpecular.textColor"
              :line-color="loginSpecular.lineColor"
              :base-color="loginSpecular.baseColor"
              :intensity="1"
              :shine-size="12"
              :shine-fade="40"
              :thickness="1"
              :speed="0.35"
              follow-mouse
              :proximity="250"
              :auto-animate="false"
              :background-color="loginSpecular.backgroundColor"
              class="cta-btn"
              @click="goLogin"
            >
              Log in
            </SpecularButton>
          </div>
        </BorderGlow>
      </div>
    </aside>

    <!-- ===================== 主区域 ===================== -->
    <main class="main">
      <div class="page-area">
        <RouterView v-slot="{ Component, route: subRoute }">
          <Transition name="ez-subpage" mode="out-in">
            <div v-if="Component" :key="subRoute.path" class="subpage-stage">
              <component :is="Component" />
            </div>
          </Transition>
        </RouterView>
      </div>
      <SubpageLoadingOverlay :accent="sidebarPalette.accent" />
    </main>

    <!-- 移动端会话历史抽屉（<768px） -->
    <Transition name="ez-subpage">
      <div
        v-if="mobileHistoryOpen && isChatRoute && auth.isLoggedIn"
        class="mobile-history-mask"
        role="dialog"
        aria-modal="true"
        aria-label="会话历史"
        @click="mobileHistoryOpen = false"
      >
        <div class="mobile-history-drawer" @click.stop>
          <header class="mobile-history-head">
            <span class="mobile-history-title">会话历史</span>
            <button
              type="button"
              class="mobile-history-close"
              aria-label="关闭会话历史"
              @click="mobileHistoryOpen = false"
            >
              ✕
            </button>
          </header>
          <div class="mobile-history-body">
            <ConversationList
              :items="chat.conversations.value"
              :active-id="chat.activeId.value"
              :has-more="!!chat.nextCursor.value"
              @select="selectMobileConversation"
              @more="chat.moreConversations"
            />
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
/* ===================== 主题变量（亮） ===================== */
.chatgpt-shell {
  --sb-bg: rgba(255, 255, 255, 0.84);
  --sb-hover: rgba(79, 70, 229, 0.065);
  --sb-active: rgba(79, 70, 229, 0.12);
  --main-bg: #f6f8fd;
  --ai-surface: #ffffff;
  --ai-surface-2: #f4f6fb;
  --ai-glass: rgba(255, 255, 255, 0.82);
  --ai-accent: #4f46e5;
  --ai-accent-2: #0284c7;
  --ai-accent-soft: rgba(79, 70, 229, 0.11);
  --text: #0f172a;
  --text-muted: #64748b;
  --border: rgba(15, 23, 42, 0.09);
  --border-strong: rgba(15, 23, 42, 0.18);
  --p-error-bg: rgba(220, 38, 38, 0.08);
  --p-error-fg: #b91c1c;

  position: fixed;
  inset: 0;
  /* 悬浮 Header 的净空：只让内容避开，背景/侧边栏铺满整屏 */
  --head-clear: 96px;
  display: flex;
  background: #f4f6fb;
  color: var(--text);
  font-size: 14px;
  transition: background-color 0.3s ease, color 0.3s ease;
}

/* ===================== 暗色主题 ===================== */
.chatgpt-shell.dark {
  --sb-bg: rgba(12, 15, 27, 0.84);
  --sb-hover: rgba(129, 140, 248, 0.10);
  --sb-active: rgba(129, 140, 248, 0.18);
  --main-bg: #090c16;
  --ai-surface: #0d111f;
  --ai-surface-2: #13182a;
  --ai-glass: rgba(10, 13, 24, 0.84);
  --ai-accent: #818cf8;
  --ai-accent-2: #38bdf8;
  --ai-accent-soft: rgba(129, 140, 248, 0.16);
  --text: #f1f5f9;
  --text-muted: #94a3b8;
  --border: rgba(255, 255, 255, 0.09);
  --border-strong: rgba(255, 255, 255, 0.20);
  --p-error-bg: rgba(248, 113, 113, 0.12);
  --p-error-fg: #fca5a5;
  background: #060811;
}

/* ===================== 背景氛围舞台 ===================== */
.ai-bg-stage {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}

.ai-bg-scrim {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background:
    radial-gradient(ellipse 75% 50% at 78% 8%, rgba(129, 140, 248, 0.11) 0%, transparent 60%),
    radial-gradient(ellipse 60% 45% at 18% 92%, rgba(56, 189, 248, 0.08) 0%, transparent 58%),
    linear-gradient(180deg, rgba(6, 8, 17, 0.56) 0%, rgba(6, 8, 17, 0.82) 55%, rgba(6, 8, 17, 0.94) 100%);
}

.chatgpt-shell.is-light .ai-bg-scrim {
  background:
    radial-gradient(ellipse 75% 50% at 78% 8%, rgba(79, 70, 229, 0.07) 0%, transparent 60%),
    radial-gradient(ellipse 60% 45% at 18% 92%, rgba(2, 132, 199, 0.06) 0%, transparent 58%),
    linear-gradient(180deg, rgba(244, 246, 251, 0.62) 0%, rgba(244, 246, 251, 0.84) 55%, rgba(244, 246, 251, 0.95) 100%);
}

/* ===================== 侧边栏 ===================== */
.sidebar {
  position: relative;
  z-index: 2;
  width: 256px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 18px 14px 16px;
  background: var(--ai-glass);
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
  border-right: 1px solid var(--border);
  transition: width 0.24s cubic-bezier(0.23, 1, 0.32, 1), padding 0.24s cubic-bezier(0.23, 1, 0.32, 1);
  overflow: hidden;
  box-sizing: border-box;
}

.chatgpt-shell.collapsed .sidebar {
  width: 64px;
  padding: 18px 10px 16px;
}

.chatgpt-shell.collapsed .brand-row {
  justify-content: center;
  padding: 2px 0 8px;
}

/* 悬浮 Header 居中、最宽 900px：视口窄于 900/2 + 256 = 1412px 时它会压到侧边栏顶部，此时让开 */
@media (max-width: 1419px) {
  .sidebar {
    padding-top: var(--head-clear);
  }
  .chatgpt-shell.collapsed .sidebar {
    padding-top: var(--head-clear);
  }
}

.sidebar-top {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.brand-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 4px 6px 6px;
  min-height: 44px;
}

.brand-stack {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.brand-eyebrow {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.16em;
  color: var(--ai-accent);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  white-space: nowrap;
}

.brand {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.15;
  white-space: nowrap;
}

.icon-btn {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.icon-btn:hover {
  background: var(--sb-hover);
  border-color: var(--border-strong);
  color: var(--text);
}

.desktop-nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

/* 极简模式直白中文导航 */
.brand-plain {
  font-size: 15.5px;
  font-weight: 700;
  color: var(--text);
}

.minimal-desktop-nav {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.min-new-chat-btn {
  appearance: none;
  width: 100%;
  height: 36px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--ai-accent);
  background: var(--ai-accent);
  color: var(--min-accent-contrast, #ffffff);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font: inherit;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.14s ease;
}

.min-new-chat-btn:hover {
  opacity: 0.88;
}

.min-ai-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.min-ai-item {
  appearance: none;
  width: 100%;
  height: 35px;
  padding: 0 10px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  gap: 9px;
  font: inherit;
  font-size: 13.5px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.min-ai-item:hover {
  background: var(--sb-hover);
  color: var(--text);
}

.min-ai-item.is-active {
  background: var(--sb-active);
  color: var(--text);
  font-weight: 600;
}

.min-ext-row {
  padding-top: 2px;
}

.line-nav-wrap {
  padding-left: 2px;
}

.line-nav-wrap :deep(ul) {
  padding-top: 8px;
  padding-bottom: 8px;
}

.sidebar-divider {
  height: 1px;
  background: var(--border);
  margin: 4px 4px 6px;
}

.ext-nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  height: 34px;
  padding: 0 9px;
  border: 1px solid transparent;
  border-radius: 9px;
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
  text-align: left;
  white-space: nowrap;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.nav-item:hover {
  background: var(--sb-hover);
  color: var(--text);
}

.nav-icon {
  display: inline-grid;
  place-items: center;
  flex: 0 0 18px;
  width: 18px;
  height: 18px;
}

.nav-icon :deep(svg) {
  display: block;
}

.nav-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nav-ext {
  display: inline-grid;
  place-items: center;
  opacity: 0.65;
}

.nav-ext :deep(svg) {
  display: block;
}

/* 收起态图标轨 */
.rail-nav {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
}

.rail-item {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 1px solid transparent;
  border-radius: 11px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease;
}

.rail-item:hover {
  background: var(--sb-hover);
  color: var(--text);
}

.rail-item[data-active] {
  background: var(--ai-accent-soft);
  border-color: color-mix(in srgb, var(--ai-accent) 36%, transparent);
  color: var(--ai-accent);
}

.mobile-nav {
  display: none;
}

/* ===================== 侧边栏底部未登录 CTA ===================== */
.sidebar-bottom {
  flex: none;
  padding-top: 10px;
}

.cta-glow {
  width: 100%;
}

.cta-glow :deep(.border-glow-inner) {
  overflow: visible;
}

.cta-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 12px 12px;
}

.cta-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}

.cta-body {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-muted);
}

.cta-btn {
  width: 100%;
}

/* ===================== 主区域 ===================== */
.main {
  position: relative;
  z-index: 1;
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding-top: var(--head-clear);
  background: transparent;
}

/* 子路由页面挂在这里，铺满剩余高度；各页面自己声明 flex: 1 */
.page-area {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.subpage-stage {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.ez-subpage-enter-active {
  transition: opacity 200ms cubic-bezier(0.22, 1, 0.36, 1), transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ez-subpage-leave-active {
  transition: opacity 130ms ease;
}

.ez-subpage-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.ez-subpage-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .ez-subpage-enter-active,
  .ez-subpage-leave-active {
    transition-duration: 80ms;
  }
  .ez-subpage-enter-from {
    transform: none;
  }
}

/* ===================== 平板与半屏（768px - 1023px） ===================== */
@media (max-width: 1023px) and (min-width: 768px) {
  .sidebar {
    width: 212px;
    padding: var(--head-clear) 10px 14px;
  }
}

.mobile-history-mask {
  display: none;
}

/* ===================== 小屏 ===================== */
@media (max-width: 767px) {
  .chatgpt-shell {
    --head-clear: 76px;
    flex-direction: column;
  }

  .chatgpt-shell.is-minimal {
    --head-clear: 62px;
  }

  .mobile-history-mask {
    position: fixed;
    inset: 0;
    z-index: 92;
    background: rgba(6, 8, 17, 0.56);
    display: flex;
    justify-content: flex-start;
  }

  .mobile-history-drawer {
    width: min(300px, 84vw);
    height: 100%;
    padding-top: var(--head-clear);
    box-sizing: border-box;
    background: var(--ai-surface);
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    box-shadow: 12px 0 32px rgba(0, 0, 0, 0.28);
  }

  .mobile-history-head {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 14px;
    border-bottom: 1px solid var(--border);
  }

  .mobile-history-title {
    font-size: 14px;
    font-weight: 700;
    color: var(--text);
  }

  .mobile-history-close {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
    display: grid;
    place-items: center;
  }

  .mobile-history-body {
    flex: 1;
    min-height: 0;
    padding: 8px 10px 16px;
    display: flex;
    flex-direction: column;
  }

  .mobile-history-body :deep(.convs) {
    display: flex;
    flex: 1;
    min-height: 0;
  }

  .sidebar,
  .chatgpt-shell.collapsed .sidebar {
    width: 100%;
    padding: var(--head-clear) 12px 10px;
    border-right: 0;
    border-bottom: 1px solid var(--border);
    flex-direction: row;
    align-items: center;
    overflow: visible;
  }

  .sidebar-top {
    width: 100%;
    min-width: 0;
  }

  .brand-row,
  .desktop-nav,
  .minimal-desktop-nav,
  .rail-nav,
  .sidebar :deep(.convs),
  .sidebar-bottom {
    display: none;
  }

  .mobile-nav {
    display: flex;
    flex-wrap: nowrap;
    overflow-x: auto;
    gap: 6px;
    scrollbar-width: none;
    padding-bottom: 2px;
  }

  .mobile-nav::-webkit-scrollbar {
    display: none;
  }

  .mobile-pill {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--ai-surface);
    color: var(--text-muted);
    font: inherit;
    font-size: 12.5px;
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
  }

  .mobile-pill[data-active] {
    background: var(--ai-accent-soft);
    border-color: color-mix(in srgb, var(--ai-accent) 45%, transparent);
    color: var(--text);
    font-weight: 600;
  }

  .mobile-pill-icon {
    display: inline-grid;
    place-items: center;
    width: 14px;
    height: 14px;
  }

  .mobile-pill-icon :deep(svg) {
    width: 14px;
    height: 14px;
    display: block;
  }

  .main {
    padding-top: 0;
  }
}
</style>
