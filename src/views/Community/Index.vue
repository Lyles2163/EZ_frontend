<!-- src/views/Community/Index.vue -->
<script setup lang="ts">
import { computed, h, onMounted, ref, type VNode, type VNodeArrayChildren } from 'vue'
import { useRouter } from 'vue-router'
import {
  classToneStyle,
  splitCompactHours,
  splitDurationZh,
  type AssignmentStatus,
  type ClassRole,
  type CreateAssignmentReq,
  type CreateClassReq,
  type CreatePostReq,
} from '../../api/community'
import CountUp from '../../components/CountUp.vue'
import AeroShards from '../../components/background/AeroShards.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import JellyRadio from '../../components/JellyRadio.vue'
import BorderGlow from '../../components/vuebits/BorderGlow.vue'
import MagicBento, { type MagicBentoItem } from '../../components/vuebits/MagicBento.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import EmptyState from '../../components/practice/EmptyState.vue'
import MinimalMoreMenu from '../../components/common/MinimalMoreMenu.vue'
import AuthAvatar from '../../components/community/AuthAvatar.vue'
import ClassFormModal from '../../components/community/ClassFormModal.vue'
import AssignmentPublishModal from '../../components/community/AssignmentPublishModal.vue'
import AssignmentPracticeModal from '../../components/community/AssignmentPracticeModal.vue'
import ClassAssignmentsPanel from '../../components/community/ClassAssignmentsPanel.vue'
import ClassLeaderboardPanel from '../../components/community/ClassLeaderboardPanel.vue'
import ClassMembersPanel from '../../components/community/ClassMembersPanel.vue'
import MomentsFeedPanel from '../../components/community/MomentsFeedPanel.vue'
import { useCommunity } from '../../composables/useCommunity'
import { useMinimalMode } from '../../composables/useMinimalMode'
import { useRouteTransition } from '../../composables/useRouteTransition'
import { useTheme } from '../../composables/useTheme'
import { useAuthStore } from '../../stores/auth'

type MainTab = 'assignments' | 'leaderboard' | 'moments' | 'members'

const community = useCommunity()
const theme = useTheme()
const { isMinimalActive } = useMinimalMode()
const auth = useAuthStore()
const router = useRouter()
const routeTransition = useRouteTransition()

const activeTab = ref<MainTab>('assignments')
const classModalOpen = ref(false)
const classModalMode = ref<'create' | 'join'>('create')
const classSubmitting = ref(false)

const publishModalOpen = ref(false)
const publishSubmitting = ref(false)
const practiceAssignmentId = ref<number | null>(null)
const copiedCode = ref(false)

const mainTabs = computed<Array<{ value: MainTab; label: string }>>(() => [
  { value: 'assignments', label: `班级习题 (${community.assignments.value.length})` },
  { value: 'leaderboard', label: '时长排行榜' },
  { value: 'moments', label: '学友朋友圈' },
  {
    value: 'members',
    label: `班级成员 (${community.classDetail.value?.members.length ?? community.activeClass.value?.memberCount ?? 0})`,
  },
])

/** 圈子专属高对比度午夜星岚背景（与 AI / 刷题同系列 AeroShards 流光晶簇，琥珀金点缀） */
const bgPalette = computed(() =>
  theme.value === 'dark'
    ? { background: '#0c1220', shard: '#4f46e5', accent: '#f59e0b' }
    : { background: '#f4f6fb', shard: '#94a3b8', accent: '#d97706' },
)

const heroGlow = computed(() => {
  const tone = classToneStyle(community.activeClass.value?.coverTone)
  return theme.value === 'dark'
    ? { bg: '#172033', glowColor: tone.glow, colors: [tone.accent, '#fbbf24', '#818cf8'] }
    : { bg: '#ffffff', glowColor: tone.glow, colors: [tone.accent, '#ea580c', '#6366f1'] }
})

const titleShine = computed(() =>
  theme.value === 'dark'
    ? { color: '#f8fafc', shineColor: '#fbbf24' }
    : { color: '#18181b', shineColor: '#d97706' },
)

const radioPalette = computed(() =>
  theme.value === 'dark'
    ? { chip: 'rgba(148, 163, 184, 0.14)', active: '#f59e0b', text: '#dbe4f0', activeText: '#0b0a0e' }
    : { chip: 'rgba(15, 23, 42, 0.06)', active: '#d97706', text: '#52525b', activeText: '#ffffff' },
)

function renderKpiCount(
  key: string,
  to: number,
  options: {
    prefix?: string
    suffix?: string
    decimals?: number
    separator?: string
    duration?: number
  } = {},
) {
  return h(CountUp, {
    key,
    from: 0,
    to,
    prefix: options.prefix ?? '',
    suffix: options.suffix ?? '',
    decimals: options.decimals,
    separator: options.separator ?? ',',
    duration: options.duration ?? 1.15,
    easing: 'easeOut',
    trigger: 'load',
    startWhen: !community.loadingClassData.value && routeTransition.pageRevealed.value,
  })
}

type KpiSlotContent = string | VNode | VNodeArrayChildren

function buildKpiTile(label: string, big: KpiSlotContent, sub: KpiSlotContent, accent: string) {
  return h('div', { class: 'cm-kpi-tile' }, [
    h('span', { class: 'cm-kpi-label' }, label),
    h('strong', { class: 'cm-kpi-big', style: { color: accent } }, big),
    h('span', { class: 'cm-kpi-sub' }, sub),
  ])
}

