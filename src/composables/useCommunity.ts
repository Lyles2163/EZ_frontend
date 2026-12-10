// src/composables/useCommunity.ts
import { computed, ref } from 'vue'
import {
  checkinStudySession,
  createClassroom,
  createCommunityComment,
  createCommunityPost,
  deleteAssignment,
  deleteCommunityComment,
  deleteCommunityPost,
  fetchClassAssignments,
  fetchClassDetail,
  fetchClassesOverview,
  fetchClassLeaderboard,
  fetchCommunityPosts,
  joinClassroom,
  leaveClassroom,
  publishClassAssignment,
  removeClassMember,
  toggleCommunityPostLike,
  updateAssignmentStatus,
  updateClassMemberRole,
  type AssignmentStatus,
  type AssignmentSummaryVO,
  type ClassCardVO,
  type ClassDetailVO,
  type ClassRole,
  type CreateAssignmentReq,
  type CreateClassReq,
  type CreatePostReq,
  type LeaderboardMetric,
  type LeaderboardPeriod,
  type LeaderboardVO,
  type PostFeedScope,
  type PostVO,
} from '../api/community'
import { fetchSubjects } from '../api/practice/subject'
import type { SubjectItem } from '../api/practice/types'
import { HttpError } from '../api/request'

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message
  return fallback
}

function isServiceNotReady(err: unknown): boolean {
  return err instanceof HttpError && (err.status === 404 || err.status === 502 || err.status === 503)
}

