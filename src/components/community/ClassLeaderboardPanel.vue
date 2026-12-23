<!-- src/components/community/ClassLeaderboardPanel.vue -->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  formatCompactHours,
  formatDurationZh,
  type LeaderboardEntryVO,
  type LeaderboardMetric,
  type LeaderboardPeriod,
  type LeaderboardVO,
} from '../../api/community'
import JellyRadio, { type JellyRadioItem } from '../JellyRadio.vue'
import EmptyState from '../practice/EmptyState.vue'
import EzLoading from '../common/EzLoading.vue'
import AuthAvatar from './AuthAvatar.vue'
import { useMinimalMode } from '../../composables/useMinimalMode'
import { useTheme } from '../../composables/useTheme'

const props = defineProps<{
  leaderboard: LeaderboardVO | null
  metric: LeaderboardMetric
  period: LeaderboardPeriod
  loading: boolean
}>()

const emit = defineEmits<{
  changeMetric: [metric: LeaderboardMetric]
  changePeriod: [period: LeaderboardPeriod]
  checkinStudy: [durationSeconds: number, topic: string]
}>()

const theme = useTheme()
const { isMinimalActive } = useMinimalMode()

const metricItems: JellyRadioItem[] = [
  { value: 'drill', label: '刷题时长榜' },
  { value: 'study', label: '学习时长榜' },
]

const periodItems: JellyRadioItem[] = [
  { value: 'week', label: '近 7 天' },
  { value: 'month', label: '近 30 天' },
  { value: 'all', label: '总榜' },
]

const radioPalette = computed(() =>
  theme.value === 'dark'
    ? { chip: 'rgba(255, 255, 255, 0.05)', active: '#f59e0b', text: '#94a3b8', activeText: '#0b0a0e' }
    : { chip: 'rgba(15, 23, 42, 0.06)', active: '#d97706', text: '#64748b', activeText: '#ffffff' },
)

const periodPalette = computed(() =>
  theme.value === 'dark'
    ? { chip: 'rgba(255, 255, 255, 0.05)', active: '#818cf8', text: '#94a3b8', activeText: '#0b0a0e' }
    : { chip: 'rgba(15, 23, 42, 0.06)', active: '#4f46e5', text: '#64748b', activeText: '#ffffff' },
)

// 专注学习计时器 + 快速打卡
const focusRunning = ref(false)
const focusSeconds = ref(0)
const studyTopic = ref('')
const checkinSubmitting = ref(false)
let focusHandle: ReturnType<typeof setInterval> | null = null

function toggleFocusTimer() {
  if (focusRunning.value) {
    focusRunning.value = false
    if (focusHandle) {
      clearInterval(focusHandle)
      focusHandle = null
    }
  } else {
    focusRunning.value = true
    focusHandle = setInterval(() => {
      focusSeconds.value += 1
    }, 1000)
  }
}

onBeforeUnmount(() => {
  if (focusHandle) clearInterval(focusHandle)
})

const focusClockText = computed(() => {
  const h = Math.floor(focusSeconds.value / 3600)
  const m = Math.floor((focusSeconds.value % 3600) / 60)
  const s = focusSeconds.value % 60
  return h > 0
    ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
})

async function commitFocusTimer() {
  if (focusSeconds.value < 10 || checkinSubmitting.value) return
  if (focusRunning.value) toggleFocusTimer()
  const sec = focusSeconds.value
  focusSeconds.value = 0
  await triggerCheckin(sec)
}

async function quickCheckin(minutes: number) {
  if (checkinSubmitting.value) return
  await triggerCheckin(minutes * 60)
}

async function triggerCheckin(seconds: number) {
  checkinSubmitting.value = true
  try {
    emit('checkinStudy', seconds, studyTopic.value || '专注自习打卡')
    studyTopic.value = ''
  } finally {
    setTimeout(() => {
      checkinSubmitting.value = false
    }, 500)
  }
}

const topThree = computed(() => (props.leaderboard?.entries ?? []).slice(0, 3))
const podiumOrder = computed<Array<{ entry: LeaderboardEntryVO; place: 1 | 2 | 3 }>>(() => {
  const list = topThree.value
  const out: Array<{ entry: LeaderboardEntryVO; place: 1 | 2 | 3 }> = []
  if (list[1]) out.push({ entry: list[1], place: 2 })
  if (list[0]) out.push({ entry: list[0], place: 1 })
  if (list[2]) out.push({ entry: list[2], place: 3 })
  return out
})

