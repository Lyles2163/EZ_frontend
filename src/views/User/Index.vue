<script setup lang="ts">
import { computed, h, onBeforeUnmount, onMounted, ref, watch, type VNode, type VNodeArrayChildren } from 'vue'
import { useRouter } from 'vue-router'
import CountUp from '../../components/CountUp.vue'
import AeroShards from '../../components/background/AeroShards.vue'
import ErrorBar from '../../components/practice/ErrorBar.vue'
import MinimalMoreMenu from '../../components/common/MinimalMoreMenu.vue'
import SpecularButton from '../../components/button/SpecularButton.vue'
import ShinyText from '../../components/text/ShinyText.vue'
import BorderGlow from '../../components/vuebits/BorderGlow.vue'
import MagicBento, { type MagicBentoItem } from '../../components/vuebits/MagicBento.vue'
import ActivityHeatmap from '../../components/user/ActivityHeatmap.vue'
import FocusDistributionCard from '../../components/user/FocusDistributionCard.vue'
import StudyPlanPanel from '../../components/user/StudyPlanPanel.vue'
import UserLanyardDrawer from '../../components/user/UserLanyardDrawer.vue'
import UserProfileEditModal from '../../components/user/UserProfileEditModal.vue'
import {
  formatDateOnlyZh,
  formatDateTimeZh,
  getBadgeTierStyle,
  maskEmail,
  maskPhone,
  resolveLearnerRankFromSummary,
  splitCompactDuration,
  splitStudyDuration,
} from '../../components/user/heatmapUtils'
import { useMinimalMode } from '../../composables/useMinimalMode'
import { useEmailBindingGate } from '../../composables/useEmailBindingGate'
import { useRouteTransition } from '../../composables/useRouteTransition'
import { useTheme } from '../../composables/useTheme'
import { syncUserAvatar } from '../../composables/useUserAvatar'
import { useAuthStore } from '../../stores/auth'
import { useStudyPlanStore } from '../../stores/studyPlan'
import { computeRemainingMs, formatCountdownClock } from '../../stores/studyPlanEngine'
import { fetchSubjects } from '../../api/practice/subject'
import type { SubjectItem } from '../../api/practice/types'
import { HttpError } from '../../api/request'
import {
  buildFallbackUserActivity,
  decodeJwtClaims,
  fetchAvatarObjectUrl,
  fetchUserActivity,
  fetchUserProfile,
  type UserActivity,
  type UserProfile,
} from '../../api/user'

const router = useRouter()
const auth = useAuthStore()
const studyPlanStore = useStudyPlanStore()
const theme = useTheme()
const { isMinimalActive } = useMinimalMode()
const emailGate = useEmailBindingGate()
const routeTransition = useRouteTransition()

const heroPlanButtonText = computed(() => {
  const nearest = studyPlanStore.runningPlans[0]
  if (!nearest) return '制定计划'
  if (nearest.status === 'due') return '计划已到点'
  return `计划 · ${formatCountdownClock(computeRemainingMs(nearest.endAt, studyPlanStore.nowMs))}`
})

function openPlanModalFromHero(): void {
  const nearest = studyPlanStore.runningPlans[0]
  if (nearest) {
    studyPlanStore.openModal({ planId: nearest.id, tab: 'workspace' })
  } else {
    studyPlanStore.openModal({ createNew: true })
  }
}

const showLanyard = ref(false)
const showEditModal = ref(false)
const showFullPhone = ref(false)
const showFullEmail = ref(false)
const loading = ref(true)
const activityLoading = ref(false)
const errorMessage = ref<string | null>(null)
const fallbackNotice = ref<string | null>(null)

const selectedYear = ref<number | null>(null)
const subjects = ref<SubjectItem[]>([])
const avatarObjectUrl = ref<string | null>(null)

const jwtFallback = computed(() => decodeJwtClaims(auth.token))

const profile = ref<UserProfile>({
  userId: jwtFallback.value.userId,
  username: auth.userName || jwtFallback.value.username || 'EZ Scholar',
  roleId: jwtFallback.value.roleId || 'USER',
  status: 1,
  phone: null,
  email: null,
  createdAt: null,
  lastLoginAt: null,
  lastLoginIp: null,
  nickname: null,
  bio: null,
  school: null,
  major: null,
  avatarUrl: null,
})

const activity = ref<UserActivity>(buildFallbackUserActivity([], null))

const rank = computed(() => resolveLearnerRankFromSummary(activity.value.summary))

const badgeStyle = computed(() => getBadgeTierStyle(rank.value.badgeGroup, theme.value))

const badgePillCss = computed(() => ({
  '--badge-text': badgeStyle.value.text,
  '--badge-bg': badgeStyle.value.bg,
  '--badge-border': badgeStyle.value.border,
  '--badge-glow': badgeStyle.value.glow,
}))

const displayName = computed(
  () => profile.value.nickname?.trim() || profile.value.username || 'EZ Scholar',
)

const schoolHeadline = computed(() =>
  [profile.value.school?.trim(), profile.value.major?.trim()].filter(Boolean).join(' · '),
)

const userInitial = computed(() => displayName.value.slice(0, 1).toUpperCase())

const statusBadge = computed(() => {
  switch (profile.value.status) {
    case 1:
      return { text: '账号正常', tone: 'ok' }
    case 2:
      return { text: '账号冻结', tone: 'warn' }
    case 0:
      return { text: '已停用', tone: 'danger' }
    default:
      return { text: '在线', tone: 'ok' }
  }
})

const roleText = computed(() => {
  const raw = (profile.value.roleId || 'USER').trim().toUpperCase()
  if (raw.includes('ADMIN') || raw === '0') return '系统管理员'
  if (raw.includes('TEACHER') || raw === '2') return '教研导师'
  return '正式学员'
})

const roleDetailText = computed(() => {
  const raw = (profile.value.roleId || '').trim()
  if (!raw || /^\d+$/.test(raw)) return roleText.value
  return `${roleText.value}（${raw}）`
})

const displayedPhone = computed(() => {
  if (!profile.value.phone) return '未绑定'
  return showFullPhone.value ? profile.value.phone : maskPhone(profile.value.phone)
})

const displayedEmail = computed(() => {
  if (!profile.value.email) return '未绑定'
  return showFullEmail.value ? profile.value.email : maskEmail(profile.value.email)
})

const sortedSubjects = computed(() =>
  [...subjects.value].sort((a, b) => {
    if (b.myTotal !== a.myTotal) return b.myTotal - a.myTotal
    return (b.lastAnswerAt ?? 0) - (a.lastAnswerAt ?? 0)
  }),
)

