<!-- src/components/practice/AutoNextControl.vue -->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import BorderGlow from '../vuebits/BorderGlow.vue'
import { useTheme } from '../../composables/useTheme'
import { AUTO_NEXT_PRESETS } from '../../stores/practice'

const props = withDefaults(defineProps<{
  modelValue: number
  variant?: 'toolbar' | 'inline'
  calm?: boolean
}>(), {
  variant: 'toolbar',
  calm: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: number]
}>()

const theme = useTheme()
const rootRef = ref<HTMLElement | null>(null)
const panelOpen = ref(false)

/** 将历史缓存秒数归一化到当前支持的 3 档（关闭 0 / 3s / 5s）以便高亮对齐 */
const normalizedValue = computed<number>(() => {
  if (props.modelValue <= 0) return 0
  return props.modelValue >= 4 ? 5 : 3
})

const triggerLabel = computed(() =>
  normalizedValue.value > 0 ? `自动切题 ${normalizedValue.value}s` : '手动切题',
)

const popoverGlow = computed(() => {
  if (props.calm) {
    return theme.value === 'dark'
      ? { bg: '#111111', glowColor: '0 0 50', colors: ['#52525b', '#71717a', '#3f3f46'] }
      : { bg: '#ffffff', glowColor: '0 0 30', colors: ['#a1a1aa', '#71717a', '#d4d4d8'] }
  }
  return theme.value === 'dark'
    ? { bg: '#0f1626', glowColor: '158 76 58', colors: ['#34d399', '#38bdf8', '#818cf8'] }
    : { bg: '#ffffff', glowColor: '158 68 42', colors: ['#10b981', '#0284c7', '#6366f1'] }
})

function presetLabel(sec: number): string {
  return sec === 0 ? '关闭' : `${sec}s`
}

function selectPreset(sec: number): void {
  emit('update:modelValue', sec)
  if (props.variant === 'toolbar') {
    panelOpen.value = false
  }
}

function onDocPointerDown(event: PointerEvent): void {
  if (!panelOpen.value) return
  const target = event.target as Node | null
  if (target && rootRef.value?.contains(target)) return
  panelOpen.value = false
}

function onDocKeydown(event: KeyboardEvent): void {
  if (panelOpen.value && event.key === 'Escape') {
    event.stopPropagation()
    panelOpen.value = false
  }
}

function bindListeners(): void {
  if (typeof document === 'undefined') return
  document.addEventListener('pointerdown', onDocPointerDown)
  document.addEventListener('keydown', onDocKeydown)
}

function unbindListeners(): void {
  if (typeof document === 'undefined') return
  document.removeEventListener('pointerdown', onDocPointerDown)
  document.removeEventListener('keydown', onDocKeydown)
}

watch(panelOpen, open => {
  if (open) bindListeners()
  else unbindListeners()
})

onBeforeUnmount(unbindListeners)
</script>

