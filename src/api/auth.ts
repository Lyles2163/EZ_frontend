// src/api/auth.ts
/**
 * 认证接口层。图形验证码、登录、注册均为真实接口（经 /gw 代理到网关 8100）。
 * 验证码答案只存在服务端 Redis，接口不返回明文，判错统一靠业务 code:0。
 */

import { HttpError, request } from './request'

/** 后端 iat/exp 实测序列化为 ISO-8601 字符串（"2026-09-30T00:23:27.000+00:00"），兼容 epoch 数字 */
export type TimeValue = string | number

export interface CredentialForm {
  username: string
  password: string
  captchaCode?: string
  captchaKey?: string
}

export interface RegisterForm {
  username: string
  password: string
  email: string
  emailCode: string
}

export interface EmailCodeSendResult {
  cooldownSeconds: number
  expireSeconds: number
}

export interface LoginResult {
  token: string
  userName: string
  exp: TimeValue
}

export interface CaptchaChallenge {
  captchaKey: string
  /** base64 图片 data URI，直接绑到 <img :src> */
  challenge: string
  kind: 'image-base64'
}

export const CAPTCHA_LENGTH = 6

/** 无法解析时抛错而不是返回 NaN，避免把 NaN 当过期时间存进登录态 */
export function toMillis(value: TimeValue): number {
  const ms = typeof value === 'number' ? value : Date.parse(value)
  if (!Number.isFinite(ms)) throw new HttpError('登录响应格式异常：exp 无法解析', 0)
  return ms
}

export async function login(form: CredentialForm, turnstileToken?: string): Promise<LoginResult> {
  const data = await request<Partial<LoginResult> | null>('/auth/login', {
    body: form,
    auth: false,
    turnstileToken,
  })
  if (
    !data ||
    typeof data.token !== 'string' ||
    typeof data.userName !== 'string' ||
    (typeof data.exp !== 'string' && typeof data.exp !== 'number')
  ) {
    throw new HttpError('登录响应格式异常', 0)
  }
  return { token: data.token, userName: data.userName, exp: data.exp }
}

export async function register(form: RegisterForm, turnstileToken?: string): Promise<string> {
  const data = await request<unknown>('/auth/register', {
    body: form,
    auth: false,
    turnstileToken,
  })
  return typeof data === 'string' ? data : '注册成功'
}

/** 发送注册邮箱验证码（后端通过 163 SMTP 直发 6 位数字码并写入 Redis） */
export async function sendRegisterEmailCode(email: string): Promise<EmailCodeSendResult> {
  const data = await request<Partial<EmailCodeSendResult> | null>('/auth/email/send-code', {
    body: { email },
    auth: false,
  })
  const cooldownSeconds =
    data && typeof data.cooldownSeconds === 'number' && Number.isFinite(data.cooldownSeconds) && data.cooldownSeconds > 0
      ? Math.floor(data.cooldownSeconds)
      : 60
  const expireSeconds =
    data && typeof data.expireSeconds === 'number' && Number.isFinite(data.expireSeconds) && data.expireSeconds > 0
      ? Math.floor(data.expireSeconds)
      : 300
  return { cooldownSeconds, expireSeconds }
}

/**
 * 经网关必失败：/auth/logout 不在白名单（要求带令牌），而网关转发前又剥掉 Authorization，
 * 后端恒收 null → code:0「未携带token」。调用方按尽力而为处理，本地清态不受它影响。
 */
export function logout(): Promise<unknown> {
  return request<unknown>('/auth/logout', { method: 'POST' })
}

// ===================== 验证码 =====================

interface CaptchaPayload {
  captchaKey: string
  imageBase64: string
}

/**
 * 取一张图形验证码。challenge 复用为 base64 图，可直接绑到 <img :src>。
 * 图形码是一次性的：服务端校验过一次就作废，所以提交失败后必须重新取图。
 */
export async function fetchCaptcha(): Promise<CaptchaChallenge> {
  const data = await request<Partial<CaptchaPayload> | null>('/auth/captcha', { auth: false })
  if (!data || typeof data.captchaKey !== 'string' || typeof data.imageBase64 !== 'string') {
    throw new HttpError('验证码响应格式异常', 0)
  }
  return { captchaKey: data.captchaKey, challenge: data.imageBase64, kind: 'image-base64' }
}

// ===================== 第三方 OAuth2 登录（GitHub / QQ） =====================

export type OAuthProvider = 'github' | 'qq'

export interface OAuthAuthorizeResult {
  provider: OAuthProvider
  authorizeUrl: string
  mock: boolean
}

export interface OAuthLoginResult {
  token: string
  userName: string
  exp: TimeValue
  provider: OAuthProvider
  nickname: string | null
}

/** 向后端申请防 CSRF state 与第三方 OAuth2 授权跳转地址 */
export async function fetchOAuthAuthorizeUrl(provider: OAuthProvider): Promise<OAuthAuthorizeResult> {
  const data = await request<Record<string, unknown> | null>(
    `/auth/oauth/${encodeURIComponent(provider)}/authorize-url`,
    { method: 'GET', auth: false },
  )
  if (!data || typeof data.authorizeUrl !== 'string' || !data.authorizeUrl.trim()) {
    throw new HttpError('获取第三方登录地址失败', 0)
  }
  return {
    provider: data.provider === 'qq' ? 'qq' : data.provider === 'github' ? 'github' : provider,
    authorizeUrl: data.authorizeUrl.trim(),
    mock: data.mock === true,
  }
}

/** 前端回调页将 code 与 state 交由后端校验并签发 JWT */
export async function completeOAuthLogin(
  provider: OAuthProvider,
  code: string,
  state: string,
): Promise<OAuthLoginResult> {
  const data = await request<Record<string, unknown> | null>(
    `/auth/oauth/${encodeURIComponent(provider)}/callback`,
    { method: 'POST', body: { code, state }, auth: false },
  )
  if (
    !data ||
    typeof data.token !== 'string' ||
    typeof data.userName !== 'string' ||
    (typeof data.exp !== 'string' && typeof data.exp !== 'number')
  ) {
    throw new HttpError('第三方登录响应格式异常', 0)
  }
  return {
    token: data.token,
    userName: data.userName,
    exp: data.exp,
    provider: data.provider === 'qq' ? 'qq' : data.provider === 'github' ? 'github' : provider,
    nickname: typeof data.nickname === 'string' && data.nickname.trim() ? data.nickname.trim() : null,
  }
}

// ===================== 平台公开统计 =====================

/**
 * 解析 GET /auth/user-count 的返回体，支持 { count: number } 及兼容纯数字。
 */
export function parseRegisteredUserCount(data: unknown): number {
  if (typeof data === 'number' && Number.isFinite(data) && data >= 0) {
    return Math.floor(data)
  }
  if (data && typeof data === 'object' && 'count' in data) {
    const raw = (data as { count?: unknown }).count
    if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
      return Math.floor(raw)
    }
    if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) {
      return Number(raw.trim())
    }
  }
  throw new HttpError('注册人数响应格式异常', 0)
}

/**
 * 查询累计注册用户总数（后端 Redis 缓存 + 数据库兜底，首页公开访问，无需携带登录令牌）。
 */
export async function fetchRegisteredUserCount(): Promise<number> {
  const data = await request<unknown>('/auth/user-count', { auth: false })
  return parseRegisteredUserCount(data)
}