function primaryDuration(e: LeaderboardEntryVO): number {
  return props.metric === 'drill' ? e.drillDurationSeconds : e.studyDurationSeconds
}

const maxDuration = computed(() => {
  const list = props.leaderboard?.entries ?? []
  return Math.max(1, ...list.map(primaryDuration))
})

function barWidth(e: LeaderboardEntryVO): string {
  const val = primaryDuration(e)
  if (val <= 0) return '4%'
  return `${Math.max(8, Math.round((val / maxDuration.value) * 100))}%`
}

function onMetricChange(v: string) {
  if (v === 'drill' || v === 'study') emit('changeMetric', v)
}

function onPeriodChange(v: string) {
  if (v === 'week' || v === 'month' || v === 'all') emit('changePeriod', v)
}
</script>

<template>
  <section class="lb-panel" :class="{ 'is-minimal': isMinimalActive }">
    <!-- 顶部双榜切换器 -->
    <header class="lb-toolbar">
      <div class="lb-controls">
        <template v-if="isMinimalActive">
          <div class="lb-min-seg" role="tablist" aria-label="切换榜单维度">
            <button
              type="button"
              role="tab"
              class="lb-min-tab"
              :class="{ 'is-active': metric === 'drill' }"
              @click="onMetricChange('drill')"
            >
              刷题时长榜
            </button>
            <button
              type="button"
              role="tab"
              class="lb-min-tab"
              :class="{ 'is-active': metric === 'study' }"
              @click="onMetricChange('study')"
            >
              学习时长榜
            </button>
          </div>
          <div class="lb-min-seg" role="tablist" aria-label="切换统计周期">
            <button
              type="button"
              role="tab"
              class="lb-min-tab"
              :class="{ 'is-active': period === 'week' }"
              @click="onPeriodChange('week')"
            >
              近 7 天
            </button>
            <button
              type="button"
              role="tab"
              class="lb-min-tab"
              :class="{ 'is-active': period === 'month' }"
              @click="onPeriodChange('month')"
            >
              近 30 天
            </button>
            <button
              type="button"
              role="tab"
              class="lb-min-tab"
              :class="{ 'is-active': period === 'all' }"
              @click="onPeriodChange('all')"
            >
              总榜
            </button>
          </div>
        </template>
        <template v-else>
          <JellyRadio
            :items="metricItems"
            :value="metric"
            size="md"
            :chip-color="radioPalette.chip"
            :active-color="radioPalette.active"
            :text-color="radioPalette.text"
            :active-text-color="radioPalette.activeText"
            aria-label="切换榜单维度"
            @change="onMetricChange"
          />
          <JellyRadio
            :items="periodItems"
            :value="period"
            size="sm"
            :chip-color="periodPalette.chip"
            :active-color="periodPalette.active"
            :text-color="periodPalette.text"
            :active-text-color="periodPalette.activeText"
            aria-label="切换统计周期"
            @change="onPeriodChange"
          />
        </template>
      </div>

      <div v-if="leaderboard" class="lb-summary-pills">
        <span class="lb-pill">我的排名 <strong>#{{ leaderboard.myRank ?? '-' }}</strong></span>
        <span class="lb-pill">
          全班{{ metric === 'drill' ? '刷题' : '学习' }}合计
          <strong>
            {{
              formatDurationZh(
                metric === 'drill'
                  ? leaderboard.totalDrillDurationSeconds
                  : leaderboard.totalStudyDurationSeconds,
              )
            }}
          </strong>
        </span>
      </div>
    </header>

    <!-- 专注学习计时 / 快速打卡条 -->
    <div class="focus-bar">
      <div class="focus-left">
        <span v-if="!isMinimalActive" class="focus-badge">FOCUS CHECK-IN</span>
        <div class="focus-desc">
          <strong>学习时长打卡</strong>
          <span>刷题与班级练习自动计入「刷题时长」；看网课、背笔记等自主学习可在此实时计时或快速打卡计入「学习时长」。</span>
        </div>
      </div>
      <div class="focus-right">
        <input
          v-model="studyTopic"
          class="focus-input"
          maxlength="50"
          placeholder="本次学习主题（如：高数复习 / Spring 源码）"
        />
        <div class="focus-timer-group">
          <span class="focus-clock" :class="{ running: focusRunning }">{{ focusClockText }}</span>
          <button type="button" class="focus-btn focus-btn--amber" @click="toggleFocusTimer">
            {{ focusRunning ? '暂停' : focusSeconds > 0 ? '继续' : '开始计时' }}
          </button>
          <button
            v-if="focusSeconds >= 10"
            type="button"
            class="focus-btn focus-btn--emerald"
            :disabled="checkinSubmitting"
            @click="commitFocusTimer"
          >
            结算打卡
          </button>
        </div>
        <div class="quick-presets">
          <span>快速记入：</span>
          <button
            v-for="m in [15, 30, 45, 60]"
            :key="m"
            type="button"
            class="preset-chip"
            :disabled="checkinSubmitting"
            @click="quickCheckin(m)"
          >
            +{{ m }}m
          </button>
        </div>
      </div>
    </div>

    <div v-if="loading && !leaderboard" class="lb-loading">
      <EzLoading size="md" label="正在统计全班刷题与学习时长…" />
    </div>

    <EmptyState
      v-else-if="!leaderboard || leaderboard.entries.length === 0"
      title="暂无排行数据"
      hint="邀请更多同学加入班级，一起刷题冲榜！"
    />

    <template v-else>
      <!-- Top 3 荣耀领奖台 -->
      <div class="podium-grid">
        <article
          v-for="item in podiumOrder"
          :key="item.entry.userId"
          class="podium-card"
          :class="[`place-${item.place}`, { 'is-me': item.entry.isMe }]"
        >
          <span class="podium-medal">
            {{ isMinimalActive ? `第 ${item.place} 名` : item.place === 1 ? '👑 TOP 1' : item.place === 2 ? '🥈 TOP 2' : '🥉 TOP 3' }}
          </span>
          <AuthAvatar
            :src="item.entry.avatarUrl"
            :name="item.entry.displayName"
            :size="item.place === 1 ? 62 : 52"
            :ring-color="isMinimalActive ? undefined : item.place === 1 ? '#f59e0b' : item.place === 2 ? '#94a3b8' : '#d97706'"
          />
          <h4 class="podium-name">
            {{ item.entry.displayName }}
            <span v-if="item.entry.isMe" class="me-dot">我</span>
          </h4>
          <span class="podium-tier">Lv.{{ item.entry.level }} · {{ item.entry.badgeTier }}</span>
          <div class="podium-duration">
            {{ formatDurationZh(primaryDuration(item.entry)) }}
          </div>
          <div class="podium-sub">
            刷题 {{ formatCompactHours(item.entry.drillDurationSeconds) }} · 学习
            {{ formatCompactHours(item.entry.studyDurationSeconds) }} · 正确率
            {{ Math.round(item.entry.accuracyRate * 100) }}%
          </div>
        </article>
      </div>

      <!-- 完整排行榜单 -->
      <div class="lb-table-wrap">
        <table class="lb-table">
          <thead>
            <tr>
              <th>排名</th>
              <th>成员</th>
              <th>{{ metric === 'drill' ? '刷题时长（主榜）' : '学习时长（主榜）' }}</th>
              <th>{{ metric === 'drill' ? '学习总时长' : '刷题时长' }}</th>
              <th>刷题 / 正确率</th>
              <th>班级练习 / OJ AC</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="e in leaderboard.entries"
              :key="e.userId"
              :class="{ 'is-me-row': e.isMe }"
            >
              <td class="col-rank">
                <span class="rank-badge" :class="e.rank <= 3 ? `rank-${e.rank}` : ''">
                  {{ e.rank }}
                </span>
              </td>
              <td>
                <div class="member-cell">
                  <AuthAvatar :src="e.avatarUrl" :name="e.displayName" :size="34" />
                  <div class="member-info">
                    <div class="member-name-row">
                      <strong>{{ e.displayName }}</strong>
                      <span v-if="e.classRole === 'TEACHER'" class="role-chip role-teacher">师</span>
                      <span v-if="e.isMe" class="role-chip role-me">我</span>
                    </div>
                    <span class="member-tier">Lv.{{ e.level }} · {{ e.badgeTier }}</span>
                  </div>
                </div>
              </td>
              <td class="col-primary">
                <div class="dur-main">{{ formatDurationZh(primaryDuration(e)) }}</div>
                <div class="dur-bar">
                  <div
                    class="dur-bar__fill"
                    :class="metric === 'study' ? 'fill-study' : 'fill-drill'"
                    :style="{ width: barWidth(e) }"
                  />
                </div>
              </td>
              <td class="col-secondary">
                {{
                  formatDurationZh(
                    metric === 'drill' ? e.studyDurationSeconds : e.drillDurationSeconds,
                  )
                }}
              </td>
              <td>
                <span class="stat-strong">{{ e.answeredCount }}</span> 题 ·
                <span class="stat-acc">{{ Math.round(e.accuracyRate * 100) }}%</span>
              </td>
              <td class="col-extra">
                {{ e.assignmentDoneCount }} 份练习 · {{ e.ojSolvedCount }} AC
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </section>
</template>

