// src/composables/useTheme.ts
import { ref, onMounted, onUnmounted, type Ref } from 'vue'

export type Theme = 'light' | 'dark'

export const THEME_TOGGLE_EVENT = 'ez:toggle-theme'

/** 触发全局亮/暗主题切换（由 App.vue 监听并保持 localStorage 与 data-theme 单一数据源同步） */
export function requestThemeToggle(): void {
    if (typeof window === 'undefined') return
    window.dispatchEvent(new CustomEvent(THEME_TOGGLE_EVENT))
}

/**
 * 读取全局主题（由 App.vue 挂在 <html data-theme> 上），
 * 并通过 MutationObserver 保持同步。只读，不改。
 */
function readInitialDomTheme(): Theme {
    if (typeof document === 'undefined') return 'dark'
    const val = document.documentElement.getAttribute('data-theme')
    return val === 'light' ? 'light' : 'dark'
}

export function useTheme(): Ref<Theme> {
    const theme = ref<Theme>(readInitialDomTheme())

    const sync = () => {
        const val = document.documentElement.getAttribute('data-theme')
        if (val === 'light' || val === 'dark') theme.value = val
    }

    let observer: MutationObserver | null = null

    onMounted(() => {
        sync()
        observer = new MutationObserver(sync)
        observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['data-theme'],
        })
    })

    onUnmounted(() => {
        observer?.disconnect()
        observer = null
    })

    return theme
}