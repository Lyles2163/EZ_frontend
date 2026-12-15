<!-- src/components/practice/ShareSubmitModal.vue -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { errorText } from '../../api/practice/errors'
import {
  SHARE_RESOURCE_TYPE_TEXT,
  fetchShareLogs,
  normalizeShareStatus,
  shareActionLabel,
  submitResourceShare,
  withdrawResourceShare,
  type ShareResourceType,
  type ShareReviewLog,
  type ShareStatus,
  type ShareStatusResult,
} from '../../api/practice/shareReview'
import { formatDateTime } from '../../utils/datetime'
import { useTheme } from '../../composables/useTheme'
import ShareStatusBadge from './ShareStatusBadge.vue'

const props = defineProps<{
  open: boolean
  resourceType: ShareResourceType
  resourceId: number | null
  resourceTitle: string
  shareStatus?: ShareStatus | string | null
  reviewNote?: string | null
  submitNote?: string | null
  disabledSubmitReason?: string | null
}>()

const emit = defineEmits<{
  close: []
  updated: [result: ShareStatusResult]
}>()

const theme = useTheme()
const note = ref('')
const busy = ref(false)
const errMsg = ref<string | null>(null)
const logs = ref<ShareReviewLog[]>([])
const logsLoading = ref(false)
const localStatus = ref<ShareStatus | null>(null)

const currentStatus = computed<ShareStatus>(() =>
  localStatus.value ?? normalizeShareStatus(props.shareStatus),
)
const canSubmit = computed(() => currentStatus.value === 'PRIVATE' || currentStatus.value === 'REJECTED')
const canWithdraw = computed(() => currentStatus.value === 'PENDING' || currentStatus.value === 'APPROVED')
const typeLabel = computed(() => SHARE_RESOURCE_TYPE_TEXT[props.resourceType])
const publicTargetLabel = computed(() =>
  props.resourceType === 'OJ_PROBLEM' ? '公共编程题 OJ 列表' : '公共题库',
)
const effectiveReviewNote = computed(() => {
  if (props.reviewNote?.trim()) return props.reviewNote.trim()
  const rejectLog = logs.value.find(l => l.action === 'REJECT' || l.action === 'FORCE_UNSHARE')
  return rejectLog?.note?.trim() || null
})
const submitBlockedReason = computed(() =>
  canSubmit.value ? (props.disabledSubmitReason?.trim() || null) : null,
)

async function loadLogs(): Promise<void> {
  if (!props.resourceId) {
    logs.value = []
    return
  }
  logsLoading.value = true
  try {
    logs.value = await fetchShareLogs(props.resourceType, props.resourceId)
  } catch {
    logs.value = []
  } finally {
    logsLoading.value = false
  }
}

watch(
  () => [props.open, props.resourceId, props.resourceType, props.shareStatus] as const,
  ([open, nextId, nextType], prev) => {
    if (!open) {
      localStatus.value = null
      return
    }
    localStatus.value = null
    const reopenedOrSwitched = !prev || !prev[0] || prev[1] !== nextId || prev[2] !== nextType
    if (reopenedOrSwitched) {
      errMsg.value = null
      note.value = props.submitNote ?? ''
      void loadLogs()
    }
  },
  { immediate: true },
)

async function handleSubmit(): Promise<void> {
  if (!props.resourceId || busy.value || submitBlockedReason.value) return
  busy.value = true
  errMsg.value = null
  try {
    const res = await submitResourceShare({
      resourceType: props.resourceType,
      resourceId: props.resourceId,
      note: note.value.trim() || undefined,
    })
    localStatus.value = res.shareStatus
    emit('updated', res)
    await loadLogs()
  } catch (err) {
    errMsg.value = errorText(err) ?? '提交共享申请失败'
  } finally {
    busy.value = false
  }
}