<style scoped>
.lb-panel {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.lb-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.lb-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.lb-summary-pills {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.lb-pill {
  padding: 6px 12px;
  border-radius: 999px;
  font-size: 12.5px;
  color: var(--text-secondary);
  background: var(--cm-surface, rgba(255, 255, 255, 0.04));
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.09));
}

.lb-pill strong {
  color: #f59e0b;
  margin-left: 4px;
}

.focus-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding: 15px 18px;
  border-radius: 18px;
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.09), rgba(129, 140, 248, 0.08));
  border: 1px solid rgba(245, 158, 11, 0.25);
}

.focus-left {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 420px;
}

.focus-badge {
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #f59e0b;
}

.focus-desc {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12.5px;
  color: var(--text-secondary);
}

.focus-desc strong {
  font-size: 14.5px;
  color: var(--text-primary);
}

.focus-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  flex: 1 1 260px;
  min-width: 0;
}

.focus-input {
  width: min(360px, 100%);
  padding: 7px 12px;
  border-radius: 10px;
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.14));
  background: var(--cm-input-bg, rgba(10, 11, 18, 0.35));
  color: var(--text-primary);
  font-size: 13px;
  outline: none;
}

.focus-timer-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.focus-clock {
  padding: 5px 12px;
  border-radius: 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 15px;
  font-weight: 700;
  background: var(--cm-surface, rgba(255, 255, 255, 0.06));
  color: var(--text-primary);
}