/** 用户页面专属丝缎极光晶带背景配色（与首页紫晶流不同，偏深海曜石青蓝 / 珠光雾蓝） */
const bgPalette = computed(() =>
  theme.value === 'dark'
    ? { background: '#070912', shard: '#1e5f74', accent: '#38bdf8' }
    : { background: '#f2f5fa', shard: '#94a3b8', accent: '#0284c7' },
)

const primaryBtnStyle = computed(() =>
  theme.value === 'dark'
    ? {
        tint: '#ffffff',
        textColor: '#09090b',
        lineColor: '#e4e4e7',
        baseColor: '#fafafa',
      }
    : {
        tint: '#18181b',
        textColor: '#ffffff',
        lineColor: '#3f3f46',
        baseColor: '#18181b',
      },
)

const secondaryBtnStyle = computed(() =>
  theme.value === 'dark'
    ? {
        tint: '#141a2b',
        textColor: '#f4f4f5',
        lineColor: '#38bdf8',
        baseColor: '#111625',
      }
    : {
        tint: '#f4f6fb',
        textColor: '#18181b',
        lineColor: '#0284c7',
        baseColor: '#ffffff',
      },
)

const heroGlow = computed(() =>
  theme.value === 'dark'
    ? { bg: '#0c101b', glowColor: '200 88 64', colors: ['#38bdf8', '#34d399', '#818cf8'] }
    : { bg: '#ffffff', glowColor: '200 78 48', colors: ['#0284c7', '#10b981', '#6366f1'] },
)

const panelGlow = computed(() =>
  theme.value === 'dark'
    ? { bg: '#0c101b', glowColor: '215 75 68', colors: ['#38bdf8', '#818cf8', '#34d399'] }
    : { bg: '#ffffff', glowColor: '215 70 50', colors: ['#0ea5e9', '#6366f1', '#10b981'] },
)

function replaceAvatarObjectUrl(nextUrl: string | null) {
  if (avatarObjectUrl.value && avatarObjectUrl.value !== nextUrl) {
    URL.revokeObjectURL(avatarObjectUrl.value)
  }
  avatarObjectUrl.value = nextUrl
}

let avatarLoadSeq = 0
watch(
  () => profile.value.avatarUrl,
  async (url) => {
    const seq = ++avatarLoadSeq
    if (!url) {
      replaceAvatarObjectUrl(null)
      return
    }
    try {
      const objUrl = await fetchAvatarObjectUrl(url)
      if (seq !== avatarLoadSeq) {
        URL.revokeObjectURL(objUrl)
        return
      }
      replaceAvatarObjectUrl(objUrl)
    } catch {
      /* 头像拉取失败时保留当前本地预览或退回首字母徽标 */
    }
  },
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
    duration: options.duration ?? 1.1,
    easing: 'easeOut',
    trigger: 'load',
    startWhen: !loading.value && routeTransition.pageRevealed.value,
  })
}

type KpiSlotContent = string | VNode | VNodeArrayChildren

function buildKpiTile(
  eyebrow: string,
  value: KpiSlotContent,
  delta: KpiSlotContent,
  footnote: KpiSlotContent,
  accentClass: string,
) {
  return h('div', { class: ['kpi-tile', accentClass] }, [
    h('div', { class: 'kpi-top' }, [
      h('span', { class: 'kpi-eyebrow' }, eyebrow),
      h('span', { class: 'kpi-delta' }, delta),
    ]),
    h('div', { class: 'kpi-value' }, value),
    h('div', { class: 'kpi-foot' }, footnote),
  ])
}

const bentoItems = computed<MagicBentoItem[]>(() => {
  const s = activity.value.summary
  const accuracyPct = Math.round((s.accuracyRate || 0) * 100)
  const totalDur = splitCompactDuration(s.totalDurationSeconds)
  const weekDur = splitCompactDuration(s.weekDurationSeconds)
  const studyDurParts = splitStudyDuration(s.totalDurationSeconds)
  return [
    {
      id: 'kpi-answered',
      content: buildKpiTile(
        '累计刷题',
        renderKpiCount('user-total-answered', s.totalAnswered, {
          duration: 1.25,
        }),
        ['近7天 ', renderKpiCount('user-week-answered', s.weekAnswered, { prefix: '+', duration: 1.0 })],
        [
          '答对 ',
          renderKpiCount('user-total-correct', s.totalCorrect, { duration: 1.0 }),
          ' · 模考 ',
          renderKpiCount('user-exam-submitted', s.examSubmittedCount, { duration: 0.9 }),
          ' 场',
        ],
        'accent-emerald',
      ),
      onClick: () => void router.push('/practice'),
    },
    {
      id: 'kpi-duration',
      content: buildKpiTile(
        '累计学习时长',
        renderKpiCount(`user-total-dur-${totalDur.suffix}`, totalDur.value, {
          suffix: totalDur.suffix,
          decimals: totalDur.decimals,
          duration: 1.25,
        }),
        [
          '近7天 ',
          renderKpiCount(`user-week-dur-${weekDur.suffix}`, weekDur.value, {
            suffix: weekDur.suffix,
            decimals: weekDur.decimals,
            duration: 1.0,
          }),
        ],
        [
          '共 ',
          ...studyDurParts.map((part, idx) =>
            renderKpiCount(`user-study-dur-${idx}-${part.suffix}`, part.value, {
              suffix: part.suffix,
              decimals: part.decimals,
              duration: 1.0,
            }),
          ),
          ' · 活跃 ',
          renderKpiCount('user-active-days', s.totalActiveDays, { duration: 0.9 }),
          ' 天',
        ],
        'accent-violet',
      ),
      onClick: () => void router.push('/practice'),
    },
    {
      id: 'kpi-streak',
      content: buildKpiTile(
        '综合正确率',
        renderKpiCount('user-accuracy', accuracyPct, {
          suffix: '%',
          separator: '',
          duration: 1.25,
        }),
        ['连签 ', renderKpiCount('user-current-streak', s.currentStreak, { duration: 0.9 }), ' 天'],
        ['历史最长连续打卡 ', renderKpiCount('user-longest-streak', s.longestStreak, { duration: 0.9 }), ' 天'],
        'accent-sky',
      ),
      onClick: () => void router.push('/practice'),
    },
    {
      id: 'kpi-wrong-oj',
      content: buildKpiTile(
        '待攻克错题',
        renderKpiCount('user-wrong-unmastered', s.wrongUnmasteredCount, {
          duration: 1.25,
        }),
        ['OJ AC ', renderKpiCount('user-oj-solved', s.ojSolvedCount, { duration: 0.9 })],
        [
          '已攻克 ',
          renderKpiCount('user-wrong-mastered', s.wrongMasteredCount, { duration: 1.0 }),
          ' · 收藏 ',
          renderKpiCount('user-favorite-count', s.favoriteCount, { duration: 0.9 }),
        ],
        'accent-amber',
      ),
      onClick: () => void router.push('/practice/wrong'),
    },
  ]
})

