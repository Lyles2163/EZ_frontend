<!-- src/components/community/AuthImage.vue -->
<script setup lang="ts">
import { ref, watch } from 'vue'
import { loadAuthedMediaUrl } from '../../api/community'

const props = withDefaults(
  defineProps<{
    src: string
    alt?: string
    fit?: 'cover' | 'contain'
  }>(),
  {
    alt: '圈子图片',
    fit: 'cover',
  },
)

const emit = defineEmits<{ preview: [resolvedUrl: string] }>()

const resolvedUrl = ref<string | null>(null)
const failed = ref(false)
let seq = 0

watch(
  () => props.src,
  async val => {
    const mine = ++seq
    failed.value = false
    const url = await loadAuthedMediaUrl(val)
    if (mine === seq) {
      resolvedUrl.value = url
      if (!url) failed.value = true
    }
  },
  { immediate: true },
)

function onClick() {
  if (resolvedUrl.value && !failed.value) {
    emit('preview', resolvedUrl.value)
  }
}
</script>

<template>
  <div class="cm-img-wrap" :class="{ 'is-ready': !!resolvedUrl && !failed }" @click="onClick">
    <img
      v-if="resolvedUrl && !failed"
      :src="resolvedUrl"
      :alt="alt"
      :style="{ objectFit: fit }"
      class="cm-img"
      @error="failed = true"
    />
    <div v-else-if="failed" class="cm-img-placeholder">图片加载失败</div>
    <div v-else class="cm-img-skeleton" />
  </div>
</template>

<style scoped>
.cm-img-wrap {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: inherit;
  background: var(--bg-soft, rgba(255, 255, 255, 0.04));
}

.cm-img-wrap.is-ready {
  cursor: zoom-in;
}

.cm-img {
  width: 100%;
  height: 100%;
  display: block;
  transition: transform 0.28s ease;
}

.cm-img-wrap.is-ready:hover .cm-img {
  transform: scale(1.03);
}

.cm-img-skeleton {
  width: 100%;
  height: 100%;
  background: linear-gradient(
    110deg,
    rgba(255, 255, 255, 0.03) 25%,
    rgba(245, 158, 11, 0.09) 45%,
    rgba(255, 255, 255, 0.03) 65%
  );
  background-size: 200% 100%;
  animation: cm-shimmer 1.4s ease-in-out infinite;
}

.cm-img-placeholder {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  font-size: 12px;
  color: var(--text-muted);
}

@keyframes cm-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
</style>
