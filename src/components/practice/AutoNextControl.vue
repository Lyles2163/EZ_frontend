<!-- src/components/practice/AutoNextControl.vue -->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import JellyRadio, { type JellyRadioItem } from '../JellyRadio.vue'
import BorderGlow from '../vuebits/BorderGlow.vue'
import { useTheme } from '../../composables/useTheme'
import {
  AUTO_NEXT_PRESETS,
  MAX_AUTO_NEXT_SECONDS,
  parseAutoNextInput,
} from '../../stores/practice'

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
const draft = ref(props.modelValue > 0 ? String(props.modelValue) : '')

watch(() => props.modelValue, val => {
  draft.value = val > 0 ? String(val) : ''
})

const triggerLabel = computed(() =>
  props.modelValue > 0 ? `自动切题 ${props.modelValue}s` : '手动切题',
)

const isCustomActive = computed(() =>
  props.modelValue > 0 && !(AUTO_NEXT_PRESETS as readonly number[]).includes(props.modelValue),
)

const inlineRadioItems = computed<JellyRadioItem[]>(() => {
  const base: JellyRadioItem[] = AUTO_NEXT_PRESETS.map(sec => ({
    value: String(sec),
    label: sec === 0 ? '关闭' : `${sec}s`,
  }))
  if (isCustomActive.value) {
    base.push({
      value: String(props.modelValue),
      label: `${props.modelValue}s`,
    })
  }
  return base
})

const radioPalette = computed(() => {
  if (props.calm) {
    return theme.value === 'dark'
      ? {
          chip: 'rgba(255, 255, 255, 0.06)',
          active: '#fafafa',
          text: '#a1a1aa',
          activeText: '#080808',
        }
      : {
          chip: 'rgba(9, 9, 11, 0.06)',
          active: '#09090b',
          text: '#52525b',
          activeText: '#ffffff',
        }
  }
  return theme.value === 'dark'
    ? {
        chip: 'rgba(255, 255, 255, 0.065)',
        active: '#34d399',
        text: '#cbd5e1',
        activeText: '#04261a',
      }
    : {
        chip: 'rgba(24, 24, 27, 0.06)',
        active: '#059669',
        text: '#52525b',
        activeText: '#ffffff',
      }
})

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
  if (sec === 0) return props.variant === 'inline' ? '关闭' : '关闭（手动）'
  return `${sec}s`
}

function selectPreset(sec: number): void {
  emit('update:modelValue', sec)
  if (props.variant === 'toolbar') {
    panelOpen.value = false
  }
}

function onInlineRadioChange(val: string): void {
  const parsed = Number(val)
  if (Number.isFinite(parsed) && parsed >= 0) {
    selectPreset(parsed)
  }
}