function subjectProgressPercent(s: SubjectItem): number {
  if (s.myTotal <= 0) return 0
  return Math.max(4, Math.min(100, Math.round(s.myAccuracy * 100)))
}

function isEndpointNotReady(err: unknown): boolean {
  return err instanceof HttpError && (err.status === 404 || err.status === 503)
}

async function loadAll(year: number | null = selectedYear.value) {
  loading.value = true
  errorMessage.value = null
  fallbackNotice.value = null

  const [profileRes, activityRes, subjectRes] = await Promise.allSettled([
    fetchUserProfile(),
    fetchUserActivity(year),
    fetchSubjects(),
  ])

  const missingBackendServices: string[] = []

  if (subjectRes.status === 'fulfilled') {
    subjects.value = subjectRes.value
  }

  if (profileRes.status === 'fulfilled') {
    profile.value = profileRes.value
    emailGate.syncProfile(profileRes.value)
    void syncUserAvatar(profileRes.value.avatarUrl, false)
  } else if (isEndpointNotReady(profileRes.reason)) {
    missingBackendServices.push('UserModule')
  }

  if (activityRes.status === 'fulfilled') {
    activity.value = activityRes.value
  } else if (isEndpointNotReady(activityRes.reason)) {
    missingBackendServices.push('PracticeModule')
    activity.value = buildFallbackUserActivity(subjects.value, year)
  } else {
    activity.value = buildFallbackUserActivity(subjects.value, year)
    const msg =
      activityRes.reason instanceof Error
        ? activityRes.reason.message
        : '学习统计加载失败，请稍后重试'
    errorMessage.value = msg
  }

  if (missingBackendServices.length > 0) {
    fallbackNotice.value = `已同步当前可用数据；重启 ${missingBackendServices.join(' / ')} 后将自动加载完整个人档案、头像存储与逐日热力图。`
  }

  loading.value = false
}

async function handleSelectYear(year: number | null) {
  if (selectedYear.value === year && !activityLoading.value) return
  selectedYear.value = year
  activityLoading.value = true
  try {
    activity.value = await fetchUserActivity(year)
  } catch (err) {
    if (isEndpointNotReady(err)) {
      activity.value = buildFallbackUserActivity(subjects.value, year)
    } else {
      errorMessage.value = err instanceof Error ? err.message : '切换年份统计失败'
    }
  } finally {
    activityLoading.value = false
  }
}

function handleProfileSaved(updated: UserProfile) {
  profile.value = updated
  emailGate.syncProfile(updated)
}

watch(
  () => emailGate.profileRevision.value,
  () => {
    const synced = emailGate.profile.value
    if (synced) {
      profile.value = { ...synced }
    }
  },
)

function handleAvatarUpdated(payload: { avatarUrl: string; localPreviewUrl: string }) {
  avatarLoadSeq++
  replaceAvatarObjectUrl(payload.localPreviewUrl)
  profile.value = {
    ...profile.value,
    avatarUrl: payload.avatarUrl,
  }
  void syncUserAvatar(payload.avatarUrl, true)
}

function openSubjectDrill(subjectId: number) {
  void router.push({ path: '/practice/drill', query: { subjectId: String(subjectId) } })
}

onMounted(() => {
  void loadAll(null)
})

onBeforeUnmount(() => {
  replaceAvatarObjectUrl(null)
})
</script>

