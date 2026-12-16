<script setup lang="ts">
/**
 * 桌宠挂件：用 iframe 嵌入 dsh-pet 的浏览器渲染页（public/PetWidget），
 * 渲染页内部通过 vite 代理 /pet -> dsh-pet 独立模式服务调用 HTTP API，
 * 并监听 petBus 事件，在业务节点让宠物说话 / 播动画 / 切换工作状态。
 */
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fetchFocusDistribution, formatFocusDurationZh, todayIsoDate } from '../api/focusStats'
import { usePetAiChat, type PetChatAnchor } from '../composables/usePetAiChat'
import { resolvePetSizeScale, usePetSize, type PetSizePreset } from '../composables/usePetSize'
import * as pet from '../services/petApi'
import { petBus } from '../services/petBus'
import type { WorkState } from '../services/petApi'
import { useAuthStore } from '../stores/auth'
import { useStudyPlanStore } from '../stores/studyPlan'
import { computeRemainingMs, formatCountdownClock } from '../stores/studyPlanEngine'
import PetChatPopover from './PetChatPopover.vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  /** 默认宠物 id。dsh-pet 默认配置里是 "main"。 */
  petId?: string
  /** iframe 地址，默认走 dev 代理。 */
  src?: string
}>(), {
  petId: 'main',
  src: '/PetWidget/index.html',
})

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const studyPlanStore = useStudyPlanStore()
const { petSize, petHidden, syncPetSizeFromWidget, syncPetHiddenFromWidget } = usePetSize()
const ready = ref(false)
const frameRef = ref<HTMLIFrameElement | null>(null)

const petChat = usePetAiChat({
  getToken: () => auth.token,
  isLoggedIn: () => auth.isLoggedIn,
  callbacks: {
    onThinking: () => {
      void setWorkStatus('thinking', '正在思考你的问题…')
    },
    onReplied: (excerpt) => {
      void clearWorkStatus().then(() => say(excerpt, { duration: 7500 }))
    },
    onError: (msg) => {
      void setWorkStatus('error', `AI 对话出错：${msg.slice(0, 26)}`)
    },
    onStopped: () => {
      void clearWorkStatus()
    },
  },
})

function openFullAiChat(): void {
  petChat.closePopover()
  if (route.path !== '/ai') void router.push('/ai')
}

function goLoginForPetChat(): void {
  petChat.closePopover()
  if (route.path !== '/login') {
    void router.push({ path: '/login', query: { redirect: route.fullPath } })
  }
}

// 首次加载时按持久化状态拼入初始 query，后续尺寸切换与精灵球收放均走 postMessage 零刷新实时驱动
const initialPreset = petSize.value
const iframeSrc = props.src.includes('?')
  ? props.src
  : `${props.src}?sizePreset=${initialPreset}&sizeScale=${resolvePetSizeScale(initialPreset)}&hidden=${petHidden.value ? '1' : '0'}`

function pushSizePresetToFrame(preset: PetSizePreset): void {
  const win = frameRef.value?.contentWindow
  if (!win) return
  try {
    win.postMessage({ source: 'ez-host', action: 'set-pet-size', preset }, '*')
  } catch {
    /* iframe 尚未就绪 */
  }
}

function pushHiddenToFrame(hidden: boolean): void {
  const win = frameRef.value?.contentWindow
  if (!win) return
  try {
    win.postMessage({ source: 'ez-host', action: 'set-pet-hidden', hidden }, '*')
  } catch {
    /* iframe 尚未就绪 */
  }
}

function onLoad(): void {
  ready.value = true
  pushSizePresetToFrame(petSize.value)
}

watch(petHidden, (hidden) => {
  if (hidden) petChat.closePopover()
  if (ready.value) pushHiddenToFrame(hidden)
})

watch(
  () => auth.token,
  () => {
    petChat.clearForAuthChange()
  },
)

watch(petSize, (next) => {
  if (ready.value) pushSizePresetToFrame(next)
})

type BubbleOptions = Omit<import('../services/petApi').BroadcastOptions, 'text'>

