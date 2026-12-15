<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Theme } from '../../composables/useTheme'

const props = withDefaults(
  defineProps<{
    theme?: Theme
    variant?: 'primary' | 'ghost'
    size?: 'sm' | 'md'
    accentColor?: string
  }>(),
  {
    theme: 'dark',
    variant: 'primary',
    size: 'md',
    accentColor: '#c084fc',
  },
)

const emit = defineEmits<{
  (e: 'click', event: MouseEvent): void
}>()

const btnRef = ref<HTMLButtonElement | null>(null)

const onPointerMove = (e: PointerEvent) => {
  const el = btnRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100
  const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100
  el.style.setProperty('--pill-x', `${x.toFixed(1)}%`)
  el.style.setProperty('--pill-y', `${y.toFixed(1)}%`)
}

const pillStyle = computed(() => ({
  '--pill-accent': props.accentColor,
}))
</script>

<template>
  <button
    ref="btnRef"
    type="button"
    class="apple-pill"
    :class="[`apple-pill--${variant}`, `apple-pill--${size}`, `apple-pill--${theme}`]"
    :style="pillStyle"
    @pointermove="onPointerMove"
    @click="emit('click', $event)"
  >
    <span class="apple-pill__sheen" aria-hidden="true" />
    <span class="apple-pill__label"><slot /></span>
  </button>
</template>

<style scoped>
.apple-pill {
  --pill-x: 50%;
  --pill-y: 0%;
  appearance: none;
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: 999px;
  font: inherit;
  font-weight: 600;
  letter-spacing: -0.01em;
  cursor: pointer;
  overflow: hidden;
  isolation: isolate;
  border: 1px solid transparent;
  transition:
    transform 0.22s cubic-bezier(0.22, 1, 0.36, 1),
    border-color 0.25s ease,
    box-shadow 0.28s ease,
    background-color 0.25s ease,
    color 0.25s ease;
}

.apple-pill--md {
  height: 46px;
  padding: 0 26px;
  font-size: 14.5px;
}

.apple-pill--sm {
  height: 38px;
  padding: 0 20px;
  font-size: 13.5px;
}

.apple-pill--primary.apple-pill--dark {
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--pill-accent) 44%, #18181f) 0%,
    color-mix(in srgb, var(--pill-accent) 26%, #111118) 100%
  );
  color: #ffffff;
  border-color: color-mix(in srgb, var(--pill-accent) 52%, rgba(255, 255, 255, 0.2));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.28),
    0 10px 28px -10px color-mix(in srgb, var(--pill-accent) 55%, rgba(0, 0, 0, 0.7));
}

.apple-pill--primary.apple-pill--light {
  background: linear-gradient(180deg, #27272a 0%, #141417 100%);
  color: #ffffff;
  border-color: rgba(24, 24, 27, 0.85);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.18),
    0 10px 24px -12px rgba(24, 24, 27, 0.55);
}

.apple-pill--ghost.apple-pill--dark {
  background: rgba(255, 255, 255, 0.055);
  color: #f5f5f7;
  border-color: rgba(255, 255, 255, 0.16);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    0 8px 20px -12px rgba(0, 0, 0, 0.65);
}

.apple-pill--ghost.apple-pill--light {
  background: #ffffff;
  color: #1d1d1f;
  border-color: rgba(24, 24, 27, 0.14);
  box-shadow:
    inset 0 1px 0 #ffffff,
    0 8px 20px -12px rgba(15, 23, 42, 0.18);
}

.apple-pill__sheen {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  background: radial-gradient(
    110px circle at var(--pill-x) var(--pill-y),
    rgba(255, 255, 255, 0.32) 0%,
    transparent 70%
  );
  transition: opacity 0.25s ease;
}

.apple-pill--ghost.apple-pill--light .apple-pill__sheen {
  background: radial-gradient(
    110px circle at var(--pill-x) var(--pill-y),
    color-mix(in srgb, var(--pill-accent) 18%, transparent) 0%,
    transparent 70%
  );
}

.apple-pill:hover {
  transform: translateY(-1.5px);
}

.apple-pill:hover .apple-pill__sheen {
  opacity: 1;
}

.apple-pill--ghost.apple-pill--dark:hover {
  background: rgba(255, 255, 255, 0.1);
  border-color: color-mix(in srgb, var(--pill-accent) 55%, rgba(255, 255, 255, 0.3));
}

.apple-pill--ghost.apple-pill--light:hover {
  border-color: color-mix(in srgb, var(--pill-accent) 52%, rgba(24, 24, 27, 0.24));
}

.apple-pill:active {
  transform: translateY(0) scale(0.97);
}

.apple-pill:focus-visible {
  outline: 2px solid var(--pill-accent);
  outline-offset: 3px;
}

.apple-pill__label {
  position: relative;
  z-index: 1;
  white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
  .apple-pill,
  .apple-pill__sheen {
    transition: none;
  }
}
</style>
