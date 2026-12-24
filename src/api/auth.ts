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

export interface ResetPasswordForm {
  email: string
  emailCode: string
  newPassword: string
}

export interface ResetPasswordResult {
  username: string
  message: string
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

/** 无法解析时抛错而不是返回 NaN，避免把 NaN 当过期时间存进登录态；兼容 10 位秒级与 13 位毫秒级 epoch */
export function toMillis(value: TimeValue): number {
  const raw = typeof value === 'number' ? value : Date.parse(value)
  if (!Number.isFinite(raw) || raw <= 0) throw new HttpError('登录响应格式异常：exp 无法解析', 0)
  return raw < 1e12 ? raw * 1000 : raw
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

function normalizeEmailCodeSendResult(
  data: Partial<EmailCodeSendResult> | null,
): EmailCodeSendResult {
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

/** 发送注册邮箱验证码（后端通过 163 SMTP 直发 6 位数字码并写入 Redis） */
export async function sendRegisterEmailCode(email: string): Promise<EmailCodeSendResult> {
  const data = await request<Partial<EmailCodeSendResult> | null>('/auth/email/send-code', {
    body: { email },
    auth: false,
  })
  return normalizeEmailCodeSendResult(data)
}

/** 发送忘记密码重置邮箱验证码（独立 Redis 命名空间，校验邮箱已绑定账号） */
export async function sendResetPasswordEmailCode(email: string): Promise<EmailCodeSendResult> {
  const data = await request<Partial<EmailCodeSendResult> | null>('/auth/password/send-code', {
    body: { email },
    auth: false,
  })
  return normalizeEmailCodeSendResult(data)
}

/** 通过绑定邮箱 + 6 位验证码重置登录密码 */
export async function resetPasswordByEmail(
  form: ResetPasswordForm,
  turnstileToken?: string,
): Promise<ResetPasswordResult> {
  const data = await request<Partial<ResetPasswordResult> | string | null>('/auth/password/reset', {
    body: form,
    auth: false,
    turnstileToken,
  })
  if (typeof data === 'string') {
    return { username: '', message: data || '密码重置成功，请使用新密码登录' }
  }
  const username = data && typeof data.username === 'string' ? data.username.trim() : ''
  const message =
    data && typeof data.message === 'string' && data.message.trim()
      ? data.message.trim()
      : '密码重置成功，请使用新密码登录'
  return { username, message }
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

// ===================== 第三方 OAuth2 登录 / 注册（GitHub / Google / Gitee / QQ / 支付宝） =====================

export type OAuthProvider = 'github' | 'qq' | 'google' | 'alipay' | 'gitee'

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
  email?: string | null
  emailVerified?: boolean
}

/** 校验并归一化第三方平台标识 */
export function parseOAuthProvider(raw: unknown): OAuthProvider | null {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (value === 'github' || value === 'qq' || value === 'google' || value === 'alipay' || value === 'gitee') {
    return value
  }
  return null
}

/** 提取 OAuth 回调授权码：标准平台为 code，支付宝网页授权为 auth_code */
export function extractOAuthCallbackCode(query: Record<string, unknown>): string {
  const pick = (v: unknown): string => {
    if (typeof v === 'string') return v.trim()
    if (Array.isArray(v) && typeof v[0] === 'string') return v[0].trim()
    return ''
  }
  return pick(query.code) || pick(query.auth_code)
}

/** 向后端申请防 CSRF state 与第三方 OAuth2 授权跳转地址（可选携带当前站点回调 URI 匹配多端白名单） */
export async function fetchOAuthAuthorizeUrl(
  provider: OAuthProvider,
  redirectUri?: string,
): Promise<OAuthAuthorizeResult> {
  const query = redirectUri?.trim() ? `?redirectUri=${encodeURIComponent(redirectUri.trim())}` : ''
  const data = await request<Record<string, unknown> | null>(
    `/auth/oauth/${encodeURIComponent(provider)}/authorize-url${query}`,
    { method: 'GET', auth: false },
  )
  if (!data || typeof data.authorizeUrl !== 'string' || !data.authorizeUrl.trim()) {
    throw new HttpError('获取第三方登录地址失败', 0)
  }
  return {
    provider: parseOAuthProvider(data.provider) ?? provider,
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
  const result: OAuthLoginResult = {
    token: data.token,
    userName: data.userName,
    exp: data.exp,
    provider: parseOAuthProvider(data.provider) ?? provider,
    nickname: typeof data.nickname === 'string' && data.nickname.trim() ? data.nickname.trim() : null,
  }
  if (typeof data.email === 'string' && data.email.trim()) {
    result.email = data.email.trim()
  }
  if (typeof data.emailVerified === 'boolean') {
    result.emailVerified = data.emailVerified
  }
  return result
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