/* ─── 对外暴露的联动方法（pet-server 离线或重启时静默吞掉网络错，不抛未捕获异常） ─── */

async function say(text: string, opts: BubbleOptions = {}): Promise<void> {
  if (petHidden.value || !ready.value) return
  try {
    await pet.say(props.petId, text, opts)
  } catch {
    /* pet-server 未就绪 */
  }
}

async function playAnimation(name: string, facing?: 'left' | 'right'): Promise<void> {
  if (petHidden.value || !ready.value) return
  try {
    await pet.playAnimation(props.petId, name, facing)
  } catch {
    /* pet-server 未就绪 */
  }
}

async function sayWithAnim(text: string, animName: string, opts: BubbleOptions = {}): Promise<void> {
  if (petHidden.value || !ready.value) return
  try {
    await pet.sayWithAnim(props.petId, text, animName, opts)
  } catch {
    /* pet-server 未就绪 */
  }
}

async function setWorkStatus(state: WorkState, task?: string): Promise<void> {
  if (petHidden.value || !ready.value) return
  try {
    await pet.setWorkStatus(state, task)
  } catch {
    /* pet-server 未就绪 */
  }
}

async function clearWorkStatus(): Promise<void> {
  if (petHidden.value || !ready.value) return
  try {
    await pet.clearWorkStatus()
  } catch {
    /* pet-server 未就绪 */
  }
}

/** 查 EZ-Up 后端今日专注学习统计并由桌宠播报（替代独立模式不可用的余额查询）。 */
async function reportTodayStudyStats(): Promise<void> {
  if (!auth.isLoggedIn) {
    await say('先登录账号，我才能帮你查今日学习统计呀~', { duration: 6000 })
    return
  }
  try {
    const data = await fetchFocusDistribution({ rangeType: 'day', date: todayIsoDate() })
    if (!data || data.totalDurationSeconds <= 0) {
      await say('今天还没有专注学习记录呢，快去刷几道题或开启专注吧~', { duration: 7000 })
      return
    }
    const top = data.slices?.[0]
    const total = formatFocusDurationZh(data.totalDurationSeconds)
    const detail = top ? `，投入最多的是「${top.topic}」` : ''
    await say(`今日已专注 ${total}（共 ${data.totalSessions} 次）${detail}，继续加油~`, { duration: 8000 })
  } catch {
    await say('学习统计暂时拉取失败了，稍后再试试吧~', { duration: 6000 })
  }
}

defineExpose({
  say,
  playAnimation,
  sayWithAnim,
  setWorkStatus,
  clearWorkStatus,
})

/* ─── 点击穿透：整屏 iframe 只在光标落到宠物（或它自己的浮层）上时才接管鼠标 ─── */

/** 渲染页报上来的「需要鼠标的矩形」，视口坐标 —— iframe 铺满视口，故与宿主 clientX/Y 同系 */
let rects: Array<{ x: number; y: number; width: number; height: number }> = []
/** 宠物正握着输入：拖拽中、右键菜单/对话/待办开着 —— 这段时间整窗保持接管 */
let busy = false
let hovering = false

function setPointerMode(auto: boolean): void {
  const f = frameRef.value
  if (!f) return
  const next = auto ? 'auto' : 'none'
  if (f.style.pointerEvents !== next) f.style.pointerEvents = next
}

function onWindowMove(e: MouseEvent): void {
  if (busy) return setPointerMode(true)
  hovering = rects.some(
    (r) => e.clientX >= r.x && e.clientX <= r.x + r.width && e.clientY >= r.y && e.clientY <= r.y + r.height,
  )
  setPointerMode(hovering)
}

/**
 * 渲染页报来的状态。rects = 需要鼠标的矩形（宠物命中盒 + 它的菜单/对话/待办），
 * busy = 它正握着输入（拖拽中、浮层开着），hover = 光标在不在这些矩形里。
 *
 * 交接是双向的：整窗穿透时宿主自己按 rects 判「该不该把鼠标给出去」；一旦给出去，
 * 子文档就吞掉 mousemove，宿主再也收不到移动事件，收回只能听渲染页报的 hover。
 */
