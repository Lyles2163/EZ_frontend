import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import vm from 'node:vm'

const ROOT = resolve(import.meta.dirname, '..', '..', '..')

/**
 * 在最小沙箱中加载 `public/PetWidget/constants.js` 并取出响应式尺寸函数，
 * 直接验证实际运行时脚本（而非拷贝一份平行实现）。
 */
function loadConstantsHelpers(opts: { width?: number; height?: number; userAgent?: string; coarse?: boolean } = {}) {
  const code = readFileSync(resolve(ROOT, 'public/PetWidget/constants.js'), 'utf8')
  const sandbox: Record<string, unknown> = {
    window: {
      innerWidth: opts.width ?? 1440,
      innerHeight: opts.height ?? 900,
      screen: { availWidth: opts.width ?? 1440, availHeight: opts.height ?? 900 },
      matchMedia: (q: string) => ({ matches: q.includes('coarse') ? Boolean(opts.coarse) : false }),
      addEventListener() {},
      PetShared: {
        translateRects: (rects: unknown[]) => rects,
      },
    },
    location: { search: '', pathname: '/PetWidget/index.html' },
    navigator: { userAgent: opts.userAgent ?? 'Mozilla/5.0 Chrome/130.0', maxTouchPoints: opts.coarse ? 5 : 0 },
    document: {
      body: { classList: { add() {} } },
      getElementById: () => null,
    },
    localStorage: { getItem: () => null, setItem() {} },
    URL,
    URLSearchParams,
    console,
  }
  sandbox.self = sandbox.window
  const ctx = vm.createContext(sandbox)
  vm.runInContext(
    code +
      '\n;globalThis.__exports = { resolveResponsivePetSize, shouldPreferCanvasStage, isCoarseTouchEnvironment, getCapsuleSizePx, PET_SIZE_PRESETS };',
    ctx,
  )
  return sandbox.__exports as {
    resolveResponsivePetSize: (baseSize: number, presetScale: number, vw: number, vh: number) => number
    shouldPreferCanvasStage: () => boolean
    isCoarseTouchEnvironment: () => boolean
    getCapsuleSizePx: () => number
    PET_SIZE_PRESETS: { sm: number; md: number; lg: number }
  }
}

/** 从 `public/PetWidget/sprite/playback.js` 加载真实的 `keyBlackMatteFrame` 实现进行像素级单测。 */
function loadKeyBlackMatteFrame() {
  const code = readFileSync(resolve(ROOT, 'public/PetWidget/sprite/playback.js'), 'utf8')
  function PetSprite() {}
  const sandbox: Record<string, unknown> = {
    PetSprite,
    IS_BROWSER_MODE: true,
    S: {},
    window: { setTimeout, clearTimeout },
    document: { hidden: false },
    console,
  }
  const ctx = vm.createContext(sandbox)
  vm.runInContext(code, ctx)
  const proto = (PetSprite as unknown as { prototype: { keyBlackMatteFrame: (d: Uint8ClampedArray, w: number, h: number) => void } }).prototype
  return (data: Uint8ClampedArray, w: number, h: number) => {
    const inst: Record<string, unknown> = {}
    proto.keyBlackMatteFrame.call(inst, data, w, h)
  }
}

