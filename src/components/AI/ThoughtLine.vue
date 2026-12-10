<script setup lang="ts">
import { ArrowDown01Icon, SparklesIcon, Tick02Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon, type IconArray } from '@hugeicons/vue';
import { animate, useReducedMotion, type AnimationPlaybackControls } from 'motion-v';
import {
  computed,
  defineComponent,
  h,
  onMounted,
  ref,
  useSlots,
  watch,
  type CSSProperties,
  type FunctionalComponent,
  type VNodeChild
} from 'vue';

export type ThoughtLineGlyph = 'sparkle' | 'dot' | 'none';

interface ThoughtLineProps {
  label?: string;
  doneLabel?: string;
  renderLabel?: (text: string, working: boolean) => VNodeChild;
  glyph?: ThoughtLineGlyph;
  steps?: string[];
  collapsible?: boolean;
  collapseOnSettle?: boolean;
  color?: string;
  glyphColor?: string;
  fontSize?: number;
  breathPeriod?: number;
  breathDepth?: number;
  shimmer?: boolean;
  shimmerDuration?: number;
  settleDuration?: number;
  settleBlur?: number;
  working?: boolean;
  settleAfter?: number;
  elapsed?: number;
  showTimer?: boolean;
  /** 呼吸闪烁从标题挪到「正在出的那一行」；默认关，保持原有调用方的外观 */
  stepShimmer?: boolean;
  className?: string;
}

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];
const EASE_IN_OUT: [number, number, number, number] = [0.77, 0, 0.175, 1];
const GLYPH_DONE = 0.72;

const fmt = (ds: number) =>
  ds < 600 ? `${(ds / 10).toFixed(1)}s` : `${Math.floor(ds / 600)}m ${((ds % 600) / 10).toFixed(1)}s`;
const spoken = (ds: number) =>
  ds < 600
    ? `${(ds / 10).toFixed(1)} seconds`
    : `${Math.floor(ds / 600)} minutes ${((ds % 600) / 10).toFixed(1)} seconds`;

const props = withDefaults(defineProps<ThoughtLineProps>(), {
  label: 'Thinking…',
  doneLabel: '',
  renderLabel: undefined,
  glyph: 'sparkle',
  steps: () => [],
  collapsible: true,
  collapseOnSettle: true,
  color: 'var(--text, #e2e8f0)',
  glyphColor: '',
  fontSize: 15,
  breathPeriod: 1.6,
  breathDepth: 0.45,
  shimmer: true,
  shimmerDuration: 1.8,
  settleDuration: 350,
  settleBlur: 2,
  working: true,
  settleAfter: 0,
  elapsed: undefined,
  showTimer: true,
  stepShimmer: false,
  className: ''
});

const emit = defineEmits<{ settle: [seconds: number] }>();

// 'button' would resolve to the globally registered PrimeVue Button, so the tag is created by hand
const HeadTag = defineComponent({
  props: { tag: { type: String, required: true } },
  setup(p, { attrs, slots }) {
    return () => h(p.tag, attrs, slots.default?.());
  }
});
const Rendered: FunctionalComponent<{
  fn: NonNullable<ThoughtLineProps['renderLabel']>;
  text: string;
  working: boolean;
}> = p => p.fn(p.text, p.working) as VNodeChild as never;

const slots = useSlots();
const reduce = useReducedMotion();
const autoSettled = ref(false);
const open = ref(true);
const isWorking = computed(() => props.working && !autoSettled.value);
const doneText = computed(() => props.doneLabel || (props.showTimer ? 'Thought for' : 'Done thinking'));
const hasTrace = computed(() => props.steps.length > 0);
const depth = computed(() => (reduce.value ? Math.min(props.breathDepth, 0.2) : props.breathDepth));
const period = computed(() => (reduce.value ? props.breathPeriod * 1.5 : props.breathPeriod));
const trough = computed(() => 1 - depth.value);
const sheen = computed(() => props.shimmer && !reduce.value);
const toggle = computed(() => hasTrace.value && props.collapsible);
const hasGlyph = computed(() => props.glyph !== 'none' || !!slots.glyph);

/**
 * 绝不把 literal "currentColor" 传进 --tl-color：
 * .tl-step-shimmer 会把元素自身的 color 设成 transparent，此时 currentColor 会跟着变成 transparent，
 * 导致背景渐变整条透明、正在输出的思考行完全看不见。
 */
const resolvedColor = computed(() => {
  const c = props.color?.trim()
  if (!c || c.toLowerCase() === 'currentcolor' || c.toLowerCase() === 'inherit') {
    return 'var(--text, #e2e8f0)'
  }
  return c
})

