<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { basicSetup } from 'codemirror'
import { Compartment, EditorState, type Extension } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { indentWithTab } from '@codemirror/commands'
import {
  acceptCompletion,
  autocompletion,
  type Completion,
  type CompletionResult,
  type CompletionSource,
} from '@codemirror/autocomplete'
import { indentUnit } from '@codemirror/language'
import { python } from '@codemirror/lang-python'
import { cpp } from '@codemirror/lang-cpp'
import { oneDark } from '@codemirror/theme-one-dark'
import type { Theme } from '../../composables/useTheme'

const props = withDefaults(defineProps<{
  modelValue: string
  /** 与后端 JudgeLanguage 的 code 一致：python3 / c */
  language: string
  theme?: Theme
  disabled?: boolean
  fontSize?: number
}>(), {
  theme: 'light',
  disabled: false,
  fontSize: 14,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  submit: []
}>()

const host = ref<HTMLElement | null>(null)
let view: EditorView | null = null

const keyword = (label: string): Completion => ({ label, type: 'keyword' })

const PYTHON: Completion[] = [
  ...['def', 'class', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'not',
    'and', 'or', 'is', 'import', 'from', 'as', 'try', 'except', 'finally', 'with',
    'lambda', 'yield', 'pass', 'break', 'continue', 'global', 'nonlocal',
    'True', 'False', 'None'].map(keyword),
  ...['print', 'input', 'len', 'range', 'enumerate', 'zip', 'sorted', 'reversed',
    'sum', 'min', 'max', 'abs', 'map', 'filter', 'int', 'float', 'str', 'list',
    'dict', 'set', 'tuple', 'any', 'all', 'pow', 'divmod'].map(label => ({ label, type: 'function' })),
  { label: 'sys.stdin.read', type: 'method', apply: 'sys.stdin.read()', detail: '读全部输入' },
  { label: 'sys.stdin.readline', type: 'method', apply: 'sys.stdin.readline()', detail: '读一行' },
  { label: 'sys.stdout.write', type: 'method', apply: 'sys.stdout.write()', detail: '不换行输出' },
  { label: 'collections.deque', type: 'class', detail: '双端队列' },
  { label: 'collections.Counter', type: 'class', detail: '计数器' },
  { label: 'heapq.heappush', type: 'function', detail: '小根堆入堆' },
  { label: 'heapq.heappop', type: 'function', detail: '小根堆出堆' },
  { label: 'bisect_left', type: 'function', detail: '二分查找下界' },
  { label: 'split', type: 'method', detail: '字符串分割' },
  { label: 'strip', type: 'method', detail: '去首尾空白' },
  { label: 'join', type: 'method', detail: '拼接字符串' },
  { label: 'append', type: 'method', detail: '列表追加' },
]

const C_LANG: Completion[] = [
  ...['include', 'define', 'const', 'static', 'extern', 'struct', 'union', 'enum',
    'typedef', 'sizeof', 'return', 'if', 'else', 'for', 'while', 'do', 'switch',
    'case', 'default', 'break', 'continue', 'NULL'].map(keyword),
  ...['int', 'long', 'long long', 'short', 'unsigned', 'signed', 'double', 'float',
    'char', 'void', 'size_t', 'bool'].map(label => ({ label, type: 'type' })),
  { label: '#include <stdio.h>', type: 'keyword', detail: '标准输入输出' },
  { label: '#include <stdlib.h>', type: 'keyword', detail: 'malloc / qsort / abs' },
  { label: '#include <string.h>', type: 'keyword', detail: 'strlen / memset / memcpy' },
  { label: '#include <math.h>', type: 'keyword', detail: 'sqrt / pow / fabs（已链接 -lm）' },
  { label: '#include <stdbool.h>', type: 'keyword', detail: 'bool / true / false' },
  { label: '#include <limits.h>', type: 'keyword', detail: 'INT_MAX / LLONG_MAX' },
  { label: 'scanf', type: 'function', apply: 'scanf("%d", &)', detail: '格式化输入' },
  { label: 'printf', type: 'function', apply: 'printf("%d\\n", )', detail: '格式化输出' },
  { label: 'fgets', type: 'function', apply: 'fgets(buf, sizeof(buf), stdin)', detail: '安全读一行' },
  { label: 'puts', type: 'function', apply: 'puts()', detail: '输出字符串并换行' },
  { label: 'getchar', type: 'function', apply: 'getchar()', detail: '读取单个字符' },
  { label: 'putchar', type: 'function', apply: 'putchar()', detail: '输出单个字符' },
  { label: 'malloc', type: 'function', apply: 'malloc()', detail: '动态分配内存' },
  { label: 'calloc', type: 'function', apply: 'calloc()', detail: '分配并清零内存' },
  { label: 'free', type: 'function', apply: 'free()', detail: '释放内存' },
  { label: 'qsort', type: 'function', apply: 'qsort()', detail: '快速排序' },
  { label: 'memset', type: 'function', apply: 'memset()', detail: '按字节填充内存' },
  { label: 'memcpy', type: 'function', apply: 'memcpy()', detail: '复制内存块' },
  { label: 'strlen', type: 'function', apply: 'strlen()', detail: '字符串长度' },
  { label: 'strcmp', type: 'function', apply: 'strcmp()', detail: '字符串比较' },
]

// CodeMirror 6 的 @codemirror/lang-cpp 官方同时承载 C/C++ 语法树，这里只开放 python3 与 c
const SYNTAX: Record<string, () => Extension> = { python3: python, c: cpp }
const COMPLETIONS: Record<string, Completion[]> = { python3: PYTHON, c: C_LANG }

const languageBox = new Compartment()
const editableBox = new Compartment()
const themeBox = new Compartment()
const fontBox = new Compartment()

function completionSourceFor(language: string): CompletionSource {
  const options = COMPLETIONS[language] ?? PYTHON
  return (context): CompletionResult | null => {
    const word = context.matchBefore(/[\w.#]+/)
    if (!word || (word.from === word.to && !context.explicit)) return null
    return { from: word.from, options, validFor: /^[\w.#]*$/ }
  }
}

function languageExtension(language: string): Extension {
  const syntax = SYNTAX[language] ?? python
  return [
    syntax(),
    autocompletion({
      override: [completionSourceFor(language)],
      activateOnTyping: true,
      icons: true,
    }),
  ]
}

function themeExtension(theme: Theme): Extension {
  if (theme === 'dark') {
    return [
      oneDark,
      EditorView.theme({
        '&': { backgroundColor: '#111827' },
        '.cm-gutters': {
          backgroundColor: '#111827',
          borderRight: '1px solid rgba(148, 163, 184, 0.16)',
          color: '#64748b',
        },
        '.cm-activeLine': { backgroundColor: 'rgba(52, 211, 153, 0.07)' },
        '.cm-activeLineGutter': { backgroundColor: 'rgba(52, 211, 153, 0.10)', color: '#cbd5e1' },
      }),
    ]
  }
  return EditorView.theme({
    '&': { backgroundColor: '#fbfcfe', color: '#0f172a' },
    '.cm-gutters': {
      backgroundColor: '#f4f7fb',
      borderRight: '1px solid rgba(15, 23, 42, 0.08)',
      color: '#94a3b8',
    },
    '.cm-activeLine': { backgroundColor: 'rgba(5, 150, 105, 0.05)' },
    '.cm-activeLineGutter': { backgroundColor: 'rgba(5, 150, 105, 0.08)', color: '#334155' },
  })
}

function fontExtension(size: number): Extension {
  return EditorView.theme({
    '&': { height: '100%' },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': {
      fontFamily: "ui-monospace, SFMono-Regular, 'JetBrains Mono', Menlo, Consolas, monospace",
      fontSize: `${size}px`,
      lineHeight: '1.72',
    },
    '.cm-content': { padding: '12px 0' },
  })
}

function extensions(): Extension[] {
  return [
    keymap.of([
      {
        key: 'Mod-Enter',
        run: () => {
          emit('submit')
          return true
        },
      },
      { key: 'Tab', run: acceptCompletion },
      indentWithTab,
    ]),
    basicSetup,
    indentUnit.of('    '),
    languageBox.of(languageExtension(props.language)),
    editableBox.of(EditorView.editable.of(!props.disabled)),
    themeBox.of(themeExtension(props.theme)),
    fontBox.of(fontExtension(props.fontSize)),
    EditorView.updateListener.of(update => {
      if (!update.docChanged) return
      emit('update:modelValue', update.state.doc.toString())
    }),
  ]
}

function createEditor(): void {
  if (!host.value) return
  view?.destroy()
  view = new EditorView({
    state: EditorState.create({ doc: props.modelValue, extensions: extensions() }),
    parent: host.value,
  })
}

watch(() => props.modelValue, next => {
  if (!view) return
  if (next === view.state.doc.toString()) return
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next } })
})

watch(() => props.disabled, next => {
  view?.dispatch({ effects: editableBox.reconfigure(EditorView.editable.of(!next)) })
})

watch(() => props.theme, next => {
  view?.dispatch({ effects: themeBox.reconfigure(themeExtension(next)) })
})

watch(() => props.language, next => {
  view?.dispatch({ effects: languageBox.reconfigure(languageExtension(next)) })
})

watch(() => props.fontSize, next => {
  view?.dispatch({ effects: fontBox.reconfigure(fontExtension(next)) })
})

onMounted(createEditor)
onBeforeUnmount(() => view?.destroy())
</script>

<template>
  <div
    ref="host"
    class="code-editor"
    :class="{ 'code-editor--disabled': disabled }"
  />
</template>

<style scoped>
.code-editor {
  flex: 1;
  min-height: 0;
  height: 100%;
  overflow: hidden;
  border: 1px solid var(--p-border);
  border-radius: 14px;
  background: var(--p-surface-2);
}

.code-editor--disabled {
  opacity: 0.7;
  pointer-events: none;
}

.code-editor :deep(.cm-editor) {
  height: 100%;
  min-height: 360px;
}

.code-editor :deep(.cm-scroller) {
  overflow: auto;
}

.code-editor :deep(.cm-tooltip-autocomplete) {
  border-radius: 10px;
  overflow: hidden;
}

@media (max-width: 1023px) {
  .code-editor,
  .code-editor :deep(.cm-editor) {
    min-height: 300px;
  }
}
</style>