const kpiItems = computed<MagicBentoItem[]>(() => {
  const detail = community.classDetail.value
  const info = community.activeClass.value
  const board = community.leaderboard.value
  if (!info) return []

  const classKey = String(info.id)
  const drillSec = detail?.weekClassDrillSeconds ?? 0
  const studySec = detail?.weekClassStudySeconds ?? 0
  const drillCompact = splitCompactHours(drillSec)
  const studyCompact = splitCompactHours(studySec)
  const drillZhParts = splitDurationZh(drillSec)
  const studyZhParts = splitDurationZh(studySec)

  return [
    {
      id: 'members',
      content: buildKpiTile(
        '班级成员',
        renderKpiCount(`${classKey}-members`, info.memberCount, {
          suffix: ' 人',
          duration: 1.1,
        }),
        `我的身份：${info.myRole === 'TEACHER' ? '班级老师' : '班级同学'}`,
        '#f59e0b',
      ),
      onClick: () => {
        activeTab.value = 'members'
      },
    },
    {
      id: 'assignments',
      content: buildKpiTile(
        '班级练习',
        renderKpiCount(`${classKey}-assignments`, community.assignments.value.length, {
          suffix: ' 份',
          duration: 1.1,
        }),
        '支持题库选题与老师现场出题',
        '#818cf8',
      ),
      onClick: () => {
        activeTab.value = 'assignments'
      },
    },
    {
      id: 'week-drill',
      content: buildKpiTile(
        '近 7 天全班刷题',
        renderKpiCount(`${classKey}-drill-${drillCompact.suffix}`, drillCompact.value, {
          suffix: drillCompact.suffix,
          decimals: drillCompact.decimals,
          duration: 1.2,
        }),
        [
          '累计 ',
          ...drillZhParts.map((part, idx) =>
            renderKpiCount(`${classKey}-drill-zh-${idx}-${part.suffix}`, part.value, {
              suffix: part.suffix,
              decimals: part.decimals,
              duration: 1.0,
            }),
          ),
          ' · 我的排名 ',
          board?.myRank
            ? renderKpiCount(`${classKey}-my-rank`, board.myRank, {
                prefix: '#',
                separator: '',
                duration: 0.9,
              })
            : '-',
        ],
        '#10b981',
      ),
      onClick: () => {
        activeTab.value = 'leaderboard'
        void community.reloadLeaderboard('drill', 'week')
      },
    },
    {
      id: 'week-study',
      content: buildKpiTile(
        '近 7 天全班学习',
        renderKpiCount(`${classKey}-study-${studyCompact.suffix}`, studyCompact.value, {
          suffix: studyCompact.suffix,
          decimals: studyCompact.decimals,
          duration: 1.2,
        }),
        [
          '含专注打卡 · 共 ',
          ...studyZhParts.map((part, idx) =>
            renderKpiCount(`${classKey}-study-zh-${idx}-${part.suffix}`, part.value, {
              suffix: part.suffix,
              decimals: part.decimals,
              duration: 1.0,
            }),
          ),
        ],
        '#38bdf8',
      ),
      onClick: () => {
        activeTab.value = 'leaderboard'
        void community.reloadLeaderboard('study', 'week')
      },
    },
  ]
})

onMounted(async () => {
  await community.init()
  if (!community.activeClass.value) {
    activeTab.value = 'moments'
  }
})

function openCreateClass() {
  classModalMode.value = 'create'
  classModalOpen.value = true
}

function openJoinClass() {
  classModalMode.value = 'join'
  classModalOpen.value = true
}

async function handleCreateClass(payload: CreateClassReq) {
  classSubmitting.value = true
  try {
    await community.createClass(payload)
    classModalOpen.value = false
    activeTab.value = 'assignments'
  } catch (err) {
    community.errorMessage.value = err instanceof Error ? err.message : '创建班级失败'
  } finally {
    classSubmitting.value = false
  }
}

async function handleJoinClass(inviteCode: string) {
  classSubmitting.value = true
  try {
    await community.joinClassByCode(inviteCode)
    classModalOpen.value = false
    activeTab.value = 'assignments'
  } catch (err) {
    community.errorMessage.value = err instanceof Error ? err.message : '加入班级失败'
  } finally {
    classSubmitting.value = false
  }
}

async function handleJoinPublic(classId: number) {
  try {
    await community.joinPublicClass(classId)
    activeTab.value = 'assignments'
  } catch (err) {
    community.errorMessage.value = err instanceof Error ? err.message : '加入公开班级失败'
  }
}

async function handleLeaveClass() {
  const name = community.activeClass.value?.name ?? '当前班级'
  if (!window.confirm(`确定要退出「${name}」吗？`)) return
  try {
    await community.leaveActiveClass()
    if (!community.activeClass.value) activeTab.value = 'moments'
  } catch (err) {
    community.errorMessage.value = err instanceof Error ? err.message : '退出班级失败'
  }
}

async function copyInviteCode() {
  const code = community.activeClass.value?.inviteCode
  if (!code) return
  try {
    await navigator.clipboard.writeText(code)
    copiedCode.value = true
    community.showNotice(`邀请码 ${code} 已复制到剪贴板`)
    setTimeout(() => {
      copiedCode.value = false
    }, 1800)
  } catch {
    community.showNotice(`班级邀请码：${code}`)
  }
}

