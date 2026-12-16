import { onBeforeUnmount, onMounted, type Ref } from 'vue'

export function clamp01(value: number): number {
  if (value <= 0) return 0
  if (value >= 1) return 1
  return value
}

export function clampRange(value: number, min: number, max: number): number {
  if (value <= min) return min
  if (value >= max) return max
  return value
}

export function easeOutCubic(t: number): number {
  const c = clamp01(t)
  const inv = 1 - c
  return 1 - inv * inv * inv
}

export function easeOutQuart(t: number): number {
  const c = clamp01(t)
  const inv = 1 - c
  return 1 - inv * inv * inv * inv
}

export function easeOutQuint(t: number): number {
  const c = clamp01(t)
  const inv = 1 - c
  return 1 - inv * inv * inv * inv * inv
}

export function smoothstep(t: number): number {
  const c = clamp01(t)
  return c * c * (3 - 2 * c)
}

/**
 * 单向进入进度曲线：根据元素顶部距视口顶部的距离计算 [0, 1]
 */
export function computeSectionReveal(rectTop: number, viewportHeight: number): number {
  const vh = Math.max(1, viewportHeight)
  const startY = vh * 0.94
  const endY = vh * 0.36
  const raw = clamp01((startY - rectTop) / Math.max(1, startY - endY))
  return Number(easeOutCubic(raw).toFixed(4))
}

/**
 * 双向视口包络显影与复原曲线：
 * - 向下滚入时（rectTop 从 vh*0.94 上移到 vh*0.36）：0 -> 1 渐进显影；
 * - 反向往回滚出视口底部时：1 -> 0 平滑复原归位；
 * - 继续向上滚离视口顶部边缘时（rectBottom 从 vh*0.34 上移到 vh*0.04）：1 -> 0 平滑收敛淡出。
 */
export function computeViewportEnvelopeReveal(
  rectTop: number,
  rectBottom: number,
  viewportHeight: number,
): number {
  const vh = Math.max(1, viewportHeight)
  const enter = computeSectionReveal(rectTop, vh)
  if (enter <= 0) return 0

  const topFadeStart = vh * 0.34
  const topFadeEnd = vh * 0.04
  const exitRaw = clamp01((rectBottom - topFadeEnd) / Math.max(1, topFadeStart - topFadeEnd))
  const exit = easeOutCubic(exitRaw)

  return Number(Math.min(enter, exit).toFixed(4))
}

/**
 * 基于章节总包络进度计算第 index 个子元素的错峰渐进显影/复原进度 [0, 1]
 */
export function computeStaggeredReveal(
  sectionProgress: number,
  index: number,
  total: number,
): number {
  const p = clamp01(sectionProgress)
  if (p <= 0) return 0
  if (p >= 1) return 1

  const safeTotal = Math.max(1, total)
  const safeIndex = Math.min(Math.max(0, index), safeTotal - 1)
  const maxDelay = 0.42
  const delay = safeTotal === 1 ? 0 : (safeIndex / (safeTotal - 1)) * maxDelay
  const span = 1 - maxDelay
  const local = clamp01((p - delay) / span)
  return Number(easeOutCubic(local).toFixed(4))
}

/**
 * 计算元素中心穿越视口的连续视差旅行值 [-1, 1]：
 * - 刚从视口底部进入时趋近 -1；
 * - 元素中心抵达视口中线时为 0；
 * - 离开视口顶部时趋近 +1；
 * 严格单调可逆：向下滑 (-1 -> +1)，向上滑 (+1 -> -1)。
 */
export function computeScrollTravel(
  rectTop: number,
  rectHeight: number,
  viewportHeight: number,
): number {
  const vh = Math.max(1, viewportHeight)
  const h = Math.max(1, rectHeight)
  const centerY = rectTop + h * 0.5
  const span = (vh + h) * 0.5
  const raw = (vh * 0.5 - centerY) / Math.max(1, span)
  return Number(clampRange(raw, -1, 1).toFixed(4))
}

/**
 * 章节连续推进进度 [0, 1]（用于将章节滚过视口的过程映射为步骤索引或平滑连续态）：
 * - 当章节顶部到达视口中部（vh * 0.5）前为 0；
 * - 随章节持续上移直至接近底部离场区间（vh * 0.5 - max(1, rectHeight)）平滑递增至 1。
 */
export function computeSectionScrubProgress(
  rectTop: number,
  rectHeight: number,
  viewportHeight: number,
): number {
  const vh = Math.max(1, viewportHeight)
  const startY = vh * 0.5
  const span = Math.max(1, rectHeight)
  const raw = clamp01((startY - rectTop) / span)
  return Number(raw.toFixed(4))
}

