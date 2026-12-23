<!-- src/components/community/ClassAssignmentsPanel.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import {
  formatDateTimeShort,
  formatDurationZh,
  type AssignmentStatus,
  type AssignmentSummaryVO,
} from '../../api/community'
import EmptyState from '../practice/EmptyState.vue'
import EzLoading from '../common/EzLoading.vue'
import SpecularButton from '../button/SpecularButton.vue'
import { useTheme } from '../../composables/useTheme'

const props = defineProps<{
  assignments: AssignmentSummaryVO[]
  isTeacher: boolean
  loading: boolean
}>()

const emit = defineEmits<{
  openPublish: []
  openPractice: [assignmentId: number]
  toggleStatus: [assignmentId: number, nextStatus: AssignmentStatus]
  deleteAssignment: [assignmentId: number]
}>()

const theme = useTheme()

const ctaColors = computed(() =>
  theme.value === 'dark'
    ? {
        tint: '#f59e0b',
        line: '#fcd34d',
        base: '#2b1d07',
        bg: '#14100a',
        text: '#fef3c7',
      }
    : {
        tint: '#d97706',
        line: '#f59e0b',
        base: '#fef3c7',
        bg: '#fffbeb',
        text: '#78350f',
      },
)

function progressPct(a: AssignmentSummaryVO): number {
  if (!a.memberCount) return 0
  return Math.min(100, Math.round((a.submittedCount / a.memberCount) * 100))
}
</script>

<template>
  <section class="asgn-panel">
    <header class="asgn-head">
      <div>
        <h2 class="asgn-title">班级练习任务</h2>
        <p class="asgn-sub">
          {{
            isTeacher
              ? '作为本班老师，你可以从题库选题或现场自编新题下发练习，并实时追踪同学得分与耗时。'
              : '完成老师发布的随堂练习，提交后立即自动判分并计入班级刷题时长排行榜。'
          }}
        </p>
      </div>
      <div v-if="isTeacher" class="asgn-head-cta">
        <SpecularButton
          size="sm"
          :tint="ctaColors.tint"
          :line-color="ctaColors.line"
          :base-color="ctaColors.base"
          :background-color="ctaColors.bg"
          :text-color="ctaColors.text"
          @click="emit('openPublish')"
        >
          + 发布班级习题
        </SpecularButton>
      </div>
    </header>

    <div v-if="loading && assignments.length === 0" class="asgn-skeletons" style="display:grid;place-items:center;padding:36px 16px;">
      <EzLoading size="md" label="正在加载班级练习…" />
    </div>

    <EmptyState
      v-else-if="assignments.length === 0"
      title="本班还没有发布练习"
      :hint="isTeacher ? '点击右上角「发布班级习题」，从题库选题或现场出题布置第一份作业吧。' : '等待老师发布班级习题，或先去刷题模块练习积累时长。'"
    />

    <div v-else class="asgn-grid">
      <article
        v-for="a in assignments"
        :key="a.id"
        class="asgn-card"
        :class="{ 'is-closed': a.status === 'CLOSED' }"
      >
        <div class="asgn-card__top">
          <div class="asgn-badges">
            <span class="st-badge" :class="a.status === 'PUBLISHED' ? 'st-open' : 'st-closed'">
              {{ a.status === 'PUBLISHED' ? '进行中' : '已截止' }}
            </span>
            <span v-if="a.subjectName" class="sub-badge">{{ a.subjectName }}</span>
            <span v-if="a.mySubmitted" class="done-badge">
              ✓ 已完成 · {{ a.myEarnedScore ?? 0 }}/{{ a.myMaxScore ?? 0 }}分
            </span>
          </div>
          <span class="asgn-deadline">截止：{{ formatDateTimeShort(a.deadlineAt) }}</span>
        </div>

        <h3 class="asgn-card__title">{{ a.title }}</h3>
        <p v-if="a.description" class="asgn-card__desc">{{ a.description }}</p>

        <div class="asgn-metrics">
          <span>{{ a.questionCount }} 道题</span>
          <span>·</span>
          <span>出题：{{ a.teacherName }}</span>
          <template v-if="a.mySubmitted && a.myDurationSeconds != null">
            <span>·</span>
            <span>我的耗时 {{ formatDurationZh(a.myDurationSeconds) }}</span>
          </template>
        </div>

        <div class="asgn-progress">
          <div class="asgn-progress__row">
            <span>班级提交进度</span>
            <span>{{ a.submittedCount }} / {{ a.memberCount }} 人 ({{ progressPct(a) }}%)</span>
          </div>
          <div class="asgn-progress__track">
            <div class="asgn-progress__fill" :style="{ width: progressPct(a) + '%' }" />
          </div>
        </div>

        <footer class="asgn-actions">
          <button
            type="button"
            class="act-btn act-btn--primary"
            @click="emit('openPractice', a.id)"
          >
            <template v-if="isTeacher">查看试题与提交榜单</template>
            <template v-else-if="a.mySubmitted">查看解析与成绩</template>
            <template v-else-if="a.status === 'CLOSED'">查看题目</template>
            <template v-else>开始做题 →</template>
          </button>

          <div v-if="isTeacher" class="teacher-ops">
            <button
              type="button"
              class="act-btn act-btn--ghost"
              @click="emit('toggleStatus', a.id, a.status === 'PUBLISHED' ? 'CLOSED' : 'PUBLISHED')"
            >
              {{ a.status === 'PUBLISHED' ? '截止关闭' : '重新开放' }}
            </button>
            <button
              type="button"
              class="act-btn act-btn--danger"
              @click="emit('deleteAssignment', a.id)"
            >
              删除
            </button>
          </div>
        </footer>
      </article>
    </div>
  </section>