function applyDraft(closeAfter = false): void {
  const parsed = parseAutoNextInput(draft.value)
  if (parsed === null) {
    draft.value = props.modelValue > 0 ? String(props.modelValue) : ''
    return
  }
  draft.value = parsed > 0 ? String(parsed) : ''
  emit('update:modelValue', parsed)
  if (closeAfter && props.variant === 'toolbar') {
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
  <!-- 顶部工具栏胶囊 + 浮层 -->
  <div
    v-if="variant === 'toolbar'"
    ref="rootRef"
    class="auto-ctrl"
    :class="[theme === 'dark' ? 'is-dark' : 'is-light', { 'is-calm': calm }]"
  >
    <button
      type="button"
      class="auto-trigger"
      :class="{ 'is-active': modelValue > 0, 'is-open': panelOpen }"
      :aria-expanded="panelOpen"
      aria-haspopup="dialog"
      title="设置答对后自动进入下一题的倒计时秒数"
      @click="panelOpen = !panelOpen"
    >
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.5 2" />
        <path d="M9 2h6" />
      </svg>
      <span>{{ triggerLabel }}</span>
      <span class="auto-caret" aria-hidden="true">▾</span>
    </button>

    <Transition name="auto-pop">
      <div v-if="panelOpen" class="auto-popover-anchor" role="dialog" aria-label="自动切题倒计时设置">
        <BorderGlow
          :background-color="popoverGlow.bg"
          :glow-color="popoverGlow.glowColor"
          :colors="popoverGlow.colors"
          :border-radius="calm ? 14 : 18"
          :glow-radius="30"
          :glow-intensity="calm ? 0 : theme === 'dark' ? 0.9 : 0.6"
          :fill-opacity="calm ? 0 : theme === 'dark' ? 0.3 : 0.18"
          class-name="auto-popover-glow"
        >
          <div class="auto-popover">
            <div class="pop-head">
              <span class="pop-title">答对自动切题</span>
              <span class="pop-badge" :class="{ 'is-on': modelValue > 0 }">
                {{ modelValue > 0 ? `${modelValue} 秒` : '已关闭' }}
              </span>
            </div>
            <p class="pop-desc">仅答对时按设定秒数自动进入下一题，答错保持停留方便复盘。</p>

            <div class="preset-grid">
              <button
                v-for="sec in AUTO_NEXT_PRESETS"
                :key="sec"
                type="button"
                class="preset-chip"
                :class="{ 'preset-chip--on': modelValue === sec }"
                @click="selectPreset(sec)"
              >
                {{ presetLabel(sec) }}
              </button>
            </div>

            <div class="custom-row">
              <label class="custom-label" for="drill-auto-next-toolbar-input">自定义</label>
              <div class="custom-input-wrap" :class="{ 'is-active': isCustomActive }">
                <input
                  id="drill-auto-next-toolbar-input"
                  v-model="draft"
                  type="number"
                  inputmode="numeric"
                  min="0"
                  :max="MAX_AUTO_NEXT_SECONDS"
                  step="1"
                  class="custom-input"
                  placeholder="1~30"
                  @keydown.enter.stop.prevent="applyDraft(true)"
                  @blur="applyDraft(false)"
                />
                <span class="custom-unit">秒</span>
              </div>
              <button type="button" class="apply-btn" @click="applyDraft(true)">应用</button>
            </div>
          </div>
        </BorderGlow>
      </div>
    </Transition>
  </div>

  <!-- 弹窗内联紧凑调节栏（基于 JellyRadio 弹簧胶囊） -->
  <div
    v-else
    class="inline-ctrl"
    :class="[theme === 'dark' ? 'is-dark' : 'is-light', { 'is-calm': calm }]"
    aria-label="快捷调整答对自动切题秒数"
  >
    <div class="inline-meta">
      <svg class="inline-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.4 1.8" />
        <path d="M9 2h6" />
      </svg>
      <span class="inline-label">答对自动切题</span>
    </div>

    <div class="inline-controls">
      <JellyRadio
        :items="inlineRadioItems"
        :value="String(modelValue)"
        aria-label="选择答对自动切题秒数"
        size="sm"
        :gap="5"
        :radius="999"
        :chip-color="radioPalette.chip"
        :active-color="radioPalette.active"
        :text-color="radioPalette.text"
        :active-text-color="radioPalette.activeText"
        :swell="0.06"
        :barge="2"
        :shrink="0.03"
        :jelly="0.85"
        class-name="inline-jelly-radio"
        @change="onInlineRadioChange"
      />
      <label class="inline-custom" :class="{ 'is-active': isCustomActive }" title="自定义秒数（0 表示关闭，1~30 秒）">
        <input
          v-model="draft"
          type="number"
          inputmode="numeric"
          min="0"
          :max="MAX_AUTO_NEXT_SECONDS"
          step="1"
          class="inline-input"
          placeholder="自定义"
          aria-label="自定义自动下一题秒数（0 表示关闭，1 到 30 秒）"
          @keydown.enter.stop.prevent="applyDraft(false)"
          @blur="applyDraft(false)"
        />
        <span class="inline-unit">s</span>
      </label>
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
  gap: 6px;
  height: 36px;
  padding: 0 13px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-secondary);
  font: inherit;
  font-size: 13px;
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
  top: calc(100% + 10px);
  right: 0;
  z-index: 40;
  width: 296px;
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
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pop-title {
  font-size: 14px;
  font-weight: 750;
  color: var(--text-primary);
}

.pop-badge {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11.5px;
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

.pop-desc {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-muted);
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
}

.preset-chip {
  height: 32px;
  padding: 0 8px;
  border-radius: 10px;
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

.custom-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--p-border);
}