/**
 * 将 [0, 1] 连续滚动进度稳定映射为 [0, total - 1] 的离散步骤索引（双向可逆）。
 */
export function resolveScrollStepIndex(progress: number, total: number): number {
  const safeTotal = Math.max(1, Math.floor(total))
  const p = clamp01(progress)
  return Math.min(safeTotal - 1, Math.floor(p * safeTotal))
}

/**
 * 首屏 Hero 离场/归位双向进度 [0, 1]：
 * - scrollY = 0 时为 0（完整居中呈现）
 * - 向下滚出首屏时平滑递增至 1，上滑回顶部时同步复原归零。
 */
export function computeHeroExitProgress(scrollY: number, viewportHeight: number): number {
  const vh = Math.max(1, viewportHeight)
  const raw = clamp01(scrollY / Math.max(1, vh * 0.74))
  return Number(smoothstep(raw).toFixed(4))
}

export type AppleMotionRole =
  | 'divider'
  | 'eyebrow'
  | 'headline'
  | 'lead'
  | 'stage'
  | 'stage-drop'
  | 'split-left'
  | 'split-right'
  | 'card'
  | 'step'
  | 'ambient'
  | 'footer'

export type AppleTriggerMode = 'default' | 'center' | 'footer'

export interface MotionTargetMetrics {
  enter: number
  presence: number
  travel: number
}

export interface MotionVisualStyle {
  opacity: number
  transform: string
  dockOpacity?: number
}

/**
 * 计算单个元素在视口内的独立双向进入/离场/连续视差指标：
 * - 'default'：常规平滑入场（顶部进入视口下部即开始浮现）；
 * - 'center'：中心汇聚触发（等待元素几何中心推进到屏幕下半区至正中央 [1.06vh -> 0.50vh] 区间，
 *   让用户在视线正中完整欣赏大幅度左右下方汇聚动画，反向滚回时同步撤出）；
 * - 'footer'：底部页脚专用可达阈值，确保滚至页底能 100% 落位。
 */
export function computeElementMetrics(
  elTop: number,
  elHeight: number,
  viewportHeight: number,
  modeOrFooter: AppleTriggerMode | boolean = 'default',
): MotionTargetMetrics {
  const mode: AppleTriggerMode =
    typeof modeOrFooter === 'boolean' ? (modeOrFooter ? 'footer' : 'default') : modeOrFooter
  const vh = Math.max(1, viewportHeight)
  const h = Math.max(1, elHeight)
  const elBottom = elTop + h

  let enter: number
  if (mode === 'footer') {
    const enterStart = vh * 1.04
    const enterEnd = vh * 0.78
    const enterRaw = clamp01((enterStart - elTop) / Math.max(1, enterStart - enterEnd))
    enter = easeOutQuart(enterRaw)
  } else if (mode === 'center') {
    // 中心汇聚区间：拉宽至 [0.96vh -> 0.36vh] 并采用单层 smoothstep，避免双重 easeOut 导致前段瞬间弹开
    const anchorY = elTop + Math.min(h, vh * 0.6) * 0.5
    const enterStart = vh * 0.96
    const enterEnd = vh * 0.36
    const enterRaw = clamp01((enterStart - anchorY) / Math.max(1, enterStart - enterEnd))
    enter = smoothstep(enterRaw)
  } else {
    const enterStart = vh * 0.96
    const enterEnd = vh * 0.44
    const enterRaw = clamp01((enterStart - elTop) / Math.max(1, enterStart - enterEnd))
    enter = easeOutQuart(enterRaw)
  }

  let exit = 1
  if (mode !== 'footer') {
    const exitStart = mode === 'center' ? vh * 0.28 : vh * 0.24
    const exitEnd = -Math.min(h * 0.22, vh * 0.14)
    const exitRaw = clamp01((elBottom - exitEnd) / Math.max(1, exitStart - exitEnd))
    exit = easeOutCubic(exitRaw)
  }

  const presence = Math.min(enter, exit)
  const travel = computeScrollTravel(elTop, h, vh)

  return {
    enter: Number(enter.toFixed(4)),
    presence: Number(presence.toFixed(4)),
    travel,
  }
}

/**
 * 根据视口宽度收敛水平入场位移系数，避免平板/手机窄屏下大幅横滑产生侧边裁切或不适。
 */