async function handlePublishAssignment(payload: CreateAssignmentReq) {
  publishSubmitting.value = true
  try {
    await community.publishAssignment(payload)
    publishModalOpen.value = false
  } catch (err) {
    community.errorMessage.value = err instanceof Error ? err.message : '发布班级练习失败'
  } finally {
    publishSubmitting.value = false
  }
}

async function handleToggleAssignmentStatus(id: number, nextStatus: AssignmentStatus) {
  try {
    await community.changeAssignmentStatus(id, nextStatus)
  } catch (err) {
    community.errorMessage.value = err instanceof Error ? err.message : '修改练习状态失败'
  }
}

async function handleDeleteAssignment(id: number) {
  if (!window.confirm('确认删除该班级练习以及全部作答记录吗？')) return
  try {
    await community.removeAssignment(id)
  } catch (err) {
    community.errorMessage.value = err instanceof Error ? err.message : '删除练习失败'
  }
}

async function handlePracticeSubmitted() {
  await Promise.all([
    community.reloadAssignments(),
    community.reloadLeaderboard(),
    community.activeClassId.value != null
      ? community.loadActiveClassBundle(community.activeClassId.value)
      : Promise.resolve(),
  ])
}

async function handleChangeRole(targetUserId: number, role: ClassRole) {
  try {
    await community.setMemberRole(targetUserId, role)
  } catch (err) {
    community.errorMessage.value = err instanceof Error ? err.message : '更新成员角色失败'
  }
}

async function handleRemoveMember(targetUserId: number) {
  if (!window.confirm('确认将该成员移出班级吗？')) return
  try {
    await community.kickMember(targetUserId)
  } catch (err) {
    community.errorMessage.value = err instanceof Error ? err.message : '移出成员失败'
  }
}

async function handleStudyCheckin(seconds: number, topic: string) {
  try {
    await community.recordStudyCheckin(seconds, topic)
  } catch (err) {
    community.errorMessage.value = err instanceof Error ? err.message : '打卡失败'
  }
}

async function handlePublishPost(req: CreatePostReq) {
  try {
    await community.publishPost(req)
  } catch (err) {
    community.errorMessage.value = err instanceof Error ? err.message : '发布动态失败'
  }
}

async function handleDeletePost(postId: number) {
  if (!window.confirm('确定删除这条朋友圈动态吗？')) return
  try {
    await community.removePost(postId)
  } catch (err) {
    community.errorMessage.value = err instanceof Error ? err.message : '删除动态失败'
  }
}

async function handleToggleLike(postId: number) {
  try {
    await community.toggleLike(postId)
  } catch (err) {
    community.errorMessage.value = err instanceof Error ? err.message : '点赞失败'
  }
}

async function handleAddComment(postId: number, content: string, replyToCommentId: number | null) {
  try {
    await community.submitComment(postId, content, replyToCommentId)
  } catch (err) {
    community.errorMessage.value = err instanceof Error ? err.message : '发表评论失败'
  }
}

async function handleDeleteComment(postId: number, commentId: number) {
  try {
    await community.removeComment(postId, commentId)
  } catch (err) {
    community.errorMessage.value = err instanceof Error ? err.message : '删除评论失败'
  }
}

function onMainTabChange(val: string) {
  if (val === 'assignments' || val === 'leaderboard' || val === 'moments' || val === 'members') {
    activeTab.value = val
  }
}
</script>