.custom-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-secondary);
  white-space: nowrap;
}

.custom-input-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  height: 32px;
  padding: 0 10px;
  border-radius: 10px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  transition: border-color 140ms ease, box-shadow 140ms ease;
}

.custom-input-wrap:focus-within,
.custom-input-wrap.is-active {
  border-color: var(--p-accent);
  box-shadow: 0 0 0 2px var(--p-accent-soft);
}

.custom-input {
  width: 100%;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--text-primary);
  font: inherit;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  outline: none;
  appearance: textfield;
  -moz-appearance: textfield;
}

.custom-input::-webkit-inner-spin-button,
.custom-input::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.custom-unit {
  font-size: 12px;
  color: var(--text-muted);
}

.apply-btn {
  flex: none;
  height: 32px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--p-accent) 42%, transparent);
  background: var(--p-accent-soft);
  color: var(--p-accent);
  font: inherit;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}

.apply-btn:hover {
  background: var(--p-accent);
  color: var(--p-accent-contrast, #052e16);
}

.is-light .apply-btn:hover {
  color: var(--p-accent-contrast, #ffffff);
}

/* ============ 弹窗内联紧凑版 ============ */
.inline-ctrl {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 9px 13px;
  border-radius: 16px;
  border: 1px solid var(--p-border);
  background: rgba(255, 255, 255, 0.03);
}

.inline-ctrl.is-light {
  background: rgba(24, 24, 27, 0.025);
}

.inline-meta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-muted);
}

.inline-icon {
  flex: none;
  opacity: 0.8;
}

.inline-label {
  font-size: 12px;
  font-weight: 650;
  color: var(--text-muted);
  white-space: nowrap;
}

.inline-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.inline-jelly-radio {
  flex-wrap: wrap;
}

.inline-custom {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 28px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid var(--p-border);
  background: rgba(255, 255, 255, 0.045);
  transition: border-color 150ms ease, box-shadow 150ms ease, background-color 150ms ease;
}

.inline-ctrl.is-light .inline-custom {
  background: #ffffff;
}

.inline-custom:focus-within,
.inline-custom.is-active {
  border-color: var(--p-accent);
  box-shadow: 0 0 0 2px var(--p-accent-soft);
}

.inline-input {
  width: 34px;
  border: none;
  background: transparent;
  color: var(--text-primary);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: center;
  outline: none;
  appearance: textfield;
  -moz-appearance: textfield;
}

.inline-input::placeholder {
  color: var(--text-muted);
  font-weight: 500;
  opacity: 0.75;
}

.inline-input::-webkit-inner-spin-button,
.inline-input::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.inline-unit {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted);
}

.auto-pop-enter-active,
.auto-pop-leave-active {
  transition: opacity 160ms ease, transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
}

.auto-pop-enter-from,
.auto-pop-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.98);
}

@media (max-width: 520px) {
  .auto-popover-anchor {
    right: auto;
    left: 0;
    width: min(296px, calc(100vw - 32px));
  }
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

/* ============ 沉静黑白极简自动切题控件 ============ */
.auto-ctrl.is-calm .auto-trigger {
  height: 34px;
  border-radius: 9px;
  background: transparent;
  font-size: 12.5px;
}

.auto-ctrl.is-calm .auto-trigger.is-active {
  border-color: var(--text-primary);
  background: var(--p-accent-soft);
  color: var(--text-primary);
}

.auto-ctrl.is-calm .auto-popover-glow {
  border: 1px solid var(--p-border-strong);
  border-radius: 14px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.16);
}

.auto-ctrl.is-calm .pop-badge.is-on {
  background: var(--p-accent-soft);
  border-color: var(--p-border-strong);
  color: var(--text-primary);
}

.auto-ctrl.is-calm .apply-btn {
  border-color: var(--p-border-strong);
  background: transparent;
  color: var(--text-primary);
}

.auto-ctrl.is-calm .apply-btn:hover {
  background: var(--p-accent);
  border-color: var(--p-accent);
  color: var(--p-accent-contrast);
}

.inline-ctrl.is-calm {
  border-radius: 12px;
  background: var(--p-surface-2);
}
</style>
