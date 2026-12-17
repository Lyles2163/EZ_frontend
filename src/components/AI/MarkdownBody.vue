<script setup lang="ts">
import DOMPurify from 'dompurify'
import { marked } from 'marked'
import { onBeforeUnmount, ref, watch } from 'vue'
import { closeOpenFence, decorateLinks } from './streamMarkdown'

const props = defineProps<{ source: string; done?: boolean }>()

const html = ref('')
let frame = 0

marked.setOptions({ gfm: true, breaks: false })

/** 模型输出是不可信内容：每一次更新都重新过 DOMPurify，不是只做首次。 */
const render = (): void => {
  const raw = props.done ? props.source : closeOpenFence(props.source)
  const unsafe = marked.parse(raw, { async: false })
  html.value = decorateLinks(
    DOMPurify.sanitize(unsafe, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: ['style', 'form', 'input', 'iframe', 'script'],
      FORBID_ATTR: ['style']
    })
  )
}

/** delta 只累积字符串，渲染用 rAF 合并：每帧重解析是 O(n²)，长回答会把浏览器钉住。 */
const schedule = (): void => {
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    render()
  })
}

watch(() => props.source, schedule)
watch(
  () => props.done,
  () => {
    if (frame) {
      cancelAnimationFrame(frame)
      frame = 0
    }
    render()
  }
)
render()

onBeforeUnmount(() => {
  if (frame) cancelAnimationFrame(frame)
})
</script>

<template>
  <!-- v-html 是本段唯一允许的一处：上面已过 DOMPurify -->
  <div class="md" v-html="html" />
</template>

<style scoped>
.md {
  font-size: 14.75px;
  line-height: 1.72;
  color: var(--text);
  overflow-wrap: anywhere;
}

.md :deep(p) {
  margin: 0.65em 0;
}

.md :deep(h1),
.md :deep(h2),
.md :deep(h3),
.md :deep(h4) {
  margin: 1.05em 0 0.45em;
  font-weight: 600;
  line-height: 1.35;
  letter-spacing: -0.015em;
  color: var(--text);
}

.md :deep(h1) { font-size: 1.28em; }
.md :deep(h2) { font-size: 1.15em; }
.md :deep(h3) { font-size: 1.04em; }

.md :deep(ul),
.md :deep(ol) {
  margin: 0.6em 0;
  padding-left: 1.45em;
}

.md :deep(li + li) {
  margin-top: 0.25em;
}

.md :deep(blockquote) {
  margin: 0.75em 0;
  padding: 8px 14px;
  border-left: 3px solid var(--ai-accent, #818cf8);
  border-radius: 0 10px 10px 0;
  background: var(--ai-surface-2, var(--sb-hover));
  color: var(--text-muted);
}

.md :deep(pre) {
  overflow-x: auto;
  margin: 0.8em 0;
  padding: 13px 15px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--main-bg);
}

.md :deep(code) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.89em;
}

.md :deep(:not(pre) > code) {
  padding: 2px 6px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--ai-surface-2, color-mix(in srgb, var(--text) 6%, transparent));
}

.md :deep(a) {
  color: var(--ai-accent, inherit);
  border-bottom: 1px solid color-mix(in srgb, var(--ai-accent, currentColor) 45%, transparent);
  text-decoration: none;
}

.md :deep(a:hover) {
  opacity: 0.82;
}

.md :deep(table) {
  display: block;
  width: 100%;
  max-width: 100%;
  margin: 0.85em 0;
  border-collapse: collapse;
  font-size: 13.5px;
  border-radius: 10px;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.md :deep(img) {
  max-width: 100%;
  height: auto;
  border-radius: 8px;
}

.md :deep(th) {
  background: var(--ai-surface-2, var(--sb-hover));
  font-weight: 600;
  text-align: left;
}

.md :deep(th),
.md :deep(td) {
  padding: 7px 11px;
  border: 1px solid var(--border);
}

.md :deep(hr) {
  margin: 1em 0;
  border: 0;
  border-top: 1px solid var(--border);
}

.md :deep(> :first-child) {
  margin-top: 0;
}

.md :deep(> :last-child) {
  margin-bottom: 0;
}
</style>
