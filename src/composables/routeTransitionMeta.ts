// src/composables/routeTransitionMeta.ts
export type TopLevelGroup =
  | 'home'
  | 'user'
  | 'practice'
  | 'ai'
  | 'community'
  | 'message-wall'
  | 'login'

export type NavigationKind = 'initial' | 'top-level' | 'subpage' | 'same'

export interface RouteModuleMeta {
  group: TopLevelGroup
  eyebrow: string
  title: string
  code: string
  accentDark: string
  accentLight: string
}

export interface RouteSnapshot {
  path: string
  fullPath: string
  matchedCount: number
}

const MODULE_META_MAP: Record<TopLevelGroup, RouteModuleMeta> = {
  home: {
    group: 'home',
    eyebrow: 'EZ-UP // PORTAL',
    title: '首页',
    code: '01 // PORTAL',
    accentDark: '#a855f7',
    accentLight: '#7c3aed',
  },
  user: {
    group: 'user',
    eyebrow: 'SCHOLAR HUB',
    title: '用户中心',
    code: '02 // SCHOLAR',
    accentDark: '#38bdf8',
    accentLight: '#0284c7',
  },
  practice: {
    group: 'practice',
    eyebrow: 'PRACTICE STUDIO',
    title: '刷题工作台',
    code: '03 // PRACTICE',
    accentDark: '#34d399',
    accentLight: '#059669',
  },
  ai: {
    group: 'ai',
    eyebrow: 'NEURAL ATELIER',
    title: 'EZ-AI 工作室',
    code: '04 // NEURAL',
    accentDark: '#818cf8',
    accentLight: '#4f46e5',
  },
  community: {
    group: 'community',
    eyebrow: 'STUDY CIRCLE',
    title: '学友圈子',
    code: '05 // CIRCLE',
    accentDark: '#f59e0b',
    accentLight: '#d97706',
  },
  'message-wall': {
    group: 'message-wall',
    eyebrow: 'DRAFTING WALL',
    title: '留言墙',
    code: '06 // WALL',
    accentDark: '#e4e4e7',
    accentLight: '#27272a',
  },
  login: {
    group: 'login',
    eyebrow: 'IDENTITY GATE',
    title: '身份验证',
    code: '00 // ACCESS',
    accentDark: '#fafafa',
    accentLight: '#18181b',
  },
}

function normalizePath(rawPath: string): string {
  const clean = rawPath.split(/[?#]/)[0] || '/'
  if (clean.length > 1 && clean.endsWith('/')) {
    return clean.slice(0, -1)
  }
  return clean
}

export function resolveTopLevelGroup(path: string): TopLevelGroup {
  const clean = normalizePath(path)
  if (clean === '/') return 'home'
  if (clean === '/user' || clean.startsWith('/user/')) return 'user'
  if (clean === '/practice' || clean.startsWith('/practice/')) return 'practice'
  if (clean === '/ai' || clean.startsWith('/ai/')) return 'ai'
  if (clean === '/community' || clean.startsWith('/community/')) return 'community'
  if (clean === '/message-wall' || clean.startsWith('/message-wall/')) return 'message-wall'
  if (clean === '/login' || clean.startsWith('/login/') || clean === '/oauth' || clean.startsWith('/oauth/')) return 'login'
  return 'home'
}

export function resolveModuleMeta(path: string): RouteModuleMeta {
  return MODULE_META_MAP[resolveTopLevelGroup(path)]
}

export function classifyNavigation(from: RouteSnapshot, to: RouteSnapshot): NavigationKind {
  if (from.matchedCount === 0) return 'initial'

  const fromPath = normalizePath(from.path)
  const toPath = normalizePath(to.path)
  if (fromPath === toPath) return 'same'

  const fromGroup = resolveTopLevelGroup(fromPath)
  const toGroup = resolveTopLevelGroup(toPath)
  return fromGroup !== toGroup ? 'top-level' : 'subpage'
}