export function computeMotionScaleForViewport(viewportWidth: number): number {
  if (!Number.isFinite(viewportWidth) || viewportWidth >= 960) return 1
  if (viewportWidth >= 640) return 0.45
  return 0.2
}

/**
 * 纯函数：将双向滚动进度 + 连续视差映射为纯 GPU 合成层样式（仅 transform / opacity）。
 * `deckOffsetX` 专供 `'card'` 卡堆发牌模式使用，表示该卡槽位中心到中央主卡中心的水平像素偏移。
 * `horizontalScale` 在窄屏视口按比例收敛左右横移幅度。
 */
export function computeAppleMotionStyle(
  role: AppleMotionRole,
  metrics: MotionTargetMetrics,
  index = 0,
  total = 1,
  deckOffsetX?: number,
  horizontalScale = 1,
): MotionVisualStyle {
  const { enter, presence, travel } = metrics
  const inv = 1 - presence
  const centerFocus = 1 - Math.abs(travel)
  const hScale = Number.isFinite(horizontalScale) ? clamp01(horizontalScale) : 1

  switch (role) {
    case 'divider': {
      const sx = 0.06 + 0.94 * enter
      const opacity = 0.1 + 0.9 * presence
      return {
        opacity,
        transform: `scale3d(${sx.toFixed(4)}, 1, 1)`,
      }
    }

    case 'eyebrow': {
      const y = inv * 22 - travel * 6
      return {
        opacity: presence,
        transform: `translate3d(0, ${y.toFixed(2)}px, 0)`,
      }
    }

    case 'headline': {
      const y = inv * 38 - travel * 11
      const s = 0.95 + 0.05 * presence
      return {
        opacity: presence,
        transform: `translate3d(0, ${y.toFixed(2)}px, 0) scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`,
      }
    }

    case 'lead': {
      const y = inv * 28 - travel * 7
      return {
        opacity: presence,
        transform: `translate3d(0, ${y.toFixed(2)}px, 0)`,
      }
    }

    case 'stage': {
      // 重型画布容器仅使用纯 translate3d + scale3d（不叠父级 perspective），避免内部 Canvas/WebGL 重光栅化
      const y = inv * 52 - travel * 16
      const s = 0.92 + 0.08 * presence + centerFocus * 0.012
      return {
        opacity: 0.04 + 0.96 * presence,
        transform: `translate3d(0, ${y.toFixed(2)}px, 0) scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`,
      }
    }

    case 'stage-drop': {
      // 第五幕 3D 挂牌：顺应悬垂物理直觉，下滑时自上方垂落入画，上滑时轻盈收回
      const y = -inv * 56 - travel * 14
      const s = 0.9 + 0.1 * presence
      return {
        opacity: 0.06 + 0.94 * presence,
        transform: `translate3d(0, ${y.toFixed(2)}px, 0) scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`,
      }
    }

    case 'split-left': {
      // 苹果大片级左翼分镜：从左下方大幅斜向滑入汇聚，阅读中与右翼保持柔和反视差
      const x = -inv * 112 * hScale
      const y = inv * 84 - travel * 16
      const ry = inv * 7 * hScale
      const s = 0.84 + 0.16 * presence
      return {
        opacity: presence,
        transform: `perspective(1200px) translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotateY(${ry.toFixed(2)}deg) scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`,
      }
    }

    case 'split-right': {
      // 苹果大片级右翼分镜：从右下方大幅斜向滑入汇聚，反向滚动同步舒展撤回
      const x = inv * 112 * hScale
      const y = inv * 92 + travel * 12
      const ry = -inv * 7 * hScale
      const s = 0.85 + 0.15 * presence
      return {
        opacity: presence,
        transform: `perspective(1200px) translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotateY(${ry.toFixed(2)}deg) scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`,
      }
    }

    case 'card': {
      // 奢华实体卡堆抽牌展开 / 回滚收拢归堆编排：
      // - 初始态（presence=0）：三张卡叠放于正中槽位（中卡居顶，左/右卡各错开 ±14px 与 ±5° 探边），真实呈现卡堆厚度；
      // - 发牌段（presence 0 -> 1）：整堆轻盈抬起微扇，随后左卡、右卡先后沿柔和上弧线（sin 弧高 28px + 轻微 3D 翻角）
      //   自顶卡背后丝滑抽出并磁吸落位到三列，底座栏在卡片即将落定（spread 0.62 -> 0.98）时优雅浮现；
      // - 反向回滚：底座先淡出，左右两卡沿原弧线平滑收回顶卡下方重新合拢成卡堆。
      const safeTotal = Math.max(1, total)
      const mid = (safeTotal - 1) / 2
      const dir = index - mid
      const absDir = Math.abs(dir)
      // 未传入实测水平间距时（单测/兜底）按三列基准间距 360px 向中心收拢
      const resolvedDeckX = deckOffsetX !== undefined ? deckOffsetX : -dir * 360

      // 顶卡（中卡）平稳抬升定锚；左卡先抽（0.06 -> 0.86）、右卡紧随（0.18 -> 1.00），
      // 配合单层 smoothstep，避免前段瞬时弹开，呈现清晰从容的「逐张抽牌」韵律
      const dealStart = absDir === 0 ? 0 : dir < 0 ? 0.06 : 0.18
      const dealEnd = absDir === 0 ? 0.88 : dir < 0 ? 0.86 : 1
      const dealSpan = Math.max(0.01, dealEnd - dealStart)
      const spread = smoothstep(clamp01((presence - dealStart) / dealSpan))
      const rest = 1 - spread

      // 起手位置：中心叠放 + 微量扇形探边（±14px），让用户未展开前一眼看出是一叠三张卡
      const peekX = absDir === 0 ? 0 : dir * 14
      const stackY = absDir === 0 ? 22 : dir < 0 ? 34 : 46
      const startX = resolvedDeckX + peekX

      const arcLift = absDir === 0 ? 0 : -Math.sin(Math.PI * spread) * 28
      const liveParallax = -travel * (10 - absDir * 4) * spread
      const x = startX * rest
      const y = stackY * rest + arcLift + liveParallax

      // 旋转：卡堆状态微倾 ±5°，抽牌瞬间微扇至 ±8° 再磁吸归零；抽牌弧中段带柔和 3D 视角偏转
      const fanPeek = absDir === 0 ? 0 : Math.sin(Math.PI * clamp01(presence * 1.35)) * rest * 3.2
      const rz = dir * (5 * rest + fanPeek)
      const ry = absDir === 0 ? 0 : -dir * Math.sin(Math.PI * spread) * 11

      const baseScale = absDir === 0 ? 0.91 : dir < 0 ? 0.87 : 0.83
      const s = baseScale + (1 - baseScale) * spread + (absDir === 0 ? centerFocus * 0.01 * spread : 0)

      // 离场（向上滚出屏幕顶边）时柔和淡隐，而在下方卡堆待发态保持清晰实感（0.94 / 0.84 / 0.74）
      const stackBaseOpacity = absDir === 0 ? 0.94 : dir < 0 ? 0.84 : 0.74
      const exitFade = travel > 0.35 ? clamp01(presence * 1.25) : 1
      const opacity = (stackBaseOpacity + (1 - stackBaseOpacity) * spread) * exitFade
      const dockOpacity = smoothstep(clamp01((spread - 0.62) / 0.36)) * exitFade

      return {
        opacity,
        dockOpacity,
        transform: `perspective(1200px) translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`,
      }
    }

    case 'step': {
      // 第四幕与第三幕逐项错峰步骤：自左下方大幅滑入，上滑同步可逆退场
      const microDelay = Math.min(0.16, index * 0.045)
      const p = easeOutCubic(clamp01((presence - microDelay) / Math.max(0.01, 1 - microDelay)))
      const stepInv = 1 - p
      const x = -stepInv * 96 * hScale
      const y = stepInv * 68 - travel * (6 + index * 2)
      const s = 0.91 + 0.09 * p
      return {
        opacity: Math.min(1, p * 1.15),
        transform: `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`,
      }
    }

    case 'ambient': {
      const x = travel * 42
      const y = -travel * 58
      const s = 0.9 + centerFocus * 0.16
      const opacity = 0.34 + 0.66 * Math.max(0, 1 - Math.abs(travel) * 0.78)
      return {
        opacity,
        transform: `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`,
      }
    }

    case 'footer': {
      const footInv = 1 - enter
      const y = footInv * 30
      const s = 0.968 + 0.032 * enter
      return {
        opacity: 0.1 + 0.9 * enter,
        transform: `translate3d(0, ${y.toFixed(2)}px, 0) scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`,
      }
    }
  }
}

