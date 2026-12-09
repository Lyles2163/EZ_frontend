<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import SpecularButton from '../button/SpecularButton.vue'
import BorderGlow from '../vuebits/BorderGlow.vue'
import type { Theme } from '../../composables/useTheme'
import { HttpError } from '../../api/request'
import {
  updateUserProfile,
  uploadUserAvatar,
  type UserProfile,
} from '../../api/user'

const props = defineProps<{
  open: boolean
  profile: UserProfile
  avatarObjectUrl: string | null
  theme: Theme
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'saved', profile: UserProfile): void
  (e: 'avatar-updated', payload: { avatarUrl: string; localPreviewUrl: string }): void
}>()

const form = reactive({
  nickname: '',
  bio: '',
  school: '',
  major: '',
  phone: '',
})

const fileInputRef = ref<HTMLInputElement | null>(null)
const localAvatarPreview = ref<string | null>(null)
const uploadingAvatar = ref(false)
const savingProfile = ref(false)
const feedbackError = ref<string | null>(null)
const feedbackSuccess = ref<string | null>(null)

const displayAvatar = computed(() => localAvatarPreview.value || props.avatarObjectUrl)
const displayInitial = computed(() =>
  (form.nickname.trim() || props.profile.username || 'E').slice(0, 1).toUpperCase(),
)

const modalGlow = computed(() =>
  props.theme === 'dark'
    ? { bg: '#0f111c', glowColor: '205 85 66', colors: ['#38bdf8', '#a78bfa', '#34d399'] }
    : { bg: '#ffffff', glowColor: '205 75 48', colors: ['#0284c7', '#7c3aed', '#10b981'] },
)

const saveBtnStyle = computed(() =>
  props.theme === 'dark'
    ? { tint: '#ffffff', textColor: '#09090b', lineColor: '#e4e4e7', baseColor: '#fafafa' }
    : { tint: '#18181b', textColor: '#ffffff', lineColor: '#3f3f46', baseColor: '#18181b' },
)

function syncFromProfile() {
  form.nickname = props.profile.nickname ?? ''
  form.bio = props.profile.bio ?? ''
  form.school = props.profile.school ?? ''
  form.major = props.profile.major ?? ''
  form.phone = props.profile.phone ?? ''
  feedbackError.value = null
  feedbackSuccess.value = null
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      syncFromProfile()
    } else if (localAvatarPreview.value) {
      URL.revokeObjectURL(localAvatarPreview.value)
      localAvatarPreview.value = null
    }
  },
  { immediate: true },
)

function triggerFilePick() {
  fileInputRef.value?.click()
}

async function handleAvatarChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  feedbackError.value = null
  feedbackSuccess.value = null

  if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
    feedbackError.value = '仅支持 PNG、JPG、WEBP 或 GIF 格式图片'
    return
  }
  if (file.size > 5 * 1024 * 1024) {
    feedbackError.value = '头像图片大小不能超过 5MB'
    return
  }

  if (localAvatarPreview.value) {
    URL.revokeObjectURL(localAvatarPreview.value)
  }
  const previewUrl = URL.createObjectURL(file)
  localAvatarPreview.value = previewUrl

  uploadingAvatar.value = true
  try {
    const avatarUrl = await uploadUserAvatar(file)
    // 传给父级一份新的 objectURL 供页面和 3D 工牌即时渲染，避免弹窗关闭时被 revoke
    const sharedPreview = URL.createObjectURL(file)
    emit('avatar-updated', { avatarUrl, localPreviewUrl: sharedPreview })
    feedbackSuccess.value = '头像上传成功，已同步到个人资料与 3D 工牌'
  } catch (err) {
    if (err instanceof HttpError && (err.status === 404 || err.status === 503)) {
      feedbackError.value = '头像接口尚未就绪，请先重启 UserModule 服务后再上传'
    } else {
      feedbackError.value = err instanceof Error ? err.message : '头像上传失败，请稍后重试'
    }
  } finally {
    uploadingAvatar.value = false
  }
}

async function handleSubmit() {
  feedbackError.value = null
  feedbackSuccess.value = null

  const trimmedPhone = form.phone.trim()
  if (trimmedPhone && !/^1[3-9]\d{9}$/.test(trimmedPhone)) {
    feedbackError.value = '手机号格式不正确，请输入 11 位中国大陆手机号'
    return
  }

  savingProfile.value = true
  try {
    const updated = await updateUserProfile({
      nickname: form.nickname.trim(),
      bio: form.bio.trim(),
      school: form.school.trim(),
      major: form.major.trim(),
      phone: trimmedPhone,
    })
    emit('saved', updated)
    emit('close')
  } catch (err) {
    if (err instanceof HttpError && (err.status === 404 || err.status === 503)) {
      feedbackError.value = '资料保存接口尚未就绪，请先重启 UserModule 服务后再试'
    } else {
      feedbackError.value = err instanceof Error ? err.message : '保存资料失败，请稍后重试'
    }
  } finally {
    savingProfile.value = false
  }
}

function handleKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open && !savingProfile.value) {
    emit('close')
  }
}

