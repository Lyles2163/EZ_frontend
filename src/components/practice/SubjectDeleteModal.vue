<!-- src/components/practice/SubjectDeleteModal.vue -->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  requiresTypedDeleteConfirmation,
  type ManageableSubjectScope,
} from '../../api/practice/subject'
import { useTheme } from '../../composables/useTheme'

export interface DeleteSubjectCandidate {
  id: number
  name: string
  scope: ManageableSubjectScope
  shared?: boolean
  questionCount: number
  paperCount?: number
  ownerName?: string
}

const props = withDefaults(defineProps<{
  open: boolean
  targets: DeleteSubjectCandidate[]
  busy?: boolean
  error?: string | null
}>(), {
  busy: false,
  error: null,
})

const emit = defineEmits<{
  close: []
  confirm: []
}>()

const theme = useTheme()
const confirmInput = ref('')
const ackChecked = ref(false)

const isBatch = computed(() => props.targets.length > 1)
const singleTarget = computed(() => (props.targets.length === 1 ? props.targets[0]! : null))
const needsTypedConfirm = computed(() => requiresTypedDeleteConfirmation(props.targets))

const requiredPhrase = computed(() => {
  if (!needsTypedConfirm.value) return ''
  return isBatch.value ? '确认删除' : (singleTarget.value?.name ?? '确认删除')
})

const totalQuestions = computed(() =>
  props.targets.reduce((sum, item) => sum + Math.max(0, item.questionCount), 0),
)

const totalPapers = computed(() =>
  props.targets.reduce((sum, item) => sum + Math.max(0, item.paperCount ?? 0), 0),
)

const hasHighRiskScope = computed(() =>
  props.targets.some(t => t.scope === 'PUBLIC' || t.scope === 'SHARED' || Boolean(t.shared)),
)

const canConfirm = computed(() => {
  if (props.busy || props.targets.length === 0) return false
  if (needsTypedConfirm.value) {
    return confirmInput.value.trim() === requiredPhrase.value
  }
  return ackChecked.value
})

function scopeLabel(item: DeleteSubjectCandidate): string {
  if (item.scope === 'PUBLIC') return '公共题库'
  if (item.scope === 'SHARED' || item.shared) return '已全站共享'
  return '个人题库'
}

function handleClose(): void {
  if (props.busy) return
  emit('close')
}

function onKeydown(e: KeyboardEvent): void {
  if (!props.open) return
  if (e.key === 'Escape' && !props.busy) {
    e.preventDefault()
    emit('close')
  }
}

