// src/services/turnstile.ts
/**
 * Cloudflare Turnstile 客户端基础设施：
 * - 单例按需注入 api.js?render=explicit，避免影响首页/刷题等无需验证的页面
 * - 提供统一的请求头名称、站点密钥解析、错误码中文提示映射与 TypeScript 类型定义
 *
 * 注意：前端只持有公开 Site Key，Secret Key 严禁出现在前端任何文件中。
 */

export const TURNSTILE_SCRIPT_URL =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
export const TURNSTILE_SCRIPT_ID = 'cf-turnstile-api-script'
export const TURNSTILE_HEADER = 'X-Turnstile-Token'
/** Turnstile 关闭时由弹窗编排器返回的占位放行令牌（不会作为 X-Turnstile-Token 发往后端） */
export const TURNSTILE_BYPASS_TOKEN = 'turnstile-disabled'

const DEFAULT_LOAD_TIMEOUT_MS = 15_000

export type TurnstileAction =
  | 'login'
  | 'register'
  | 'password-reset'
  | 'ai-chat'
  | 'ai-image'
  | 'ai-question-import'
  | 'ai-oj-import'
  | 'ai-rag-upload'
  | (string & {})

export type TurnstileTheme = 'light' | 'dark' | 'auto'
export type TurnstileSize = 'normal' | 'compact' | 'flexible'
export type TurnstileAppearance = 'always' | 'execute' | 'interaction-only'

export interface TurnstileRenderOptions {
  sitekey: string
  action?: string
  cData?: string
  theme?: TurnstileTheme
  size?: TurnstileSize
  appearance?: TurnstileAppearance
  language?: string
  retry?: 'auto' | 'never'
  'retry-interval'?: number
  'refresh-expired'?: 'auto' | 'manual' | 'never'
  'refresh-timeout'?: 'auto' | 'manual' | 'never'
  callback?: (token: string) => void
  'expired-callback'?: () => void
  'timeout-callback'?: () => void
  'error-callback'?: (errorCode: string) => void
}

