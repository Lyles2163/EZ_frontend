// src/composables/useEmailBindingGate.ts
/**
 * 全局存量用户强制邮箱绑定守卫：
 *
 * - 任意已登录用户（登录完成或刷新恢复登录态）自动拉取 /user/profile；
 * - 若该账号尚未绑定邮箱（email 为空），强制弹出个人资料修改弹窗要求填写邮箱并通过新弹窗完成 6 位邮箱验证码校验；
 * - 校验通过后立即同步最新档案并放行，同时向 /user 个人中心同步更新后的档案，无需刷新页面。
 */
import { computed, readonly, ref, watch } from 'vue'
import { fetchUserProfile, type UserProfile } from '../api/user'
import { useAuthStore } from '../stores/auth'

const EMAIL_PATTERN =
  /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/

export function normalizeEmailAddress(raw: string): string {
  return raw.trim().toLowerCase()
}

export function isValidEmailAddress(raw: string): boolean {
  const normalized = normalizeEmailAddress(raw)
  if (!normalized || normalized.length > 128 || normalized.includes('..')) return false
  return EMAIL_PATTERN.test(normalized)
}

const currentProfile = ref<UserProfile | null>(null)
const profileChecked = ref(false)
const profileRevision = ref(0)

let fetchSeq = 0
let watcherBound = false

export function clearEmailGate(): void {
  fetchSeq += 1
  currentProfile.value = null
  profileChecked.value = false
}

export function syncProfileToEmailGate(profile: UserProfile): void {
  currentProfile.value = profile
  profileChecked.value = true
  profileRevision.value += 1
}

export async function refreshEmailGateProfile(): Promise<UserProfile | null> {
  const mine = ++fetchSeq
  try {
    const profile = await fetchUserProfile()
    if (mine !== fetchSeq) return null
    currentProfile.value = profile
    profileChecked.value = true
    profileRevision.value += 1
    return profile
  } catch {
    // 后端暂不可达或 401 登出时不误弹出强制弹窗
    return null
  }
}

export function useEmailBindingGate() {
  const auth = useAuthStore()

  if (!watcherBound) {
    watcherBound = true
    watch(
      () => (auth.isLoggedIn ? auth.token : null),
      (token) => {
        if (!token) {
          clearEmailGate()
          return
        }
        void refreshEmailGateProfile()
      },
      { immediate: true },
    )
  }

  const needsEmailBinding = computed(() => {
    if (!auth.isLoggedIn || !profileChecked.value || !currentProfile.value) return false
    const email = currentProfile.value.email?.trim() ?? ''
    return email.length === 0
  })

  return {
    profile: readonly(currentProfile),
    profileChecked: readonly(profileChecked),
    profileRevision: readonly(profileRevision),
    needsEmailBinding,
    syncProfile: syncProfileToEmailGate,
    refreshProfile: refreshEmailGateProfile,
    clear: clearEmailGate,
  }
}

/** 仅供单元测试复位模块单例状态 */
export function __resetEmailBindingGateForTest(): void {
  fetchSeq = 0
  watcherBound = false
  currentProfile.value = null
  profileChecked.value = false
  profileRevision.value = 0
}