/* ==========================================================================
   统一单通道 RAF 阻尼调度引擎（不劫持原生滚动，仅对视觉动画做临界阻尼平滑）
   ========================================================================== */

interface EngineSubscriber {
  read(vh: number, scrollY: number, docHeight: number): void
  step(alpha: number, slowAlpha: number, immediate: boolean): boolean
}

const engineSubscribers = new Set<EngineSubscriber>()
let engineRaf = 0
let engineListening = false
let lastFrameTime = 0
let needsRead = true

function stepEngine(now: number) {
  engineRaf = 0
  if (typeof window === 'undefined' || engineSubscribers.size === 0) return

  const dt = lastFrameTime ? Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000)) : 1 / 60
  lastFrameTime = now

  // 1) 集中读取几何信息（每章节仅 1 次 getBoundingClientRect，零强制同步回流）
  if (needsRead) {
    needsRead = false
    const vh = window.innerHeight || 800
    const scrollY = window.scrollY || window.pageYOffset || 0
    const docHeight = document.documentElement?.scrollHeight || vh
    for (const sub of engineSubscribers) {
      sub.read(vh, scrollY, docHeight)
    }
  }

  // 2) 集中步进临界阻尼平滑并直接写入叶子节点 transform / opacity（零子树 CSS 变量重算）
  // 普通排版元素保持轻快跟手（13.5），实体卡堆抽牌使用更有分量感的慢阻尼（5.0）营造丝绒滑出质感
  const alpha = 1 - Math.exp(-dt * 13.5)
  const slowAlpha = 1 - Math.exp(-dt * 5.0)
  let anyActive = false
  for (const sub of engineSubscribers) {
    if (sub.step(alpha, slowAlpha, false)) anyActive = true
  }

  if (anyActive || needsRead) {
    engineRaf = window.requestAnimationFrame(stepEngine)
  } else {
    lastFrameTime = 0
  }
}