export interface TurnstileApi {
  render: (container: HTMLElement | string, options: TurnstileRenderOptions) => string | undefined
  reset: (widgetId?: string) => void
  remove: (widgetId?: string) => void
  getResponse: (widgetId?: string) => string | undefined
  isExpired?: (widgetId?: string) => boolean
  execute?: (container: HTMLElement | string, options?: TurnstileRenderOptions) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

/**
 * 解析 Turnstile 公开站点密钥。
 * 优先级：组件显式传入 > 测试覆盖值 > Vite 环境变量 VITE_TURNSTILE_SITE_KEY。
 */
export function resolveTurnstileSiteKey(override?: string, envValue?: string): string {
  const explicit = override?.trim()
  if (explicit) return explicit
  const fromArg = envValue?.trim()
  if (fromArg) return fromArg
  const fromEnv =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.VITE_TURNSTILE_SITE_KEY
      : undefined
  return typeof fromEnv === 'string' ? fromEnv.trim() : ''
}

const RAW_IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/

function isNonLoopbackRawIp(host: string): boolean {
  const clean = host.trim().toLowerCase()
  if (!clean || clean === '127.0.0.1' || clean === 'localhost') return false
  return RAW_IPV4_RE.test(clean)
}

/**
 * 判断当前是否启用 Cloudflare Turnstile 人机验证：
 * - VITE_TURNSTILE_ENABLED === 'false' 时显式关闭
 * - 通过公网纯 IPv4 地址（如 103.236.98.145）直接访问时自动旁路，避免正式 Site Key 报 110200/400020
 */
export function isTurnstileEnabled(envValue?: string, hostname?: string): boolean {
  const raw =
    envValue !== undefined
      ? envValue
      : typeof import.meta !== 'undefined' && import.meta.env
        ? import.meta.env.VITE_TURNSTILE_ENABLED
        : undefined
  if (String(raw ?? 'true').trim().toLowerCase() === 'false') return false
  const host =
    hostname !== undefined
      ? hostname
      : typeof window !== 'undefined' && window.location
        ? window.location.hostname
        : ''
  if (isNonLoopbackRawIp(host)) return false
  return true
}

/**
 * 构造透传给后端的 Turnstile 请求头。未提供有效 token（或处于关闭放行占位态）时返回空对象，不污染无关请求。
 */
export function buildTurnstileHeaders(token?: string | null): Record<string, string> {
  const clean = typeof token === 'string' ? token.trim() : ''
  return clean && clean !== TURNSTILE_BYPASS_TOKEN ? { [TURNSTILE_HEADER]: clean } : {}
}

/**
 * 将 Cloudflare Turnstile 常见错误码转为对开发者与用户都清晰的中文文案。
 * 参考：https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/
 */
export function describeTurnstileError(errorCode?: string | number | null): string {
  const raw = errorCode == null ? '' : String(errorCode).trim()
  if (!raw) return '人机验证加载失败，请点击重试'
  if (raw === 'timeout') return '人机验证超时，请点击重试'
  if (raw.startsWith('110200')) {
    return '当前访问域名未在 Cloudflare Turnstile 白名单中（本地调试请在控制台添加 localhost，或在 .env.development.local 使用官方测试密钥 1x00000000000000000000AA）'
  }
  if (raw.startsWith('110100') || raw.startsWith('110110') || raw.startsWith('400020')) {
    return 'Turnstile 站点密钥无效，请检查 VITE_TURNSTILE_SITE_KEY 配置'
  }
  if (raw.startsWith('600')) {
    return '人机验证挑战未通过或连接异常，请点击重试'
  }
  return `人机验证异常（错误码 ${raw}），请点击重试`
}

export interface TurnstileScriptLoaderEnv {
  getTurnstile: () => TurnstileApi | undefined
  getScriptById: (id: string) => HTMLScriptElement | null
  createAndAppendScript: (scriptProps: {
    id: string
    src: string
    async: boolean
    defer: boolean
  }) => HTMLScriptElement
  removeScript: (el: HTMLScriptElement) => void
}

export interface LoadTurnstileOptions {
  timeoutMs?: number
  env?: TurnstileScriptLoaderEnv
}

function createBrowserEnv(): TurnstileScriptLoaderEnv {
  return {
    getTurnstile: () => (typeof window !== 'undefined' ? window.turnstile : undefined),
    getScriptById: (id: string) =>
      typeof document !== 'undefined' ? (document.getElementById(id) as HTMLScriptElement | null) : null,
    createAndAppendScript: ({ id, src, async, defer }) => {
      const el = document.createElement('script')
      el.id = id
      el.src = src
      el.async = async
      el.defer = defer
      ;(document.head || document.documentElement).appendChild(el)
      return el
    },
    removeScript: (el: HTMLScriptElement) => {
      el.remove()
    },
  }
}

let inflight: Promise<TurnstileApi> | null = null

/**
 * 按需单例加载 Cloudflare Turnstile Explicit Render 脚本。
 * - 并发调用共享同一个 Promise，绝不重复注入 <script>
 * - 加载失败或超时会自动清理失败标签并释放 inflight，确保后续重试可重新拉取
 */
export function loadTurnstileScript(options: LoadTurnstileOptions = {}): Promise<TurnstileApi> {
  const env = options.env ?? createBrowserEnv()
  const existingApi = env.getTurnstile()
  if (existingApi) return Promise.resolve(existingApi)
  if (inflight) return inflight

  if (!options.env && typeof document === 'undefined') {
    return Promise.reject(new Error('当前运行环境不支持加载 Turnstile 脚本'))
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_LOAD_TIMEOUT_MS

  const pending = new Promise<TurnstileApi>((resolve, reject) => {
    let settled = false
    let scriptEl = env.getScriptById(TURNSTILE_SCRIPT_ID)
    let createdHere = false

    const cleanup = () => {
      clearTimeout(timer)
      if (scriptEl) {
        scriptEl.removeEventListener('load', onLoad)
        scriptEl.removeEventListener('error', onError)
      }
    }

    const fail = (message: string) => {
      if (settled) return
      settled = true
      cleanup()
      if (scriptEl && createdHere) {
        try {
          env.removeScript(scriptEl)
        } catch {
          // 忽略 DOM 已卸载时的清理异常
        }
      }
      if (inflight === pending) inflight = null
      reject(new Error(message))
    }

    const succeed = (api: TurnstileApi) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(api)
    }

    const onLoad = () => {
      const api = env.getTurnstile()
      if (api) {
        succeed(api)
        return
      }
      fail('Turnstile 脚本已加载，但未初始化 window.turnstile')
    }

    const onError = () => {
      fail('无法加载 Cloudflare Turnstile 脚本，请检查网络连接后重试')
    }

    const timer = setTimeout(() => {
      fail('加载 Cloudflare Turnstile 超时，请检查网络或代理后重试')
    }, timeoutMs)

    if (!scriptEl) {
      createdHere = true
      scriptEl = env.createAndAppendScript({
        id: TURNSTILE_SCRIPT_ID,
        src: TURNSTILE_SCRIPT_URL,
        async: true,
        defer: true,
      })
    }

    // 处理脚本在监听器注册前就已经完成就绪的竞态
    const readyNow = env.getTurnstile()
    if (readyNow) {
      succeed(readyNow)
      return
    }

    scriptEl.addEventListener('load', onLoad, { once: true })
    scriptEl.addEventListener('error', onError, { once: true })
  })

  inflight = pending
  return pending
}

/** 仅供单元测试复位模块级并发状态使用 */
export function __resetTurnstileLoaderForTest(): void {
  inflight = null
}
