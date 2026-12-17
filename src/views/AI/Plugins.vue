<script setup lang="ts">
import { computed, ref } from 'vue'
import JellyRadio, { type JellyRadioItem } from '../../components/JellyRadio.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import BorderGlow from '../../components/vuebits/BorderGlow.vue'
import { useMinimalMode } from '../../composables/useMinimalMode'
import { useTheme } from '../../composables/useTheme'

type PluginItem = {
  name: string
  category: string
  desc: string
  installed: boolean
  icon: string
  tone: 'indigo' | 'cyan' | 'emerald' | 'violet'
}

const theme = useTheme()
const { isMinimalActive } = useMinimalMode()

const ICONS: Record<string, string> = {
  globe: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18"/></svg>',
  code: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
  chart: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>',
  doc: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
}

const plugins = ref<PluginItem[]>([
  {
    name: 'Web Search',
    category: '实时检索',
    desc: '联网检索最新资料并给出来源链接。',
    installed: true,
    icon: 'globe',
    tone: 'indigo',
  },
  {
    name: 'Code Interpreter',
    category: '代码沙箱',
    desc: '在沙箱中运行 Python，处理数据与绘图。',
    installed: false,
    icon: 'code',
    tone: 'cyan',
  },
  {
    name: 'Data Analysis',
    category: '表格洞察',
    desc: '上传表格文件，自动生成分析结论。',
    installed: false,
    icon: 'chart',
    tone: 'emerald',
  },
  {
    name: 'PDF Reader',
    category: '文档解析',
    desc: '解析文档内容并进行问答。',
    installed: false,
    icon: 'doc',
    tone: 'violet',
  },
])

type FilterMode = 'all' | 'installed' | 'available'
const filter = ref<FilterMode>('all')

const filterItems: JellyRadioItem[] = [
  { value: 'all', label: '全部插件' },
  { value: 'installed', label: '已启用' },
  { value: 'available', label: '未启用' },
]

const installedCount = computed(() => plugins.value.filter(p => p.installed).length)

const visiblePlugins = computed(() => {
  if (filter.value === 'installed') return plugins.value.filter(p => p.installed)
  if (filter.value === 'available') return plugins.value.filter(p => !p.installed)
  return plugins.value
})

const onFilterChange = (val: string) => {
  if (val === 'all' || val === 'installed' || val === 'available') {
    filter.value = val
  }
}

const togglePlugin = (item: PluginItem) => {
  item.installed = !item.installed
}

const heroGlow = computed(() =>
  theme.value === 'dark'
    ? { bg: '#0c101d', glowColor: '235 84 70', colors: ['#818cf8', '#38bdf8', '#c084fc'] }
    : { bg: '#ffffff', glowColor: '238 74 56', colors: ['#4f46e5', '#0284c7', '#7c3aed'] }
)

const titleShine = computed(() =>
  theme.value === 'dark'
    ? { color: '#e2e8f0', shineColor: '#818cf8' }
    : { color: '#0f172a', shineColor: '#4f46e5' }
)

const radioPalette = computed(() =>
  theme.value === 'dark'
    ? { chip: 'rgba(255, 255, 255, 0.05)', active: '#818cf8', text: '#94a3b8', activeText: '#09090b' }
    : { chip: 'rgba(15, 23, 42, 0.05)', active: '#4f46e5', text: '#64748b', activeText: '#ffffff' }
)

const CARD_PALETTES = {
  indigo: { dark: '235 84 72', light: '238 74 56', colors: ['#818cf8', '#38bdf8', '#c084fc'] },
  cyan: { dark: '198 86 64', light: '198 78 46', colors: ['#38bdf8', '#818cf8', '#34d399'] },
  emerald: { dark: '158 78 58', light: '158 68 42', colors: ['#34d399', '#38bdf8', '#818cf8'] },
  violet: { dark: '268 82 70', light: '268 70 52', colors: ['#c084fc', '#818cf8', '#38bdf8'] },
} as const

const cardGlowFor = (tone: PluginItem['tone']) => {
  const c = CARD_PALETTES[tone]
  return {
    bg: theme.value === 'dark' ? '#0c101d' : '#ffffff',
    glowColor: theme.value === 'dark' ? c.dark : c.light,
    colors: [...c.colors],
  }
}
</script>