watch(
  () => props.open,
  open => {
    if (open) {
      confirmInput.value = ''
      ackChecked.value = false
      if (typeof window !== 'undefined') window.addEventListener('keydown', onKeydown)
    } else if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', onKeydown)
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="sdm-fade">
      <div
        v-if="open && targets.length > 0"
        class="sdm-backdrop"
        :class="theme === 'dark' ? 'is-dark' : 'is-light'"
        role="dialog"
        aria-modal="true"
        aria-label="确认永久删除题库"
        @click.self="handleClose"
      >
        <div class="sdm-dialog">
          <header class="sdm-head">
            <div class="sdm-head-left">
              <span class="sdm-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M3 6h18" />
                  <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                  <path d="M10 11v6M14 11v6" />
                </svg>
              </span>
              <div>
                <div class="sdm-eyebrow">PERMANENT DELETE · 不可撤销</div>
                <h3 class="sdm-title">
                  {{ isBatch ? `确认批量删除 ${targets.length} 个题库` : `确认删除题库「${singleTarget?.name}」` }}
                </h3>
              </div>
            </div>
            <button
              type="button"
              class="sdm-close"
              :disabled="busy"
              aria-label="关闭弹窗"
              @click="handleClose"
            >
              ✕
            </button>
          </header>

          <div class="sdm-body">
            <div v-if="error" class="sdm-error" role="alert">{{ error }}</div>

            <!-- 受影响题库清单 -->
            <ul class="sdm-targets">
              <li v-for="t in targets" :key="t.id" class="sdm-target-row">
                <div class="sdm-target-main">
                  <strong class="sdm-target-name">{{ t.name }}</strong>
                  <span class="sdm-scope" :class="`is-${t.scope.toLowerCase()}`">{{ scopeLabel(t) }}</span>
                  <span v-if="t.ownerName" class="sdm-owner">{{ t.ownerName }}</span>
                </div>
                <span class="sdm-target-count">
                  {{ t.questionCount }} 题<template v-if="t.paperCount != null"> · {{ t.paperCount }} 份套卷</template>
                </span>
              </li>
            </ul>

            <!-- 级联影响范围 -->
            <div class="sdm-impact" :class="{ 'is-high-risk': hasHighRiskScope }">
              <p class="sdm-impact-title">
                本次操作将永久级联清理以下数据（合计 {{ totalQuestions }} 道题目<template v-if="totalPapers > 0">、{{ totalPapers }} 份套卷</template>）：
              </p>
              <ul class="sdm-impact-list">
                <li>题库科目本身、全部题目与选项内容</li>
                <li>关联套卷、文档导入批次记录与共享审核记录</li>
                <li>关联的历史作答记录、错题本、收藏记录与科目统计</li>
              </ul>
              <p v-if="hasHighRiskScope" class="sdm-high-warn">
                注意：所选目标包含公共题库或已全站共享题库，删除后全站所有用户都将无法再练习该题库。
              </p>
            </div>

            <!-- 高风险键入确认 / 常规勾选确认 -->
            <label v-if="needsTypedConfirm" class="sdm-confirm-field">
              <span>
                请输入 <strong class="sdm-phrase">{{ requiredPhrase }}</strong> 以确认永久删除：
              </span>
              <input
                v-model="confirmInput"
                type="text"
                class="sdm-input"
                :placeholder="`请输入：${requiredPhrase}`"
                autocomplete="off"
                :disabled="busy"
                @keyup.enter="canConfirm && emit('confirm')"
              />
            </label>

            <label v-else class="sdm-check-row">
              <input v-model="ackChecked" type="checkbox" :disabled="busy" />
              <span>我已知晓该操作不可恢复，确认永久级联删除该题库及关联题目</span>
            </label>
          </div>

          <footer class="sdm-foot">
            <button type="button" class="sdm-btn sdm-btn--ghost" :disabled="busy" @click="handleClose">
              取消
            </button>
            <button
              type="button"
              class="sdm-btn sdm-btn--danger"
              :disabled="!canConfirm"
              @click="emit('confirm')"
            >
              {{ busy ? '正在永久删除…' : isBatch ? `永久删除 ${targets.length} 个题库` : '确认永久删除' }}
            </button>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.sdm-backdrop {
  --m-surface: #ffffff;
  --m-surface-2: #f8fafc;
  --m-border: rgba(24, 24, 27, 0.12);
  --m-border-strong: rgba(24, 24, 27, 0.22);
  --m-ink: #0f172a;
  --m-sub: #475569;
  --m-muted: #64748b;
  --m-danger: #dc2626;
  --m-danger-soft: rgba(220, 38, 38, 0.10);
  --m-danger-border: rgba(220, 38, 38, 0.32);

  position: fixed;
  inset: 0;
  z-index: 180;
  display: grid;
  place-items: center;
  padding: 20px 16px;
  background: rgba(15, 23, 42, 0.48);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.sdm-backdrop.is-dark {
  --m-surface: #111827;
  --m-surface-2: #182235;
  --m-border: rgba(148, 163, 184, 0.20);
  --m-border-strong: rgba(203, 213, 225, 0.34);
  --m-ink: #f8fafc;
  --m-sub: #cbd5e1;
  --m-muted: #94a3b8;
  --m-danger: #f87171;
  --m-danger-soft: rgba(248, 113, 113, 0.14);
  --m-danger-border: rgba(248, 113, 113, 0.38);

  background: rgba(2, 6, 23, 0.76);
}

.sdm-dialog {
  width: min(540px, calc(100vw - 28px));
  max-height: min(86vh, 680px);
  display: flex;
  flex-direction: column;
  border-radius: 20px;
  border: 1px solid var(--m-border-strong);
  background: var(--m-surface);
  color: var(--m-ink);
  box-shadow: 0 28px 72px rgba(0, 0, 0, 0.38);
  overflow: hidden;
}

.sdm-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 20px 22px 16px;
  border-bottom: 1px solid var(--m-border);
}

.sdm-head-left {
  display: flex;
  align-items: center;
  gap: 13px;
  min-width: 0;
}

.sdm-icon {
  flex: none;
  width: 42px;
  height: 42px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  background: var(--m-danger-soft);
  border: 1px solid var(--m-danger-border);
  color: var(--m-danger);
}

.sdm-eyebrow {
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: var(--m-danger);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.sdm-title {
  margin: 3px 0 0;
  font-size: 17px;
  font-weight: 800;
  line-height: 1.3;
  word-break: break-word;
}

.sdm-close {
  flex: none;
  width: 32px;
  height: 32px;
  border-radius: 999px;
  border: 1px solid var(--m-border);
  background: transparent;
  color: var(--m-muted);
  cursor: pointer;
  display: grid;
  place-items: center;
}

.sdm-close:hover:not(:disabled) {
  color: var(--m-ink);
  border-color: var(--m-border-strong);
}

.sdm-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 18px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sdm-error {
  padding: 10px 13px;
  border-radius: 11px;
  border: 1px solid var(--m-danger-border);
  background: var(--m-danger-soft);
  color: var(--m-danger);
  font-size: 13px;
}

.sdm-targets {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 7px;
  max-height: 168px;
  overflow-y: auto;
}

.sdm-target-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--m-border);
  background: var(--m-surface-2);
}

.sdm-target-main {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  min-width: 0;
}

.sdm-target-name {
  font-size: 13.5px;
  color: var(--m-ink);
}

.sdm-scope {
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  border: 1px solid var(--m-border);
  color: var(--m-sub);
}

.sdm-scope.is-public {
  border-color: var(--m-danger-border);
  background: var(--m-danger-soft);
  color: var(--m-danger);
}

.sdm-scope.is-shared {
  border-color: rgba(245, 158, 11, 0.42);
  background: rgba(245, 158, 11, 0.14);
  color: #f59e0b;
}

.sdm-owner {
  font-size: 11.5px;
  color: var(--m-muted);
}

.sdm-target-count {
  flex: none;
  font-size: 12px;
  color: var(--m-muted);
  font-variant-numeric: tabular-nums;
}

.sdm-impact {
  padding: 13px 15px;
  border-radius: 13px;
  border: 1px solid var(--m-danger-border);
  background: var(--m-danger-soft);
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.sdm-impact-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--m-ink);
}

