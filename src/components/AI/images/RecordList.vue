<script setup lang="ts">
/**
 * 本次会话的生成记录。后端不落库，所以这里只有内存态：
 * 刷新页面即清空，删除也只是把图从列表里移走（MinIO 里的对象不会被删，也没接口能删）。
 */
import type { GenerationRecord } from '../../../api/image'
import { formatDateTime, formatDuration, recordSizeLabel } from './format'

interface Props {
  records: GenerationRecord[]
  activeId: string
  checkedIds: string[]
  allChecked: boolean
}

defineProps<Props>()

const emit = defineEmits<{
  (e: 'create'): void
  (e: 'select', id: string): void
  (e: 'toggle', id: string): void
  (e: 'toggle-all'): void
  (e: 'remove'): void
}>()

const ICONS: Record<string, string> = {
  plus: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  trash: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/></svg>'
}
</script>

<template>
  <aside class="col">
    <div class="head">
      <div class="head-left">
        <span class="head-eyebrow">SESSION</span>
        <h2 class="head-title">本次会话</h2>
      </div>
      <span class="head-count">{{ records.length }}</span>
    </div>

    <div class="toolbar">
      <button type="button" class="tool tool--primary" @click="emit('create')">
        <span class="tool-icon" v-html="ICONS.plus" />新建
      </button>
      <button type="button" class="tool" :disabled="records.length === 0" @click="emit('toggle-all')">
        <span class="tool-icon" v-html="ICONS.check" />全选
      </button>
      <button type="button" class="tool tool--danger" :disabled="checkedIds.length === 0" @click="emit('remove')">
        <span class="tool-icon" v-html="ICONS.trash" />移除
      </button>
    </div>

    <div class="list">
      <div v-if="records.length === 0" class="hint-box">
        <p class="hint-title">暂无生成记录</p>
        <p class="hint">
          后端不保存生成记录，这里只留本次会话的结果，刷新即清空。
        </p>
      </div>

      <article
        v-for="record in records"
        :key="record.id"
        class="card"
        :data-active="record.id === activeId ? '' : undefined"
        @click="emit('select', record.id)"
      >
        <div class="card-top">
          <input
            class="check"
            type="checkbox"
            :checked="checkedIds.includes(record.id)"
            aria-label="选择该记录"
            @click.stop
            @change="emit('toggle', record.id)"
          />
          <p class="card-title">{{ record.prompt }}</p>
          <span class="tag tag-ok">{{ record.images.length }} 张</span>
        </div>

        <div class="card-body">
          <img
            v-if="record.images[0]?.url"
            class="thumb"
            :src="record.images[0].url"
            alt=""
          />
          <div v-else class="thumb thumb-empty" />

          <div class="meta">
            <span class="chip">{{ recordSizeLabel(record) }}</span>
            <span class="chip chip-time">{{ formatDuration(record.latencyMs) }}</span>
          </div>
        </div>

        <p class="card-time">{{ record.modelName }} · {{ formatDateTime(record.createdAt) }}</p>
      </article>
    </div>
  </aside>
</template>

<style scoped>
.col {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  padding: 16px 14px 14px;
  background: transparent;
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 2px 12px;
}

.head-left {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.head-eyebrow {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: var(--ai-accent);
}

.head-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}

.head-count {
  min-width: 26px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--ai-surface-2, var(--sb-active));
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: center;
}

.toolbar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  padding: 0 0 12px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 10px;
}

.tool {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 6px 8px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--ai-surface-2, var(--sb-bg));
  color: var(--text);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.tool:hover:not(:disabled) {
  background: var(--sb-hover);
  border-color: var(--border-strong, var(--border));
}

.tool--primary {
  border-color: color-mix(in srgb, var(--ai-accent) 34%, transparent);
  background: var(--ai-accent-soft);
  color: var(--ai-accent);
}

.tool--danger:hover:not(:disabled) {
  border-color: rgba(239, 68, 68, 0.35);
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
}

.tool:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.tool-icon {
  display: inline-grid;
  place-items: center;
}

.tool-icon :deep(svg) {
  display: block;
}

.list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 2px 2px 8px 0;
  scrollbar-width: thin;
}

.hint-box {
  margin: auto 0;
  padding: 20px 14px;
  border: 1px dashed var(--border);
  border-radius: 14px;
  background: var(--ai-surface-2, transparent);
  text-align: center;
}

.hint-title {
  margin: 0 0 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}

.hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted);
}

.card {
  padding: 11px;
  border: 1px solid var(--border);
  border-radius: 13px;
  background: var(--ai-surface-2, transparent);
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
}

.card:hover {
  background: var(--sb-hover);
  border-color: var(--border-strong, var(--border));
  transform: translateY(-1px);
}

.card[data-active] {
  border-color: color-mix(in srgb, var(--ai-accent) 55%, transparent);
  background: var(--ai-accent-soft);
}

.card-top {
  display: flex;
  align-items: center;
  gap: 7px;
}

.check {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  accent-color: var(--ai-accent, var(--text));
  cursor: pointer;
}

.card-title {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tag {
  flex-shrink: 0;
  padding: 1.5px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
}

.tag-ok {
  background: rgba(56, 189, 248, 0.16);
  color: #0284c7;
}

.dark .tag-ok {
  color: #7dd3fc;
}

.card-body {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px;
  margin-top: 9px;
}

.thumb {
  width: 48px;
  height: 48px;
  flex-shrink: 0;
  border-radius: 9px;
  object-fit: cover;
  border: 1px solid var(--border);
  background: var(--main-bg);
}

.thumb-empty {
  border: 1px dashed var(--border);
}

.meta {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
}

.chip {
  padding: 1.5px 7px;
  border-radius: 6px;
  background: var(--main-bg);
  border: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 10.5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.chip-time {
  background: rgba(16, 185, 129, 0.14);
  border-color: rgba(16, 185, 129, 0.25);
  color: #059669;
}

.dark .chip-time {
  color: #6ee7b7;
}

.card-time {
  margin: 8px 0 0;
  font-size: 11px;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
