import { afterEach, describe, expect, it, vi } from 'vitest'
import { playAnimation, say, sayWithAnim } from '../petApi'
import { emitWorkStatusClear, petBus } from '../petBus'

function mockOkFetch() {
  const calls: Array<{ url: string; method: string; body: unknown }> = []
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const method = init?.method ?? 'GET'
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    calls.push({ url, method, body })
    return new Response(JSON.stringify({ ok: true, playbackId: 'pb-1' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  })
  return { calls, spy }
}

describe('petApi & petBus', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('say 直接以 surface=web 无锁投喂，不触发取锁/放锁', async () => {
    const { calls } = mockOkFetch()
    await say('main', '测试气泡', { duration: 4000 })

    expect(calls).toHaveLength(1)
    expect(calls[0]!.url).toContain('/pet/dsh-pet-7340/broadcast')
    expect(calls[0]!.url).toContain('pet=main')
    expect(calls[0]!.url).toContain('surface=web')
    expect(calls[0]!.url).not.toContain('lock=')
    expect(calls[0]!.body).toEqual({ text: '测试气泡', duration: 4000 })
  })

  it('playAnimation 无锁直接点播动画，避免释锁截断播放', async () => {
    const { calls } = mockOkFetch()
    await playAnimation('main', '点击回应-开心跃动', 'left')

    expect(calls).toHaveLength(1)
    expect(calls[0]!.url).toContain('/pet/dsh-pet-7340/anim')
    expect(calls[0]!.url).toContain('surface=web')
    expect(calls[0]!.url).not.toContain('lock=')
    expect(calls[0]!.body).toEqual({ name: '点击回应-开心跃动', facing: 'left' })
  })

  it('sayWithAnim 先播指定动画再以 anim=false 投喂气泡，避免默认说话动画覆盖', async () => {
    const { calls } = mockOkFetch()
    await sayWithAnim('main', '答对啦！', '点击回应-开心跃动', { duration: 5000 })

    expect(calls).toHaveLength(2)
    expect(calls[0]!.url).toContain('/pet/dsh-pet-7340/anim')
    expect(calls[0]!.body).toEqual({ name: '点击回应-开心跃动' })
    expect(calls[1]!.url).toContain('/pet/dsh-pet-7340/broadcast')
    expect(calls[1]!.body).toEqual({ text: '答对啦！', duration: 5000, anim: false })
  })

  it('emitWorkStatusClear 派发 work-status:clear 事件', () => {
    const fn = vi.fn()
    const off = petBus.on('work-status:clear', fn)
    try {
      emitWorkStatusClear()
      expect(fn).toHaveBeenCalledTimes(1)
    } finally {
      off()
    }
  })
})