<template>
  <div class="cm-page" :class="[theme === 'dark' ? 'is-dark' : 'is-light', { 'is-minimal': isMinimalActive }]">
    <!-- 圈子专属 WebGL 棱镜晶簇氛围背景（极简模式彻底卸载） -->
    <div v-if="!isMinimalActive" class="cm-bg-stage" aria-hidden="true">
      <AeroShards
        :background-color="bgPalette.background"
        :shard-color="bgPalette.shard"
        :accent-color="bgPalette.accent"
        placement="right"
        flow="vortex"
        material="pearl"
        detail="fine"
        interaction="none"
        :speed="0.2"
        :density="0.38"
        :glow="0.38"
        :bloom="0.22"
      />
      <div class="cm-bg-veil" />
    </div>

    <div class="cm-shell">
      <!-- 左侧：班级导航与发现栏 -->
      <aside class="cm-rail">
        <div class="rail-brand">
          <span class="rail-eyebrow">AMBER COMMONS</span>
          <h1 class="rail-title">
            <ShinyText
              text="班级圈子"
              :color="titleShine.color"
              :shine-color="titleShine.shineColor"
              :speed="3.8"
              :spread="115"
            />
          </h1>
          <p class="rail-sub">一起刷题冲榜 · 随堂练习 · 学友朋友圈</p>

          <div class="rail-ctas">
            <button type="button" class="rail-btn rail-btn--primary" @click="openCreateClass">
              + 创建班级
            </button>
            <button type="button" class="rail-btn rail-btn--ghost" @click="openJoinClass">
              邀请码入班
            </button>
          </div>
        </div>

        <!-- 我的班级 -->
        <section class="rail-section">
          <header class="rail-sec-head">
            <span>我的班级</span>
            <span class="rail-badge">{{ community.myClasses.value.length }}</span>
          </header>

          <div v-if="community.myClasses.value.length === 0" class="rail-empty">
            还没有加入班级，可以创建一个新班级当老师，或从下方加入公开班级。
          </div>

          <div v-else class="class-list">
            <button
              v-for="c in community.myClasses.value"
              :key="c.id"
              type="button"
              class="class-item"
              :class="{ active: community.activeClassId.value === c.id }"
              @click="community.selectClass(c.id)"
            >
              <span class="class-dot" :style="{ background: classToneStyle(c.coverTone).accent }" />
              <div class="class-item__body">
                <div class="class-item__top">
                  <span class="class-item__name">{{ c.name }}</span>
                  <span
                    class="class-role-tag"
                    :class="c.myRole === 'TEACHER' ? 'is-teacher' : 'is-student'"
                  >
                    {{ c.myRole === 'TEACHER' ? '师' : '学' }}
                  </span>
                </div>
                <span class="class-item__meta">
                  {{ c.memberCount }} 人 · {{ c.assignmentCount }} 份练习
                </span>
              </div>
            </button>
          </div>
        </section>

        <!-- 快捷直达学友朋友圈与无限留言墙 -->
        <button
          type="button"
          class="moments-shortcut"
          :class="{ active: activeTab === 'moments' }"
          @click="activeTab = 'moments'"
        >
          <span>{{ isMinimalActive ? '全部学友朋友圈' : '✨ 全部学友朋友圈' }}</span>
          <span class="shortcut-arrow">→</span>
        </button>

        <button
          type="button"
          class="moments-shortcut"
          @click="router.push('/message-wall')"
        >
          <span>{{ isMinimalActive ? '无限便签留言墙' : '📌 无限便签留言墙' }}</span>
          <span class="shortcut-arrow">→</span>
        </button>

        <!-- 发现公开班级 -->
        <section v-if="community.discoverClasses.value.length > 0" class="rail-section">
          <header class="rail-sec-head">
            <span>发现公开班级</span>
            <span class="rail-badge">{{ community.discoverClasses.value.length }}</span>
          </header>
          <div class="discover-list">
            <div v-for="c in community.discoverClasses.value" :key="c.id" class="discover-card">
              <div class="discover-top">
                <span class="class-dot" :style="{ background: classToneStyle(c.coverTone).accent }" />
                <strong class="discover-name">{{ c.name }}</strong>
              </div>
              <p v-if="c.description" class="discover-desc">{{ c.description }}</p>
              <div class="discover-foot">
                <span class="discover-meta">{{ c.teacherName }} · {{ c.memberCount }} 人</span>
                <button type="button" class="join-mini-btn" @click="handleJoinPublic(c.id)">
                  加入
                </button>
              </div>
            </div>
          </div>
        </section>
      </aside>

      <!-- 右侧主内容工作区 -->
      <main class="cm-main">
        <!-- 顶部提示与错误条 -->
        <ErrorBar
          v-if="community.errorMessage.value"
          :message="community.errorMessage.value"
          @dismiss="community.clearError"
        />

        <div v-if="community.serviceHint.value" class="cm-banner cm-banner--warn">
          <span>{{ isMinimalActive ? community.serviceHint.value : `⚠️ ${community.serviceHint.value}` }}</span>
          <button type="button" class="banner-retry" @click="community.init">重试连接</button>
        </div>

        <div v-if="community.noticeMessage.value" class="cm-banner cm-banner--ok">
          ✓ {{ community.noticeMessage.value }}
        </div>

        <!-- 情况 A：已加入并选中班级 -->
        <template v-if="community.activeClass.value">
          <BorderGlow
            class="hero-glow"
            :background-color="heroGlow.bg"
            :glow-color="heroGlow.glowColor"
            :colors="heroGlow.colors"
            :border-radius="22"
          >
            <header class="class-hero">
              <div class="hero-top">
                <div class="hero-identity">
                  <span
                    class="hero-tone-pill"
                    :style="{
                      background: classToneStyle(community.activeClass.value.coverTone).soft,
                      color: classToneStyle(community.activeClass.value.coverTone).accent,
                    }"
                  >
                    {{ community.isTeacher.value ? '班级老师视角' : '班级学员视角' }}
                  </span>
                  <h2 class="hero-name">{{ community.activeClass.value.name }}</h2>
                  <p v-if="community.activeClass.value.description" class="hero-desc">
                    {{ community.activeClass.value.description }}
                  </p>
                </div>

                <div class="hero-actions">
                  <template v-if="isMinimalActive">
                    <MinimalMoreMenu label="班级操作">
                      <template #default="{ close }">
                        <button
                          v-if="community.activeClass.value.inviteCode"
                          type="button"
                          class="min-menu-item"
                          @click="copyInviteCode(); close()"
                        >
                          <span>{{ copiedCode ? '已复制邀请码 ✓' : '复制班级邀请码' }}</span>
                          <span class="min-menu-meta">{{ community.activeClass.value.inviteCode }}</span>
                        </button>
                        <div v-if="community.activeClass.value.inviteCode" class="min-menu-divider" />
                        <button
                          type="button"
                          class="min-menu-item is-danger"
                          @click="close(); handleLeaveClass()"
                        >
                          <span>退出当前班级</span>
                        </button>
                      </template>
                    </MinimalMoreMenu>
                  </template>
                  <template v-else>
                    <button
                      v-if="community.activeClass.value.inviteCode"
                      type="button"
                      class="code-pill"
                      title="点击复制班级邀请码"
                      @click="copyInviteCode"
                    >
                      <span class="code-pill__label">邀请码</span>
                      <strong>{{ community.activeClass.value.inviteCode }}</strong>
                      <span class="code-pill__copy">{{ copiedCode ? '已复制' : '复制' }}</span>
                    </button>
                    <button type="button" class="leave-btn" @click="handleLeaveClass">
                      退出班级
                    </button>
                  </template>
                </div>
              </div>

              <div class="hero-bottom">
                <div class="hero-teacher">
                  <AuthAvatar
                    :src="community.activeClass.value.teacherAvatarUrl"
                    :name="community.activeClass.value.teacherName"
                    :size="26"
                  />
                  <span>班主任：{{ community.activeClass.value.teacherName }}</span>
                </div>

                <div v-if="isMinimalActive" class="cm-min-tabs" role="tablist" aria-label="班级功能切换">
                  <button
                    v-for="tabItem in mainTabs"
                    :key="String(tabItem.value)"
                    type="button"
                    role="tab"
                    class="cm-min-tab"
                    :class="{ 'is-active': activeTab === tabItem.value }"
                    :aria-selected="activeTab === tabItem.value"
                    @click="onMainTabChange(tabItem.value)"
                  >
                    {{ tabItem.label }}
                  </button>
                </div>

                <JellyRadio
                  v-else
                  :items="mainTabs"
                  :value="activeTab"
                  size="md"
                  :chip-color="radioPalette.chip"
                  :active-color="radioPalette.active"
                  :text-color="radioPalette.text"
                  :active-text-color="radioPalette.activeText"
                  aria-label="班级功能切换"
                  @change="onMainTabChange"
                />
              </div>
            </header>
          </BorderGlow>

          <!-- 4 格 MagicBento KPI 指标条 -->
          <section v-if="kpiItems.length > 0" class="cm-bento-wrap">
            <MagicBento
              :items="kpiItems"
              :columns="4"
              :row-height="112"
              :gap="14"
              :radius="18"
              :theme="theme"
              :glow-color="theme === 'dark' ? '#f59e0b' : '#d97706'"
              :enable-border-glow="true"
              :enable-spotlight="true"
              :enable-stars="false"
              :enable-tilt="false"
              :enable-magnetism="false"
              :click-effect="true"
              :intro="true"
            />
          </section>

          <!-- 主标签页内容 -->
          <section class="cm-stage">
            <ClassAssignmentsPanel
              v-if="activeTab === 'assignments'"
              :assignments="community.assignments.value"
              :is-teacher="community.isTeacher.value"
              :loading="community.loadingClassData.value"
              @open-publish="publishModalOpen = true"
              @open-practice="id => (practiceAssignmentId = id)"
              @toggle-status="handleToggleAssignmentStatus"
              @delete-assignment="handleDeleteAssignment"
            />

            <ClassLeaderboardPanel
              v-else-if="activeTab === 'leaderboard'"
              :leaderboard="community.leaderboard.value"
              :metric="community.metric.value"
              :period="community.period.value"
              :loading="community.loadingLeaderboard.value || community.loadingClassData.value"
              @change-metric="m => community.reloadLeaderboard(m, undefined)"
              @change-period="p => community.reloadLeaderboard(undefined, p)"
              @checkin-study="handleStudyCheckin"
            />

            <MomentsFeedPanel
              v-else-if="activeTab === 'moments'"
              :posts="community.posts.value"
              :scope="community.postScope.value"
              :has-more="community.postsHasMore.value"
              :loading="community.loadingPosts.value"
              :loading-more="community.loadingMorePosts.value"
              :active-class="community.activeClass.value"
              @change-scope="community.setPostScope"
              @load-more="community.loadPosts(false)"
              @publish="handlePublishPost"
              @delete-post="handleDeletePost"
              @toggle-like="handleToggleLike"
              @add-comment="handleAddComment"
              @delete-comment="handleDeleteComment"
            />

            <ClassMembersPanel
              v-else
              :members="community.classDetail.value?.members ?? []"
              :is-teacher="community.isTeacher.value"
              :current-username="auth.userName"
              @change-role="handleChangeRole"
              @remove-member="handleRemoveMember"
            />
          </section>
        </template>

        <!-- 情况 B：暂未加入任何班级（依然完整展示引导卡 + 学友朋友圈） -->
        <template v-else>
          <BorderGlow
            class="hero-glow"
            :background-color="heroGlow.bg"
            :glow-color="heroGlow.glowColor"
            :colors="heroGlow.colors"
            :border-radius="22"
          >
            <div class="welcome-card">
              <div>
                <span class="hero-tone-pill welcome-pill">CLASSROOM & MOMENTS</span>
                <h2 class="hero-name">开启你的班级学习与学友朋友圈</h2>
                <p class="hero-desc">
                  创建班级担任老师发布随堂习题，或输入邀请码加入同学班级，一起比拼刷题时长与学习时长；你也可以直接逛逛下方的全站学友朋友圈！
                </p>
              </div>
              <div v-if="!isMinimalActive" class="welcome-btns">
                <button type="button" class="rail-btn rail-btn--primary" @click="openCreateClass">
                  + 创建我的班级
                </button>
                <button type="button" class="rail-btn rail-btn--ghost" @click="openJoinClass">
                  输入邀请码入班
                </button>
              </div>
            </div>
          </BorderGlow>

          <EmptyState
            v-if="community.loadingOverview.value"
            title="正在加载班级与圈子动态..."
          />

          <MomentsFeedPanel
            v-else
            :posts="community.posts.value"
            scope="all"
            :has-more="community.postsHasMore.value"
            :loading="community.loadingPosts.value"
            :loading-more="community.loadingMorePosts.value"
            :active-class="null"
            @change-scope="community.setPostScope"
            @load-more="community.loadPosts(false)"
            @publish="handlePublishPost"
            @delete-post="handleDeletePost"
            @toggle-like="handleToggleLike"
            @add-comment="handleAddComment"
            @delete-comment="handleDeleteComment"
          />
        </template>
      </main>
    </div>

    <!-- 建班 / 入班弹窗 -->
    <ClassFormModal
      :open="classModalOpen"
      :mode="classModalMode"
      :submitting="classSubmitting"
      @close="classModalOpen = false"
      @create="handleCreateClass"
      @join="handleJoinClass"
    />

    <!-- 老师发布班级习题弹窗 -->
    <AssignmentPublishModal
      :open="publishModalOpen"
      :class-name="community.activeClass.value?.name ?? ''"
      :subjects="community.subjects.value"
      :submitting="publishSubmitting"
      @close="publishModalOpen = false"
      @publish="handlePublishAssignment"
    />

    <!-- 学生做题 / 成绩复盘 / 老师查看提交榜单弹窗 -->
    <AssignmentPracticeModal
      :assignment-id="practiceAssignmentId"
      @close="practiceAssignmentId = null"
      @submitted="handlePracticeSubmitted"
    />
  </div>
