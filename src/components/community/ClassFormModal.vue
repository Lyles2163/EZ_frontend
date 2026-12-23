<!-- src/components/community/ClassFormModal.vue -->
<script setup lang="ts">
import { ref, watch } from 'vue'
import {
  CLASS_TONE_OPTIONS,
  type ClassCoverTone,
  type CreateClassReq,
} from '../../api/community'
import EzLoading from '../common/EzLoading.vue'

const props = defineProps<{
  open: boolean
  mode: 'create' | 'join'
  submitting: boolean
}>()

const emit = defineEmits<{
  close: []
  create: [payload: CreateClassReq]
  join: [inviteCode: string]
}>()

const name = ref('')
const description = ref('')
const coverTone = ref<ClassCoverTone>('amber')
const isPublic = ref(true)
const inviteCode = ref('')
const localError = ref<string | null>(null)

watch(
  () => [props.open, props.mode],
  () => {
    localError.value = null
    if (props.open) {
      if (props.mode === 'create') {
        name.value = ''
        description.value = ''
        coverTone.value = 'amber'
        isPublic.value = true
      } else {
        inviteCode.value = ''
      }
    }
  },
)

function handleSubmit() {
  localError.value = null
  if (props.mode === 'create') {
    if (!name.value.trim()) {
      localError.value = '请填写班级名称'
      return
    }
    emit('create', {
      name: name.value.trim(),
      description: description.value.trim(),
      coverTone: coverTone.value,
      isPublic: isPublic.value,
    })
  } else {
    const code = inviteCode.value.trim().toUpperCase()
    if (code.length < 4) {
      localError.value = '请输入有效的班级邀请码'
      return
    }
    emit('join', code)
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="cm-modal-mask" @click.self="emit('close')">
      <div class="cm-modal" role="dialog" aria-modal="true">
        <header class="cm-modal__head">
          <div>
            <span class="cm-modal__eyebrow">{{ mode === 'create' ? 'NEW CLASSROOM' : 'JOIN CLASSROOM' }}</span>
            <h3 class="cm-modal__title">
              {{ mode === 'create' ? '创建专属班级' : '输入邀请码加入班级' }}
            </h3>
          </div>
          <button type="button" class="cm-modal__close" aria-label="关闭" @click="emit('close')">×</button>
        </header>

        <form class="cm-modal__body" @submit.prevent="handleSubmit">
          <template v-if="mode === 'create'">
            <label class="cm-field">
              <span class="cm-field__label">班级名称 *</span>
              <input
                v-model="name"
                class="cm-input"
                type="text"
                maxlength="60"
                placeholder="例如：2026 计算机考研冲刺班"
                autofocus
              />
            </label>

            <label class="cm-field">
              <span class="cm-field__label">班级简介 / 学习目标</span>
              <textarea
                v-model="description"
                class="cm-textarea"
                rows="3"
                maxlength="240"
                placeholder="写下班级约定、每日刷题目标或课程说明..."
              />
            </label>

            <div class="cm-field">
              <span class="cm-field__label">班级主题色</span>
              <div class="tone-row">
                <button
                  v-for="t in CLASS_TONE_OPTIONS"
                  :key="t.value"
                  type="button"
                  class="tone-chip"
                  :class="{ active: coverTone === t.value }"
                  @click="coverTone = t.value"
                >
                  <span class="tone-dot" :style="{ background: t.accent }" />
                  <span>{{ t.label }}</span>
                </button>
              </div>
            </div>

            <label class="cm-switch-row">
              <input v-model="isPublic" type="checkbox" />
              <span>允许在「发现公开班级」列表中展示，供同学一键加入</span>
            </label>

            <p class="cm-tip">创建后你将自动担任该班级老师，可发布班级习题、管理成员并查看成绩统计。</p>
          </template>

          <template v-else>
            <label class="cm-field">
              <span class="cm-field__label">6 位班级邀请码 *</span>
              <input
                v-model="inviteCode"
                class="cm-input cm-input--code"
                type="text"
                maxlength="16"
                placeholder="例如：A7K9P2"
                autofocus
              />
            </label>
            <p class="cm-tip">向班级老师获取邀请码后即可快速加入，同步查看班级练习与学习时长排行榜。</p>
          </template>

          <p v-if="localError" class="cm-inline-err">{{ localError }}</p>

          <footer class="cm-modal__foot">
            <button type="button" class="cm-btn cm-btn--ghost" @click="emit('close')">取消</button>
            <button type="submit" class="cm-btn cm-btn--primary" :disabled="submitting">
              <EzLoading v-if="submitting" size="xs" inline surface="primary" label="提交中…" />
              <template v-else>{{ mode === 'create' ? '立即创建' : '确认加入' }}</template>
            </button>
          </footer>
        </form>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.cm-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(6, 7, 14, 0.72);
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  padding: 20px;
}

.cm-modal {
  width: min(490px, 100%);
  border-radius: 20px;
  background: var(--bg-elevated, #12131f);
  border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.12));
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.42);
  overflow: hidden;
  color: var(--text-primary);
}

.cm-modal__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 20px 24px 14px;
  border-bottom: 1px solid var(--divider, rgba(255, 255, 255, 0.08));
}

.cm-modal__eyebrow {
  display: block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #f59e0b;
  margin-bottom: 4px;
}

.cm-modal__title {
  margin: 0;
  font-size: 19px;
  font-weight: 700;
}

.cm-modal__close {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  border: 1px solid var(--divider, rgba(255, 255, 255, 0.08));
  background: transparent;
  color: var(--text-secondary);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}

.cm-modal__close:hover {
  background: var(--bg-soft, rgba(255, 255, 255, 0.06));
  color: var(--text-primary);
}

.cm-modal__body {
  padding: 18px 24px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cm-field {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.cm-field__label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
}

.cm-input,
.cm-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid var(--divider, rgba(255, 255, 255, 0.12));
  background: var(--bg-soft, rgba(255, 255, 255, 0.04));
  color: var(--text-primary);
  font-size: 14px;
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.cm-input:focus,
.cm-textarea:focus {
  border-color: #f59e0b;
  box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.16);
}

.cm-input--code {
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  text-align: center;
}

.tone-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tone-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 999px;
  border: 1px solid var(--divider, rgba(255, 255, 255, 0.12));
  background: var(--bg-soft, rgba(255, 255, 255, 0.03));
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.18s;
}

.tone-chip.active {
  border-color: #f59e0b;
  color: var(--text-primary);
  background: rgba(245, 158, 11, 0.14);
}

.tone-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.cm-switch-row {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 13px;
  color: var(--text-secondary);
  cursor: pointer;
}

.cm-tip {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-muted);
}

.cm-inline-err {
  margin: 0;
  font-size: 13px;
  color: #f43f5e;
}

.cm-modal__foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 6px;
}

.cm-btn {
  padding: 9px 18px;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
  transition: all 0.18s;
}

.cm-btn--ghost {
  background: transparent;
  border-color: var(--divider, rgba(255, 255, 255, 0.14));
  color: var(--text-secondary);
}

.cm-btn--ghost:hover {
  color: var(--text-primary);
  background: var(--bg-soft, rgba(255, 255, 255, 0.05));
}

.cm-btn--primary {
  background: linear-gradient(135deg, #f59e0b, #ea580c);
  color: #0b0a0e;
}

.cm-btn--primary:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