describe('PetWidget 移动端/平板端响应式尺寸', () => {
  test('桌面宽屏保持原有小/中/大尺寸像素不变', () => {
    const { resolveResponsivePetSize, PET_SIZE_PRESETS } = loadConstantsHelpers({ width: 1440, height: 900 })
    assert.equal(resolveResponsivePetSize(462, PET_SIZE_PRESETS.sm, 1440, 900), 259)
    assert.equal(resolveResponsivePetSize(462, PET_SIZE_PRESETS.md, 1440, 900), 342)
    assert.equal(resolveResponsivePetSize(462, PET_SIZE_PRESETS.lg, 1440, 900), 444)
  })

  test('手机竖屏按视口比例收口且不溢出屏幕，同时小<中<大严格递增', () => {
    const { resolveResponsivePetSize, PET_SIZE_PRESETS } = loadConstantsHelpers({ width: 360, height: 780, coarse: true })
    const sm = resolveResponsivePetSize(462, PET_SIZE_PRESETS.sm, 360, 780)
    const md = resolveResponsivePetSize(462, PET_SIZE_PRESETS.md, 360, 780)
    const lg = resolveResponsivePetSize(462, PET_SIZE_PRESETS.lg, 360, 780)
    assert.ok(sm < md && md < lg, `应严格递增，实际 sm=${sm}, md=${md}, lg=${lg}`)
    assert.ok(md <= 190 && md >= 150, `360px 手机中档应精巧适中，实际 md=${md}`)
    assert.ok(lg <= Math.round(360 * 0.72), `大档不得占满整屏，实际 lg=${lg}`)
  })

  test('平板与手机横屏同样受视口宽/高双重约束', () => {
    const { resolveResponsivePetSize, PET_SIZE_PRESETS } = loadConstantsHelpers({ width: 768, height: 1024, coarse: true })
    const tabletMd = resolveResponsivePetSize(462, PET_SIZE_PRESETS.md, 768, 1024)
    assert.ok(tabletMd > 230 && tabletMd < 330, `768px 平板中档应处于手机与桌面之间，实际 ${tabletMd}`)

    const landscapeMd = resolveResponsivePetSize(462, PET_SIZE_PRESETS.md, 800, 360)
    assert.ok(landscapeMd <= 160, `360px 矮横屏应受高度约束，实际 ${landscapeMd}`)
  })

  test('华为/安卓/iOS/Safari 判定优先启用 Canvas 透明舞台，桌面 Chrome 保持零开销原生 video', () => {
    const huawei = loadConstantsHelpers({
      userAgent: 'Mozilla/5.0 (Linux; Android 12; HarmonyOS; NOH-AN00) AppleWebKit/537.36 HuaweiBrowser/15.0 Mobile Safari/537.36',
      coarse: true,
    })
    assert.equal(huawei.shouldPreferCanvasStage(), true)

    const safari = loadConstantsHelpers({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
      coarse: false,
    })
    assert.equal(safari.shouldPreferCanvasStage(), true)

    const desktopChrome = loadConstantsHelpers({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      coarse: false,
    })
    assert.equal(desktopChrome.shouldPreferCanvasStage(), false)
  })
})

describe('PetWidget 丢失 VP9-alpha 时的黑底边界连通抠像', () => {
  test('清除外围黑底的同时完整保留人物前景与被前景包围的深色内部像素', () => {
    const keyBlackMatteFrame = loadKeyBlackMatteFrame()
    const w = 16
    const h = 16
    const data = new Uint8ClampedArray(w * h * 4)
    // 整张画布先铺成不透明纯黑（模拟移动端解码器丢掉 alpha 通道）
    for (let i = 0; i < w * h; i++) {
      data[i * 4 + 3] = 255
    }
    // 在中心 [4..11, 4..11] 画一个彩色前景块（如蓝发/衣服），中心 [7..8, 7..8] 放深色前景（如深蓝暗影/黑棋子 RGB=10,12,16）
    for (let y = 4; y <= 11; y++) {
      for (let x = 4; x <= 11; x++) {
        const o = (y * w + x) * 4
        const isInnerDark = x >= 7 && x <= 8 && y >= 7 && y <= 8
        data[o] = isInnerDark ? 10 : 70
        data[o + 1] = isInnerDark ? 12 : 120
        data[o + 2] = isInnerDark ? 16 : 210
        data[o + 3] = 255
      }
    }

    keyBlackMatteFrame(data, w, h)

    // 四个画布角的外围黑底必须完全透明
    for (const [cx, cy] of [
      [0, 0],
      [15, 0],
      [0, 15],
      [15, 15],
      [2, 8],
    ]) {
      assert.equal(data[(cy * w + cx) * 4 + 3], 0, `外围黑底 (${cx},${cy}) 应透明`)
    }
    // 彩色前景主体必须完全保留
    assert.equal(data[(5 * w + 5) * 4 + 3], 255, '彩色前景应完全保留')
    // 被前景包裹的深色内部像素（非纯黑 0..4 且不与边界连通）必须保留，不能被抠出空洞
    assert.equal(data[(7 * w + 7) * 4 + 3], 255, '人物内部深色前景像素不得被误抠')
  })
})
