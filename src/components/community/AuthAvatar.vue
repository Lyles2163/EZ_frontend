<!-- src/components/community/AuthAvatar.vue -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { loadAuthedMediaUrl } from '../../api/community'

const props = withDefaults(
  defineProps<{
    src?: string | null
    name: string
    size?: number
    ringColor?: string
  }>(),
  {
    src: null,
    size: 38,
    ringColor: '',
  },
)

const resolvedUrl = ref<string | null>(null)
const broken = ref(false)
let seq = 0

watch(
  () => props.src,
  async val => {
    const mine = ++seq
    broken.value = false
    if (!val?.trim()) {
      resolvedUrl.value = null
      return
    }
    const url = await loadAuthedMediaUrl(val)
    if (mine === seq) {
      resolvedUrl.value = url
    }
  },
  { immediate: true },
)

const initial = computed(() => {
  const clean = props.name?.trim() || '学'
  return clean.slice(0, 1).toUpperCase()
})

const styleObj = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  fontSize: `${Math.max(12, Math.round(props.size * 0.42))}px`,
  boxShadow: props.ringColor ? `0 0 0 2px ${props.ringColor}` : undefined,
}))
</script>

<template>
  <span class="cm-avatar" :style="styleObj">
    <img
      v-if="resolvedUrl && !broken"
      class="cm-avatar__img"
      :src="resolvedUrl"
      :alt="name"
      @error="broken = true"
    />
    <span v-else class="cm-avatar__fallback">{{ initial }}</span>
  </span>
</template>

<style scoped>
.cm-avatar {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  border-radius: 50%;
  overflow: hidden;
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.24), rgba(129, 140, 248, 0.24));
  border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.12));
  color: var(--text-primary);
  font-weight: 700;
  user-select: none;
}

.cm-avatar__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cm-avatar__fallback {
  line-height: 1;
}
</style>