function wakeEngine(forceRead = true) {
  if (typeof window === 'undefined') return
  if (forceRead) needsRead = true
  if (engineRaf) return
  lastFrameTime = 0
  engineRaf = window.requestAnimationFrame(stepEngine)
}

function onGlobalScrollOrResize() {
  wakeEngine(true)
}

function attachEngine() {
  if (engineListening || typeof window === 'undefined') return
  engineListening = true
  window.addEventListener('scroll', onGlobalScrollOrResize, { passive: true })
  window.addEventListener('resize', onGlobalScrollOrResize, { passive: true })
}

function detachEngineIfEmpty() {
  if (!engineListening || engineSubscribers.size > 0 || typeof window === 'undefined') return
  engineListening = false
  if (engineRaf) {
    window.cancelAnimationFrame(engineRaf)
    engineRaf = 0
  }
  lastFrameTime = 0
  window.removeEventListener('scroll', onGlobalScrollOrResize)
  window.removeEventListener('resize', onGlobalScrollOrResize)
}

interface TrackedMotionNode {
  el: HTMLElement
  dockEl: HTMLElement | null
  role: AppleMotionRole
  triggerMode: AppleTriggerMode
  index: number
  total: number
  relTop: number
  relLeft: number
  width: number
  height: number
  deckOffsetX: number
  curEnter: number
  curPresence: number
  curTravel: number
  tgtEnter: number
  tgtPresence: number
  tgtTravel: number
  lastTransform: string
  lastOpacity: string
  lastDockOpacity: string
}

const VALID_ROLES = new Set<AppleMotionRole>([
  'divider',
  'eyebrow',
  'headline',
  'lead',
  'stage',
  'stage-drop',
  'split-left',
  'split-right',
  'card',
  'step',
  'ambient',
  'footer',
])

function resolveRelativeTop(el: HTMLElement, ancestor: HTMLElement): number {
  let top = 0
  let current: HTMLElement | null = el
  let guard = 0
  while (current && current !== ancestor && guard < 16) {
    top += current.offsetTop
    current = current.offsetParent as HTMLElement | null
    guard += 1
  }
  if (current === ancestor) return top
  return el.getBoundingClientRect().top - ancestor.getBoundingClientRect().top
}

function resolveRelativeLeft(el: HTMLElement, ancestor: HTMLElement): number {
  let left = 0
  let current: HTMLElement | null = el
  let guard = 0
  while (current && current !== ancestor && guard < 16) {
    left += current.offsetLeft
    current = current.offsetParent as HTMLElement | null
    guard += 1
  }
  if (current === ancestor) return left
  return el.getBoundingClientRect().left - ancestor.getBoundingClientRect().left
}