// post watchers need the refs, so they wait for this flag instead of running immediately
const mounted = ref(false);
onMounted(() => (mounted.value = true));
const glyphRef = ref<HTMLSpanElement | null>(null);
const breathRef = ref<HTMLSpanElement | null>(null);
const timerRef = ref<HTMLSpanElement | null>(null);
const stackRef = ref<HTMLSpanElement | null>(null);
const workRef = ref<HTMLSpanElement | null>(null);
const doneRef = ref<HTMLSpanElement | null>(null);
let ds = 0;
let prevWorking = isWorking.value;
const announce = ref(props.label);

const sparkleIcon = SparklesIcon as unknown as IconArray;
const chevronIcon = ArrowDown01Icon as unknown as IconArray;
const tickIcon = Tick02Icon as unknown as IconArray;

watch(
  () => props.working,
  on => {
    if (on) autoSettled.value = false;
  }
);
watch(
  [isWorking, () => props.collapseOnSettle],
  () => {
    if (isWorking.value) open.value = true;
    else if (props.collapseOnSettle) open.value = false;
  },
  { immediate: true }
);

watch(
  [mounted, isWorking, period, depth, trough, () => props.settleDuration, () => props.glyph, sheen, hasGlyph],
  (_v, _o, onCleanup) => {
    const glyphEl = glyphRef.value;
    const breathEl = breathRef.value;
    if (!breathEl) return;
    const s = props.settleDuration / 1000;
    const tr = trough.value;
    const loop = (el: HTMLElement, delay: number) =>
      animate(el, { opacity: [tr, 1, tr] }, { duration: period.value, ease: EASE_IN_OUT, repeat: Infinity, delay });
    let cancelled = false;
    const running: AnimationPlaybackControls[] = [];
    if (isWorking.value) {
      if (depth.value > 0) {
        if (sheen.value) running.push(animate(breathEl, { opacity: 1 }, { duration: 0.2, ease: EASE_OUT }));
        if (glyphEl) {
          const lead = animate(glyphEl, { opacity: tr }, { duration: 0.2, ease: EASE_OUT });
          running.push(lead);
          lead.then(() => {
            if (cancelled) return;
            running.push(loop(glyphEl, 0));
            if (!sheen.value) running.push(loop(breathEl, 0.14));
          });
        } else if (!sheen.value) {
          running.push(loop(breathEl, 0.14));
        }
      } else {
        if (glyphEl) running.push(animate(glyphEl, { opacity: 1 }, { duration: 0.2, ease: EASE_OUT }));
        running.push(animate(breathEl, { opacity: 1 }, { duration: 0.2, ease: EASE_OUT }));
      }
    } else {
      if (glyphEl) running.push(animate(glyphEl, { opacity: GLYPH_DONE }, { duration: s, ease: EASE_OUT }));
      running.push(animate(breathEl, { opacity: 1 }, { duration: s, ease: EASE_OUT }));
    }
    onCleanup(() => {
      cancelled = true;
      running.forEach(a => a.stop());
    });
  },
  { flush: 'post' }
);

// the clock is written by hand so ten ticks a second never render the component
const paint = (next: number) => {
  ds = next;
  if (timerRef.value) timerRef.value.textContent = fmt(next);
};
watch(
  [mounted, isWorking, () => props.elapsed, () => props.settleAfter, () => props.showTimer],
  (_v, _o, onCleanup) => {
    if (props.elapsed != null) {
      paint(Math.round(props.elapsed * 10));
      return;
    }
    if (!isWorking.value) {
      paint(ds);
      return;
    }
    const startedAt = performance.now();
    paint(0);
    const id = setInterval(() => {
      const now = Math.floor((performance.now() - startedAt) / 100);
      paint(now);
      if (props.settleAfter > 0 && now >= Math.round(props.settleAfter * 10)) autoSettled.value = true;
    }, 100);
    onCleanup(() => clearInterval(id));
  },
  { flush: 'post' }
);

watch(
  [mounted, isWorking, () => props.label, doneText, () => props.fontSize, () => props.showTimer],
  (_v, _o, onCleanup) => {
    const t = timerRef.value;
    const stack = stackRef.value;
    if (!t || !stack) return;
    const place = (glide: boolean) => {
      const active = isWorking.value ? workRef.value : doneRef.value;
      if (!active) return;
      const shift = active.offsetWidth - stack.offsetWidth;
      if (!glide) t.style.transition = 'none';
      t.style.transform = `translateX(${shift}px)`;
      if (!glide) {
        void t.offsetWidth;
        t.style.transition = '';
      }
    };
    place(prevWorking !== isWorking.value);
    prevWorking = isWorking.value;
    const ro = new ResizeObserver(() => place(false));
    if (workRef.value) ro.observe(workRef.value);
    if (doneRef.value) ro.observe(doneRef.value);
    onCleanup(() => ro.disconnect());
  },
  { flush: 'post' }
);