</template>

<style scoped>
.asgn-panel {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.asgn-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.asgn-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: var(--text-primary);
}

.asgn-sub {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-muted);
}

.asgn-head-cta {
  padding: 4px;
}

.asgn-skeletons {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.asgn-skel {
  height: 190px;
  border-radius: 18px;
  background: var(--bg-soft, rgba(255, 255, 255, 0.04));
}

.asgn-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.asgn-card {
  display: flex;
  flex-direction: column;
  gap: 11px;
  padding: 18px 20px;
  border-radius: 18px;
  background: var(--cm-surface, rgba(255, 255, 255, 0.035));
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.09));
  transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.asgn-card:hover {
  transform: translateY(-2px);
  border-color: rgba(245, 158, 11, 0.4);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.16);
}

.asgn-card.is-closed {
  opacity: 0.78;
}

.asgn-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.asgn-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.st-badge,
.sub-badge,
.done-badge {
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
}

.st-open {
  background: rgba(16, 185, 129, 0.16);
  color: #10b981;
}

.st-closed {
  background: rgba(148, 163, 184, 0.18);
  color: var(--text-muted);
}

.sub-badge {
  background: rgba(129, 140, 248, 0.16);
  color: #818cf8;
}

.done-badge {
  background: rgba(245, 158, 11, 0.16);
  color: #f59e0b;
}

.asgn-deadline {
  font-size: 12px;
  color: var(--text-muted);
}

.asgn-card__title {
  margin: 0;
  font-size: 16.5px;
  font-weight: 700;
  color: var(--text-primary);
}

.asgn-card__desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-secondary);
}

.asgn-metrics {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12.5px;
  color: var(--text-muted);
}

.asgn-progress {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.asgn-progress__row {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-muted);
}

.asgn-progress__track {
  height: 6px;
  border-radius: 999px;
  background: var(--cm-track, rgba(255, 255, 255, 0.08));
  overflow: hidden;
}

.asgn-progress__fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #f59e0b, #fbbf24);
  transition: width 0.35s ease;
}

.asgn-actions {
  margin-top: auto;
  padding-top: 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.teacher-ops {
  display: flex;
  gap: 6px;
}

.act-btn {
  padding: 7px 14px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
  transition: all 0.16s;
}

.act-btn--primary {
  background: rgba(245, 158, 11, 0.16);
  border-color: rgba(245, 158, 11, 0.45);
  color: #f59e0b;
}

.act-btn--primary:hover {
  background: #f59e0b;
  color: #0b0a0e;
}

.act-btn--ghost {
  background: transparent;
  border-color: var(--cm-border, rgba(255, 255, 255, 0.12));
  color: var(--text-secondary);
}

.act-btn--ghost:hover {
  color: var(--text-primary);
}

.act-btn--danger {
  background: rgba(244, 63, 94, 0.1);
  color: #f43f5e;
}

.act-btn--danger:hover {
  background: rgba(244, 63, 94, 0.22);
}

@media (max-width: 820px) {
  .asgn-grid,
  .asgn-skeletons {
    grid-template-columns: 1fr;
  }
}
</style>