onMounted(() => window.addEventListener('keydown', handleKeyDown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeyDown)
  if (localAvatarPreview.value) {
    URL.revokeObjectURL(localAvatarPreview.value)
  }
})
</script>

<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div
        v-if="open"
        class="edit-modal-overlay"
        :class="`is-${theme}`"
        role="dialog"
        aria-modal="true"
        aria-label="修改个人信息"
      >
        <div class="edit-backdrop" @click="!savingProfile && emit('close')" />

        <div class="edit-modal-wrap">
          <BorderGlow
            :background-color="modalGlow.bg"
            :glow-color="modalGlow.glowColor"
            :colors="modalGlow.colors"
            :border-radius="24"
            :glow-radius="38"
            :glow-intensity="theme === 'dark' ? 0.95 : 0.65"
            :fill-opacity="theme === 'dark' ? 0.34 : 0.22"
            class-name="edit-glow-shell"
          >
            <form class="edit-card" @submit.prevent="handleSubmit">
              <header class="edit-header">
                <div>
                  <div class="edit-eyebrow">PROFILE SETTINGS</div>
                  <h2 class="edit-title">修改个人信息</h2>
                </div>
                <button
                  type="button"
                  class="close-btn"
                  aria-label="关闭窗口"
                  :disabled="savingProfile"
                  @click="emit('close')"
                >
                  ×
                </button>
              </header>

              <!-- 头像上传预览区 -->
              <div class="avatar-uploader">
                <button
                  type="button"
                  class="avatar-preview-btn"
                  :disabled="uploadingAvatar"
                  aria-label="上传新头像"
                  @click="triggerFilePick"
                >
                  <img v-if="displayAvatar" :src="displayAvatar" alt="用户头像预览" class="avatar-img" />
                  <span v-else class="avatar-fallback">{{ displayInitial }}</span>
                  <span class="avatar-hover-mask">
                    {{ uploadingAvatar ? '上传中...' : '更换头像' }}
                  </span>
                </button>

                <div class="avatar-copy">
                  <div class="avatar-heading">个人头像（同步展示于 3D 工牌）</div>
                  <p class="avatar-hint">支持 PNG / JPG / WEBP / GIF，建议正方形图片，大小不超过 5MB</p>
                  <button
                    type="button"
                    class="upload-chip-btn"
                    :disabled="uploadingAvatar"
                    @click="triggerFilePick"
                  >
                    {{ uploadingAvatar ? '正在上传...' : '选择本地图片上传' }}
                  </button>
                  <input
                    ref="fileInputRef"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    class="sr-input"
                    @change="handleAvatarChange"
                  />
                </div>
              </div>

              <!-- 表单项 -->
              <div class="fields-grid">
                <label class="field">
                  <span class="field-label">显示昵称</span>
                  <input
                    v-model="form.nickname"
                    type="text"
                    maxlength="32"
                    class="field-input"
                    :placeholder="profile.username"
                  />
                </label>

                <label class="field">
                  <span class="field-label">绑定手机号</span>
                  <input
                    v-model="form.phone"
                    type="tel"
                    maxlength="11"
                    class="field-input mono"
                    placeholder="请输入 11 位手机号"
                  />
                </label>

                <label class="field">
                  <span class="field-label">学校 / 组织</span>
                  <input
                    v-model="form.school"
                    type="text"
                    maxlength="64"
                    class="field-input"
                    placeholder="例如：广东东软学院"
                  />
                </label>

                <label class="field">
                  <span class="field-label">专业 / 技术方向</span>
                  <input
                    v-model="form.major"
                    type="text"
                    maxlength="64"
                    class="field-input"
                    placeholder="例如：软件工程 · Java 后端"
                  />
                </label>

                <label class="field field-full">
                  <span class="field-label-row">
                    <span class="field-label">个人简介 / 学习签名</span>
                    <span class="char-count">{{ form.bio.length }} / 160</span>
                  </span>
                  <textarea
                    v-model="form.bio"
                    rows="3"
                    maxlength="160"
                    class="field-textarea"
                    placeholder="写一句学习宣言，它会同步显示在你的个人页和 3D 工牌背面"
                  />
                </label>
              </div>

              <div v-if="feedbackError" class="feedback is-error" role="alert">
                {{ feedbackError }}
              </div>
              <div v-if="feedbackSuccess" class="feedback is-ok" role="status">
                {{ feedbackSuccess }}
              </div>

              <footer class="edit-footer">
                <button
                  type="button"
                  class="cancel-btn"
                  :disabled="savingProfile"
                  @click="emit('close')"
                >
                  取消
                </button>
                <SpecularButton
                  size="md"
                  :radius="999"
                  :tint="saveBtnStyle.tint"
                  :tint-opacity="1"
                  :blur="0"
                  :text-color="saveBtnStyle.textColor"
                  :line-color="saveBtnStyle.lineColor"
                  :base-color="saveBtnStyle.baseColor"
                  :intensity="0.9"
                  :shine-size="14"
                  :shine-fade="42"
                  :thickness="1"
                  :speed="0.35"
                  follow-mouse
                  :proximity="200"
                  :auto-animate="false"
                  :disabled="savingProfile || uploadingAvatar"
                  @click="handleSubmit"
                >
                  {{ savingProfile ? '保存中...' : '保存修改' }}
                </SpecularButton>
              </footer>
            </form>
          </BorderGlow>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.edit-modal-overlay {
  --em-ink: #f4f4f5;
  --em-muted: #9ca3af;
  --em-faint: #6b7280;
  --em-line: rgba(255, 255, 255, 0.10);
  --em-input-bg: rgba(255, 255, 255, 0.045);
  --em-input-focus: rgba(56, 189, 248, 0.55);

  position: fixed;
  inset: 0;
  z-index: 10010;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  box-sizing: border-box;
  color: var(--em-ink);
}