/**
 * 苹果官网级双向滚动编排引擎：
 * - 自动扫描章节内标记 `data-apple-motion="<role>"` 的轻量动画节点；
 * - 支持 `data-apple-trigger="center"` 指定滚动至视口中央区间再大幅汇聚入场；
 * - 每章节仅读取 1 次 `getBoundingClientRect()`，结合缓存布局偏移独立计算各元素进度；
 * - 绝不向 `<section>` 写入继承型 CSS 变量，静止后自动休眠，零后台 CPU 消耗。
 */
export function useAppleScrollReveal(
  sectionRef: Ref<HTMLElement | null>,
  _itemCount = 4,
) {
  let subscriber: EngineSubscriber | null = null
  let resizeObserver: ResizeObserver | null = null

  onMounted(() => {
    const sectionEl = sectionRef.value
    if (!sectionEl || typeof window === 'undefined') return

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const rawNodes = Array.from(sectionEl.querySelectorAll<HTMLElement>('[data-apple-motion]'))
    if (rawNodes.length === 0) return

    if (reducedMotion) {
      for (const el of rawNodes) {
        el.style.opacity = '1'
        el.style.transform = 'none'
      }
      return
    }

    const tracked: TrackedMotionNode[] = []
    for (const el of rawNodes) {
      const roleAttr = el.dataset.appleMotion as AppleMotionRole | undefined
      if (!roleAttr || !VALID_ROLES.has(roleAttr)) continue
      const triggerAttr = el.dataset.appleTrigger
      const triggerMode: AppleTriggerMode =
        roleAttr === 'footer'
          ? 'footer'
          : triggerAttr === 'center'
            ? 'center'
            : 'default'
      const index = Number(el.dataset.appleIndex ?? '0') || 0
      const total = Math.max(1, Number(el.dataset.appleTotal ?? '1') || 1)
      tracked.push({
        el,
        dockEl: roleAttr === 'card' ? el.querySelector<HTMLElement>('[data-apple-dock]') : null,
        role: roleAttr,
        triggerMode,
        index,
        total,
        relTop: 0,
        relLeft: 0,
        width: 300,
        height: 100,
        deckOffsetX: 0,
        curEnter: 1,
        curPresence: 1,
        curTravel: 0,
        tgtEnter: 1,
        tgtPresence: 1,
        tgtTravel: 0,
        lastTransform: '',
        lastOpacity: '',
        lastDockOpacity: '',
      })
    }

    if (tracked.length === 0) return

    const measureOffsets = () => {
      for (const item of tracked) {
        item.relTop = resolveRelativeTop(item.el, sectionEl)
        item.relLeft = resolveRelativeLeft(item.el, sectionEl)
        item.width = Math.max(24, item.el.offsetWidth || 300)
        item.height = Math.max(24, item.el.offsetHeight || 100)
        item.deckOffsetX = 0
      }

      // 为同行排列的 card 节点计算到中央主卡的精准像素偏移，确保不同屏宽下都能完美叠成卡堆
      const cards = tracked.filter((item) => item.role === 'card')
      if (cards.length >= 2) {
        const midCard = cards[Math.floor((cards.length - 1) / 2)]!
        const midCenterX = midCard.relLeft + midCard.width * 0.5
        for (const card of cards) {
          const sameRow = Math.abs(card.relTop - midCard.relTop) < 48
          if (sameRow) {
            const cardCenterX = card.relLeft + card.width * 0.5
            card.deckOffsetX = midCenterX - cardCenterX
          } else {
            card.deckOffsetX = 0
          }
        }
      }
    }

    measureOffsets()

    let nearViewport = true
    let sectionActiveFlag = false

    const applyNode = (item: TrackedMotionNode) => {
      const hScale = typeof window === 'undefined' ? 1 : computeMotionScaleForViewport(window.innerWidth)
      const style = computeAppleMotionStyle(
        item.role,
        {
          enter: item.curEnter,
          presence: item.curPresence,
          travel: item.curTravel,
        },
        item.index,
        item.total,
        item.role === 'card' ? item.deckOffsetX : undefined,
        hScale,
      )
      const opacityStr = style.opacity.toFixed(3)
      if (style.transform !== item.lastTransform) {
        item.lastTransform = style.transform
        item.el.style.transform = style.transform
      }
      if (opacityStr !== item.lastOpacity) {
        item.lastOpacity = opacityStr
        item.el.style.opacity = opacityStr
      }
      if (item.dockEl && style.dockOpacity !== undefined) {
        const dockStr = style.dockOpacity.toFixed(3)
        if (dockStr !== item.lastDockOpacity) {
          item.lastDockOpacity = dockStr
          item.dockEl.style.opacity = dockStr
          item.dockEl.style.transform = `translate3d(0, ${((1 - style.dockOpacity) * 14).toFixed(2)}px, 0)`
          item.dockEl.style.pointerEvents = style.dockOpacity > 0.35 ? 'auto' : 'none'
        }
      }
    }

    subscriber = {
      read(vh: number) {
        const node = sectionRef.value
        if (!node) return
        const rect = node.getBoundingClientRect()
        const margin = vh * 0.45
        nearViewport = rect.bottom >= -margin && rect.top <= vh + margin

        if (nearViewport !== sectionActiveFlag) {
          sectionActiveFlag = nearViewport
          node.dataset.motionActive = nearViewport ? 'true' : 'false'
        }

        for (const item of tracked) {
          const isAmbient = item.role === 'ambient'
          const elTop = isAmbient ? rect.top : rect.top + item.relTop
          const elHeight = isAmbient ? rect.height : item.height
          const next = computeElementMetrics(elTop, elHeight, vh, item.triggerMode)
          item.tgtEnter = next.enter
          item.tgtPresence = next.presence
          item.tgtTravel = next.travel
        }
      },

      step(alpha: number, slowAlpha: number, immediate: boolean) {
        let moving = false
        for (const item of tracked) {
          if (immediate || !nearViewport) {
            item.curEnter = item.tgtEnter
            item.curPresence = item.tgtPresence
            item.curTravel = item.tgtTravel
            applyNode(item)
            continue
          }

          const stepAlpha = item.role === 'card' ? slowAlpha : alpha
          const dEnter = item.tgtEnter - item.curEnter
          const dPres = item.tgtPresence - item.curPresence
          const dTrav = item.tgtTravel - item.curTravel

          if (Math.abs(dEnter) > 0.0006 || Math.abs(dPres) > 0.0006 || Math.abs(dTrav) > 0.0006) {
            item.curEnter += dEnter * stepAlpha
            item.curPresence += dPres * stepAlpha
            item.curTravel += dTrav * stepAlpha
            moving = true
          } else {
            item.curEnter = item.tgtEnter
            item.curPresence = item.tgtPresence
            item.curTravel = item.tgtTravel
          }

          applyNode(item)
        }
        return moving
      },
    }

    engineSubscribers.add(subscriber)
    attachEngine()

    const vh = window.innerHeight || 800
    const scrollY = window.scrollY || 0
    const docHeight = document.documentElement?.scrollHeight || vh
    subscriber.read(vh, scrollY, docHeight)
    subscriber.step(1, 1, true)

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        measureOffsets()
        wakeEngine(true)
      })
      resizeObserver.observe(sectionEl)
    }
  })

  onBeforeUnmount(() => {
    resizeObserver?.disconnect()
    resizeObserver = null
    if (subscriber) {
      engineSubscribers.delete(subscriber)
      subscriber = null
    }
    detachEngineIfEmpty()
  })
}

