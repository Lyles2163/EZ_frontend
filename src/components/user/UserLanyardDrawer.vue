<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import SpecularButton from '../button/SpecularButton.vue'
import Lanyard from '../vuebits/Lanyard.vue'
import type { ActivitySummary, UserProfile } from '../../api/user'
import type { Theme } from '../../composables/useTheme'
import { renderUserBadgeTextures } from './userBadgeCanvas'

const props = defineProps<{
  open: boolean
  profile: UserProfile
  summary: ActivitySummary
  subjectCount: number
  theme: Theme
  avatarObjectUrl?: string | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

// 延迟卸载 WebGL，保证点击「隐藏工牌」时先平滑向上收回，再释放 GPU 资源
const stageMounted = ref(false)
const drawerVisible = ref(false)
const loadedAvatarImg = ref<HTMLImageElement | null>(null)
let unmountTimer: ReturnType<typeof setTimeout> | null = null
let rafId: number | null = null

watch(
  () => props.avatarObjectUrl,
  (url) => {
    if (!url || typeof Image === 'undefined') {
      loadedAvatarImg.value = null
      return
    }
    const img = new Image()
    img.onload = () => {
      loadedAvatarImg.value = img
    }
    img.onerror = () => {
      loadedAvatarImg.value = null
    }
    img.src = url
  },
  { immediate: true },
)

const textures = computed(() => {
  if (!stageMounted.value) return { frontUrl: '', backUrl: '' }
  return renderUserBadgeTextures({
    profile: props.profile,
    summary: props.summary,
    subjectCount: props.subjectCount,
    theme: props.theme,
    avatarImage: loadedAvatarImg.value,
  })
})

const hideBtnStyle = computed(() =>
  props.theme === 'dark'
    ? {
        tint: '#ffffff',
        textColor: '#09090b',
        lineColor: '#e4e4e7',
        baseColor: '#fafafa',
      }
    : {
        tint: '#18181b',
        textColor: '#ffffff',
        lineColor: '#3f3f46',
        baseColor: '#18181b',
      },
)

function clearTimers() {
  if (unmountTimer !== null) {
    clearTimeout(unmountTimer)
    unmountTimer = null
  }
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
}

watch(
  () => props.open,
  (isOpen) => {
    clearTimers()
    if (isOpen) {
      stageMounted.value = true
      rafId = requestAnimationFrame(() => {
        rafId = requestAnimationFrame(() => {
          drawerVisible.value = true
        })
      })
    } else {
      drawerVisible.value = false
      unmountTimer = setTimeout(() => {
        stageMounted.value = false
      }, 480)
    }
  },
  { immediate: true },
)

function handleKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) {
    emit('close')
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown)
})

onBeforeUnmount(() => {
  clearTimers()
  window.removeEventListener('keydown', handleKeyDown)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="stageMounted"
      class="lanyard-overlay"
      :class="[`is-${theme}`, { 'is-open': drawerVisible }]"
      role="dialog"
      aria-modal="true"
      aria-label="个人 3D 身份工牌"
    >
      <!-- 背景暗幕：点击工牌外空白区域也可平滑向上收回 -->
      <div class="lanyard-backdrop" @click="emit('close')" />

      <!-- 顶部锚定下拉幕布：弹出时从顶端自然垂落，隐藏时整幅向上收回 -->
      <div class="lanyard-curtain">
        <div class="lanyard-stage">
          <Lanyard
            v-if="textures.frontUrl"
            :front-image="textures.frontUrl"
            :back-image="textures.backUrl"
            image-fit="contain"
            orientation="portrait"
            finish="holographic"
            metal="silver"
            :card-color="theme === 'dark' ? '#131420' : '#f4f5fa'"
            :strap-color="theme === 'dark' ? '#191a28' : '#27272a'"
            :size="0.66"
            :strap-length="0.18"
            :breeze="0.45"
            :elasticity="0.56"
            :interactive="true"
            :intro="true"
          />
        </div>

        <!-- 底部悬浮控制胶囊：隐藏工牌按钮 + 交互提示 -->
        <div class="lanyard-controls">
          <p class="lanyard-hint">
            按住拖拽体验 3D 物理摆动 · 轻点牌面 180° 翻转查看详细履历 · Esc 收回
          </p>
          <SpecularButton
            size="md"
            :radius="999"
            :tint="hideBtnStyle.tint"
            :tint-opacity="1"
            :blur="0"
            :text-color="hideBtnStyle.textColor"
            :line-color="hideBtnStyle.lineColor"
            :base-color="hideBtnStyle.baseColor"
            :intensity="0.85"
            :shine-size="14"
            :shine-fade="42"
            :thickness="1"
            :speed="0.35"
            follow-mouse
            :proximity="220"
            :auto-animate="false"
            @click="emit('close')"
          >
            <span class="btn-inner">
              <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="m18 15-6-6-6 6" />
              </svg>
              <span>隐藏工牌</span>
            </span>
          </SpecularButton>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.lanyard-overlay {
  position: fixed;
  inset: 0;
  z-index: 10000;
  pointer-events: none;
  overflow: hidden;
}

.lanyard-overlay.is-open {
  pointer-events: auto;
}

.lanyard-backdrop {
  position: absolute;
  inset: 0;
  opacity: 0;
  transition: opacity 420ms cubic-bezier(0.22, 1, 0.36, 1);
  background: radial-gradient(circle at 50% 35%, rgba(16, 18, 30, 0.72) 0%, rgba(5, 5, 10, 0.86) 100%);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.lanyard-overlay.is-light .lanyard-backdrop {
  background: radial-gradient(circle at 50% 35%, rgba(244, 245, 250, 0.74) 0%, rgba(226, 230, 242, 0.86) 100%);
}

.lanyard-overlay.is-open .lanyard-backdrop {
  opacity: 1;
}

.lanyard-curtain {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  transform: translate3d(0, -100%, 0);
  opacity: 0;
  transition:
    transform 400ms cubic-bezier(0.16, 1, 0.3, 1),
    opacity 280ms ease;
  will-change: transform, opacity;
  pointer-events: none;
}

.lanyard-overlay.is-open .lanyard-curtain {
  transform: translate3d(0, 0, 0);
  opacity: 1;
}

.lanyard-stage {
  width: 100%;
  flex: 1;
  min-height: 0;
  cursor: grab;
  pointer-events: auto;
}

.lanyard-stage:active {
  cursor: grabbing;
}

.lanyard-controls {
  position: relative;
  z-index: 2;
  padding: 0 20px 32px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  pointer-events: auto;
}

.lanyard-hint {
  margin: 0;
  padding: 7px 16px;
  border-radius: 999px;
  font-size: 12.5px;
  letter-spacing: 0.02em;
  color: rgba(244, 244, 245, 0.82);
  background: rgba(15, 16, 25, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.12);
}

.lanyard-overlay.is-light .lanyard-hint {
  color: #3f3f46;
  background: rgba(255, 255, 255, 0.9);
  border-color: rgba(24, 24, 27, 0.12);
}

.btn-inner {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-weight: 600;
}

.btn-icon {
  width: 16px;
  height: 16px;
}

@media (max-width: 767px) {
  .lanyard-controls {
    padding-bottom: 22px;
  }
  .lanyard-hint {
    font-size: 11.5px;
    text-align: center;
  }
}

@media (prefers-reduced-motion: reduce) {
  .lanyard-backdrop,
  .lanyard-curtain {
    transition-duration: 120ms;
  }
}
</style>