.focus-clock.running {
  color: #10b981;
  box-shadow: 0 0 0 1px rgba(16, 185, 129, 0.45);
}

.focus-btn {
  padding: 6px 13px;
  border-radius: 10px;
  font-size: 12.5px;
  font-weight: 700;
  border: 0;
  cursor: pointer;
}

.focus-btn--amber {
  background: #f59e0b;
  color: #0b0a0e;
}

.focus-btn--emerald {
  background: #10b981;
  color: #051610;
}

.quick-presets {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: var(--text-muted);
}

.preset-chip {
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.14));
  background: var(--cm-surface, rgba(255, 255, 255, 0.04));
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.preset-chip:hover:not(:disabled) {
  border-color: #f59e0b;
  color: #f59e0b;
}

.lb-loading {
  padding: 40px 16px;
  text-align: center;
  color: var(--text-muted);
}

.podium-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  align-items: end;
}

.podium-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 7px;
  padding: 18px 14px;
  border-radius: 20px;
  background: var(--cm-surface, rgba(255, 255, 255, 0.035));
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.09));
}

.podium-card.place-1 {
  padding-top: 24px;
  padding-bottom: 22px;
  background: linear-gradient(180deg, rgba(245, 158, 11, 0.16), rgba(245, 158, 11, 0.03));
  border-color: rgba(245, 158, 11, 0.45);
  box-shadow: 0 18px 40px rgba(245, 158, 11, 0.12);
}

.podium-card.is-me {
  box-shadow: 0 0 0 1px rgba(245, 158, 11, 0.6);
}

.podium-medal {
  font-size: 11.5px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #f59e0b;
}

.podium-name {
  margin: 2px 0 0;
  font-size: 15px;
  font-weight: 700;
  display: flex;
  align-items: center;
  gap: 6px;
}

.me-dot {
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10.5px;
  background: #f59e0b;
  color: #0b0a0e;
}

.podium-tier {
  font-size: 12px;
  color: var(--text-muted);
}

.podium-duration {
  font-size: 21px;
  font-weight: 800;
  color: var(--text-primary);
}

.podium-sub {
  font-size: 12px;
  color: var(--text-secondary);
}

.lb-table-wrap {
  border-radius: 18px;
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.09));
  background: var(--cm-surface, rgba(255, 255, 255, 0.03));
  overflow-x: auto;
}