async function handleWithdraw(): Promise<void> {
  if (!props.resourceId || busy.value) return
  const msg = currentStatus.value === 'APPROVED'
    ? '确认从公共题库撤回并改回「仅自己可见」吗？撤回后其他用户将无法再看到该内容。'
    : '确认撤回当前的上传审核申请吗？'
  if (!window.confirm(msg)) return

  busy.value = true
  errMsg.value = null
  try {
    const res = await withdrawResourceShare({
      resourceType: props.resourceType,
      resourceId: props.resourceId,
    })
    localStatus.value = res.shareStatus
    emit('updated', res)
    await loadLogs()
  } catch (err) {
    errMsg.value = errorText(err) ?? '撤回失败'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="share-mask"
      :class="theme === 'dark' ? 'is-dark' : 'is-light'"
      @click.self="emit('close')"
    >
      <div class="share-modal" role="dialog" aria-modal="true" aria-label="上传至公共题库与审核状态">
        <header class="share-head">
          <div>
            <span class="share-eyebrow">UPLOAD TO PUBLIC · {{ typeLabel }}</span>
            <h3 class="share-title">{{ resourceTitle || '上传至公共题库' }}</h3>
          </div>
          <button type="button" class="share-close" aria-label="关闭" @click="emit('close')">✕</button>
        </header>

        <div class="share-body">
          <div class="status-row">
            <span class="status-label">当前状态</span>
            <ShareStatusBadge :status="currentStatus" />
          </div>

          <p v-if="currentStatus === 'REJECTED' && effectiveReviewNote" class="alert-box alert-box--err">
            <strong>驳回 / 下架说明：</strong>{{ effectiveReviewNote }}
          </p>

          <p v-else-if="currentStatus === 'APPROVED'" class="alert-box alert-box--ok">
            该{{ typeLabel }}已通过管理员审核并上传至全站{{ publicTargetLabel }}。若你后续修改内容，系统会自动退回私有状态，需重新提交审核。
          </p>

          <p v-else-if="currentStatus === 'PENDING'" class="alert-box alert-box--warn">
            已提交至管理员审核中心，审核通过后将自动公开至全站{{ publicTargetLabel }}。
          </p>

          <p v-else class="alert-box">
            提交上传申请后，由管理员审核通过即可公开至全站{{ publicTargetLabel }}，所有用户均可浏览练习，维护权限仍仅归你本人。
          </p>

          <p v-if="submitBlockedReason" class="alert-box alert-box--warn">
            <strong>暂不可提交：</strong>{{ submitBlockedReason }}
          </p>

          <label v-if="canSubmit" class="field">
            <span class="field-label">给管理员的提交说明（可选，最多 300 字）</span>
            <textarea
              v-model="note"
              class="ctrl"
              rows="3"
              maxlength="300"
              placeholder="例如：题目来源、涵盖知识点、已完成校验或沙箱测试等…"
            />
          </label>

          <p v-if="errMsg" class="err-line">{{ errMsg }}</p>

          <div class="act-row">
            <button
              v-if="canSubmit"
              type="button"
              class="btn btn--primary"
              :disabled="busy || Boolean(submitBlockedReason)"
              @click="handleSubmit"
            >
              {{
                busy
                  ? '提交中…'
                  : currentStatus === 'REJECTED'
                    ? '修改后重新提交上传审核'
                    : `提交审核并上传至${resourceType === 'OJ_PROBLEM' ? '公共 OJ' : '公共题库'}`
              }}
            </button>

            <button
              v-if="canWithdraw"
              type="button"
              class="btn btn--danger"
              :disabled="busy"
              @click="handleWithdraw"
            >
              {{ busy ? '处理中…' : currentStatus === 'APPROVED' ? '从公共题库撤回' : '撤回上传审核申请' }}
            </button>

            <button type="button" class="btn btn--ghost" @click="emit('close')">关闭</button>
          </div>

          <section class="logs-box">
            <h4 class="logs-title">审核与状态流转记录</h4>
            <p v-if="logsLoading" class="logs-empty">正在加载流转记录…</p>
            <p v-else-if="logs.length === 0" class="logs-empty">暂无审核流转记录</p>
            <ul v-else class="logs-list">
              <li v-for="log in logs" :key="log.id" class="log-item">
                <div class="log-top">
                  <strong>{{ shareActionLabel(log.action) }}</strong>
                  <span class="log-meta">{{ log.operatorName }} · {{ formatDateTime(log.createdAt) }}</span>
                </div>
                <p v-if="log.note" class="log-note">{{ log.note }}</p>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.share-mask {
  --text-primary: #18181b;
  --text-secondary: #3f3f46;
  --text-muted: #71717a;
  --p-idle: #ffffff;
  --p-surface: #ffffff;
  --p-surface-2: #f8fafc;
  --p-border: rgba(24, 24, 27, 0.12);
  --p-border-strong: rgba(24, 24, 27, 0.22);
  --p-accent: #059669;
  --p-accent-ink: #ffffff;
  --p-correct: #16a34a;
  --p-wrong: #dc2626;
  --p-pending: #d97706;

  position: fixed;
  inset: 0;
  z-index: 1260;
  background: rgba(15, 23, 42, 0.48);
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  padding: 20px;
}

.share-mask.is-dark {
  --text-primary: #f8fafc;
  --text-secondary: #dbe4f0;
  --text-muted: #9eb0c9;
  --p-idle: #243047;
  --p-surface: #172033;
  --p-surface-2: #202c44;
  --p-border: rgba(148, 163, 184, 0.24);
  --p-border-strong: rgba(203, 213, 225, 0.4);
  --p-accent: #34d399;
  --p-accent-ink: #052e16;
  --p-correct: #4ade80;
  --p-wrong: #f87171;
  --p-pending: #fbbf24;
  background: rgba(6, 10, 20, 0.72);
}

.share-modal {
  width: min(560px, 100%);
  max-height: 88vh;
  display: flex;
  flex-direction: column;
  border-radius: 20px;
  border: 1px solid var(--p-border-strong, rgba(148, 163, 184, 0.3));
  background: var(--p-surface, #172033);
  color: var(--text-primary, #f8fafc);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45);
  overflow: hidden;
}

.share-head {
  padding: 18px 20px 14px;
  border-bottom: 1px solid var(--p-border, rgba(148, 163, 184, 0.2));
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.share-eyebrow {
  display: block;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: var(--p-accent, #34d399);
  margin-bottom: 4px;
}

.share-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
}

.share-close {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  border: 1px solid var(--p-border, rgba(148, 163, 184, 0.24));
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}

.share-body {
  padding: 16px 20px 20px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.status-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.status-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
}

.alert-box {
  margin: 0;
  padding: 10px 12px;
  border-radius: 11px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--text-secondary);
}

.alert-box--err {
  border-color: rgba(248, 113, 113, 0.42);
  background: rgba(248, 113, 113, 0.12);
  color: var(--p-wrong);
}

.alert-box--ok {
  border-color: rgba(52, 211, 153, 0.36);
  background: rgba(52, 211, 153, 0.12);
  color: var(--p-correct);
}

.alert-box--warn {
  border-color: rgba(251, 191, 36, 0.36);
  background: rgba(251, 191, 36, 0.12);
  color: var(--p-pending);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.ctrl {
  width: 100%;
  box-sizing: border-box;
  padding: 9px 11px;
  border-radius: 10px;
  border: 1px solid var(--p-border-strong);
  background: var(--p-idle);
  color: var(--text-primary);
  font: inherit;
  font-size: 13px;
  resize: vertical;
}

.err-line {
  margin: 0;
  font-size: 12.5px;
  color: var(--p-wrong);
}

.act-row {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}

.btn {
  height: 36px;
  padding: 0 15px;
  border-radius: 10px;
  border: 1px solid var(--p-border-strong);
  background: var(--p-surface-2);
  color: var(--text-primary);
  font: inherit;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
}

.btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.btn--primary {
  background: var(--p-accent, #10b981);
  border-color: var(--p-accent, #10b981);
  color: var(--p-accent-ink, #052e16);
}

.btn--danger {
  border-color: rgba(248, 113, 113, 0.45);
  background: rgba(248, 113, 113, 0.14);
  color: var(--p-wrong);
}

.logs-box {
  margin-top: 4px;
  padding-top: 12px;
  border-top: 1px solid var(--p-border);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.logs-title {
  margin: 0;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-secondary);
}

.logs-empty {
  margin: 0;
  font-size: 12px;
  color: var(--text-muted);
}

.logs-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 180px;
  overflow-y: auto;
}

.log-item {
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--p-border);
  background: var(--p-surface-2);
}

.log-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}

.log-meta {
  font-size: 11px;
  color: var(--text-muted);
}

.log-note {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.45;
}
</style>