</template>

<style scoped>
.cm-page {
  position: relative;
  min-height: calc(100vh - 64px);
  padding: 24px 24px 56px;
  box-sizing: border-box;
  overflow-x: clip;
  color: var(--text-primary);
  /* 暗色高对比度午夜青灰层阶（对齐刷题工作台）：背景 #0c1220 → 外卡 #172033 → 内卡/控件 #202c44 → 输入 #243047 */
  --text-primary: #f8fafc;
  --text-secondary: #dbe4f0;
  --text-muted: #9eb0c9;
  --cm-rail-bg: rgba(18, 26, 42, 0.90);
  --cm-stage-bg: rgba(23, 32, 51, 0.92);
  --cm-surface: #202c44;
  --cm-border: rgba(148, 163, 184, 0.24);
  --cm-border-strong: rgba(203, 213, 225, 0.38);
  --cm-track: rgba(148, 163, 184, 0.22);
  --cm-tray-bg: #202c44;
  --cm-input-bg: #243047;
  --bg-elevated: #172033;
  --bg-soft: #202c44;
  --divider: rgba(148, 163, 184, 0.22);
}

.cm-page.is-light {
  --text-primary: #0f172a;
  --text-secondary: #334155;
  --text-muted: #64748b;
  --cm-rail-bg: rgba(255, 255, 255, 0.90);
  --cm-stage-bg: rgba(255, 255, 255, 0.92);
  --cm-surface: #f8fafc;
  --cm-border: rgba(15, 23, 42, 0.11);
  --cm-border-strong: rgba(15, 23, 42, 0.22);
  --cm-track: rgba(15, 23, 42, 0.09);
  --cm-tray-bg: #f1f5f9;
  --cm-input-bg: #ffffff;
  --bg-elevated: #ffffff;
  --bg-soft: #f8fafc;
  --divider: rgba(15, 23, 42, 0.10);
}