<template>
  <div class="user-page" :class="[`is-${theme}`, { 'is-minimal': isMinimalActive }]">
    <!-- 全新丝缎极光晶带背景（极简模式彻底卸载省 GPU） -->
    <div v-if="!isMinimalActive" class="user-bg-stage" aria-hidden="true">
      <AeroShards
        :background-color="bgPalette.background"
        :shard-color="bgPalette.shard"
        :accent-color="bgPalette.accent"
        placement="full"
        flow="ribbon"
        material="satin"
        detail="fine"
        interaction="none"
        :speed="0.3"
        :density="0.58"
        :glow="0.46"
        :bloom="0.3"
        :paused="showLanyard || showEditModal || studyPlanStore.modalOpen || Boolean(studyPlanStore.activeReminderPlan)"
      />
    </div>
    <div v-if="!isMinimalActive" class="user-bg-scrim" aria-hidden="true" />

    <!-- 3D 个人工牌顶部伸缩抽屉（默认隐藏，点击「显示工牌」向下弹出，点击「隐藏工牌」向上收回） -->
    <UserLanyardDrawer
      :open="showLanyard"
      :profile="profile"
      :summary="activity.summary"
      :subject-count="subjects.length"
      :avatar-object-url="avatarObjectUrl"
      :theme="theme"
      @close="showLanyard = false"
    />

    <!-- 修改个人信息与上传头像弹窗 -->
    <UserProfileEditModal
      :open="showEditModal"
      :profile="profile"
      :avatar-object-url="avatarObjectUrl"
      :theme="theme"
      @close="showEditModal = false"
      @saved="handleProfileSaved"
      @avatar-updated="handleAvatarUpdated"
    />

    <div class="user-container">
      <!-- 错误提示与增量同步提示 -->
      <ErrorBar
        v-if="errorMessage"
        :message="errorMessage"
        @dismiss="errorMessage = null"
      />

      <div v-if="fallbackNotice" class="sync-banner" role="status">
        <span class="sync-dot" aria-hidden="true" />
        <span>{{ fallbackNotice }}</span>
        <button type="button" class="sync-close" aria-label="关闭提示" @click="fallbackNotice = null">
          ×
        </button>
      </div>

      <!-- ============ 1. 个人身份 Hero 视窗 ============ -->
      <BorderGlow
        :background-color="heroGlow.bg"
        :glow-color="heroGlow.glowColor"
        :colors="heroGlow.colors"
        :border-radius="24"
        :glow-radius="42"
        :glow-intensity="theme === 'dark' ? 0.95 : 0.65"
        :fill-opacity="theme === 'dark' ? 0.36 : 0.24"
        class-name="hero-shell"
      >
        <section class="hero-card">
          <div class="hero-main">
            <div class="identity-cluster">
              <button
                type="button"
                class="avatar-ring"
                :style="{ '--rank-color': badgeStyle.border }"
                title="点击修改个人资料与头像"
                @click="showEditModal = true"
              >
                <img v-if="avatarObjectUrl" :src="avatarObjectUrl" :alt="displayName" class="avatar-photo" />
                <span v-else class="avatar-initial">{{ userInitial }}</span>
                <span class="avatar-status" :class="`tone-${statusBadge.tone}`" :title="statusBadge.text" />
              </button>

              <div class="identity-copy">
                <div class="eyebrow-row">
                  <span class="hero-eyebrow">
                    ID {{ profile.userId !== null ? `#${profile.userId}` : 'LIVE' }}
                  </span>
                  <!-- 1~10 级成长等级标签 -->
                  <span class="pill level-pill" :style="{ '--pill-accent': rank.accentColor }">
                    {{ rank.code }} · {{ rank.title }}
                  </span>
                  <!-- 16 阶彩色工牌等级标签（D浅白 / C浅绿 / B中蓝 / A紫 / S红 / SSR金） -->
                  <span
                    class="pill badge-tier-pill"
                    :class="{ 'is-ssr': rank.badgeGroup === 'SSR' }"
                    :style="badgePillCss"
                    :title="`工牌等级 ${rank.badgeTier}（${badgeStyle.label}阶）`"
                  >
                    工牌 {{ rank.badgeTier }}
                  </span>
                  <span class="pill role-pill">{{ roleText }}</span>
                </div>

                <div class="name-row">
                  <h1 class="hero-name">
                    <ShinyText
                      :text="displayName"
                      :color="theme === 'dark' ? '#e4e4e7' : '#18181b'"
                      :shine-color="theme === 'dark' ? '#ffffff' : '#0284c7'"
                      :speed="3.2"
                      :spread="112"
                    />
                  </h1>
                  <span v-if="profile.nickname && profile.nickname !== profile.username" class="handle-sub">
                    @{{ profile.username }}
                  </span>
                </div>

                <p v-if="profile.bio || schoolHeadline" class="hero-bio">
                  <span v-if="schoolHeadline" class="school-chip">{{ schoolHeadline }}</span>
                  <span v-if="schoolHeadline && profile.bio" class="meta-sep">·</span>
                  <span v-if="profile.bio">{{ profile.bio }}</span>
                </p>

                <div class="meta-strip">
                  <span class="meta-item">
                    <span class="meta-dot" :class="`tone-${statusBadge.tone}`" />
                    {{ statusBadge.text }}
                  </span>
                  <span class="meta-sep">·</span>
                  <span class="meta-item">加入于 {{ formatDateOnlyZh(profile.createdAt) }}</span>
                  <span class="meta-sep">·</span>
                  <span class="meta-item">最近登录 {{ formatDateTimeZh(profile.lastLoginAt) }}</span>
                  <template v-if="profile.phone">
                    <span class="meta-sep">·</span>
                    <button
                      type="button"
                      class="phone-toggle"
                      :title="showFullPhone ? '点击隐藏手机号' : '点击查看完整手机号'"
                      @click="showFullPhone = !showFullPhone"
                    >
                      手机 {{ displayedPhone }}
                    </button>
                  </template>
                  <template v-if="profile.email">
                    <span class="meta-sep">·</span>
                    <button
                      type="button"
                      class="phone-toggle"
                      :title="showFullEmail ? '点击隐藏邮箱' : '点击查看完整邮箱'"
                      @click="showFullEmail = !showFullEmail"
                    >
                      邮箱 {{ displayedEmail }}
                    </button>
                  </template>
                </div>
              </div>
            </div>

            <div class="hero-actions">
              <template v-if="isMinimalActive">
                <button
                  type="button"
                  class="user-min-primary-btn"
                  @click="openPlanModalFromHero()"
                >
                  {{ heroPlanButtonText }}
                </button>
                <MinimalMoreMenu label="更多">
                  <template #default="{ close }">
                    <button
                      type="button"
                      class="min-menu-item"
                      @click="close(); showEditModal = true"
                    >
                      <span>修改个人资料 / 头像</span>
                    </button>
                    <button
                      type="button"
                      class="min-menu-item"
                      @click="close(); showLanyard = !showLanyard"
                    >
                      <span>{{ showLanyard ? '收起 3D 电子工牌' : '查看 3D 电子工牌' }}</span>
                    </button>
                    <div class="min-menu-divider" />
                    <button
                      type="button"
                      class="min-menu-item"
                      @click="close(); loadAll(selectedYear)"
                    >
                      <span>刷新个人统计数据</span>
                    </button>
                  </template>
                </MinimalMoreMenu>
              </template>

              <template v-else>
                <SpecularButton
                  size="md"
                  :radius="999"
                  :tint="primaryBtnStyle.tint"
                  :tint-opacity="1"
                  :blur="3"
                  :text-color="primaryBtnStyle.textColor"
                  :line-color="primaryBtnStyle.lineColor"
                  :base-color="primaryBtnStyle.baseColor"
                  :intensity="1"
                  :shine-size="14"
                  :shine-fade="42"
                  :thickness="1"
                  :speed="0.35"
                  follow-mouse
                  :proximity="220"
                  :auto-animate="false"
                  @click="showLanyard = !showLanyard"
                >
                  <span class="action-inner">
                    <svg class="action-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <rect x="4" y="5" width="16" height="16" rx="3" />
                      <path d="M9 5V3h6v2" />
                      <circle cx="12" cy="11.5" r="2.2" />
                      <path d="M8.5 17c.7-1.6 2.1-2.4 3.5-2.4s2.8.8 3.5 2.4" />
                    </svg>
                    <span>{{ showLanyard ? '工牌已展开' : '显示工牌' }}</span>
                  </span>
                </SpecularButton>

                <SpecularButton
                  size="md"
                  :radius="999"
                  :tint="secondaryBtnStyle.tint"
                  :tint-opacity="0.96"
                  :blur="4"
                  :text-color="secondaryBtnStyle.textColor"
                  :line-color="secondaryBtnStyle.lineColor"
                  :base-color="secondaryBtnStyle.baseColor"
                  :intensity="0.88"
                  :shine-size="12"
                  :shine-fade="38"
                  :thickness="1"
                  :speed="0.4"
                  follow-mouse
                  :proximity="220"
                  :auto-animate="false"
                  @click="showEditModal = true"
                >
                  <span class="action-inner">
                    <svg class="action-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M12 20h9" />
                      <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
                    </svg>
                    <span>修改信息</span>
                  </span>
                </SpecularButton>

                <SpecularButton
                  size="md"
                  :radius="999"
                  :tint="secondaryBtnStyle.tint"
                  :tint-opacity="0.96"
                  :blur="4"
                  :text-color="secondaryBtnStyle.textColor"
                  :line-color="secondaryBtnStyle.lineColor"
                  :base-color="secondaryBtnStyle.baseColor"
                  :intensity="0.88"
                  :shine-size="12"
                  :shine-fade="38"
                  :thickness="1"
                  :speed="0.4"
                  follow-mouse
                  :proximity="220"
                  :auto-animate="false"
                  @click="openPlanModalFromHero()"
                >
                  <span class="action-inner">
                    <svg class="action-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <circle cx="12" cy="13" r="8" />
                      <path d="M12 9v4l2.5 1.5" />
                      <path d="M9 2h6" />
                    </svg>
                    <span>{{ heroPlanButtonText }}</span>
                  </span>
                </SpecularButton>
              </template>
            </div>
          </div>

          <!-- 1~10 级 & D..SSR 工牌成长进度轨 -->
          <div class="rank-track-row">
            <div class="rank-caption">
              <span class="rank-sub">{{ rank.subtitle }}</span>
              <span class="rank-meta-dot" aria-hidden="true">·</span>
              <span class="rank-score">成长值 {{ rank.growthScore }}</span>
              <span v-if="rank.nextBadgeTier" class="rank-next-badge">
                下一工牌等级：<strong>{{ rank.nextBadgeTier }}</strong>
              </span>
              <span v-else class="rank-next-badge is-max">已达最高 SSR 工牌</span>
            </div>

            <div class="rank-bar-wrap" aria-label="1到10级成长进度">
              <span class="lv-tag">LV.{{ rank.level }}/10</span>
              <div class="rank-bar-bg">
                <div
                  class="rank-bar-fill"
                  :style="{ width: `${rank.progress}%`, '--bar-color': badgeStyle.text }"
                />
              </div>
              <span class="rank-pct">{{ rank.progress }}%</span>
            </div>
          </div>
        </section>
      </BorderGlow>

      <!-- ============ 2. 核心学习指标 MagicBento 4 格矩阵 ============ -->
      <section class="kpi-section" aria-label="核心学习统计概览">
        <MagicBento
          :items="bentoItems"
          :columns="4"
          :row-height="148"
          :gap="16"
          :radius="20"
          :theme="theme"
          :glow-color="theme === 'dark' ? '#38bdf8' : '#0284c7'"
          :enable-border-glow="true"
          :enable-spotlight="true"
          :enable-stars="true"
          :particle-count="7"
          :enable-tilt="true"
          :enable-magnetism="true"
          :click-effect="true"
          :intro="true"
          class-name="user-kpi-bento"
        />
      </section>

      <!-- ============ 3. GitHub 风格刷题数量 & 学习时长贡献热力图 ============ -->
      <ActivityHeatmap
        :activity="activity"
        :selected-year="selectedYear"
        :loading="loading || activityLoading"
        :theme="theme"
        @select-year="handleSelectYear"
      />

      <!-- ============ 3.5 专注时长分布饼图统计（日 / 周 / 月 / 自定义） ============ -->
      <FocusDistributionCard :theme="theme" @updated="handleSelectYear(selectedYear)" />

      <!-- ============ 3.8 学习计划概览与复盘归档（弹窗编辑 + 可拖动浮窗 + 桌宠联动） ============ -->
      <StudyPlanPanel :theme="theme" />

      <!-- ============ 4. 下半区非对称双栏：科目掌握进度 + 账号与快捷中枢 ============ -->
      <div class="lower-grid">
        <!-- 左栏：科目刷题进度与正确率分布 -->
        <BorderGlow
          :background-color="panelGlow.bg"
          :glow-color="panelGlow.glowColor"
          :colors="panelGlow.colors"
          :border-radius="22"
          :glow-radius="34"
          :glow-intensity="theme === 'dark' ? 0.85 : 0.6"
          :fill-opacity="theme === 'dark' ? 0.3 : 0.2"
          class-name="panel-shell"
        >
          <section class="panel-card">
            <header class="panel-header">
              <div>
                <div class="panel-eyebrow">SUBJECT MASTERY</div>
                <h2 class="panel-title">科目掌握进度</h2>
              </div>
              <button type="button" class="text-link" @click="router.push('/practice')">
                全部题库 →
              </button>
            </header>

            <div v-if="loading && sortedSubjects.length === 0" class="skeleton-list">
              <div v-for="n in 4" :key="n" class="skeleton-row" />
            </div>

            <div v-else-if="sortedSubjects.length === 0" class="empty-subjects">
              <p>还没有开始刷题，挑一门科目热热身吧。</p>
              <button type="button" class="inline-cta" @click="router.push('/practice')">
                前往题库选科
              </button>
            </div>

            <ul v-else class="subject-list">
              <li
                v-for="s in sortedSubjects.slice(0, 8)"
                :key="s.id"
                class="subject-item"
                @click="openSubjectDrill(s.id)"
              >
                <div class="subject-top">
                  <div class="subject-name-wrap">
                    <span class="subject-name">{{ s.name }}</span>
                    <span v-if="s.personal" class="tag-mini">自建</span>
                  </div>
                  <div class="subject-nums">
                    <span class="acc-pill">{{ Math.round(s.myAccuracy * 100) }}% 正确率</span>
                    <span class="count-ratio">作答 {{ s.myTotal }} 次 · 题库 {{ s.questionCount }} 题</span>
                  </div>
                </div>
                <div class="subject-bar-bg">
                  <div
                    class="subject-bar-fill"
                    :style="{ width: `${subjectProgressPercent(s)}%` }"
                  />
                </div>
                <div class="subject-foot">
                  <span>答对 {{ s.myCorrect }} 题</span>
                  <span>
                    {{ s.lastAnswerAt ? `最近作答 ${formatDateTimeZh(s.lastAnswerAt)}` : '尚未开始' }}
                  </span>
                </div>
              </li>
            </ul>
          </section>
        </BorderGlow>

        <!-- 右栏：个人账号档案与学习中枢快捷入口 -->
        <BorderGlow
          :background-color="panelGlow.bg"
          :glow-color="panelGlow.glowColor"
          :colors="panelGlow.colors"
          :border-radius="22"
          :glow-radius="34"
          :glow-intensity="theme === 'dark' ? 0.85 : 0.6"
          :fill-opacity="theme === 'dark' ? 0.3 : 0.2"
          class-name="panel-shell"
        >
          <section class="panel-card">
            <header class="panel-header">
              <div>
                <div class="panel-eyebrow">ACCOUNT & HUB</div>
                <h2 class="panel-title">个人档案与快捷通道</h2>
              </div>
              <button
                type="button"
                class="text-link"
                @click="loadAll(selectedYear)"
              >
                刷新数据
              </button>
            </header>

            <dl class="ledger-list">
              <div class="ledger-row">
                <dt>成长等级</dt>
                <dd>
                  <span class="mono">{{ rank.code }} / 10</span>
                  <span class="ledger-sub">· {{ rank.title }}</span>
                </dd>
              </div>
              <div class="ledger-row">
                <dt>工牌评级</dt>
                <dd>
                  <span
                    class="pill badge-tier-pill"
                    :class="{ 'is-ssr': rank.badgeGroup === 'SSR' }"
                    :style="badgePillCss"
                  >
                    {{ rank.badgeTier }} · {{ badgeStyle.label }}阶
                  </span>
                </dd>
              </div>
              <div class="ledger-row">
                <dt>昵称 / 账号</dt>
                <dd>{{ displayName }} <span class="ledger-sub mono">(@{{ profile.username }})</span></dd>
              </div>
              <div class="ledger-row">
                <dt>学校 / 专业</dt>
                <dd>{{ schoolHeadline || '未填写' }}</dd>
              </div>
              <div class="ledger-row">
                <dt>身份权限</dt>
                <dd>{{ roleDetailText }}</dd>
              </div>
              <div class="ledger-row">
                <dt>绑定手机</dt>
                <dd class="mono">
                  <span>{{ displayedPhone }}</span>
                  <button
                    v-if="profile.phone"
                    type="button"
                    class="mini-toggle"
                    @click="showFullPhone = !showFullPhone"
                  >
                    {{ showFullPhone ? '隐藏' : '查看' }}
                  </button>
                </dd>
              </div>
              <div class="ledger-row">
                <dt>绑定邮箱</dt>
                <dd class="mono">
                  <span>{{ displayedEmail }}</span>
                  <button
                    v-if="profile.email"
                    type="button"
                    class="mini-toggle"
                    @click="showFullEmail = !showFullEmail"
                  >
                    {{ showFullEmail ? '隐藏' : '查看' }}
                  </button>
                </dd>
              </div>
              <div class="ledger-row">
                <dt>最近登录</dt>
                <dd class="mono">{{ formatDateTimeZh(profile.lastLoginAt) }}</dd>
              </div>
            </dl>

            <div v-if="isMinimalActive" class="user-min-links">
              <button type="button" class="user-min-link" @click="router.push('/practice/wrong')">
                错题本（{{ activity.summary.wrongUnmasteredCount }}）→
              </button>
              <button type="button" class="user-min-link" @click="router.push('/practice/oj')">
                在线 OJ（AC {{ activity.summary.ojSolvedCount }}）→
              </button>
            </div>

            <div v-else class="quick-grid">
              <button type="button" class="quick-btn is-accent" @click="showLanyard = true">
                <span class="q-title">3D 电子工牌</span>
                <span class="q-sub">{{ rank.badgeTier }} 评级 · 下拉弹出</span>
              </button>
              <button type="button" class="quick-btn" @click="showEditModal = true">
                <span class="q-title">编辑资料 / 头像</span>
                <span class="q-sub">同步更新至工牌</span>
              </button>
              <button type="button" class="quick-btn" @click="router.push('/practice/wrong')">
                <span class="q-title">错题本</span>
                <span class="q-sub">{{ activity.summary.wrongUnmasteredCount }} 题待攻克</span>
              </button>
              <button type="button" class="quick-btn" @click="router.push('/practice/oj')">
                <span class="q-title">在线 OJ</span>
                <span class="q-sub">已 AC {{ activity.summary.ojSolvedCount }} 题</span>
              </button>
            </div>
          </section>
        </BorderGlow>
      </div>
    </div>
  </div>
