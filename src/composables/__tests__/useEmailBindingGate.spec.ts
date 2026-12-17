import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const userApiMocks = vi.hoisted(() => ({
  fetchUserProfile: vi.fn(),
}))

vi.mock('../../api/user', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/user')>()
  return {
    ...actual,
    fetchUserProfile: userApiMocks.fetchUserProfile,
  }
})

import { useAuthStore } from '../../stores/auth'
import {
  __resetEmailBindingGateForTest,
  isValidEmailAddress,
  normalizeEmailAddress,
  refreshEmailGateProfile,
  syncProfileToEmailGate,
  useEmailBindingGate,
} from '../useEmailBindingGate'
import type { UserProfile } from '../../api/user'

function makeProfile(email: string | null): UserProfile {
  return {
    userId: 1,
    username: 'admin',
    roleId: 'ADMIN',
    status: 1,
    phone: null,
    email,
    createdAt: null,
    lastLoginAt: null,
    lastLoginIp: null,
    nickname: null,
    bio: null,
    school: null,
    major: null,
    avatarUrl: null,
  }
}

function createMemoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k)
    },
    setItem: (k: string, v: string) => {
      map.set(k, String(v))
    },
  }
}

describe('useEmailBindingGate', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage())
    vi.stubGlobal('sessionStorage', createMemoryStorage())
    setActivePinia(createPinia())
    __resetEmailBindingGateForTest()
    userApiMocks.fetchUserProfile.mockReset()
  })

  it('validates and normalizes email addresses consistently with backend', () => {
    expect(normalizeEmailAddress('  Admin@163.COM  ')).toBe('admin@163.com')
    expect(isValidEmailAddress('admin@163.com')).toBe(true)
    expect(isValidEmailAddress('bad..dots@163.com')).toBe(false)
    expect(isValidEmailAddress('not-an-email')).toBe(false)
    expect(isValidEmailAddress('')).toBe(false)
  })

  it('activates mandatory binding when logged-in user has no email and unlocks once synced with email', async () => {
    const auth = useAuthStore()
    auth.token = 'jwt-token'
    auth.userName = 'admin'
    auth.exp = Date.now() + 60_000

    userApiMocks.fetchUserProfile.mockResolvedValue(makeProfile(null))

    const gate = useEmailBindingGate()
    await refreshEmailGateProfile()

    expect(gate.needsEmailBinding.value).toBe(true)

    syncProfileToEmailGate(makeProfile('admin@163.com'))
    expect(gate.needsEmailBinding.value).toBe(false)
    expect(gate.profile.value?.email).toBe('admin@163.com')
  })

  it('stays inactive when user is logged out even if profile had no email', () => {
    const gate = useEmailBindingGate()
    syncProfileToEmailGate(makeProfile(null))
    expect(gate.needsEmailBinding.value).toBe(false)
  })
})