.cm-bg-stage {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}

.cm-bg-veil {
  position: absolute;
  inset: 0;
}

.cm-page.is-dark .cm-bg-veil {
  background:
    radial-gradient(ellipse 80% 55% at 78% 8%, rgba(245, 158, 11, 0.16) 0%, transparent 60%),
    radial-gradient(ellipse 65% 45% at 16% 90%, rgba(99, 102, 241, 0.15) 0%, transparent 58%),
    linear-gradient(180deg, rgba(12, 18, 32, 0.36) 0%, rgba(12, 18, 32, 0.62) 55%, rgba(12, 18, 32, 0.78) 100%);
}

.cm-page.is-light .cm-bg-veil {
  background:
    radial-gradient(ellipse 80% 55% at 80% 10%, rgba(217, 119, 6, 0.08) 0%, transparent 60%),
    radial-gradient(ellipse 65% 45% at 18% 92%, rgba(79, 70, 229, 0.06) 0%, transparent 58%),
    linear-gradient(180deg, rgba(244, 246, 251, 0.56) 0%, rgba(244, 246, 251, 0.80) 55%, rgba(244, 246, 251, 0.93) 100%);
}

.cm-shell {
  position: relative;
  z-index: 1;
  max-width: 1380px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: 290px minmax(0, 1fr);
  gap: 22px;
  align-items: start;
}

/* 左侧栏 */
.cm-rail {
  position: sticky;
  top: 84px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 18px;
  border-radius: 22px;
  background: var(--cm-rail-bg);
  border: 1px solid var(--cm-border);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 18px 42px rgba(0, 0, 0, 0.26);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
}

.rail-eyebrow {
  display: block;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.16em;
  color: #f59e0b;
  margin-bottom: 4px;
}

