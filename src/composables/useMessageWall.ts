// src/composables/useMessageWall.ts
import { computed, ref } from 'vue'
import {
  cameraForWorldCenter,
  clampWallZoom,
  createWallNote,
  deleteWallNote,
  fetchWallOverview,
  isNoteVisibleInViewport,
  moveWallNote,
  reportWallNote,
  toggleWallNoteFeatured,
  toggleWallNoteLike,
  type CreateWallNoteReq,
  type WallCardStyle,
  type WallNoteVO,
} from '../api/messageWall'
import { HttpError } from '../api/request'

function extractErr(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

function isServiceNotReady(err: unknown): boolean {
  return err instanceof HttpError && (err.status === 404 || err.status === 502 || err.status === 503)
}

export function useMessageWall() {
  const notes = ref<WallNoteVO[]>([])
  const isAdmin = ref(false)
  const loading = ref(false)
  const errorMessage = ref<string | null>(null)
  const noticeMessage = ref<string | null>(null)
  const serviceHint = ref<string | null>(null)

  // 相机状态：camX/camY 为相对视口中心的屏幕像素偏移
  const camX = ref(0)
  const camY = ref(0)
  const zoom = ref(1)
  const isCameraAnimating = ref(false)

  // 视口尺寸（用于空间虚拟化）
  const viewportW = ref(typeof window !== 'undefined' ? window.innerWidth : 1440)
  const viewportH = ref(typeof window !== 'undefined' ? window.innerHeight : 900)

  // 空间搜索（不隐藏周围便签，只高亮并平移镜头定位）
  const searchQuery = ref('')
  const activeMatchIndex = ref(0)
  const highlightedNoteId = ref<number | null>(null)

  // 精选便签轮巡索引
  const featuredCursor = ref(0)

  let animTimer: ReturnType<typeof setTimeout> | null = null
  let noticeTimer: ReturnType<typeof setTimeout> | null = null
  let highlightTimer: ReturnType<typeof setTimeout> | null = null

  function showNotice(msg: string) {
    noticeMessage.value = msg
    if (noticeTimer) clearTimeout(noticeTimer)
    noticeTimer = setTimeout(() => {
      noticeMessage.value = null
    }, 3200)
  }

  function pulseHighlight(noteId: number) {
    highlightedNoteId.value = noteId
    if (highlightTimer) clearTimeout(highlightTimer)
    highlightTimer = setTimeout(() => {
      if (highlightedNoteId.value === noteId) highlightedNoteId.value = null
    }, 2600)
  }

  function animateCameraTo(nextCamX: number, nextCamY: number, nextZoom = zoom.value) {
    isCameraAnimating.value = true
    zoom.value = clampWallZoom(nextZoom)
    camX.value = nextCamX
    camY.value = nextCamY
    if (animTimer) clearTimeout(animTimer)
    animTimer = setTimeout(() => {
      isCameraAnimating.value = false
    }, 460)
  }

  function flyToNote(note: WallNoteVO, targetZoom?: number) {
    const z = clampWallZoom(targetZoom ?? Math.max(zoom.value, 1))
    const { camX: cx, camY: cy } = cameraForWorldCenter(note.posX, note.posY, z)
    animateCameraTo(cx, cy, z)
    pulseHighlight(note.id)
  }

  function centerOrigin() {
    animateCameraTo(0, 0, zoom.value)
  }

  function resetView() {
    animateCameraTo(0, 0, 1)
  }

  function zoomByStep(delta: number) {
    const nextZoom = clampWallZoom(zoom.value + delta)
    if (nextZoom === zoom.value) return
    const ratio = nextZoom / zoom.value
    animateCameraTo(camX.value * ratio, camY.value * ratio, nextZoom)
  }

  /** 以鼠标指针位置为锚点平滑滚轮缩放（零跳变） */
  function zoomAtClientPoint(clientX: number, clientY: number, factor: number) {
    const prevZoom = zoom.value
    const nextZoom = clampWallZoom(prevZoom * factor)
    if (nextZoom === prevZoom) return
    isCameraAnimating.value = false
    const offsetX = clientX - viewportW.value / 2
    const offsetY = clientY - viewportH.value / 2
    const ratio = nextZoom / prevZoom
    camX.value = offsetX - (offsetX - camX.value) * ratio
    camY.value = offsetY - (offsetY - camY.value) * ratio
    zoom.value = nextZoom
  }

  const featuredNotes = computed(() => notes.value.filter(n => n.featured))

  const matchedNotes = computed(() => {
    const q = searchQuery.value.trim().toLowerCase()
    if (!q) return []
    return notes.value.filter(
      n =>
        n.content.toLowerCase().includes(q) ||
        n.authorName.toLowerCase().includes(q),
    )
  })

  const visibleNotes = computed(() =>
    notes.value.filter(n =>
      isNoteVisibleInViewport(
        n.posX,
        n.posY,
        viewportW.value,
        viewportH.value,
        camX.value,
        camY.value,
        zoom.value,
      ),
    ),
  )

  function onSearchInput(val: string) {
    searchQuery.value = val
    activeMatchIndex.value = 0
    const hits = matchedNotes.value
    if (hits.length > 0 && hits[0]) {
      flyToNote(hits[0])
    }
  }

  function nextMatch() {
    const hits = matchedNotes.value
    if (hits.length === 0) return
    activeMatchIndex.value = (activeMatchIndex.value + 1) % hits.length
    const hit = hits[activeMatchIndex.value]
    if (hit) flyToNote(hit)
  }

  function prevMatch() {
    const hits = matchedNotes.value
    if (hits.length === 0) return
    activeMatchIndex.value = (activeMatchIndex.value - 1 + hits.length) % hits.length
    const hit = hits[activeMatchIndex.value]
    if (hit) flyToNote(hit)
  }

  function clearSearch() {
    searchQuery.value = ''
    activeMatchIndex.value = 0
    highlightedNoteId.value = null
  }

  function cycleFeatured() {
    const list = featuredNotes.value
    if (list.length === 0) {
      showNotice('当前还没有精选便签')
      return
    }
    const idx = featuredCursor.value % list.length
    const target = list[idx]
    if (target) {
      flyToNote(target, Math.max(zoom.value, 1.05))
      featuredCursor.value = (idx + 1) % list.length
    }
  }

  async function loadNotes() {
    loading.value = true
    errorMessage.value = null
    serviceHint.value = null
    try {
      const overview = await fetchWallOverview()
      notes.value = overview.notes
      isAdmin.value = overview.isAdmin
    } catch (err) {
      if (isServiceNotReady(err)) {
        serviceHint.value =
          '留言墙后端尚未就绪（重启 PracticeModule 后将自动建表、写入欢迎便签并开放 /practice/wall/** 接口）。'
      } else {
        errorMessage.value = extractErr(err, '加载留言墙失败')
      }
    } finally {
      loading.value = false
    }
  }

  async function postNote(req: CreateWallNoteReq): Promise<WallNoteVO> {
    const created = await createWallNote(req)
    notes.value = [created, ...notes.value]
    flyToNote(created, Math.max(zoom.value, 1))
    showNotice('你的便签已贴上留言墙 ✨')
    return created
  }

  async function repositionNote(noteId: number, posX: number, posY: number) {
    const target = notes.value.find(n => n.id === noteId)
    if (!target) return
    const prevX = target.posX
    const prevY = target.posY
    target.posX = Math.round(posX)
    target.posY = Math.round(posY)
    try {
      const updated = await moveWallNote(noteId, posX, posY)
      target.posX = updated.posX
      target.posY = updated.posY
    } catch (err) {
      target.posX = prevX
      target.posY = prevY
      errorMessage.value = extractErr(err, '移动便签失败')
    }
  }

  async function toggleLike(noteId: number) {
    const target = notes.value.find(n => n.id === noteId)
    if (!target) return
    const prevLiked = target.likedByMe
    const prevCount = target.likeCount
    target.likedByMe = !prevLiked
    target.likeCount = Math.max(0, prevCount + (target.likedByMe ? 1 : -1))
    try {
      const res = await toggleWallNoteLike(noteId)
      target.likedByMe = res.liked
      target.likeCount = res.likeCount
    } catch (err) {
      target.likedByMe = prevLiked
      target.likeCount = prevCount
      errorMessage.value = extractErr(err, '点赞操作失败')
    }
  }

  async function toggleFeatured(noteId: number, featured?: boolean, cardStyle?: WallCardStyle) {
    const updated = await toggleWallNoteFeatured(noteId, featured, cardStyle)
    const idx = notes.value.findIndex(n => n.id === noteId)
    if (idx >= 0) notes.value[idx] = updated
    showNotice(updated.featured ? '已设为 ★ 精选便签' : '已取消精选')
  }

  async function submitReport(noteId: number, reason: string) {
    const res = await reportWallNote(noteId, reason)
    const target = notes.value.find(n => n.id === noteId)
    if (target) target.reportedByMe = res.reported
    showNotice('已收到举报反馈，感谢维护社区氛围')
  }

  async function removeNote(noteId: number) {
    await deleteWallNote(noteId)
    notes.value = notes.value.filter(n => n.id !== noteId)
    showNotice('便签已撕下删除')
  }

  function adjustReplyCount(noteId: number, delta: number) {
    const target = notes.value.find(n => n.id === noteId)
    if (target) {
      target.replyCount = Math.max(0, target.replyCount + delta)
    }
  }

  return {
    notes,
    visibleNotes,
    featuredNotes,
    matchedNotes,
    isAdmin,
    loading,
    errorMessage,
    noticeMessage,
    serviceHint,
    camX,
    camY,
    zoom,
    isCameraAnimating,
    viewportW,
    viewportH,
    searchQuery,
    activeMatchIndex,
    highlightedNoteId,
    featuredCursor,
    loadNotes,
    postNote,
    repositionNote,
    toggleLike,
    toggleFeatured,
    submitReport,
    removeNote,
    adjustReplyCount,
    flyToNote,
    centerOrigin,
    resetView,
    zoomByStep,
    zoomAtClientPoint,
    onSearchInput,
    nextMatch,
    prevMatch,
    clearSearch,
    cycleFeatured,
    showNotice,
  }
}
