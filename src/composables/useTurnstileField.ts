// src/composables/useTurnstileField.ts
/**
 * 页面/表单级 Cloudflare Turnstile 状态编排。
 * 统一封装 token 读取、验证判定以及提交消费后的自动 reset，避免在登录与各 AI 页面重复写样板代码。
 */
import { computed, ref } from 'vue'

export interface TurnstileWidgetExpose {
  reset: () => void
}

export const DEFAULT_TURNSTILE_REQUIRED_MESSAGE = '请先完成人机验证后再继续'

export function useTurnstileField(options: { requiredMessage?: string } = {}) {
  const requiredMessage = options.requiredMessage ?? DEFAULT_TURNSTILE_REQUIRED_MESSAGE
  const token = ref('')
  const widgetRef = ref<TurnstileWidgetExpose | null>(null)

  const verified = computed(() => token.value.trim().length > 0)

  /** 读取当前有效 token；未通过验证时返回 null */
  function requireToken(): string | null {
    const clean = token.value.trim()
    return clean ? clean : null
  }

  /**
   * 消费当前 token 并立即重置小部件，让 Cloudflare 在后台提前准备下一次验证令牌。
   * 适用于一次性消费的场景（AI 对话发送、生图、导题、知识库上传等）。
   */
  function consumeToken(): string | null {
    const clean = token.value.trim()
    if (!clean) return null
    token.value = ''
    widgetRef.value?.reset()
    return clean
  }

  /** 仅清空当前 token 并重置小部件（切换标签、提交失败或主动刷新时调用） */
  function reset(): void {
    token.value = ''
    widgetRef.value?.reset()
  }

  return {
    token,
    widgetRef,
    verified,
    requiredMessage,
    requireToken,
    consumeToken,
    reset,
  }
}

export type TurnstileField = ReturnType<typeof useTurnstileField>
