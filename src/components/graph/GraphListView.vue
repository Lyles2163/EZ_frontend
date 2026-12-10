<!-- src/components/graph/GraphListView.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import {
  importanceLabel,
  statusMeta,
  type ChapterSummaryVO,
  type GraphNodeStatus,
  type GraphNodeVO,
} from '../../api/graph'
import EmptyState from '../practice/EmptyState.vue'

const props = defineProps<{
  nodes: GraphNodeVO[]
  chapters: ChapterSummaryVO[]
  activeChapterNo: number
  selectedNodeId: number | null
  hiddenStatuses: Set<GraphNodeStatus>
  matchedNodeIds: Set<number>
}>()

const emit = defineEmits<{
  selectNode: [nodeId: number]
}>()

const filteredNodes = computed(() =>
  props.nodes.filter(n => {
    if (props.hiddenStatuses.has(n.status)) return false
    if (props.matchedNodeIds.size > 0 && !props.matchedNodeIds.has(n.id)) return false
    return true
  }),
)

/** 参考 ExamCraft 列表视图：按前置起点概念（或全课程下按章节）分组，2 列卡片网格 */
const groupedSections = computed<Array<{ key: string; title: string; items: GraphNodeVO[] }>>(() => {
  const list = filteredNodes.value
  if (list.length === 0) return []

  if (props.activeChapterNo === 0) {
    const chapTitle = new Map(props.chapters.map(c => [c.chapterNo, `第 ${c.chapterNo} 章 · ${c.title}`]))
    const map = new Map<number, GraphNodeVO[]>()
    for (const n of list) {
      if (!map.has(n.chapterNo)) map.set(n.chapterNo, [])
      map.get(n.chapterNo)!.push(n)
    }
    return Array.from(map.entries()).map(([chNo, items]) => ({
      key: `ch-${chNo}`,
      title: chapTitle.get(chNo) ?? `第 ${chNo} 章`,
      items,
    }))
  }

  // 单章内按“起点主干”归组
  const byId = new Map(props.nodes.map(n => [n.id, n]))
  function rootOf(n: GraphNodeVO, seen = new Set<number>()): GraphNodeVO {
    if (seen.has(n.id) || n.prereqIds.length === 0) return n
    seen.add(n.id)
    const firstParent = byId.get(n.prereqIds[0]!)
    return firstParent ? rootOf(firstParent, seen) : n
  }

  const groups = new Map<number, { title: string; items: GraphNodeVO[] }>()
  for (const n of list) {
    const root = rootOf(n)
    if (!groups.has(root.id)) {
      groups.set(root.id, { title: root.title, items: [] })
    }
    groups.get(root.id)!.items.push(n)
  }
  return Array.from(groups.entries()).map(([rid, g]) => ({
    key: `root-${rid}`,
    title: g.title,
    items: g.items,
  }))
})
</script>

<template>
  <div class="kg-list-wrap">
    <EmptyState
      v-if="groupedSections.length === 0"
      title="没有匹配的知识点"
      hint="可以取消底部状态筛选或清空搜索关键词。"
    />

    <section v-for="sec in groupedSections" :key="sec.key" class="kg-group">
      <header class="kg-group__head">
        <span class="kg-group__dot" />
        <h3 class="kg-group__title">{{ sec.title }}</h3>
        <span class="kg-group__cnt">{{ sec.items.length }} 个知识点</span>
      </header>

      <div class="kg-card-grid">
        <button
          v-for="n in sec.items"
          :key="n.id"
          type="button"
          class="kg-card"
          :class="{
            'is-locked': n.status === 'LOCKED',
            'is-selected': selectedNodeId === n.id,
          }"
          @click="emit('selectNode', n.id)"
        >
          <div class="kg-card__top">
            <span
              class="status-pill"
              :style="{
                background: statusMeta(n.status).softBg,
                color: statusMeta(n.status).color,
              }"
            >
              {{ n.status === 'LOCKED' ? '待解锁' : statusMeta(n.status).label }}
            </span>
            <span class="meta-text">
              {{ importanceLabel(n.importance) }} · {{ n.nodeType }}
            </span>
          </div>

          <h4 class="kg-card__title">{{ n.title }}</h4>
          <p class="kg-card__summary">{{ n.summary }}</p>

          <div v-if="n.quizBestScore > 0 || n.personalNote" class="kg-card__foot">
            <span v-if="n.quizBestScore > 0" class="foot-tag foot-tag--score">
              测验最高 {{ n.quizBestScore }} 分
            </span>
            <span v-if="n.personalNote" class="foot-tag">已记笔记</span>
          </div>
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.kg-list-wrap {
  height: 100%;
  overflow-y: auto;
  padding: 24px 28px 92px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.kg-group {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.kg-group__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.kg-group__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #f59e0b;
}

.kg-group__title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
}

.kg-group__cnt {
  font-size: 12px;
  color: var(--text-muted);
}

.kg-card-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.kg-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 15px 17px;
  border-radius: 15px;
  border: 1px solid var(--kg-border);
  background: var(--kg-card-bg);
  text-align: left;
  color: var(--text-primary);
  cursor: pointer;
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}

.kg-card:hover {
  transform: translateY(-2px);
  border-color: rgba(245, 158, 11, 0.5);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.1);
}

.kg-card.is-selected {
  border-color: #f59e0b;
  box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.26);
}

.kg-card.is-locked {
  opacity: 0.68;
}

.kg-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.status-pill {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
}

.meta-text {
  font-size: 11.5px;
  color: var(--text-muted);
}

.kg-card__title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 700;
}

.kg-card__summary {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.kg-card__foot {
  display: flex;
  gap: 6px;
  margin-top: 2px;
}

.foot-tag {
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 11px;
  background: rgba(148, 163, 184, 0.14);
  color: var(--text-secondary);
}

.foot-tag--score {
  background: rgba(34, 197, 94, 0.14);
  color: #22c55e;
  font-weight: 700;
}

@media (max-width: 780px) {
  .kg-card-grid {
    grid-template-columns: 1fr;
  }
}
</style>
