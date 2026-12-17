<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    label?: string
    align?: 'left' | 'right'
    badge?: string | number | null
    compact?: boolean
    ariaLabel?: string
  }>(),
  {
    label: '更多',
    align: 'right',
    badge: null,
    compact: false,
    ariaLabel: undefined,
  },
)

const open = ref(false)
const rootRef = ref<HTMLElement | null>(null)
const resolvedAlign = ref<'left' | 'right'>(props.align)

function syncPanelAlign(): void {
  const preferred = props.align
  if (typeof window === 'undefined' || !rootRef.value) {
    resolvedAlign.value = preferred
    return
  }
  const rect = rootRef.value.getBoundingClientRect()
  const vw = window.innerWidth
  const estimatedWidth = Math.min(240, Math.max(210, vw - 24))
  const spaceOnLeftSide = rect.right
  const spaceOnRightSide = vw - rect.left

  if (preferred === 'right') {
    resolvedAlign.value =
      spaceOnLeftSide < estimatedWidth && spaceOnRightSide > spaceOnLeftSide ? 'left' : 'right'
  } else {
    resolvedAlign.value =
      spaceOnRightSide < estimatedWidth && spaceOnLeftSide > spaceOnRightSide ? 'right' : 'left'
  }
}

watch(
  () => props.align,
  (next) => {
    resolvedAlign.value = next
    if (open.value) syncPanelAlign()
  },
)

function close(): void {
  open.value = false
}

function toggle(): void {
  if (!open.value) {
    syncPanelAlign()
    open.value = true
  } else {
    open.value = false
  }
}

function onViewportResize(): void {
  if (open.value) syncPanelAlign()
}

function onPointerDown(event: PointerEvent): void {
  if (!open.value) return
  const target = event.target as Node | null
  if (rootRef.value && target && !rootRef.value.contains(target)) {
    close()
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && open.value) {
    event.stopPropagation()
    close()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown)
  document.addEventListener('keydown', onKeydown)
  window.addEventListener('resize', onViewportResize)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', onViewportResize)
})

defineExpose({ close, toggle, open })
</script>

<template>
  <div ref="rootRef" class="min-more" :class="{ 'is-open': open, 'is-compact': compact }">
    <button
      type="button"
      class="min-more-trigger"
      :aria-expanded="open"
      aria-haspopup="menu"
      :aria-label="ariaLabel || label"
      @click="toggle"
    >
      <slot name="trigger">
        <span class="min-more-label">{{ label }}</span>
        <span v-if="badge !== null && badge !== undefined && badge !== ''" class="min-more-badge">
          {{ badge }}
        </span>
        <svg
          class="min-more-caret"
          viewBox="0 0 16 16"
          width="13"
          height="13"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m4 6 4 4 4-4" />
        </svg>
      </slot>
    </button>

    <Transition name="min-more-pop">
      <div
        v-if="open"
        class="min-more-panel"
        :class="resolvedAlign === 'left' ? 'align-left' : 'align-right'"
        role="menu"
      >
        <slot :close="close" />
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.min-more {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.min-more-trigger {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 34px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--min-border, var(--glass-border-strong));
  background: var(--bg-elevated, var(--glass-bg));
  color: var(--text-primary);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}

.min-more.is-compact .min-more-trigger {
  height: 30px;
  padding: 0 9px;
  font-size: 12.5px;
}

.min-more-trigger:hover,
.min-more.is-open .min-more-trigger {
  background: var(--min-surface-hover, var(--glass-bg-hover));
  border-color: var(--min-border-strong, var(--glass-border-strong));
}

.min-more-trigger:focus-visible {
  outline: 2px solid var(--min-focus-ring, var(--glass-border-strong));
  outline-offset: 2px;
}

.min-more-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--min-accent-soft, rgba(128, 128, 128, 0.16));
  color: var(--text-primary);
  font-size: 11px;
  font-weight: 600;
}

.min-more-caret {
  opacity: 0.72;
  transition: transform 0.16s ease;
}

.min-more.is-open .min-more-caret {
  transform: rotate(180deg);
}

.min-more-panel {
  position: absolute;
  top: calc(100% + 6px);
  z-index: 60;
  min-width: 210px;
  max-width: min(300px, calc(100vw - 24px));
  max-height: min(65vh, 360px);
  overflow-y: auto;
  padding: 6px;
  border-radius: 10px;
  border: 1px solid var(--min-border-strong, var(--glass-border-strong));
  background: var(--bg-elevated, #ffffff);
  color: var(--text-primary);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.12);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.min-more-panel.align-right {
  right: 0;
}

.min-more-panel.align-left {
  left: 0;
}

.min-more-panel :deep(.min-menu-item) {
  appearance: none;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--text-primary);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.12s ease;
}

.min-more-panel :deep(.min-menu-item:hover:not(:disabled)) {
  background: var(--min-surface-hover, rgba(128, 128, 128, 0.12));
}

.min-more-panel :deep(.min-menu-item:disabled) {
  opacity: 0.45;
  cursor: not-allowed;
}

.min-more-panel :deep(.min-menu-item.is-danger) {
  color: #dc2626;
}

.min-more-panel :deep(.min-menu-divider) {
  height: 1px;
  margin: 4px 6px;
  background: var(--min-border, var(--divider));
}

.min-more-panel :deep(.min-menu-section) {
  padding: 6px 10px 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
}

.min-more-panel :deep(.min-menu-meta) {
  font-size: 12px;
  color: var(--text-muted);
}

.min-more-pop-enter-active,
.min-more-pop-leave-active {
  transition: opacity 0.14s ease, transform 0.14s ease;
}

.min-more-pop-enter-from,
.min-more-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