watch(
  [mounted, isWorking],
  ([, working]) => {
    if (working) {
      announce.value = props.label;
      return;
    }
    announce.value = props.showTimer ? `${doneText.value} ${spoken(ds)}` : doneText.value;
    emit('settle', ds / 10);
  },
  { flush: 'post' }
);

const headAttrs = computed(() => {
  const cls =
    'tl-head relative m-0 inline-flex w-full cursor-default items-center gap-[0.42em] border-0 bg-transparent p-0 text-left whitespace-nowrap text-inherit outline-none [font:inherit] data-[toggle]:cursor-pointer data-[toggle]:[-webkit-tap-highlight-color:transparent]';
  if (!props.collapsible) return { class: cls };
  return {
    class: cls,
    type: 'button',
    'data-toggle': toggle.value ? '' : undefined,
    'aria-expanded': toggle.value ? open.value : undefined,
    tabindex: toggle.value ? 0 : -1,
    onClick: () => {
      if (toggle.value) open.value = !open.value;
    }
  };
});

const rootStyle = computed(
  () =>
    ({
      '--tl-font': `${props.fontSize}px`,
      '--tl-color': resolvedColor.value,
      '--tl-glyph': props.glyphColor || 'var(--ai-accent, #818cf8)',
      '--tl-settle': `${props.settleDuration}ms`,
      '--tl-blur': `${props.settleBlur}px`,
      '--tl-shimmer': `${props.shimmerDuration}s`,
      '--tl-done': '0.86',
      '--tl-timer': '0.68'
    }) as CSSProperties
);
</script>

