<!-- src/components/community/ClassMembersPanel.vue -->
<script setup lang="ts">
import {
  formatDurationZh,
  formatRelativeTimeZh,
  type ClassMemberVO,
  type ClassRole,
} from '../../api/community'
import AuthAvatar from './AuthAvatar.vue'
import EmptyState from '../practice/EmptyState.vue'

defineProps<{
  members: ClassMemberVO[]
  isTeacher: boolean
  currentUsername: string | null
}>()

const emit = defineEmits<{
  changeRole: [userId: number, nextRole: ClassRole]
  removeMember: [userId: number]
}>()
</script>

<template>
  <section class="members-panel">
    <header class="members-head">
      <div>
        <h2 class="members-title">班级成员名录（{{ members.length }} 人）</h2>
        <p class="members-sub">
          展示每位同学近 7 天刷题时长、学习总时长与段位；班级老师可调整助教/老师权限或移出成员。
        </p>
      </div>
    </header>

    <EmptyState
      v-if="members.length === 0"
      title="暂无成员"
      hint="把班级邀请码分享给同学即可快速入班。"
    />

    <div v-else class="members-grid">
      <article v-for="m in members" :key="m.userId" class="member-card">
        <div class="member-top">
          <div class="member-id">
            <AuthAvatar :src="m.avatarUrl" :name="m.displayName" :size="44" />
            <div class="member-meta">
              <div class="member-name-row">
                <strong>{{ m.displayName }}</strong>
                <span class="role-pill" :class="m.role === 'TEACHER' ? 'is-teacher' : 'is-student'">
                  {{ m.role === 'TEACHER' ? '老师' : '同学' }}
                </span>
              </div>
              <span class="member-sub">@{{ m.username }} · {{ m.badgeTier }}</span>
            </div>
          </div>
          <span class="joined-at">{{ formatRelativeTimeZh(m.joinedAt) }}入班</span>
        </div>

        <div class="member-stats">
          <div class="m-stat">
            <span class="m-stat__k">近7天刷题</span>
            <strong class="m-stat__v">{{ formatDurationZh(m.drillDurationSeconds) }}</strong>
          </div>
          <div class="m-stat">
            <span class="m-stat__k">近7天学习</span>
            <strong class="m-stat__v">{{ formatDurationZh(m.studyDurationSeconds) }}</strong>
          </div>
          <div class="m-stat">
            <span class="m-stat__k">答题 / 正确率</span>
            <strong class="m-stat__v">
              {{ m.answeredCount }} 题 · {{ Math.round(m.accuracyRate * 100) }}%
            </strong>
          </div>
        </div>

        <footer v-if="isTeacher && m.username !== currentUsername" class="member-ops">
          <button
            type="button"
            class="op-btn"
            @click="emit('changeRole', m.userId, m.role === 'TEACHER' ? 'STUDENT' : 'TEACHER')"
          >
            {{ m.role === 'TEACHER' ? '调整为学生' : '设为班级老师' }}
          </button>
          <button
            type="button"
            class="op-btn op-btn--danger"
            @click="emit('removeMember', m.userId)"
          >
            移出班级
          </button>
        </footer>
      </article>
    </div>
  </section>
</template>

<style scoped>
.members-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.members-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}

.members-sub {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-muted);
}

.members-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.member-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px 18px;
  border-radius: 18px;
  background: var(--cm-surface, rgba(255, 255, 255, 0.035));
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.09));
}

.member-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.member-id {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
}

.member-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.member-name-row {
  display: flex;
  align-items: center;
  gap: 7px;
}

.role-pill {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
}

.role-pill.is-teacher {
  background: rgba(129, 140, 248, 0.2);
  color: #818cf8;
}

.role-pill.is-student {
  background: rgba(245, 158, 11, 0.16);
  color: #f59e0b;
}

.member-sub,
.joined-at {
  font-size: 12px;
  color: var(--text-muted);
}

.member-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--cm-tray-bg, rgba(255, 255, 255, 0.03));
}

.m-stat {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.m-stat__k {
  font-size: 11px;
  color: var(--text-muted);
}

.m-stat__v {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-primary);
}

.member-ops {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.op-btn {
  padding: 5px 11px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 600;
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.12));
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
}

.op-btn:hover {
  border-color: #f59e0b;
  color: #f59e0b;
}

.op-btn--danger:hover {
  border-color: #f43f5e;
  color: #f43f5e;
}

@media (max-width: 820px) {
  .members-grid {
    grid-template-columns: 1fr;
  }
}
</style>
