import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PET_SIZE_PRESET,
  PET_SIZE_OPTIONS,
  normalizePetHidden,
  normalizePetSizePreset,
  resolvePetSizeScale,
  usePetSize,
} from '../usePetSize'

describe('usePetSize — 桌宠大小（小 / 中 / 大）与独立隐藏精灵球状态', () => {
  it('完整提供小 / 中 / 大三档选项，且缩放倍率严格递增', () => {
    expect(PET_SIZE_OPTIONS.map((o) => o.key)).toEqual(['sm', 'md', 'lg'])
    expect(PET_SIZE_OPTIONS.map((o) => o.label)).toEqual(['小', '中', '大'])

    const sm = resolvePetSizeScale('sm')
    const md = resolvePetSizeScale('md')
    const lg = resolvePetSizeScale('lg')
    expect(sm).toBeLessThan(md)
    expect(md).toBeLessThan(lg)
  })

  it('非法或缺失输入安全回落至默认中档（md）', () => {
    expect(normalizePetSizePreset(null)).toBe(DEFAULT_PET_SIZE_PRESET)
    expect(normalizePetSizePreset(undefined)).toBe(DEFAULT_PET_SIZE_PRESET)
    expect(normalizePetSizePreset('xl')).toBe(DEFAULT_PET_SIZE_PRESET)
    expect(normalizePetSizePreset('sm')).toBe('sm')
    expect(normalizePetSizePreset('lg')).toBe('lg')
  })

  it('setPetSize 与 syncPetSizeFromWidget 实时联动更新共享状态与缩放倍率', () => {
    const store = usePetSize()
    store.setPetSize('sm')
    expect(store.petSize.value).toBe('sm')
    expect(store.petSizeScale.value).toBe(resolvePetSizeScale('sm'))

    store.syncPetSizeFromWidget('lg')
    expect(store.petSize.value).toBe('lg')
    expect(store.petSizeScale.value).toBe(resolvePetSizeScale('lg'))

    // 恢复默认中档，不污染后续测试
    store.setPetSize('md')
    expect(store.petSize.value).toBe('md')
  })

  it('正确解析持久化隐藏标记，并与尺寸选项相互独立', () => {
    expect(normalizePetHidden('1')).toBe(true)
    expect(normalizePetHidden('true')).toBe(true)
    expect(normalizePetHidden(true)).toBe(true)
    expect(normalizePetHidden('0')).toBe(false)
    expect(normalizePetHidden(false)).toBe(false)
    expect(normalizePetHidden(null)).toBe(false)
    expect(normalizePetHidden('invalid')).toBe(false)
  })

  it('隐藏（收入精灵球）与尺寸调整互不干扰，释放后保持原尺寸档位', () => {
    const store = usePetSize()
    store.setPetSize('lg')
    expect(store.petHidden.value).toBe(false)

    // 从桌宠内收入精灵球后，原大档保持不变
    store.syncPetHiddenFromWidget(true)
    expect(store.petHidden.value).toBe(true)
    expect(store.petSize.value).toBe('lg')

    // 隐藏期间独立调整尺寸不会强行取消隐藏
    store.setPetSize('sm')
    expect(store.petSize.value).toBe('sm')
    expect(store.petHidden.value).toBe(true)

    // 切换释放后呈现最新尺寸
    store.togglePetHidden()
    expect(store.petHidden.value).toBe(false)
    expect(store.petSize.value).toBe('sm')

    // 还原默认状态
    store.setPetSize('md')
    store.setPetHidden(false)
  })
})