<template>
  <section class="page">
    <div class="container">
      <BorderGlow
        :background-color="heroGlow.bg"
        :glow-color="heroGlow.glowColor"
        :colors="heroGlow.colors"
        :border-radius="22"
        :glow-radius="34"
        :glow-intensity="theme === 'dark' ? 0.82 : 0.56"
        :fill-opacity="theme === 'dark' ? 0.28 : 0.16"
        class-name="hero-shell"
      >
        <header class="page-head">
          <div class="head-copy">
            <span class="eyebrow">EXTENSIONS &amp; TOOLS</span>
            <h2 class="page-title">
              <span v-if="isMinimalActive">扩展插件</span>
              <ShinyText
                v-else
                text="Plugins"
                :color="titleShine.color"
                :shine-color="titleShine.shineColor"
                :speed="3.4"
                :spread="112"
              />
            </h2>
            <p class="page-desc">启用插件以扩展模型能力，按需组合检索、代码与文档解析工具。</p>
          </div>

          <div class="head-right">
            <span class="stat-pill">
              <span class="stat-dot" aria-hidden="true" />
              已启用 {{ installedCount }} / {{ plugins.length }}
            </span>

            <JellyRadio
              :items="filterItems"
              :value="filter"
              aria-label="筛选插件状态"
              size="sm"
              :gap="6"
              :radius="999"
              :chip-color="radioPalette.chip"
              :active-color="radioPalette.active"
              :text-color="radioPalette.text"
              :active-text-color="radioPalette.activeText"
              :swell="0.08"
              :barge="3"
              :jelly="0.85"
              @change="onFilterChange"
            />
          </div>
        </header>
      </BorderGlow>

      <ul class="grid">
        <li v-for="item in visiblePlugins" :key="item.name" class="grid-item">
          <BorderGlow
            :background-color="cardGlowFor(item.tone).bg"
            :glow-color="cardGlowFor(item.tone).glowColor"
            :colors="cardGlowFor(item.tone).colors"
            :border-radius="18"
            :glow-radius="28"
            :glow-intensity="theme === 'dark' ? 0.78 : 0.52"
            :fill-opacity="theme === 'dark' ? 0.24 : 0.14"
            class-name="plugin-shell"
          >
            <article class="card" :data-installed="item.installed ? '' : undefined">
              <div class="card-top">
                <span class="plugin-icon" :class="`tone-${item.tone}`" v-html="ICONS[item.icon]" />
                <div class="card-badges">
                  <span class="cat-pill">{{ item.category }}</span>
                  <span class="live-pill" :data-on="item.installed ? '' : undefined">
                    <span class="live-dot" aria-hidden="true" />
                    {{ item.installed ? '运行中' : '待启用' }}
                  </span>
                </div>
              </div>

              <div class="row-text">
                <p class="row-name">{{ item.name }}</p>
                <p class="row-desc">{{ item.desc }}</p>
              </div>

              <div class="card-foot">
                <span class="foot-meta">{{ item.installed ? '已接入当前对话上下文' : '点击即可挂载到模型工具链' }}</span>
                <button
                  type="button"
                  class="row-btn"
                  :data-installed="item.installed ? '' : undefined"
                  @click="togglePlugin(item)"
                >
                  {{ item.installed ? '已启用' : '启用' }}
                </button>
              </div>
            </article>
          </BorderGlow>
        </li>
      </ul>

      <p v-if="visiblePlugins.length === 0" class="empty">
        当前筛选条件下暂无插件。
      </p>
    </div>
  </section>
</template>

<style scoped>
.page {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 28px 40px;
  scrollbar-width: thin;
}

.container {
  max-width: 960px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.hero-shell {
  width: 100%;
}

.hero-shell :deep(.border-glow-inner),
.plugin-shell :deep(.border-glow-inner) {
  overflow: visible;
}

.page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding: 20px 24px;
}

.head-copy {
  min-width: 0;
}

.eyebrow {
  display: block;
  margin-bottom: 4px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
  color: var(--ai-accent);
}

.page-title {
  margin: 0 0 6px;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.15;
}

.page-desc {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
}

.head-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
}

.stat-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--ai-surface-2, var(--sb-bg));
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}

.stat-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 8px rgba(16, 185, 129, 0.7);
}

.grid {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.grid-item {
  display: flex;
}

.plugin-shell {
  flex: 1;
  width: 100%;
}

.card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 20px;
  height: 100%;
  box-sizing: border-box;
}

.card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 12px;
}

.plugin-icon {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  border: 1px solid var(--border);
  background: var(--ai-accent-soft);
  color: var(--ai-accent);
}

.plugin-icon.tone-cyan {
  background: rgba(56, 189, 248, 0.14);
  border-color: rgba(56, 189, 248, 0.28);
  color: #38bdf8;
}

.plugin-icon.tone-emerald {
  background: rgba(16, 185, 129, 0.14);
  border-color: rgba(16, 185, 129, 0.28);
  color: #10b981;
}

.plugin-icon.tone-violet {
  background: rgba(168, 85, 247, 0.14);
  border-color: rgba(168, 85, 247, 0.28);
  color: #a855f7;
}

.card-badges {
  display: flex;
  align-items: center;
  gap: 6px;
}

.cat-pill {
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--ai-surface-2, var(--sb-hover));
  font-size: 11px;
  color: var(--text-muted);
}

.live-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--border);
  font-size: 11px;
  color: var(--text-muted);
}

.live-pill[data-on] {
  border-color: rgba(16, 185, 129, 0.35);
  background: rgba(16, 185, 129, 0.12);
  color: #10b981;
  font-weight: 600;
}

.live-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
}

.row-text {
  flex: 1;
  min-width: 0;
}

.row-name {
  margin: 0 0 6px;
  font-size: 16px;
  font-weight: 600;
  color: var(--text);
  letter-spacing: -0.01em;
}

.row-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-muted);
}

.card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 12px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
}

.foot-meta {
  font-size: 11.5px;
  color: var(--text-muted);
}

.row-btn {
  flex-shrink: 0;
  padding: 6px 16px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--ai-surface-2, transparent);
  color: var(--text);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease, transform 0.14s ease;
}

.row-btn:hover {
  background: var(--sb-hover);
  border-color: var(--border-strong, var(--border));
}

.row-btn:active {
  transform: scale(0.97);
}

.row-btn[data-installed] {
  border-color: color-mix(in srgb, var(--ai-accent) 45%, transparent);
  background: var(--ai-accent);
  color: #ffffff;
}

.empty {
  margin: 12px 0 0;
  padding: 28px 16px;
  border: 1px dashed var(--border);
  border-radius: 16px;
  text-align: center;
  font-size: 13px;
  color: var(--text-muted);
}

@media (max-width: 820px) {
  .grid {
    grid-template-columns: 1fr;
  }

  .head-right {
    align-items: flex-start;
  }
}

@media (max-width: 767px) {
  .page {
    padding: 10px 14px 32px;
  }

  .page-head {
    padding: 16px;
  }
}
</style>
