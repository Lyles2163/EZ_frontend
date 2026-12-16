import { beforeEach, describe, expect, it } from 'vitest'
import {
  MINIMAL_STORAGE_KEY,
  isMinimalExcludedRoute,
  normalizeMinimalPreference,
  readMinimalPreferenceFromStorage,
  resolveMinimalActive,
  setMinimalPreference,
  toggleMinimalMode,
  minimalPreference,
} from '../useMinimalMode'

describe('useMinimalMode — 极简模式状态、路由排除与持久化容错', () => {
  beforeEach(() => {
    setMinimalPreference(false)
  })

  it('排除首页、登录注册页与留言墙，其余工作台路由全部允许极简模式生效', () => {
    expect(isMinimalExcludedRoute('/')).toBe(true)
    expect(isMinimalExcludedRoute('')).toBe(true)
    expect(isMinimalExcludedRoute('/?from=nav')).toBe(true)
    expect(isMinimalExcludedRoute('/#act-intro')).toBe(true)
    expect(isMinimalExcludedRoute('/login')).toBe(true)
    expect(isMinimalExcludedRoute('/login/')).toBe(true)
    expect(isMinimalExcludedRoute('/login?redirect=/practice')).toBe(true)
    expect(isMinimalExcludedRoute('/login/register')).toBe(true)
    expect(isMinimalExcludedRoute('/message-wall')).toBe(true)
    expect(isMinimalExcludedRoute('/message-wall/')).toBe(true)
    expect(isMinimalExcludedRoute('/message-wall/note/1')).toBe(true)

    expect(isMinimalExcludedRoute('/practice')).toBe(false)
    expect(isMinimalExcludedRoute('/practice/drill')).toBe(false)
    expect(isMinimalExcludedRoute('/practice/oj/12')).toBe(false)
    expect(isMinimalExcludedRoute('/ai')).toBe(false)
    expect(isMinimalExcludedRoute('/ai/rag')).toBe(false)
    expect(isMinimalExcludedRoute('/ai/question-import')).toBe(false)
    expect(isMinimalExcludedRoute('/user')).toBe(false)
    expect(isMinimalExcludedRoute('/community')).toBe(false)
  })

  it('normalizeMinimalPreference 正确解析合法与非法值', () => {
    expect(normalizeMinimalPreference('1')).toBe(true)
    expect(normalizeMinimalPreference('true')).toBe(true)
    expect(normalizeMinimalPreference(true)).toBe(true)
    expect(normalizeMinimalPreference('0')).toBe(false)
    expect(normalizeMinimalPreference('false')).toBe(false)
    expect(normalizeMinimalPreference(false)).toBe(false)
    expect(normalizeMinimalPreference(null)).toBe(false)
    expect(normalizeMinimalPreference(undefined)).toBe(false)
    expect(normalizeMinimalPreference('unknown')).toBe(false)
  })

  it('resolveMinimalActive 仅在用户开启且当前路由非排除页时返回 true', () => {
    expect(resolveMinimalActive(false, '/practice/drill')).toBe(false)
    expect(resolveMinimalActive(true, '/')).toBe(false)
    expect(resolveMinimalActive(true, '/login')).toBe(false)
    expect(resolveMinimalActive(true, '/message-wall')).toBe(false)
    expect(resolveMinimalActive(true, '/practice/drill')).toBe(true)
    expect(resolveMinimalActive(true, '/ai')).toBe(true)
    expect(resolveMinimalActive(true, '/user')).toBe(true)
    expect(resolveMinimalActive(true, '/community')).toBe(true)
  })

  it('setMinimalPreference 与 toggleMinimalMode 正确同步单例状态并安全处理存储异常', () => {
    expect(minimalPreference.value).toBe(false)
    toggleMinimalMode()
    expect(minimalPreference.value).toBe(true)
    toggleMinimalMode()
    expect(minimalPreference.value).toBe(false)

    const throwingStorage = {
      getItem: () => {
        throw new Error('storage blocked')
      },
      setItem: () => {
        throw new Error('quota exceeded')
      },
    }
    expect(readMinimalPreferenceFromStorage(throwingStorage)).toBe(false)
    expect(() => setMinimalPreference(true, throwingStorage)).not.toThrow()
    expect(minimalPreference.value).toBe(true)

    const memory = new Map<string, string>()
    const okStorage = {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memory.set(k, v)
      },
    }
    setMinimalPreference(true, okStorage)
    expect(memory.get(MINIMAL_STORAGE_KEY)).toBe('1')
    expect(readMinimalPreferenceFromStorage(okStorage)).toBe(true)
    setMinimalPreference(false, okStorage)
    expect(memory.get(MINIMAL_STORAGE_KEY)).toBe('0')
    expect(readMinimalPreferenceFromStorage(okStorage)).toBe(false)
  })
})
