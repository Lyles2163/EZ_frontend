<!-- src/components/practice/ShareStatusBadge.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { shareStatusLabel, shareStatusTone, type ShareStatus } from '../../api/practice/shareReview'

const props = defineProps<{
  status?: ShareStatus | string | null
  compact?: boolean
}>()

const label = computed(() => shareStatusLabel(props.status))
const tone = computed(() => shareStatusTone(props.status))
</script>

<template>
  <span class="share-badge" :class="[`share-badge--${tone}`, { 'share-badge--compact': compact }]">
    <i class="share-dot" aria-hidden="true" />
    <span>{{ label }}</span>
  </span>
</template>

<style scoped>
.share-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  color: var(--text-muted);
  white-space: nowrap;
}

.share-badge--compact {
  padding: 1px 7px;
  font-size: 10.5px;
}

.share-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.share-badge--pending {
  color: var(--p-pending);
  background: rgba(251, 191, 36, 0.14);
  border-color: rgba(251, 191, 36, 0.36);
}

.share-badge--correct {
  color: var(--p-correct);
  background: rgba(52, 211, 153, 0.14);
  border-color: rgba(52, 211, 153, 0.36);
}

.share-badge--wrong {
  color: var(--p-wrong);
  background: rgba(248, 113, 113, 0.14);
  border-color: rgba(248, 113, 113, 0.36);
}
</style>