export function useCommunity() {
  const myClasses = ref<ClassCardVO[]>([])
  const discoverClasses = ref<ClassCardVO[]>([])
  const activeClassId = ref<number | null>(null)
  const classDetail = ref<ClassDetailVO | null>(null)
  const assignments = ref<AssignmentSummaryVO[]>([])
  const leaderboard = ref<LeaderboardVO | null>(null)
  const subjects = ref<SubjectItem[]>([])

  const metric = ref<LeaderboardMetric>('drill')
  const period = ref<LeaderboardPeriod>('week')

  const postScope = ref<PostFeedScope>('all')
  const posts = ref<PostVO[]>([])
  const postsHasMore = ref(false)
  const postsNextCursor = ref<number | null>(null)

  const loadingOverview = ref(false)
  const loadingClassData = ref(false)
  const loadingLeaderboard = ref(false)
  const loadingPosts = ref(false)
  const loadingMorePosts = ref(false)

  const errorMessage = ref<string | null>(null)
  const noticeMessage = ref<string | null>(null)
  const serviceHint = ref<string | null>(null)

  let noticeTimer: ReturnType<typeof setTimeout> | null = null

  function showNotice(msg: string) {
    noticeMessage.value = msg
    if (noticeTimer) clearTimeout(noticeTimer)
    noticeTimer = setTimeout(() => {
      noticeMessage.value = null
    }, 3600)
  }

  function clearError() {
    errorMessage.value = null
  }

  const activeClass = computed<ClassCardVO | null>(() => {
    if (classDetail.value && classDetail.value.info.id === activeClassId.value) {
      return classDetail.value.info
    }
    return myClasses.value.find(c => c.id === activeClassId.value) ?? null
  })

  const isTeacher = computed(() => activeClass.value?.myRole === 'TEACHER')

  async function loadSubjectsQuietly() {
    try {
      subjects.value = await fetchSubjects()
    } catch {
      // 科目非强依赖，静默降级
    }
  }

  async function loadOverview(preferredClassId?: number | null) {
    loadingOverview.value = true
    errorMessage.value = null
    serviceHint.value = null
    try {
      const overview = await fetchClassesOverview()
      myClasses.value = overview.myClasses
      discoverClasses.value = overview.discoverClasses

      const candidate =
        preferredClassId ??
        activeClassId.value ??
        (overview.myClasses.length > 0 ? overview.myClasses[0]!.id : null)

      const valid = candidate != null && overview.myClasses.some(c => c.id === candidate)
      activeClassId.value = valid
        ? candidate
        : overview.myClasses.length > 0
          ? overview.myClasses[0]!.id
          : null

      if (activeClassId.value != null) {
        await loadActiveClassBundle(activeClassId.value)
      } else {
        classDetail.value = null
        assignments.value = []
        leaderboard.value = null
      }
    } catch (err) {
      if (isServiceNotReady(err)) {
        serviceHint.value =
          '圈子后端接口尚未就绪（PracticeModule 需重启以自动建表并上线 /practice/community/** 接口）。'
      } else {
        errorMessage.value = extractErrorMessage(err, '加载班级信息失败')
      }
    } finally {
      loadingOverview.value = false
    }
  }

  async function loadActiveClassBundle(classId: number) {
    loadingClassData.value = true
    try {
      const [detail, list, board] = await Promise.all([
        fetchClassDetail(classId),
        fetchClassAssignments(classId),
        fetchClassLeaderboard(classId, metric.value, period.value),
      ])
      if (activeClassId.value !== classId) return
      classDetail.value = detail
      assignments.value = list
      leaderboard.value = board
    } catch (err) {
      errorMessage.value = extractErrorMessage(err, '加载班级详情失败')
    } finally {
      loadingClassData.value = false
    }
  }

  async function selectClass(classId: number) {
    if (activeClassId.value === classId && classDetail.value?.info.id === classId) return
    activeClassId.value = classId
    await loadActiveClassBundle(classId)
    if (postScope.value === 'class') {
      await loadPosts(true)
    }
  }

  async function reloadLeaderboard(nextMetric?: LeaderboardMetric, nextPeriod?: LeaderboardPeriod) {
    if (nextMetric) metric.value = nextMetric
    if (nextPeriod) period.value = nextPeriod
    if (activeClassId.value == null) return
    loadingLeaderboard.value = true
    try {
      leaderboard.value = await fetchClassLeaderboard(
        activeClassId.value,
        metric.value,
        period.value,
      )
    } catch (err) {
      errorMessage.value = extractErrorMessage(err, '刷新排行榜失败')
    } finally {
      loadingLeaderboard.value = false
    }
  }

  async function reloadAssignments() {
    if (activeClassId.value == null) return
    try {
      assignments.value = await fetchClassAssignments(activeClassId.value)
    } catch (err) {
      errorMessage.value = extractErrorMessage(err, '刷新班级习题失败')
    }
  }

  async function createClass(req: CreateClassReq): Promise<ClassCardVO> {
    const created = await createClassroom(req)
    showNotice(`班级「${created.name}」创建成功，邀请码 ${created.inviteCode ?? ''}`)
    await loadOverview(created.id)
    return created
  }

  async function joinClassByCode(inviteCode: string): Promise<ClassCardVO> {
    const joined = await joinClassroom({ inviteCode })
    showNotice(`已加入班级「${joined.name}」`)
    await loadOverview(joined.id)
    return joined
  }

  async function joinPublicClass(classId: number): Promise<ClassCardVO> {
    const joined = await joinClassroom({ classId })
    showNotice(`已加入班级「${joined.name}」`)
    await loadOverview(joined.id)
    return joined
  }

  async function leaveActiveClass(): Promise<void> {
    if (activeClassId.value == null) return
    const name = activeClass.value?.name ?? '该班级'
    await leaveClassroom(activeClassId.value)
    showNotice(`已退出「${name}」`)
    activeClassId.value = null
    await loadOverview(null)
  }

  async function setMemberRole(targetUserId: number, role: ClassRole): Promise<void> {
    if (activeClassId.value == null) return
    await updateClassMemberRole(activeClassId.value, targetUserId, role)
    showNotice(role === 'TEACHER' ? '已设为班级老师' : '已设为班级学生')
    await loadActiveClassBundle(activeClassId.value)
  }

  async function kickMember(targetUserId: number): Promise<void> {
    if (activeClassId.value == null) return
    await removeClassMember(activeClassId.value, targetUserId)
    showNotice('已移出该成员')
    await loadActiveClassBundle(activeClassId.value)
  }

  async function publishAssignment(req: CreateAssignmentReq): Promise<AssignmentSummaryVO> {
    if (activeClassId.value == null) {
      throw new Error('请先选择班级')
    }
    const created = await publishClassAssignment(activeClassId.value, req)
    showNotice(`练习「${created.title}」已发布，共 ${created.questionCount} 题`)
    await Promise.all([reloadAssignments(), loadOverview(activeClassId.value)])
    return created
  }

  async function changeAssignmentStatus(assignmentId: number, status: AssignmentStatus): Promise<void> {
    await updateAssignmentStatus(assignmentId, status)
    showNotice(status === 'CLOSED' ? '练习已截止关闭' : '练习已重新开放')
    await reloadAssignments()
  }

  async function removeAssignment(assignmentId: number): Promise<void> {
    await deleteAssignment(assignmentId)
    showNotice('已删除该班级练习')
    await reloadAssignments()
  }

  async function recordStudyCheckin(durationSeconds: number, topic: string): Promise<void> {
    await checkinStudySession({
      classId: activeClassId.value,
      durationSeconds,
      topic: topic.trim() || undefined,
    })
    showNotice('学习时长打卡已记入排行榜！')
    if (activeClassId.value != null) {
      await Promise.all([reloadLeaderboard(), loadActiveClassBundle(activeClassId.value)])
    }
  }

  // ==================== 朋友圈动态 ====================

  async function loadPosts(reset = true) {
    if (reset) {
      loadingPosts.value = true
    } else {
      loadingMorePosts.value = true
    }
    try {
      const effectiveScope: PostFeedScope =
        postScope.value === 'class' && activeClassId.value != null ? 'class' : 'all'
      const feed = await fetchCommunityPosts({
        scope: effectiveScope,
        classId: effectiveScope === 'class' ? activeClassId.value : null,
        cursor: reset ? null : postsNextCursor.value,
        limit: 15,
      })
      posts.value = reset ? feed.items : [...posts.value, ...feed.items]
      postsHasMore.value = feed.hasMore
      postsNextCursor.value = feed.nextCursor
    } catch (err) {
      if (!isServiceNotReady(err)) {
        errorMessage.value = extractErrorMessage(err, '加载圈子动态失败')
      }
    } finally {
      loadingPosts.value = false
      loadingMorePosts.value = false
    }
  }

  async function setPostScope(next: PostFeedScope) {
    if (postScope.value === next) return
    postScope.value = next
    await loadPosts(true)
  }

  async function publishPost(req: CreatePostReq): Promise<PostVO> {
    const created = await createCommunityPost(req)
    posts.value = [created, ...posts.value]
    showNotice('动态已发布到学友圈')
    return created
  }

  async function removePost(postId: number): Promise<void> {
    await deleteCommunityPost(postId)
    posts.value = posts.value.filter(p => p.id !== postId)
    showNotice('动态已删除')
  }

  async function toggleLike(postId: number): Promise<void> {
    const res = await toggleCommunityPostLike(postId)
    const target = posts.value.find(p => p.id === postId)
    if (target) {
      target.likedByMe = res.liked
      target.likeCount = res.likeCount
      target.likers = res.likers
    }
  }

  async function submitComment(
    postId: number,
    content: string,
    replyToCommentId?: number | null,
  ): Promise<void> {
    const created = await createCommunityComment(postId, {
      content,
      replyToCommentId: replyToCommentId ?? null,
    })
    const target = posts.value.find(p => p.id === postId)
    if (target) {
      target.comments = [...target.comments, created]
      target.commentCount = target.comments.length
    }
  }

  async function removeComment(postId: number, commentId: number): Promise<void> {
    await deleteCommunityComment(commentId)
    const target = posts.value.find(p => p.id === postId)
    if (target) {
      target.comments = target.comments.filter(c => c.id !== commentId)
      target.commentCount = target.comments.length
    }
  }

  async function init() {
    await Promise.all([loadOverview(), loadPosts(true), loadSubjectsQuietly()])
  }

  return {
    // state
    myClasses,
    discoverClasses,
    activeClassId,
    activeClass,
    isTeacher,
    classDetail,
    assignments,
    leaderboard,
    subjects,
    metric,
    period,
    postScope,
    posts,
    postsHasMore,
    loadingOverview,
    loadingClassData,
    loadingLeaderboard,
    loadingPosts,
    loadingMorePosts,
    errorMessage,
    noticeMessage,
    serviceHint,
    // actions
    init,
    clearError,
    showNotice,
    loadOverview,
    loadActiveClassBundle,
    selectClass,
    reloadLeaderboard,
    reloadAssignments,
    createClass,
    joinClassByCode,
    joinPublicClass,
    leaveActiveClass,
    setMemberRole,
    kickMember,
    publishAssignment,
    changeAssignmentStatus,
    removeAssignment,
    recordStudyCheckin,
    loadPosts,
    setPostScope,
    publishPost,
    removePost,
    toggleLike,
    submitComment,
    removeComment,
  }
}