.rail-title {
  margin: 0;
  font-size: 24px;
  font-weight: 800;
  line-height: 1.2;
}

.rail-sub {
  margin: 6px 0 14px;
  font-size: 12.5px;
  color: var(--text-muted);
}

.rail-ctas {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.rail-btn {
  padding: 8px 11px;
  border-radius: 11px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  border: 1px solid transparent;
  transition: all 0.18s;
}

.rail-btn--primary {
  background: linear-gradient(135deg, #f59e0b, #ea580c);
  color: #0b0a0e;
}

.rail-btn--primary:hover {
  filter: brightness(1.06);
}

.rail-btn--ghost {
  background: transparent;
  border-color: var(--cm-border);
  color: var(--text-primary);
}

.rail-btn--ghost:hover {
  border-color: rgba(245, 158, 11, 0.55);
  color: #f59e0b;
}

.rail-section {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.rail-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-muted);
}

.rail-badge {
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  background: var(--cm-track);
  color: var(--text-secondary);
}

.rail-empty {
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--text-muted);
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--cm-tray-bg);
}

.class-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.class-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 11px;
  border-radius: 13px;
  border: 1px solid transparent;
  background: var(--cm-tray-bg);
  color: var(--text-primary);
  text-align: left;
  cursor: pointer;
  transition: all 0.16s;
}

.class-item:hover {
  border-color: var(--cm-border);
}

.class-item.active {
  background: rgba(245, 158, 11, 0.13);
  border-color: rgba(245, 158, 11, 0.48);
}

.class-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex: none;
}

