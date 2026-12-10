// src/composables/useUserAvatar.ts
/**
 * 全局共享的当前登录用户头像状态（供顶部导航栏 Header 与个人中心同步使用）。
 *
 * - 登录后自动拉取 /user/profile 获取 avatarUrl，再经鉴权 requestBlob 转成 objectURL；
 * - 无头像、接口不可用或图片加载失败时保持 null，由视图层回退到默认首字母头像；
 * - 个人中心上传新头像后调用 syncUserAvatar() 立即同步刷新导航栏头像。
 */
import { ref, watch } from 'vue'
import { fetchAvatarObjectUrl, fetchUserProfile } from '../api/user'
import { useAuthStore } from '../stores/auth'

const avatarObjectUrl = ref<string | null>(null)
const loadedSourceUrl = ref<string | null>(null)
const avatarBroken = ref(false)

let seq = 0
let watcherBound = false

function replaceObjectUrl(nextUrl: string | null): void {
  if (avatarObjectUrl.value && avatarObjectUrl.value !== nextUrl) {
    URL.revokeObjectURL(avatarObjectUrl.value)
  }
  avatarObjectUrl.value = nextUrl
  avatarBroken.value = false
}

export function clearUserAvatar(): void {
  seq++
  loadedSourceUrl.value = null
  replaceObjectUrl(null)
}

export async function syncUserAvatar(avatarUrl: string | null, force = false): Promise<void> {
  const trimmed = avatarUrl?.trim() || null
  if (!trimmed) {
    clearUserAvatar()
    return
  }
  if (!force && trimmed === loadedSourceUrl.value && avatarObjectUrl.value && !avatarBroken.value) {
    return
  }
  const mine = ++seq
  try {
    const objUrl = await fetchAvatarObjectUrl(trimmed)
    if (mine !== seq) {
      URL.revokeObjectURL(objUrl)
      return
    }
    loadedSourceUrl.value = trimmed
    replaceObjectUrl(objUrl)
  } catch {
    if (mine === seq) {
      loadedSourceUrl.value = null
      replaceObjectUrl(null)
    }
  }
}

export async function refreshCurrentUserAvatar(): Promise<void> {
  const mine = ++seq
  try {
    const profile = await fetchUserProfile()
    if (mine !== seq) return
    await syncUserAvatar(profile.avatarUrl, false)
  } catch {
    // UserModule 未就绪或网络抖动时静默回退到默认首字母头像
  }
}

export function markUserAvatarBroken(): void {
  avatarBroken.value = true
}

export function useUserAvatar() {
  const auth = useAuthStore()

  if (!watcherBound) {
    watcherBound = true
    watch(
      () => (auth.isLoggedIn ? auth.token : null),
      (token) => {
        if (!token) {
          clearUserAvatar()
          return
        }
        void refreshCurrentUserAvatar()
      },
      { immediate: true },
    )
  }

  return {
    avatarObjectUrl,
    avatarBroken,
    syncUserAvatar,
    refreshCurrentUserAvatar,
    markUserAvatarBroken,
  }
}
