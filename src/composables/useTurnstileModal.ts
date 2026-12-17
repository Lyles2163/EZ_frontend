// src/composables/useTurnstileModal.ts
/**
 * 全局 Cloudflare Turnstile 验证弹窗编排器（单例 Promise 模式）。
 *
 * 任意页面在提交前调用 `await requestTurnstileToken({ action, title, subtitle })`：
 * - 弹出全站统一风格的 Turnstile 弹窗
 * - 用户验证通过后，短暂展示成功态再自动关闭弹窗并 resolve(token)
 * - 用户取消 / 按 ESC / 点遮罩 / 路由切换时立即关闭弹窗并 resolve(null)
 */
import { readonly, ref } from 'vue'
import {
  TURNSTILE_BYPASS_TOKEN,
  isTurnstileEnabled,
  type TurnstileAction,
} from '../services/turnstile'

export interface TurnstileModalRequest {
  action: TurnstileAction
  title?: string
  subtitle?: string
  eyebrow?: string
  /** 验证通过后延迟关闭的毫秒数（留给用户看到成功勾与平滑收起），默认 380ms */
  autoCloseMs?: number
  /** 可选显式开关（缺省读取 VITE_TURNSTILE_ENABLED）；为 false 时直接静默放行，不弹窗也不加载外部脚本 */
  enabled?: boolean
}

export interface TurnstileModalState {
  action: TurnstileAction
  title: string
  subtitle: string
  eyebrow: string
  autoCloseMs: number
}

export type TurnstileModalPhase = 'verifying' | 'verified'

const DEFAULT_AUTO_CLOSE_MS = 380

const DEFAULT_STATE: TurnstileModalState = {
  action: 'login',
  title: '安全验证',
  subtitle: '完成 Cloudflare 人机验证后将自动关闭并继续',
  eyebrow: 'CLOUDFLARE TURNSTILE',
  autoCloseMs: DEFAULT_AUTO_CLOSE_MS,
}

const open = ref(false)
const phase = ref<TurnstileModalPhase>('verifying')
const requestId = ref(0)
const state = ref<TurnstileModalState>({ ...DEFAULT_STATE })

let pendingResolve: ((token: string | null) => void) | null = null
let pendingVerifiedToken: string | null = null
let closeTimer: ReturnType<typeof setTimeout> | null = null

function clearCloseTimer(): void {
  if (closeTimer !== null) {
    clearTimeout(closeTimer)
    closeTimer = null
  }
}

function finalize(result: string | null): void {
  clearCloseTimer()
  const resolver = pendingResolve
  pendingResolve = null
  pendingVerifiedToken = null
  open.value = false
  phase.value = 'verifying'
  resolver?.(result)
}

/**
 * 打开全局 Turnstile 验证弹窗，等待用户完成验证或取消。
 * 若上一次弹窗仍处于等待态，先安全取消上一次（resolve null）再开启新请求。
 */
export function requestTurnstileToken(options: TurnstileModalRequest): Promise<string | null> {
  if (!(options.enabled ?? isTurnstileEnabled())) {
    return Promise.resolve(TURNSTILE_BYPASS_TOKEN)
  }

  if (pendingResolve) {
    finalize(null)
  }

  requestId.value += 1
  phase.value = 'verifying'
  state.value = {
    action: options.action,
    title: options.title ?? DEFAULT_STATE.title,
    subtitle: options.subtitle ?? DEFAULT_STATE.subtitle,
    eyebrow: options.eyebrow ?? DEFAULT_STATE.eyebrow,
    autoCloseMs:
      typeof options.autoCloseMs === 'number' && options.autoCloseMs >= 0
        ? options.autoCloseMs
        : DEFAULT_AUTO_CLOSE_MS,
  }
  open.value = true

  return new Promise<string | null>((resolve) => {
    pendingResolve = resolve
  })
}

/** 由 TurnstileModal 在收到有效 token 时调用：进入成功态并定时自动关闭 */
export function completeTurnstileVerification(token: string): void {
  const clean = token.trim()
  if (!open.value || !clean || phase.value === 'verified') return

  phase.value = 'verified'
  pendingVerifiedToken = clean

  const delay = state.value.autoCloseMs
  if (delay <= 0) {
    finalize(clean)
    return
  }

  clearCloseTimer()
  closeTimer = setTimeout(() => {
    finalize(clean)
  }, delay)
}

/**
 * 用户关闭/取消弹窗时调用。
 * 若已处于「验证通过待收起」状态，则直接提前收起并交付已拿到的 token，避免吞掉刚通过的验证。
 */
export function cancelTurnstileVerification(): void {
  if (!open.value && !pendingResolve) return
  if (phase.value === 'verified' && pendingVerifiedToken) {
    finalize(pendingVerifiedToken)
    return
  }
  finalize(null)
}

export function useTurnstileModal() {
  return {
    open: readonly(open),
    phase: readonly(phase),
    requestId: readonly(requestId),
    state: readonly(state),
    requestToken: requestTurnstileToken,
    complete: completeTurnstileVerification,
    cancel: cancelTurnstileVerification,
  }
}

/** 仅供单元测试清理模块单例状态 */
export function __resetTurnstileModalForTest(): void {
  clearCloseTimer()
  pendingResolve = null
  pendingVerifiedToken = null
  open.value = false
  phase.value = 'verifying'
  requestId.value = 0
  state.value = { ...DEFAULT_STATE }
}