function onWindowBlur(): void {
  hovering = false
  setPointerMode(busy)
}

function onPetMessage(ev: MessageEvent): void {
  const d = ev.data as {
    source?: string
    action?: string
    preset?: string
    hidden?: boolean
    anchor?: PetChatAnchor
    busy?: boolean
    hover?: boolean
    rects?: typeof rects
  } | null
  if (!d || d.source !== 'dsh-pet') return
  if (d.action === 'size-preset-changed' && d.preset) {
    syncPetSizeFromWidget(d.preset)
    return
  }
  if (d.action === 'hidden-changed' && typeof d.hidden === 'boolean') {
    syncPetHiddenFromWidget(d.hidden)
    return
  }
  if (d.action === 'open-pet-chat') {
    hovering = false
    busy = false
    setPointerMode(false)
    const raw = d.anchor
    const parsedAnchor: PetChatAnchor | null =
      raw &&
      typeof raw.x === 'number' &&
      typeof raw.y === 'number' &&
      typeof raw.width === 'number' &&
      typeof raw.height === 'number'
        ? raw
        : null
    if (petChat.open.value) {
      petChat.closePopover()
    } else {
      petChat.openPopover(parsedAnchor)
      if (!auth.isLoggedIn) {
        void say('先登录账号，我就能接入你的 AI 服务陪你聊天啦~', { duration: 5500 })
      }
    }
    return
  }
  if (d.action === 'open-ai-settings') {
    hovering = false
    busy = false
    setPointerMode(false)
    void router.push('/ai/settings')
    return
  }
  if (d.action === 'study-stats') {
    void reportTodayStudyStats()
    return
  }
  if (d.action === 'study-plan') {
    hovering = false
    busy = false
    setPointerMode(false)
    const nearest = studyPlanStore.runningPlans[0]
    studyPlanStore.openModal(nearest ? { planId: nearest.id } : {})
    if (nearest && nearest.status === 'running') {
      const clock = formatCountdownClock(computeRemainingMs(nearest.endAt, Date.now()))
      void say(`计划「${nearest.title}」正在进行中，还剩 ${clock}，加油！`, { duration: 5000 })
    }
    return
  }
  if (Array.isArray(d.rects)) rects = d.rects
  if (typeof d.busy === 'boolean') busy = d.busy
  if (typeof d.hover === 'boolean') hovering = d.hover // 覆盖宿主那份陈旧值
  setPointerMode(busy || hovering)
}

/* ─── 监听业务事件 ─── */

const offs: Array<() => void> = []

onMounted(() => {
  window.addEventListener('mousemove', onWindowMove, true)
  window.addEventListener('blur', onWindowBlur)
  document.addEventListener('mouseleave', onWindowBlur)
  window.addEventListener('message', onPetMessage)
  offs.push(
    petBus.on('chat:thinking', () => {
      void setWorkStatus('thinking')
    }),
    petBus.on('chat:done', () => {
      // 终态 workStatus 气泡优先级高于 whisper；直接把评语放进 task，避免两条气泡互盖
      void setWorkStatus('success', '回答完啦，主人看看满意不~')
    }),
    petBus.on('chat:error', (msg) => {
      void setWorkStatus('error', `哎呀出错了：${String(msg).slice(0, 30)}`)
    }),
    petBus.on('answer:submitting', () => {
      void setWorkStatus('working', '判题中...')
    }),
    petBus.on('answer:correct', () => {
      // 先清掉常驻「判题中...」，再播开心动画 + 鼓励气泡，避免终态工作气泡覆盖自定义台词
      void clearWorkStatus().then(() =>
        sayWithAnim('答对啦！主人真棒~', '点击回应-开心跃动', { duration: 5000 }),
      )
    }),
    petBus.on('answer:wrong', () => {
      void clearWorkStatus().then(() =>
        sayWithAnim('没关系，再看看解析~', '工作状态-垂头叹气冒汗', { duration: 5000 }),
      )
    }),
    petBus.on('say', (text, opts) => {
      void say(String(text), opts as BubbleOptions | undefined)
    }),
    petBus.on('work-status', (state, task) => {
      void setWorkStatus(state as WorkState, task as string | undefined)
    }),
    petBus.on('work-status:clear', () => {
      void clearWorkStatus()
    }),
    petBus.on('plan:started', (title, endLabel) => {
      const label = `计划：${String(title).slice(0, 14)} · 截至 ${String(endLabel)}`
      void setWorkStatus('working', label)
      void say(`计划「${String(title)}」启动啦，我会在 ${String(endLabel)} 提醒你！`, { duration: 4800 })
    }),
    petBus.on('plan:due', (title) => {
      void clearWorkStatus().then(() =>
        sayWithAnim(
          `时间到啦！计划「${String(title)}」到结束时间了，快来做自我评价与复盘吧~`,
          '点击回应-开心跃动',
          { duration: 7000 },
        ),
      )
    }),
    petBus.on('plan:completed', (title) => {
      void clearWorkStatus().then(() =>
        sayWithAnim(
          `太棒了！计划「${String(title)}」复盘归档完成，继续保持节奏~`,
          '点击回应-开心跃动',
          { duration: 6000 },
        ),
      )
    }),
    petBus.on('plan:clear', () => {
      void clearWorkStatus()
    }),
  )
})

