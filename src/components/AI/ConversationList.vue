<script setup lang="ts">
import type { Conversation } from '../../api/chat'

defineProps<{
  items: Conversation[]
  activeId: number | null
  hasMore: boolean
}>()

const emit = defineEmits<{
  select: [id: number]
  more: []
}>()

const fmtTime = (ms: number): string => {
  if (!Number.isFinite(ms)) return ''
  const d = new Date(ms)
  const sameDay = d.toDateString() === new Date().toDateString()
  return sameDay
    ? d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
}
</script>

<template>
  <!-- 挂在 Layout 的侧边栏里，所以宽度、显隐、收起都归父级：这里只做一列能滚的列表 -->
  <div class="convs">
    <div class="convs-head">
      <p class="convs-label">最近对话</p>
      <span v-if="items.length" class="convs-count">{{ items.length }}</span>
    </div>

    <ul class="convs-list">
      <li v-for="item in items" :key="item.id">
        <button
          type="button"
          class="conv-item"
          :data-active="item.id === activeId ? '' : undefined"
          @click="emit('select', item.id)"
        >
          <span class="conv-title">{{ item.title }}</span>
          <span class="conv-meta">
            <span class="conv-tag">{{ item.modelKey }}</span>
            <span class="conv-sep">·</span>
            <span>{{ item.effort }}</span>
            <span class="conv-time">{{ fmtTime(item.updateTime) }}</span>
          </span>
        </button>
      </li>
    </ul>

    <button v-if="hasMore" type="button" class="conv-more" @click="emit('more')">加载更多对话</button>
    <p v-if="!items.length" class="conv-empty">还没有对话记录</p>
  </div>
</template>

<style scoped>
.convs {
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
}

.convs-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 6px;
}

.convs-label {
  margin: 0;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.convs-count {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--sb-hover);
  border: 1px solid var(--border);
  font-size: 10.5px;
  font-weight: 600;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.convs-list {
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: 0 2px 0 0;
  list-style: none;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
  scrollbar-width: thin;
}

.conv-item {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 4px;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: 11px;
  background: transparent;
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
}

.conv-item:hover {
  background: var(--sb-hover);
  border-color: var(--border);
}

.conv-item[data-active] {
  background: var(--ai-accent-soft, var(--sb-active));
  border-color: color-mix(in srgb, var(--ai-accent, #818cf8) 36%, transparent);
}

.conv-item[data-active]::before {
  content: '';
  position: absolute;
  left: 0;
  top: 8px;
  bottom: 8px;
  width: 2.5px;
  border-radius: 999px;
  background: var(--ai-accent, #818cf8);
}

.conv-title {
  max-width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.35;
}

.conv-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  font-size: 11px;
  color: var(--text-muted);
}

.conv-tag {
  max-width: 108px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
}

.conv-sep {
  opacity: 0.55;
}

.conv-time {
  margin-left: auto;
  flex: none;
  font-variant-numeric: tabular-nums;
  opacity: 0.85;
}

.conv-more {
  height: 30px;
  border: 1px dashed var(--border);
  border-radius: 9px;
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.conv-more:hover {
  background: var(--sb-hover);
  border-color: var(--border-strong, var(--border));
  color: var(--text);
}

.conv-empty {
  margin: 6px 6px 0;
  padding: 12px 10px;
  border: 1px dashed var(--border);
  border-radius: 10px;
  font-size: 12px;
  color: var(--text-muted);
  text-align: center;
}
</style>