.lb-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13.5px;
}

.lb-table th,
.lb-table td {
  padding: 13px 14px;
  text-align: left;
  border-bottom: 1px solid var(--cm-border, rgba(255, 255, 255, 0.07));
}

.lb-table th {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}

.lb-table tbody tr:last-child td {
  border-bottom: 0;
}

.lb-table tbody tr.is-me-row {
  background: rgba(245, 158, 11, 0.08);
}

.rank-badge {
  display: inline-grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  font-size: 12.5px;
  font-weight: 800;
  color: var(--text-secondary);
  background: var(--cm-track, rgba(255, 255, 255, 0.06));
}

.rank-1 { background: #f59e0b; color: #0b0a0e; }
.rank-2 { background: #cbd5e1; color: #0f172a; }
.rank-3 { background: #b45309; color: #fffbeb; }

.member-cell {
  display: flex;
  align-items: center;
  gap: 10px;
}

.member-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.member-name-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.role-chip {
  padding: 1px 6px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 700;
}

.role-teacher {
  background: rgba(129, 140, 248, 0.2);
  color: #818cf8;
}

.role-me {
  background: rgba(245, 158, 11, 0.22);
  color: #f59e0b;
}

.member-tier {
  font-size: 11.5px;
  color: var(--text-muted);
}

.col-primary {
  min-width: 170px;
}

.dur-main {
  font-weight: 700;
  margin-bottom: 5px;
}

.dur-bar {
  height: 6px;
  border-radius: 999px;
  background: var(--cm-track, rgba(255, 255, 255, 0.08));
  overflow: hidden;
}

.dur-bar__fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.35s ease;
}

.fill-drill {
  background: linear-gradient(90deg, #f59e0b, #fbbf24);
}

.fill-study {
  background: linear-gradient(90deg, #6366f1, #38bdf8);
}

.col-secondary,
.col-extra {
  color: var(--text-secondary);
}

.stat-strong {
  font-weight: 700;
  color: var(--text-primary);
}

.stat-acc {
  color: #10b981;
  font-weight: 600;
}

.lb-min-seg {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  border-radius: 9px;
  border: 1px solid var(--min-border);
  background: var(--min-surface);
}

.lb-min-tab {
  appearance: none;
  height: 28px;
  padding: 0 11px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}

.lb-min-tab:hover {
  color: var(--text-primary);
}

.lb-min-tab.is-active {
  background: var(--min-accent);
  color: var(--min-accent-contrast);
  font-weight: 600;
}

.lb-panel.is-minimal .lb-pill {
  border-radius: 8px;
  background: var(--min-surface);
  border-color: var(--min-border);
  color: var(--text-secondary);
}

.lb-panel.is-minimal .lb-pill strong {
  color: var(--text-primary);
}

.lb-panel.is-minimal .focus-bar {
  background: var(--min-surface);
  border-color: var(--min-border);
  border-radius: 12px;
}

.lb-panel.is-minimal .focus-input {
  border-radius: 8px;
  border-color: var(--min-border);
  background: var(--min-bg);
}

.lb-panel.is-minimal .focus-input:focus {
  border-color: var(--min-border-strong);
}

.lb-panel.is-minimal .focus-clock {
  border-radius: 8px;
  border: 1px solid var(--min-border);
  background: var(--min-bg);
}

.lb-panel.is-minimal .focus-clock.running {
  color: var(--text-primary);
  border-color: var(--min-border-strong);
  box-shadow: none;
}

.lb-panel.is-minimal .focus-btn {
  border-radius: 8px;
  font-weight: 600;
}

.lb-panel.is-minimal .focus-btn--amber {
  background: var(--min-accent);
  color: var(--min-accent-contrast);
}

.lb-panel.is-minimal .focus-btn--emerald {
  background: var(--min-elevated);
  color: var(--text-primary);
  border: 1px solid var(--min-border-strong);
}

.lb-panel.is-minimal .preset-chip {
  border-radius: 7px;
  border-color: var(--min-border);
  background: var(--min-elevated);
  color: var(--text-secondary);
}

.lb-panel.is-minimal .preset-chip:hover:not(:disabled) {
  border-color: var(--min-border-strong);
  color: var(--text-primary);
}

@media (max-width: 760px) {
  .podium-grid {
    grid-template-columns: 1fr;
  }
  .focus-right {
    align-items: flex-start;
    width: 100%;
  }
}
</style>
