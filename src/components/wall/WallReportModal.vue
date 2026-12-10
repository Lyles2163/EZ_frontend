<!-- src/components/wall/WallReportModal.vue -->
<script setup lang="ts">
import { ref, watch } from 'vue'
import type { WallNoteVO } from '../../api/messageWall'

const props = defineProps<{
  note: WallNoteVO | null
}>()

const emit = defineEmits<{
  close: []
  submit: [noteId: number, reason: string]
}>()

const PRESETS = ['广告或垃圾刷屏', '不友善或攻击言论', '涉及个人隐私泄露', '其他不当内容']
const selected = ref(PRESETS[0]!)
const detail = ref('')

watch(
  () => props.note?.id,
  () => {
    selected.value = PRESETS[0]!
    detail.value = ''
  },
)

function confirmReport() {
  if (!props.note) return
  const reason = detail.value.trim() ? `${selected.value}：${detail.value.trim()}` : selected.value
  emit('submit', props.note.id, reason)
}
</script>

<template>
  <Teleport to="body">
    <div v-if="note" class="rpt-mask" @click.self="emit('close')">
      <div class="rpt-dialog" role="dialog" aria-modal="true">
        <header class="rpt-head">
          <h3>举报便签</h3>
          <button type="button" class="rpt-close" aria-label="关闭" @click="emit('close')">×</button>
        </header>

        <div class="rpt-body">
          <p class="rpt-hint">请选择举报原因，我们将记录核查以维护友好学习氛围：</p>
          <div class="rpt-presets">
            <button
              v-for="r in PRESETS"
              :key="r"
              type="button"
              class="rpt-chip"
              :class="{ active: selected === r }"
              @click="selected = r"
            >
              {{ r }}
            </button>
          </div>
          <input
            v-model="detail"
            class="rpt-input"
            maxlength="100"
            placeholder="补充说明（可选）"
          />
        </div>

        <footer class="rpt-foot">
          <button type="button" class="rpt-btn rpt-btn--ghost" @click="emit('close')">取消</button>
          <button type="button" class="rpt-btn rpt-btn--danger" @click="confirmReport">提交举报</button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.rpt-mask {
  position: fixed;
  inset: 0;
  z-index: 1340;
  background: rgba(6, 7, 14, 0.65);
  backdrop-filter: blur(6px);
  display: grid;
  place-items: center;
  padding: 20px;
}

.rpt-dialog {
  width: min(420px, 100%);
  border-radius: 18px;
  background: var(--bg-elevated, #151621);
  border: 1px solid var(--glass-border-strong, rgba(255, 255, 255, 0.14));
  color: var(--text-primary);
  overflow: hidden;
}

.rpt-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 15px 18px;
  border-bottom: 1px solid var(--glass-border, rgba(255, 255, 255, 0.08));
}

.rpt-head h3 {
  margin: 0;
  font-size: 16px;
}

.rpt-close {
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font-size: 20px;
  cursor: pointer;
}

.rpt-body {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.rpt-hint {
  margin: 0;
  font-size: 13px;
  color: var(--text-secondary);
}

.rpt-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.rpt-chip {
  padding: 6px 11px;
  border-radius: 999px;
  border: 1px solid var(--glass-border-strong, rgba(255, 255, 255, 0.16));
  background: transparent;
  color: var(--text-secondary);
  font-size: 12.5px;
  cursor: pointer;
}

.rpt-chip.active {
  border-color: #f43f5e;
  background: rgba(244, 63, 94, 0.14);
  color: #fb7185;
}

.rpt-input {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid var(--glass-border-strong, rgba(255, 255, 255, 0.16));
  background: transparent;
  color: var(--text-primary);
  font-size: 13px;
  outline: none;
}

.rpt-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 18px 16px;
}

.rpt-btn {
  padding: 7px 15px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  border: 1px solid transparent;
}

.rpt-btn--ghost {
  background: transparent;
  border-color: var(--glass-border-strong, rgba(255, 255, 255, 0.16));
  color: var(--text-secondary);
}

.rpt-btn--danger {
  background: #e11d48;
  color: #fff;
}
</style>
