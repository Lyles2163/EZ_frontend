<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type CSSProperties } from 'vue';

interface ShinyTextProps {
  text: string;
  disabled?: boolean;
  speed?: number;
  className?: string;
  color?: string;
  shineColor?: string;
  spread?: number;
  yoyo?: boolean;
  pauseOnHover?: boolean;
  direction?: 'left' | 'right';
  delay?: number;
}

const props = withDefaults(defineProps<ShinyTextProps>(), {
  disabled: false,
  speed: 2,
  className: '',
  color: '#b5b5b5',
  shineColor: '#ffffff',
  spread: 120,
  yoyo: false,
  pauseOnHover: false,
  direction: 'left',
  delay: 0
});

const rootRef = ref<HTMLElement | null>(null);
const inViewport = ref(false);
const hovered = ref(false);
let observer: IntersectionObserver | null = null;

onMounted(() => {
  const el = rootRef.value;
  if (!el || typeof IntersectionObserver === 'undefined') {
    inViewport.value = true;
    return;
  }
  observer = new IntersectionObserver(
    ([entry]) => {
      inViewport.value = Boolean(entry?.isIntersecting);
    },
    { rootMargin: '80px 0px' },
  );
  observer.observe(el);
});

onBeforeUnmount(() => {
  observer?.disconnect();
  observer = null;
});

const isRunning = computed(
  () => !props.disabled && inViewport.value && !(props.pauseOnHover && hovered.value),
);

const textStyle = computed<CSSProperties>(() => {
  const cycleSec = Math.max(0.2, props.speed + Math.max(0, props.delay));
  return {
    backgroundImage: `linear-gradient(${props.spread}deg, ${props.color} 0%, ${props.color} 35%, ${props.shineColor} 50%, ${props.color} 65%, ${props.color} 100%)`,
    backgroundSize: '200% auto',
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
    '--shiny-duration': `${cycleSec}s`,
    '--shiny-direction': props.yoyo
      ? props.direction === 'left'
        ? 'alternate'
        : 'alternate-reverse'
      : props.direction === 'left'
        ? 'normal'
        : 'reverse',
    animationPlayState: isRunning.value ? 'running' : 'paused',
  } as CSSProperties;
});
</script>

<template>
  <span
    ref="rootRef"
    :class="['shiny-text', { 'is-disabled': props.disabled }, className]"
    :style="textStyle"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
  >
    {{ text }}
  </span>
</template>

<style scoped>
.shiny-text {
  display: inline-block;
  background-position: 150% center;
  animation: shiny-text-sweep var(--shiny-duration, 2.8s) linear infinite;
  animation-direction: var(--shiny-direction, normal);
}

.shiny-text.is-disabled {
  animation: none;
  background-position: 150% center;
}

@keyframes shiny-text-sweep {
  from {
    background-position: 150% center;
  }
  to {
    background-position: -50% center;
  }
}

@media (prefers-reduced-motion: reduce) {
  .shiny-text {
    animation: none;
    background-position: 50% center;
  }
}
</style>
