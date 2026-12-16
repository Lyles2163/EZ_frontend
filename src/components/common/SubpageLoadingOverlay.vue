<!-- src/components/common/SubpageLoadingOverlay.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { useRouteTransition } from '../../composables/useRouteTransition'
import { useTheme } from '../../composables/useTheme'

const props = withDefaults(
  defineProps<{
    accent?: string
    label?: string
  }>(),
  {
    accent: '',
    label: '正在加载视图…',
  },
)

const transition = useRouteTransition()
const theme = useTheme()

const resolvedAccent = computed(() => {
  if (props.accent) return props.accent
  return theme.value === 'dark'
    ? transition.activeModule.value.accentDark
    : transition.activeModule.value.accentLight
})

const overlayStyle = computed(() => ({
  '--sub-accent': resolvedAccent.value,
}))
</script>

<template>
  <Transition name="ez-sub-load">
    <div
      v-if="transition.subpageSlowLoading.value"
      class="ez-subpage-loading"
      :class="{ 'is-light': theme === 'light' }"
      :style="overlayStyle"
      role="status"
      aria-live="polite"
      :aria-label="label"
    >
      <div class="ez-subpage-pill">
        <svg class="ez-sub-svg" width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="12" stroke="var(--glass-border)" stroke-width="1.3" />
          <circle
            class="ez-sub-arc"
            cx="16"
            cy="16"
            r="12"
            stroke="var(--sub-accent)"
            stroke-width="1.9"
            stroke-linecap="round"
            stroke-dasharray="28 48"
          />
          <polygon
            points="16,10 21,16 16,22 11,16"
            fill="color-mix(in srgb, var(--sub-accent) 22%, transparent)"
            stroke="var(--sub-accent)"
            stroke-width="1"
          />
        </svg>
        <span class="ez-sub-label">{{ label }}</span>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.ez-subpage-loading {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: grid;
  place-items: center;
  background: rgba(9, 9, 11, 0.34);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  pointer-events: auto;
}

.ez-subpage-loading.is-light {
  background: rgba(244, 244, 245, 0.42);
}

.ez-subpage-pill {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 9px 18px 9px 12px;
  border-radius: 999px;
  background: rgba(20, 20, 26, 0.84);
  border: 1px solid color-mix(in srgb, var(--sub-accent) 34%, var(--glass-border));
  box-shadow:
    0 14px 34px rgba(0, 0, 0, 0.32),
    0 0 24px color-mix(in srgb, var(--sub-accent) 16%, transparent),
    inset 0 1px 0 var(--glass-highlight);
}

.ez-subpage-loading.is-light .ez-subpage-pill {
  background: rgba(255, 255, 255, 0.88);
  box-shadow:
    0 12px 28px rgba(0, 0, 0, 0.08),
    0 0 20px color-mix(in srgb, var(--sub-accent) 12%, transparent);
}

.ez-sub-svg {
  display: block;
  flex-shrink: 0;
}

.ez-sub-arc {
  transform-origin: 16px 16px;
  animation: ez-sub-spin 560ms cubic-bezier(0.55, 0.1, 0.45, 0.9) infinite;
}

.ez-sub-label {
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.03em;
  color: var(--text-primary);
}

.ez-sub-load-enter-active,
.ez-sub-load-leave-active {
  transition: opacity 180ms ease;
}

.ez-sub-load-enter-from,
.ez-sub-load-leave-to {
  opacity: 0;
}

@keyframes ez-sub-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@media (prefers-reduced-motion: reduce) {
  .ez-sub-arc {
    animation: none;
  }
}
</style>