export interface HeroMotionRefs {
  titleRef: Ref<HTMLElement | null>
  subRef: Ref<HTMLElement | null>
  actionsRef: Ref<HTMLElement | null>
  statRef?: Ref<HTMLElement | null>
  bgRef?: Ref<HTMLElement | null>
}

/**
 * 首屏 Hero 双向离场/回弹编排
 */
export function useAppleHeroChoreography(refs: HeroMotionRefs) {
  let subscriber: EngineSubscriber | null = null

  onMounted(() => {
    if (typeof window === 'undefined') return
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    if (reducedMotion) return

    let cur = 0
    let tgt = 0
    let lastPainted = -1

    const paint = (p: number) => {
      if (Math.abs(p - lastPainted) < 0.0005) return
      lastPainted = p

      const title = refs.titleRef.value
      if (title) {
        const y = -p * 46
        const s = 1 - p * 0.065
        title.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`
        title.style.opacity = (1 - p * 0.88).toFixed(3)
      }

      const sub = refs.subRef.value
      if (sub) {
        const y = -p * 30
        sub.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`
        sub.style.opacity = (1 - Math.min(1, p * 1.18)).toFixed(3)
      }

      const actions = refs.actionsRef.value
      if (actions) {
        const y = -p * 20
        const s = 1 - p * 0.035
        actions.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`
        actions.style.opacity = (1 - p * 0.92).toFixed(3)
      }

      const stat = refs.statRef?.value
      if (stat) {
        const y = -p * 14
        const s = 1 - p * 0.025
        stat.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`
        stat.style.opacity = (1 - Math.min(1, p * 1.08)).toFixed(3)
      }

      const bg = refs.bgRef?.value
      if (bg) {
        const bgScale = 1 + p * 0.055
        bg.style.transform = `scale3d(${bgScale.toFixed(4)}, ${bgScale.toFixed(4)}, 1)`
        bg.style.opacity = (1 - p * 0.42).toFixed(3)
      }
    }

    subscriber = {
      read(vh: number, scrollY: number) {
        tgt = computeHeroExitProgress(scrollY, vh)
      },
      step(alpha: number, _slowAlpha: number, immediate: boolean) {
        if (immediate) {
          cur = tgt
          paint(cur)
          return false
        }
        const diff = tgt - cur
        if (Math.abs(diff) > 0.0008) {
          cur += diff * alpha
          paint(cur)
          return true
        }
        cur = tgt
        paint(cur)
        return false
      },
    }

    engineSubscribers.add(subscriber)
    attachEngine()
    subscriber.read(window.innerHeight || 800, window.scrollY || 0, document.documentElement?.scrollHeight || 800)
    subscriber.step(1, 1, true)
  })

  onBeforeUnmount(() => {
    if (subscriber) {
      engineSubscribers.delete(subscriber)
      subscriber = null
    }
    detachEngineIfEmpty()
  })
}