onUnmounted(() => {
  petChat.stop()
  window.removeEventListener('mousemove', onWindowMove, true)
  window.removeEventListener('blur', onWindowBlur)
  document.removeEventListener('mouseleave', onWindowBlur)
  window.removeEventListener('message', onPetMessage)
  for (const off of offs) off()
  offs.length = 0
  void pet.clearWorkStatus().catch(() => undefined)
})
</script>

<template>
  <iframe
    ref="frameRef"
    v-bind="$attrs"
    :src="iframeSrc"
    class="pet-widget"
    frameborder="0"
    allow="autoplay; fullscreen"
    @load="onLoad"
  />
  <Teleport to="body">
    <PetChatPopover
      :open="petChat.open.value"
      :anchor="petChat.anchor.value"
      :is-logged-in="auth.isLoggedIn"
      :models="petChat.models.value"
      :selected-model-key="petChat.selectedModelKey.value"
      :catalog-loading="petChat.catalogLoading.value"
      :catalog-error="petChat.catalogError.value"
      :use-rag="petChat.useRag.value"
      :turns="petChat.turns.value"
      :sending="petChat.sending.value"
      :error-text="petChat.errorText.value"
      @close="petChat.closePopover()"
      @send="(text) => void petChat.send(text)"
      @stop="petChat.stop()"
      @reset="petChat.resetConversation()"
      @update:selected-model-key="(key) => (petChat.selectedModelKey.value = key)"
      @update:use-rag="(val) => (petChat.useRag.value = val)"
      @open-full-chat="openFullAiChat"
      @go-login="goLoginForPetChat"
    />
  </Teleport>
</template>

<style scoped>
.pet-widget {
  /* 整屏活动区：iframe 视口就是桌宠的「屏幕」，宠物在里面角落定位、走位漫游、拖到任意位置。
     空白处不拦点击，接管/交还见下面的 onWindowMove 与 onPetMessage。 */
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  background: transparent;
  /* 宿主页 [data-theme=dark] 的 color-scheme 会继承到 iframe 元素上；子文档是 normal 时
     Chromium 会把整块画布刷成不透明白（实测 frame=dark + child=normal → #fff，其余组合都透明）。
     钉成 normal 才真透明，浅色主题下同样不受影响。 */
  color-scheme: normal;
  border: none;
  z-index: 9999;
  /* 默认整窗穿透：iframe 元素只要可命中，它盖住的区域就拿不到宿主页的点击（子文档 body 关掉
     pointer-events 也只是把事件退回 iframe 元素本身）。光标进宠物矩形时由 onWindowMove 翻成 auto。 */
  pointer-events: none;
}
</style>