</template>

<style scoped>
.user-page {
  --up-ink: #f4f4f5;
  --up-muted: #9ca3af;
  --up-faint: #6b7280;
  --up-line: rgba(255, 255, 255, 0.085);
  --up-surface-soft: rgba(255, 255, 255, 0.035);
  --up-surface-hover: rgba(255, 255, 255, 0.075);

  position: relative;
  width: 100%;
  min-height: calc(100vh - 96px);
  padding: 20px 24px 72px;
  box-sizing: border-box;
  color: var(--up-ink);
  overflow-x: clip;
}

.user-page.is-light {
  --up-ink: #18181b;
  --up-muted: #52525b;
  --up-faint: #71717a;
  --up-line: rgba(24, 24, 27, 0.09);
  --up-surface-soft: rgba(24, 24, 27, 0.03);
  --up-surface-hover: rgba(24, 24, 27, 0.065);
}

.user-bg-stage {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}

.user-bg-scrim {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background:
    radial-gradient(ellipse 90% 60% at 50% 0%, rgba(14, 165, 233, 0.12) 0%, transparent 65%),
    linear-gradient(180deg, rgba(6, 9, 17, 0.52) 0%, rgba(6, 9, 17, 0.78) 55%, rgba(6, 9, 17, 0.90) 100%);
  transition: background 320ms ease;
}