export interface PageProgressRefs {
  progressBarRef: Ref<HTMLElement | null>
  railRef: Ref<HTMLElement | null>
  scrollCueRef: Ref<HTMLElement | null>
}

/**
 * 全页顶部极细流光进度丝 + 右侧章节导览显隐 + 首屏下拉提示丝滑淡隐（全双向可逆）。
 */
export function useApplePageChrome(refs: PageProgressRefs) {
  let subscriber: EngineSubscriber | null = null

  onMounted(() => {
    if (typeof window === 'undefined') return
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

    let curProgress = 0
    let tgtProgress = 0
    let curRail = 0
    let tgtRail = 0
    let curCue = 1
    let tgtCue = 1

    const paint = () => {
      const bar = refs.progressBarRef.value
      if (bar) {
        bar.style.transform = `scale3d(${curProgress.toFixed(4)}, 1, 1)`
        bar.style.opacity = curProgress > 0.008 ? '1' : '0'
      }

      const rail = refs.railRef.value
      if (rail) {
        rail.style.opacity = curRail.toFixed(3)
        rail.style.transform = `translate3d(${((1 - curRail) * 14).toFixed(2)}px, -50%, 0)`
        rail.style.pointerEvents = curRail > 0.2 ? 'auto' : 'none'
      }

      const cue = refs.scrollCueRef.value
      if (cue) {
        cue.style.opacity = curCue.toFixed(3)
        cue.style.transform = `translate3d(0, ${((1 - curCue) * -14).toFixed(2)}px, 0)`
        cue.style.pointerEvents = curCue > 0.15 ? 'auto' : 'none'
      }
    }

    subscriber = {
      read(vh: number, scrollY: number, docHeight: number) {
        const maxScroll = Math.max(1, docHeight - vh)
        tgtProgress = clamp01(scrollY / maxScroll)
        tgtRail = smoothstep(clamp01((scrollY - vh * 0.32) / Math.max(1, vh * 0.28)))
        tgtCue = 1 - smoothstep(clamp01(scrollY / Math.max(1, vh * 0.22)))
      },
      step(alpha: number, _slowAlpha: number, immediate: boolean) {
        if (immediate || reducedMotion) {
          curProgress = tgtProgress
          curRail = tgtRail
          curCue = tgtCue
          paint()
          return false
        }
        const dp = tgtProgress - curProgress
        const dr = tgtRail - curRail
        const dc = tgtCue - curCue
        const moving = Math.abs(dp) > 0.0006 || Math.abs(dr) > 0.0008 || Math.abs(dc) > 0.0008
        if (moving) {
          curProgress += dp * alpha
          curRail += dr * alpha
          curCue += dc * alpha
        } else {
          curProgress = tgtProgress
          curRail = tgtRail
          curCue = tgtCue
        }
        paint()
        return moving
      },
    }

    engineSubscribers.add(subscriber)
    attachEngine()
    subscriber.read(
      window.innerHeight || 800,
      window.scrollY || 0,
      document.documentElement?.scrollHeight || 800,
    )
    subscriber.step(1, 1, true)
  })

  onBeforeUnmount(() => {
    if (subscriber) {
      engineSubscribers.delete(subscriber)
      subscriber = null
    }
    detachEngineIfEmpty()
  })
}
