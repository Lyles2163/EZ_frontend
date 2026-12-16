import { computed, readonly, ref, type ComputedRef, type DeepReadonly, type Ref } from 'vue'
import { useRoute } from 'vue-router'

export const MINIMAL_STORAGE_KEY = 'ez-app-minimal'

export interface MinimalStorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

const EXCLUDED_PREFIXES = ['/login', '/message-wall'] as const

function normalizeRoutePath(rawPath: string): string {
  const withoutHash = rawPath.split('#')[0] ?? ''
  const withoutQuery = withoutHash.split('?')[0] ?? ''
  const trimmed = withoutQuery.trim()
  if (!trimmed || trimmed === '/') return '/'
  return trimmed.replace(/\/+$/, '') || '/'
}

/**
 * 判断路由是否明确排除极简模式：
 * 首页（/）、登录注册（/login）、留言墙（/message-wall）始终保持原始视觉与交互。
 */
export function isMinimalExcludedRoute(path: string): boolean {
  const normalized = normalizeRoutePath(path)
  if (normalized === '/') return true
  return EXCLUDED_PREFIXES.some(
    prefix => normalized === prefix || normalized.startsWith(`${prefix}/`),
  )
}

export function normalizeMinimalPreference(raw: unknown): boolean {
  if (raw === true) return true
  if (typeof raw === 'string') {
    const val = raw.trim().toLowerCase()
    return val === '1' || val === 'true'
  }
  return false
}

export function resolveMinimalActive(preference: boolean, path: string): boolean {
  return preference && !isMinimalExcludedRoute(path)
}

function getDefaultStorage(): MinimalStorageLike | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function readMinimalPreferenceFromStorage(
  storage: MinimalStorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false
  try {
    return normalizeMinimalPreference(storage.getItem(MINIMAL_STORAGE_KEY))
  } catch {
    return false
  }
}

export const minimalPreference: Ref<boolean> = ref<boolean>(readMinimalPreferenceFromStorage())

export function setMinimalPreference(
  next: boolean,
  storage: MinimalStorageLike | null = getDefaultStorage(),
): void {
  const normalized = Boolean(next)
  minimalPreference.value = normalized
  if (!storage) return
  try {
    storage.setItem(MINIMAL_STORAGE_KEY, normalized ? '1' : '0')
  } catch {
    // 隐私模式或存储受限时静默保留内存态
  }
}

export function toggleMinimalMode(): boolean {
  const next = !minimalPreference.value
  setMinimalPreference(next)
  return next
}

export interface UseMinimalModeReturn {
  minimalPreference: DeepReadonly<Ref<boolean>>
  isExcludedRoute: ComputedRef<boolean>
  isMinimalActive: ComputedRef<boolean>
  setMinimalPreference: (next: boolean) => void
  toggleMinimalMode: () => boolean
}

export function useMinimalMode(): UseMinimalModeReturn {
  const route = useRoute()
  const isExcludedRoute = computed(() => isMinimalExcludedRoute(route.path))
  const isMinimalActive = computed(() => resolveMinimalActive(minimalPreference.value, route.path))

  return {
    minimalPreference: readonly(minimalPreference),
    isExcludedRoute,
    isMinimalActive,
    setMinimalPreference: (next: boolean) => setMinimalPreference(next),
    toggleMinimalMode,
  }
}