<template>
  <div
    class="tl-root group flex w-full flex-col items-start font-medium leading-[1.35] [color:var(--tl-color)] [font-family:inherit] [font-size:var(--tl-font)]"
    :class="className"
    :data-working="isWorking ? '' : undefined"
    :data-open="open && hasTrace ? '' : undefined"
    :style="rootStyle"
  >
    <HeadTag :tag="collapsible ? 'button' : 'div'" v-bind="headAttrs">
      <span
        v-if="hasGlyph"
        ref="glyphRef"
        class="[&>svg]:block inline-flex flex-none w-[1.12em] [&>svg]:w-full h-[1.12em] [&>svg]:h-full [color:var(--tl-glyph)]"
        aria-hidden="true"
      >
        <slot name="glyph">
          <HugeiconsIcon v-if="glyph === 'sparkle'" :icon="sparkleIcon" size="100%" :stroke-width="2" />
          <span v-else class="bg-current m-auto rounded-full w-[0.5em] h-[0.5em]" />
        </slot>
      </span>
      <span ref="stackRef" class="inline-grid" aria-hidden="true">
        <span
          ref="workRef"
          class="tl-layer tl-layer--work"
          :data-active="isWorking ? '' : undefined"
        >
          <span
            ref="breathRef"
            class="inline-block"
            :class="{ 'tl-step-shimmer': sheen && isWorking }"
          >
            <Rendered v-if="renderLabel" :fn="renderLabel" :text="label" :working="true" />
            <template v-else>{{ label }}</template>
          </span>
        </span>
        <span
          ref="doneRef"
          class="tl-layer tl-layer--done"
          :data-active="isWorking ? undefined : ''"
        >
          <Rendered v-if="renderLabel" :fn="renderLabel" :text="doneText" :working="false" />
          <template v-else>{{ doneText }}</template>
        </span>
      </span>
      <span
        v-if="showTimer"
        ref="timerRef"
        class="tl-timer tabular-nums"
        :data-done="isWorking ? undefined : ''"
        aria-hidden="true"
      >
        0.0s
      </span>
      <span v-if="hasTrace" class="tl-count" aria-hidden="true">{{ steps.length }} 步</span>
      <span
        v-if="collapsible"
        class="tl-chev"
        :data-on="hasTrace ? '' : undefined"
        aria-hidden="true"
      >
        <HugeiconsIcon :icon="chevronIcon" size="1em" :stroke-width="2.2" />
      </span>
      <span class="sr-only" role="status">{{ announce }}</span>
    </HeadTag>

    <div
      v-if="hasTrace"
      class="tl-trace"
      :data-open="open ? '' : undefined"
      :aria-hidden="!open"
    >
      <div class="tl-trace-clip">
        <div class="tl-steps">
          <div
            v-for="(text, i) in steps"
            :key="`${i}-${text}`"
            class="tl-step group/step"
            :data-done="!isWorking || i < steps.length - 1 ? '' : undefined"
          >
            <span class="tl-node" aria-hidden="true">
              <HugeiconsIcon
                v-if="!isWorking || i < steps.length - 1"
                :icon="tickIcon"
                size="0.92em"
                :stroke-width="2.5"
              />
              <i v-else class="tl-live-dot" />
            </span>
            <span
              class="tl-step-text"
              :class="{ 'tl-step-shimmer': stepShimmer && isWorking && i === steps.length - 1 }"
            >
              {{ text }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
@keyframes thought-line-pulse {
  0%,
  100% {
    opacity: 0.45;
    transform: scale(0.88);
  }
  50% {
    opacity: 1;
    transform: scale(1.12);
  }
}

@keyframes thought-line-shimmer {
  to {
    background-position: -125% 0;
  }
}

.tl-layer {
  grid-area: 1 / 1;
  width: max-content;
  opacity: 0;
  filter: blur(var(--tl-blur));
  transition:
    opacity var(--tl-settle) cubic-bezier(0.23, 1, 0.32, 1),
    filter var(--tl-settle) cubic-bezier(0.23, 1, 0.32, 1);
}

.tl-layer--work[data-active] {
  opacity: 1;
  filter: none;
}

.tl-layer--done[data-active] {
  opacity: var(--tl-done, 0.86);
  filter: none;
}

.tl-timer {
  font-size: 0.86em;
  opacity: var(--tl-timer, 0.68);
  transition:
    opacity var(--tl-settle) ease,
    transform var(--tl-settle) cubic-bezier(0.77, 0, 0.175, 1);
}

.tl-timer[data-done] {
  opacity: var(--tl-done, 0.86);
}

.tl-count {
  margin-left: auto;
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid var(--border, rgba(255, 255, 255, 0.12));
  background: color-mix(in srgb, var(--tl-glyph, #818cf8) 12%, transparent);
  color: var(--text-muted, #94a3b8);
  font-size: 11px;
  font-weight: 500;
  line-height: 1.4;
}

.tl-chev {
  display: inline-flex;
  align-items: center;
  opacity: 0;
  color: var(--text-muted, #94a3b8);
  transition: opacity 200ms ease, transform 220ms cubic-bezier(0.23, 1, 0.32, 1);
}

.tl-chev[data-on] {
  opacity: 0.78;
}

.tl-root[data-open] .tl-chev {
  transform: rotate(180deg);
}

.tl-trace {
  display: grid;
  width: 100%;
  grid-template-rows: 0fr;
  transition: grid-template-rows var(--tl-settle) cubic-bezier(0.23, 1, 0.32, 1);
}

.tl-trace[data-open] {
  grid-template-rows: 1fr;
}

.tl-trace-clip {
  min-height: 0;
  overflow: hidden;
}

.tl-steps {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin-top: 8px;
  padding: 4px 0 2px 18px;
  font-size: 0.88em;
  font-weight: 400;
  line-height: 1.55;
}

/* 纵向发光思考线（连接每一条思考节点） */
.tl-steps::before {
  content: '';
  position: absolute;
  left: 6px;
  top: 6px;
  bottom: 6px;
  width: 1.5px;
  border-radius: 999px;
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--tl-glyph, #818cf8) 72%, transparent) 0%,
    color-mix(in srgb, var(--tl-glyph, #818cf8) 28%, transparent) 100%
  );
}

.tl-step {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}

.tl-node {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: 16px;
  height: 16px;
  margin-top: 2px;
  color: var(--tl-glyph, #818cf8);
  opacity: 0.88;
}

.tl-live-dot {
  display: block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--tl-glyph, #818cf8);
  box-shadow: 0 0 8px var(--tl-glyph, #818cf8);
  animation: thought-line-pulse 1.5s cubic-bezier(0.77, 0, 0.175, 1) infinite;
}

.tl-step-text {
  min-width: 0;
  flex: 1;
  color: var(--tl-color, var(--text, #e2e8f0));
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
  transition: opacity var(--tl-settle) ease;
}

.tl-step[data-done] .tl-step-text {
  opacity: 0.78;
}

/* 正在输出的思考行高光扫光：使用解析后的真实颜色而非 currentColor */
.tl-step-shimmer {
  background-image: linear-gradient(
    100deg,
    color-mix(in srgb, var(--tl-color, #e2e8f0) 58%, transparent) 28%,
    var(--tl-color, #e2e8f0) 50%,
    color-mix(in srgb, var(--tl-color, #e2e8f0) 58%, transparent) 72%
  );
  background-size: 250% 100%;
  background-position: 125% 0;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  -webkit-text-fill-color: transparent;
  animation: thought-line-shimmer var(--tl-shimmer) linear infinite;
}

@media (prefers-reduced-motion: reduce) {
  .tl-layer {
    filter: none;
    transition: opacity var(--tl-settle) ease;
  }
  .tl-live-dot {
    animation-duration: 2.4s;
  }
  .tl-step-shimmer {
    animation: none;
    background: none;
    color: var(--tl-color, inherit);
    -webkit-text-fill-color: currentColor;
  }
}
</style>
