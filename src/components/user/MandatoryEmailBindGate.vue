<script setup lang="ts">
/**
 * 全局强制邮箱绑定弹窗容器：
 * 挂载在 App.vue 顶层，只要当前登录用户的个人资料中未绑定邮箱，
 * 就立即在任意页面弹出个人修改窗口要求填邮箱并走验证码弹窗校验，通过后放行。
 */
import { useRouter } from 'vue-router'
import UserProfileEditModal from './UserProfileEditModal.vue'
import type { Theme } from '../../composables/useTheme'
import { useEmailBindingGate } from '../../composables/useEmailBindingGate'
import { syncUserAvatar, useUserAvatar } from '../../composables/useUserAvatar'
import { useAuthStore } from '../../stores/auth'
import type { UserProfile } from '../../api/user'

defineProps<{
  theme: Theme
}>()

const router = useRouter()
const auth = useAuthStore()
const { profile, needsEmailBinding, syncProfile, clear } = useEmailBindingGate()
const { avatarObjectUrl } = useUserAvatar()

function handleSaved(updated: UserProfile): void {
  syncProfile(updated)
}

function handleAvatarUpdated(payload: { avatarUrl: string; localPreviewUrl: string }): void {
  if (profile.value) {
    syncProfile({
      ...profile.value,
      avatarUrl: payload.avatarUrl,
    })
  }
  void syncUserAvatar(payload.avatarUrl, true)
  URL.revokeObjectURL(payload.localPreviewUrl)
}

async function handleLogout(): Promise<void> {
  clear()
  await auth.logout()
  void router.replace('/login')
}
</script>

<template>
  <UserProfileEditModal
    v-if="needsEmailBinding && profile"
    :open="true"
    :mandatory-email="true"
    :profile="profile"
    :avatar-object-url="avatarObjectUrl"
    :theme="theme"
    @saved="handleSaved"
    @avatar-updated="handleAvatarUpdated"
    @logout="handleLogout"
  />
</template>