.edit-modal-overlay.is-light {
  --em-ink: #18181b;
  --em-muted: #52525b;
  --em-faint: #71717a;
  --em-line: rgba(24, 24, 27, 0.12);
  --em-input-bg: #f8fafc;
  --em-input-focus: rgba(2, 132, 199, 0.55);
}

.edit-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(5, 6, 12, 0.72);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.edit-modal-overlay.is-light .edit-backdrop {
  background: rgba(15, 23, 42, 0.36);
}

.edit-modal-wrap {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 580px;
}

.edit-glow-shell {
  width: 100%;
  display: block;
}

.edit-card {
  padding: 24px 26px 22px;
  max-height: calc(100vh - 56px);
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: thin;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.edit-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.edit-eyebrow {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #38bdf8;
  margin-bottom: 4px;
}

.edit-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.close-btn {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1px solid var(--em-line);
  background: var(--em-input-bg);
  color: var(--em-muted);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: color 150ms ease, border-color 150ms ease;
}

.close-btn:hover {
  color: var(--em-ink);
  border-color: var(--em-input-focus);
}

.avatar-uploader {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 14px 16px;
  border-radius: 16px;
  border: 1px solid var(--em-line);
  background: var(--em-input-bg);
}

.avatar-preview-btn {
  position: relative;
  width: 76px;
  height: 76px;
  border-radius: 22px;
  overflow: hidden;
  border: 1.5px solid rgba(56, 189, 248, 0.45);
  background: rgba(56, 189, 248, 0.10);
  padding: 0;
  flex-shrink: 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.avatar-fallback {
  font-size: 28px;
  font-weight: 800;
  color: var(--em-ink);
}

.avatar-hover-mask {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  color: #ffffff;
  background: rgba(9, 10, 18, 0.66);
  opacity: 0;
  transition: opacity 160ms ease;
}

.avatar-preview-btn:hover .avatar-hover-mask {
  opacity: 1;
}

.avatar-copy {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.avatar-heading {
  font-size: 13.5px;
  font-weight: 700;
}

.avatar-hint {
  margin: 0;
  font-size: 12px;
  color: var(--em-muted);
}

.upload-chip-btn {
  align-self: flex-start;
  margin-top: 2px;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid rgba(56, 189, 248, 0.42);
  background: rgba(56, 189, 248, 0.12);
  color: #38bdf8;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 150ms ease;
}

.edit-modal-overlay.is-light .upload-chip-btn {
  color: #0284c7;
}

.upload-chip-btn:hover {
  background: rgba(56, 189, 248, 0.22);
}

.sr-input {
  display: none;
}

.fields-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-full {
  grid-column: 1 / -1;
}

.field-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.field-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--em-muted);
}

.char-count {
  font-size: 11px;
  color: var(--em-faint);
  font-variant-numeric: tabular-nums;
}

.field-input,
.field-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--em-line);
  background: var(--em-input-bg);
  color: var(--em-ink);
  font: inherit;
  font-size: 13.5px;
  outline: none;
  transition: border-color 160ms ease, box-shadow 160ms ease;
}

.field-input:focus,
.field-textarea:focus {
  border-color: var(--em-input-focus);
  box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.14);
}

.field-textarea {
  resize: vertical;
  min-height: 76px;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.feedback {
  padding: 9px 12px;
  border-radius: 12px;
  font-size: 12.5px;
  font-weight: 500;
}

.feedback.is-error {
  color: #fca5a5;
  background: rgba(239, 68, 68, 0.14);
  border: 1px solid rgba(239, 68, 68, 0.34);
}

.edit-modal-overlay.is-light .feedback.is-error {
  color: #dc2626;
}

.feedback.is-ok {
  color: #86efac;
  background: rgba(34, 197, 94, 0.14);
  border: 1px solid rgba(34, 197, 94, 0.34);
}

.edit-modal-overlay.is-light .feedback.is-ok {
  color: #15803d;
}

.edit-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 6px;
  border-top: 1px solid var(--em-line);
}

.cancel-btn {
  height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  border: 1px solid var(--em-line);
  background: transparent;
  color: var(--em-muted);
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition: color 150ms ease, background-color 150ms ease;
}

.cancel-btn:hover {
  color: var(--em-ink);
  background: var(--em-input-bg);
}

.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: opacity 200ms ease;
}
.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
}

@media (max-width: 600px) {
  .fields-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .avatar-uploader {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