.class-item__body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.class-item__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.class-item__name {
  font-size: 13.5px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.class-role-tag {
  padding: 1px 6px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 700;
  flex: none;
}

.class-role-tag.is-teacher {
  background: rgba(129, 140, 248, 0.22);
  color: #818cf8;
}

.class-role-tag.is-student {
  background: rgba(245, 158, 11, 0.2);
  color: #f59e0b;
}

.class-item__meta {
  font-size: 11.5px;
  color: var(--text-muted);
}

.moments-shortcut {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 13px;
  border-radius: 13px;
  border: 1px solid var(--cm-border);
  background: transparent;
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.moments-shortcut.active,
.moments-shortcut:hover {
  border-color: rgba(245, 158, 11, 0.5);
  background: rgba(245, 158, 11, 0.1);
  color: #f59e0b;
}

.discover-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 260px;
  overflow-y: auto;
}

.discover-card {
  padding: 10px 12px;
  border-radius: 13px;
  border: 1px solid var(--cm-border);
  background: var(--cm-tray-bg);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.discover-top {
  display: flex;
  align-items: center;
  gap: 7px;
}

.discover-name {
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.discover-desc {
  margin: 0;
  font-size: 11.5px;
  color: var(--text-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.discover-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.discover-meta {
  font-size: 11.5px;
  color: var(--text-muted);
}

.join-mini-btn {
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid rgba(245, 158, 11, 0.5);
  background: rgba(245, 158, 11, 0.14);
  color: #f59e0b;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}

.join-mini-btn:hover {
  background: #f59e0b;
  color: #0b0a0e;
}

/* 主区 */
.cm-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.cm-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 16px;
  border-radius: 14px;
  font-size: 13.5px;
  font-weight: 600;
}

.cm-banner--ok {
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(16, 185, 129, 0.35);
  color: #10b981;
}

.cm-banner--warn {
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(245, 158, 11, 0.38);
  color: #f59e0b;
}

.banner-retry {
  padding: 5px 12px;
  border-radius: 8px;
  border: 1px solid currentColor;
  background: transparent;
  color: inherit;
  font-size: 12.5px;
  cursor: pointer;
}

.hero-glow {
  width: 100%;
}

.hero-glow :deep(.border-glow-inner) {
  overflow: visible;
}

.class-hero {
  padding: 22px 24px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.hero-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.hero-tone-pill {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.06em;
  margin-bottom: 8px;
}

.welcome-pill {
  background: rgba(245, 158, 11, 0.16);
  color: #f59e0b;
}

.hero-name {
  margin: 0;
  font-size: 24px;
  font-weight: 800;
  line-height: 1.25;
}

.hero-desc {
  margin: 6px 0 0;
  font-size: 13.5px;
  color: var(--text-secondary);
  max-width: 640px;
  line-height: 1.55;
}

.hero-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.code-pill {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 7px 13px;
  border-radius: 12px;
  border: 1px solid rgba(245, 158, 11, 0.45);
  background: rgba(245, 158, 11, 0.12);
  color: var(--text-primary);
  cursor: pointer;
}

.code-pill__label {
  font-size: 11.5px;
  color: var(--text-muted);
}

.code-pill strong {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 14px;
  letter-spacing: 0.12em;
  color: #f59e0b;
}

.code-pill__copy {
  font-size: 11.5px;
  color: #f59e0b;
  font-weight: 700;
}

.leave-btn {
  padding: 7px 13px;
  border-radius: 11px;
  border: 1px solid var(--cm-border);
  background: transparent;
  color: var(--text-muted);
  font-size: 12.5px;
  cursor: pointer;
}

.leave-btn:hover {
  border-color: rgba(244, 63, 94, 0.5);
  color: #f43f5e;
}

.hero-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding-top: 14px;
  border-top: 1px solid var(--cm-border);
}

.hero-teacher {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text-secondary);
}

.welcome-card {
  padding: 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  flex-wrap: wrap;
}

.welcome-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.cm-bento-wrap :deep(.cm-kpi-tile) {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 100%;
  padding: 14px 16px;
}

.cm-bento-wrap :deep(.cm-kpi-label) {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}

.cm-bento-wrap :deep(.cm-kpi-big) {
  font-size: 24px;
  font-weight: 800;
  line-height: 1.2;
}

.cm-bento-wrap :deep(.cm-kpi-sub) {
  font-size: 11.5px;
  color: var(--text-secondary);
}

.cm-stage {
  padding: 22px;
  border-radius: 22px;
  background: var(--cm-stage-bg);
  border: 1px solid var(--cm-border);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 18px 42px rgba(0, 0, 0, 0.26);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
}

.cm-page.is-minimal .cm-rail {
  top: 72px;
  padding: 16px;
  gap: 14px;
}

.cm-page.is-minimal .rail-title {
  font-size: 18px;
  font-weight: 700;
}

.cm-page.is-minimal .rail-sub {
  margin: 4px 0 12px;
}

.cm-page.is-minimal .rail-btn {
  border-radius: 8px;
  font-weight: 600;
}

.cm-page.is-minimal .rail-btn--primary {
  background: var(--min-accent);
  border-color: var(--min-accent);
  color: var(--min-accent-contrast);
}

.cm-page.is-minimal .rail-btn--primary:hover {
  filter: none;
  opacity: 0.88;
}

.cm-page.is-minimal .rail-btn--ghost {
  background: var(--min-elevated);
  border-color: var(--min-border);
  color: var(--text-primary);
}

.cm-page.is-minimal .rail-btn--ghost:hover {
  border-color: var(--min-border-strong);
  background: var(--min-surface-hover);
  color: var(--text-primary);
}

.cm-page.is-minimal .rail-empty,
.cm-page.is-minimal .discover-card {
  border-radius: 9px;
  background: var(--min-elevated);
  border: 1px solid var(--min-border);
}

.cm-page.is-minimal .class-item {
  border-radius: 9px;
  background: transparent;
  border: 1px solid transparent;
}

.cm-page.is-minimal .class-item:hover {
  background: var(--min-surface-hover);
  border-color: var(--min-border);
}

.cm-page.is-minimal .class-item.active {
  background: var(--min-accent-soft);
  border-color: var(--min-border-strong);
}

.cm-page.is-minimal .moments-shortcut {
  padding: 9px 11px;
  border-radius: 8px;
  border-color: var(--min-border);
  background: var(--min-elevated);
  font-weight: 500;
}

.cm-page.is-minimal .moments-shortcut.active,
.cm-page.is-minimal .moments-shortcut:hover {
  border-color: var(--min-border-strong);
  background: var(--min-accent-soft);
  color: var(--text-primary);
  font-weight: 600;
}

.cm-page.is-minimal .join-mini-btn {
  border-radius: 7px;
  border-color: var(--min-accent);
  background: var(--min-accent);
  color: var(--min-accent-contrast);
}

.cm-page.is-minimal .join-mini-btn:hover {
  opacity: 0.88;
}

.cm-page.is-minimal .cm-banner {
  border-radius: 10px;
  font-size: 13px;
  font-weight: 500;
}

.cm-page.is-minimal .cm-banner--warn,
.cm-page.is-minimal .cm-banner--ok {
  background: var(--min-surface);
  border: 1px solid var(--min-border);
  color: var(--text-secondary);
}

.cm-page.is-minimal .banner-retry {
  border-color: var(--min-border-strong);
  color: var(--text-primary);
}

.cm-page.is-minimal .welcome-card {
  padding: 18px 20px;
}

.cm-page.is-minimal .hero-name {
  font-size: 20px;
  font-weight: 700;
}

.cm-page.is-minimal .hero-tone-pill {
  background: var(--min-surface) !important;
  color: var(--text-secondary) !important;
  border: 1px solid var(--min-border);
}

.cm-page.is-minimal .cm-stage {
  padding: 18px;
  border-radius: 12px;
  background: var(--min-elevated);
  border: 1px solid var(--min-border);
  box-shadow: none;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

.cm-min-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 3px;
  border-radius: 9px;
  border: 1px solid var(--min-border);
  background: var(--min-surface);
}

.cm-min-tab {
  appearance: none;
  height: 30px;
  padding: 0 12px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.cm-min-tab:hover {
  color: var(--text-primary);
}

.cm-min-tab.is-active {
  background: var(--min-accent);
  color: var(--min-accent-contrast);
  font-weight: 600;
}

@media (max-width: 1020px) {
  .cm-shell {
    grid-template-columns: 1fr;
  }
  .cm-rail {
    position: static;
  }
}

@media (max-width: 767px) {
  .cm-page {
    padding: 12px 12px 44px;
  }
  .cm-rail,
  .cm-page.is-minimal .cm-rail {
    padding: 14px;
    border-radius: 16px;
  }
  .class-hero,
  .welcome-card,
  .cm-page.is-minimal .welcome-card {
    padding: 16px 14px;
  }
  .cm-stage,
  .cm-page.is-minimal .cm-stage {
    padding: 14px;
    border-radius: 16px;
  }
}
</style>