.user-page.is-light .user-bg-scrim {
  background:
    radial-gradient(ellipse 90% 60% at 50% 0%, rgba(14, 165, 233, 0.08) 0%, transparent 65%),
    linear-gradient(180deg, rgba(242, 245, 250, 0.54) 0%, rgba(242, 245, 250, 0.80) 58%, rgba(242, 245, 250, 0.92) 100%);
}

.user-container {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.sync-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 14px;
  font-size: 13px;
  color: var(--up-muted);
  background: rgba(14, 165, 233, 0.10);
  border: 1px solid rgba(56, 189, 248, 0.24);
}

.sync-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #38bdf8;
  flex-shrink: 0;
}

.sync-close {
  margin-left: auto;
  background: transparent;
  border: none;
  color: inherit;
  font-size: 16px;
  cursor: pointer;
  padding: 0 4px;
}

.hero-shell,
.panel-shell {
  width: 100%;
  display: block;
}

/* ============ Hero Card ============ */
.hero-card {
  padding: 26px 28px 22px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.hero-main {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.identity-cluster {
  display: flex;
  align-items: center;
  gap: 20px;
  min-width: 0;
}

.avatar-ring {
  position: relative;
  width: 78px;
  height: 78px;
  padding: 0;
  border-radius: 22px;
  flex-shrink: 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  background:
    radial-gradient(circle at 30% 25%, rgba(255, 255, 255, 0.14), transparent 65%),
    linear-gradient(145deg, rgba(255, 255, 255, 0.06), rgba(255, 255, 255, 0.01));
  border: 1.5px solid var(--rank-color);
  box-shadow: 0 12px 30px -12px var(--rank-color);
  transition: transform 180ms ease;
}

.avatar-ring:hover {
  transform: scale(1.03);
}

.avatar-photo {
  width: 100%;
  height: 100%;
  border-radius: 20px;
  object-fit: cover;
  display: block;
}

.avatar-initial {
  font-size: 30px;
  font-weight: 800;
  letter-spacing: -0.04em;
  color: var(--up-ink);
}

.avatar-status {
  position: absolute;
  right: -3px;
  bottom: -3px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2.5px solid #0c101b;
}

.user-page.is-light .avatar-status {
  border-color: #ffffff;
}

.tone-ok { background: #22c55e; }
.tone-warn { background: #f59e0b; }
.tone-danger { background: #ef4444; }

.identity-copy {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
}

.eyebrow-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.hero-eyebrow {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: var(--up-faint);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.pill {
  display: inline-flex;
  align-items: center;
  height: 23px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  white-space: nowrap;
}

.level-pill {
  color: var(--pill-accent);
  background: color-mix(in srgb, var(--pill-accent) 14%, transparent);
  border: 1px solid color-mix(in srgb, var(--pill-accent) 36%, transparent);
}

.user-page.is-light .level-pill {
  color: #0f172a;
  background: color-mix(in srgb, var(--pill-accent) 22%, #ffffff);
  border-color: color-mix(in srgb, var(--pill-accent) 55%, #94a3b8);
}

.badge-tier-pill {
  color: var(--badge-text);
  background: var(--badge-bg);
  border: 1px solid var(--badge-border);
  box-shadow: 0 0 14px -4px var(--badge-glow);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: 0.04em;
}

.badge-tier-pill.is-ssr {
  background: linear-gradient(135deg, rgba(253, 230, 138, 0.28), rgba(217, 119, 6, 0.34));
  box-shadow: 0 0 18px -2px rgba(245, 158, 11, 0.55);
}

.role-pill {
  color: var(--up-muted);
  background: var(--up-surface-soft);
  border: 1px solid var(--up-line);
}

.name-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 10px;
}

.hero-name {
  margin: 0;
  font-size: clamp(26px, 3.2vw, 36px);
  font-weight: 800;
  line-height: 1.12;
  letter-spacing: -0.03em;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.handle-sub {
  font-size: 14px;
  font-weight: 600;
  color: var(--up-faint);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.hero-bio {
  margin: 0;
  font-size: 13px;
  color: var(--up-muted);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.school-chip {
  color: var(--up-ink);
  font-weight: 600;
}

.meta-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--up-muted);
}

.meta-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.meta-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.meta-sep {
  color: var(--up-faint);
}

.phone-toggle {
  border: none;
  background: var(--up-surface-soft);
  color: var(--up-ink);
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  cursor: pointer;
  transition: background-color 160ms ease;
}

.phone-toggle:hover {
  background: var(--up-surface-hover);
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.action-inner {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-weight: 600;
}

.action-icon {
  width: 16px;
  height: 16px;
}

.rank-track-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 14px;
  border-top: 1px solid var(--up-line);
}

.rank-caption {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--up-muted);
}

.rank-meta-dot {
  color: var(--up-faint);
}

.rank-score {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--up-ink);
  font-weight: 600;
}

.rank-next-badge {
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--up-surface-soft);
  border: 1px solid var(--up-line);
  font-size: 11.5px;
}

.rank-next-badge strong {
  color: var(--up-ink);
}

.rank-next-badge.is-max {
  color: #fbbf24;
  border-color: rgba(251, 191, 36, 0.4);
}

.rank-bar-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 220px;
  flex: 0 1 320px;
}

.lv-tag {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--up-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  white-space: nowrap;
}

.rank-bar-bg {
  flex: 1;
  height: 6px;
  border-radius: 999px;
  background: var(--up-surface-soft);
  overflow: hidden;
}

.rank-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--bar-color), #38bdf8);
  transition: width 500ms cubic-bezier(0.22, 1, 0.36, 1);
}

.rank-pct {
  font-size: 12px;
  font-weight: 700;
  color: var(--up-muted);
  font-variant-numeric: tabular-nums;
}

/* ============ MagicBento KPI Cards ============ */
.kpi-section {
  width: 100%;
}

:deep(.user-kpi-bento .magic-bento__content) {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 100%;
  box-sizing: border-box;
}

:deep(.kpi-tile) {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 100%;
  gap: 8px;
}

:deep(.kpi-top) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

:deep(.kpi-eyebrow) {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--mb-muted);
}

:deep(.kpi-delta) {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  font-variant-numeric: tabular-nums;
  background: rgba(52, 211, 153, 0.14);
  color: #34d399;
}

:deep(.kpi-tile.accent-violet .kpi-delta) {
  background: rgba(167, 139, 250, 0.15);
  color: #a78bfa;
}

:deep(.kpi-tile.accent-sky .kpi-delta) {
  background: rgba(56, 189, 248, 0.15);
  color: #38bdf8;
}

:deep(.kpi-tile.accent-amber .kpi-delta) {
  background: rgba(245, 158, 11, 0.16);
  color: #f59e0b;
}

:deep(.kpi-value) {
  font-size: clamp(26px, 2.6vw, 34px);
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.05;
  color: var(--mb-ink);
  font-variant-numeric: tabular-nums;
}

:deep(.kpi-foot) {
  font-size: 12px;
  color: var(--mb-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ============ Lower Asymmetric Grid ============ */
.lower-grid {
  display: grid;
  grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
  gap: 20px;
  align-items: stretch;
}

.panel-card {
  padding: 24px 26px;
  height: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.panel-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
}

.panel-eyebrow {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: var(--up-faint);
  margin-bottom: 4px;
}

.panel-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.text-link {
  border: none;
  background: transparent;
  color: #38bdf8;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  padding: 4px 2px;
  transition: opacity 150ms ease;
}

.text-link:hover {
  opacity: 0.8;
}

.skeleton-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.skeleton-row {
  height: 58px;
  border-radius: 14px;
  background: var(--up-surface-soft);
  animation: pulse 1.4s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 0.5; }
  50% { opacity: 1; }
}

.empty-subjects {
  padding: 28px 16px;
  text-align: center;
  color: var(--up-muted);
  font-size: 14px;
  border: 1px dashed var(--up-line);
  border-radius: 16px;
}

.inline-cta {
  margin-top: 10px;
  padding: 8px 18px;
  border-radius: 999px;
  border: 1px solid var(--up-line);
  background: var(--up-surface-soft);
  color: var(--up-ink);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.subject-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.subject-item {
  padding: 13px 15px;
  border-radius: 14px;
  border: 1px solid var(--up-line);
  background: var(--up-surface-soft);
  cursor: pointer;
  transition:
    background-color 180ms ease,
    border-color 180ms ease,
    transform 160ms ease;
}

.subject-item:hover {
  background: var(--up-surface-hover);
  border-color: rgba(56, 189, 248, 0.35);
  transform: translateY(-1px);
}

.subject-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}

.subject-name-wrap {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.subject-name {
  font-size: 14.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tag-mini {
  font-size: 10.5px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 6px;
  color: #c084fc;
  background: rgba(192, 132, 252, 0.14);
}

.subject-nums {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.acc-pill {
  color: #34d399;
  font-weight: 600;
}

.count-ratio {
  color: var(--up-muted);
}

.subject-bar-bg {
  height: 5px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.16);
  overflow: hidden;
  margin-bottom: 7px;
}

.subject-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #34d399, #38bdf8);
  transition: width 420ms ease;
}

.subject-foot {
  display: flex;
  justify-content: space-between;
  font-size: 11.5px;
  color: var(--up-faint);
}

/* ============ Account Ledger & Quick Hub ============ */
.ledger-list {
  margin: 0;
  display: flex;
  flex-direction: column;
}

.ledger-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--up-line);
  font-size: 13px;
}

.ledger-row:last-child {
  border-bottom: none;
}

.ledger-row dt {
  color: var(--up-muted);
  flex-shrink: 0;
}

.ledger-row dd {
  margin: 0;
  font-weight: 600;
  color: var(--up-ink);
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  text-align: right;
  min-width: 0;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.ledger-sub {
  font-weight: 500;
  color: var(--up-muted);
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
}

.mini-toggle {
  border: 1px solid var(--up-line);
  background: var(--up-surface-soft);
  color: var(--up-muted);
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 6px;
  cursor: pointer;
}

.mini-toggle:hover {
  color: var(--up-ink);
}

.quick-grid {
  margin-top: auto;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.quick-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid var(--up-line);
  background: var(--up-surface-soft);
  color: var(--up-ink);
  cursor: pointer;
  text-align: left;
  transition:
    background-color 180ms ease,
    border-color 180ms ease,
    transform 160ms ease;
}

.quick-btn:hover {
  background: var(--up-surface-hover);
  border-color: rgba(56, 189, 248, 0.42);
  transform: translateY(-1px);
}

.quick-btn.is-accent {
  border-color: rgba(56, 189, 248, 0.34);
  background: rgba(56, 189, 248, 0.10);
}

.q-title {
  font-size: 13.5px;
  font-weight: 700;
}

.q-sub {
  font-size: 11.5px;
  color: var(--up-muted);
}

@media (max-width: 960px) {
  .lower-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 767px) {
  .user-page {
    padding: 12px 14px 56px;
  }
  .hero-card {
    padding: 20px 18px;
  }
  .panel-card {
    padding: 18px 16px;
  }
  .avatar-ring {
    width: 62px;
    height: 62px;
    border-radius: 18px;
  }
  .avatar-initial {
    font-size: 24px;
  }
}

.user-page.is-minimal {
  --up-ink: var(--text-primary);
  --up-muted: var(--text-secondary);
  --up-faint: var(--text-muted);
  --up-line: var(--min-border);
  --up-surface-soft: var(--min-surface);
  --up-surface-hover: var(--min-surface-hover);
  padding: 20px 24px 64px;
}

.user-page.is-minimal .hero-card {
  padding: 20px 22px;
}

.user-page.is-minimal .avatar-ring {
  border-color: var(--min-border-strong) !important;
  box-shadow: none !important;
  background: var(--min-surface) !important;
}

.user-page.is-minimal .avatar-status {
  border-color: var(--min-elevated) !important;
}

.user-page.is-minimal .subject-item:hover {
  border-color: var(--min-border-strong) !important;
  transform: none !important;
}

.user-page.is-minimal .inline-cta {
  border-radius: 8px;
  border-color: var(--min-accent);
  background: var(--min-accent);
  color: var(--min-accent-contrast);
}

.user-page.is-minimal .pill,
.user-page.is-minimal .level-pill,
.user-page.is-minimal .badge-tier-pill,
.user-page.is-minimal .role-pill {
  background: var(--min-surface) !important;
  border: 1px solid var(--min-border) !important;
  color: var(--text-secondary) !important;
  box-shadow: none !important;
}

.user-page.is-minimal .rank-bar-bg {
  background: var(--min-surface-2) !important;
}

.user-page.is-minimal .rank-bar-fill {
  background: var(--min-accent) !important;
  box-shadow: none !important;
}

.user-page.is-minimal .sync-banner {
  background: var(--min-surface) !important;
  border-color: var(--min-border) !important;
  border-radius: 10px;
}

.user-page.is-minimal .sync-dot {
  background: var(--text-secondary) !important;
}

.user-page.is-minimal :deep(.kpi-delta) {
  background: var(--min-surface) !important;
  border: 1px solid var(--min-border) !important;
  color: var(--text-secondary) !important;
}

.user-page.is-minimal .acc-pill,
.user-page.is-minimal .tag-mini {
  background: var(--min-surface) !important;
  border: 1px solid var(--min-border) !important;
  color: var(--text-secondary) !important;
}

.user-page.is-minimal .subject-bar-bg {
  background: var(--min-surface-2) !important;
}

.user-page.is-minimal .subject-bar-fill {
  background: var(--min-accent) !important;
}

.user-page.is-minimal .text-link {
  color: var(--text-secondary) !important;
}

.user-page.is-minimal .text-link:hover {
  color: var(--text-primary) !important;
}

.user-min-primary-btn {
  appearance: none;
  height: 36px;
  padding: 0 16px;
  border-radius: 8px;
  border: 1px solid var(--min-accent, var(--primary-500));
  background: var(--min-accent, var(--primary-500));
  color: var(--min-accent-contrast, var(--primary-contrast));
  font: inherit;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
}

.user-min-primary-btn:hover {
  opacity: 0.88;
}

.user-min-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid var(--min-border, var(--divider));
}

.user-min-link {
  appearance: none;
  padding: 7px 12px;
  border-radius: 8px;
  border: 1px solid var(--min-border, var(--divider));
  background: var(--min-surface, transparent);
  color: var(--text-primary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}

.user-min-link:hover {
  border-color: var(--min-border-strong, var(--divider));
  background: var(--min-surface-hover, transparent);
}

@media (max-width: 767px) {
  .user-page,
  .user-page.is-minimal {
    padding: 12px 14px 56px;
  }
  .hero-card,
  .user-page.is-minimal .hero-card {
    padding: 18px 16px;
  }
  .rank-bar-wrap {
    min-width: 0;
    flex: 1 1 100%;
  }
}

@media (max-width: 520px) {
  .identity-cluster {
    flex-wrap: wrap;
    gap: 14px;
  }
  .quick-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