<template>
  <!-- 顶部工具栏胶囊 + 精简浮层 -->
  <div
    v-if="variant === 'toolbar'"
    ref="rootRef"
    class="auto-ctrl"
    :class="[theme === 'dark' ? 'is-dark' : 'is-light', { 'is-calm': calm }]"
  >
    <button
      type="button"
      class="auto-trigger"
      :class="{ 'is-active': normalizedValue > 0, 'is-open': panelOpen }"
      :aria-expanded="panelOpen"
      aria-haspopup="dialog"
      title="设置答对后自动进入下一题的倒计时"
      @click="panelOpen = !panelOpen"
    >
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.5 2" />
        <path d="M9 2h6" />
      </svg>
      <span>{{ triggerLabel }}</span>
      <span class="auto-caret" aria-hidden="true">▾</span>
    </button>

    <Transition name="auto-pop">
      <div v-if="panelOpen" class="auto-popover-anchor" role="dialog" aria-label="答对自动切题设置">
        <BorderGlow
          :background-color="popoverGlow.bg"
          :glow-color="popoverGlow.glowColor"
          :colors="popoverGlow.colors"
          :border-radius="calm ? 12 : 16"
          :glow-radius="24"
          :glow-intensity="calm ? 0 : theme === 'dark' ? 0.85 : 0.55"
          :fill-opacity="calm ? 0 : theme === 'dark' ? 0.25 : 0.14"
          class-name="auto-popover-glow"
        >
          <div class="auto-popover">
            <div class="pop-head">
              <span class="pop-title">答对自动切题</span>
              <span class="pop-badge" :class="{ 'is-on': normalizedValue > 0 }">
                {{ normalizedValue > 0 ? `${normalizedValue}s` : '已关闭' }}
              </span>
            </div>
            <div class="preset-grid" role="radiogroup" aria-label="选择答对自动切题时间">
              <button
                v-for="sec in AUTO_NEXT_PRESETS"
                :key="sec"
                type="button"
                role="radio"
                :aria-checked="normalizedValue === sec"
                class="preset-chip"
                :class="{ 'preset-chip--on': normalizedValue === sec }"
                @click="selectPreset(sec)"
              >
                {{ presetLabel(sec) }}
              </button>
            </div>
          </div>
        </BorderGlow>
      </div>
    </Transition>
  </div>

  <!-- 菜单内单行超紧凑调节条（仅保留 关闭 / 3s / 5s） -->
  <div
    v-else
    class="inline-ctrl"
    :class="[theme === 'dark' ? 'is-dark' : 'is-light', { 'is-calm': calm }]"
    aria-label="答对自动切题设置"
  >
    <span class="inline-label">自动切题</span>
    <div class="inline-seg" role="radiogroup" aria-label="选择答对自动切题时间">
      <button
        v-for="sec in AUTO_NEXT_PRESETS"
        :key="sec"
        type="button"
        role="radio"
        :aria-checked="normalizedValue === sec"
        class="inline-seg-btn"
        :class="{ 'is-on': normalizedValue === sec }"
        @click="selectPreset(sec)"
      >
        {{ presetLabel(sec) }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.auto-ctrl {
  position: relative;
}

.auto-trigger {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 34px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-secondary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: border-color 150ms ease, background-color 150ms ease, color 150ms ease;
}

.auto-trigger:hover {
  border-color: var(--p-border-strong);
  color: var(--text-primary);
}

.auto-trigger.is-active {
  border-color: color-mix(in srgb, var(--p-accent) 44%, transparent);
  background: var(--p-accent-soft);
  color: var(--p-accent);
}

.auto-caret {
  font-size: 11px;
  opacity: 0.72;
  transition: transform 160ms ease;
}

.auto-trigger.is-open .auto-caret {
  transform: rotate(180deg);
}

.auto-popover-anchor {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 40;
  width: 224px;
}

.auto-popover-glow {
  width: 100%;
  display: block;
}

.auto-popover-glow :deep(.border-glow-inner) {
  overflow: hidden;
  border-radius: inherit;
}

.auto-popover {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pop-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
}

.pop-badge {
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  background: var(--p-surface-2);
  border: 1px solid var(--p-border);
  color: var(--text-muted);
}

.pop-badge.is-on {
  background: var(--p-accent-soft);
  border-color: color-mix(in srgb, var(--p-accent) 36%, transparent);
  color: var(--p-accent);
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.preset-chip {
  height: 30px;
  padding: 0 8px;
  border-radius: 9px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-secondary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
}

.preset-chip:hover {
  border-color: var(--p-border-strong);
  color: var(--text-primary);
}

.preset-chip--on {
  border-color: var(--p-accent);
  background: var(--p-accent);
  color: var(--p-accent-contrast, #052e16);
}

.is-light .preset-chip--on {
  color: var(--p-accent-contrast, #ffffff);
}

/* ============ 菜单内超紧凑单行分段条 ============ */
.inline-ctrl {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 4px 6px;
}

.inline-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-secondary);
  white-space: nowrap;
}

.inline-seg {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 9px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
}

.inline-seg-btn {
  appearance: none;
  border: 0;
  background: transparent;
  height: 24px;
  min-width: 36px;
  padding: 0 8px;
  border-radius: 7px;
  color: var(--text-secondary);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease, color 140ms ease;
}

.inline-seg-btn:hover {
  color: var(--text-primary);
}

.inline-seg-btn.is-on {
  background: var(--p-accent);
  color: var(--p-accent-contrast, #052e16);
  font-weight: 700;
}

.inline-ctrl.is-light .inline-seg-btn.is-on {
  color: var(--p-accent-contrast, #ffffff);
}

.inline-ctrl.is-calm .inline-seg-btn.is-on {
  background: var(--p-accent);
  color: var(--p-accent-contrast);
}

.auto-pop-enter-active,
.auto-pop-leave-active {
  transition: opacity 150ms ease, transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.auto-pop-enter-from,
.auto-pop-leave-to {
  opacity: 0;
  transform: translateY(-5px) scale(0.98);
}

@media (prefers-reduced-motion: reduce) {
  .auto-pop-enter-active,
  .auto-pop-leave-active {
    transition-duration: 80ms;
  }
  .auto-pop-enter-from,
  .auto-pop-leave-to {
    transform: none;
  }
}
</style>