.sdm-impact-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12.5px;
  color: var(--m-sub);
}

.sdm-high-warn {
  margin: 3px 0 0;
  padding-top: 7px;
  border-top: 1px dashed var(--m-danger-border);
  font-size: 12.5px;
  font-weight: 700;
  color: var(--m-danger);
}

.sdm-confirm-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
  color: var(--m-sub);
}

.sdm-phrase {
  padding: 1px 6px;
  border-radius: 6px;
  background: var(--m-surface-2);
  border: 1px solid var(--m-border-strong);
  color: var(--m-ink);
  user-select: all;
}

.sdm-input {
  width: 100%;
  box-sizing: border-box;
  height: 40px;
  padding: 0 13px;
  border-radius: 11px;
  border: 1px solid var(--m-border-strong);
  background: var(--m-surface-2);
  color: var(--m-ink);
  font: inherit;
  font-size: 13.5px;
  outline: none;
}

.sdm-input:focus {
  border-color: var(--m-danger);
  box-shadow: 0 0 0 3px var(--m-danger-soft);
}

.sdm-check-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 10px 12px;
  border-radius: 11px;
  border: 1px solid var(--m-border);
  background: var(--m-surface-2);
  font-size: 13px;
  color: var(--m-ink);
  cursor: pointer;
}

.sdm-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding: 14px 22px 18px;
  border-top: 1px solid var(--m-border);
}

.sdm-btn {
  height: 38px;
  padding: 0 18px;
  border-radius: 10px;
  font: inherit;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
  transition: opacity 140ms ease, background-color 140ms ease, border-color 140ms ease;
}

.sdm-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.sdm-btn--ghost {
  border: 1px solid var(--m-border-strong);
  background: transparent;
  color: var(--m-sub);
}

.sdm-btn--ghost:hover:not(:disabled) {
  color: var(--m-ink);
  background: var(--m-surface-2);
}

.sdm-btn--danger {
  border: 1px solid #dc2626;
  background: #dc2626;
  color: #ffffff;
}

.sdm-btn--danger:hover:not(:disabled) {
  background: #b91c1c;
  border-color: #b91c1c;
}

.sdm-fade-enter-active,
.sdm-fade-leave-active {
  transition: opacity 160ms ease;
}

.sdm-fade-enter-from,
.sdm-fade-leave-to {
  opacity: 0;
}
</style>
