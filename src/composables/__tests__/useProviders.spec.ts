// src/composables/__tests__/useProviders.spec.ts
import { afterEach, describe, expect, it, vi } from 'vitest'
import { modelTypesFor } from '../../api/provider'
import {
  emptyProviderDraft,
  useProviders,
  validateProviderDraft,
  type ProviderDraft,
} from '../useProviders'

const draftOf = (patch: Partial<ProviderDraft>): ProviderDraft => ({
  ...emptyProviderDraft(),
  providerName: '自建网关',
  baseUrl: 'https://api.example.com',
  apiKey: 'sk-test',
  ...patch,
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('能力 → 模型类型映射', () => {
  it('聊天只要 CHAT', () => {
    expect(modelTypesFor(['CHAT'])).toEqual(['CHAT'])
  })

  it('生图与聊天可以并存', () => {
    expect(modelTypesFor(['CHAT', 'IMAGE'])).toEqual(['CHAT', 'IMAGE'])
  })

  it('RAG 同时要嵌入与重排', () => {
    expect(modelTypesFor(['RAG'])).toEqual(['EMBEDDING', 'RERANK'])
  })

  it('一项都不勾时没有任何可选类型', () => {
    expect(modelTypesFor([])).toEqual([])
  })
})

describe('草稿校验', () => {
  it('默认草稿就是「聊天 + 一个聊天模型」', () => {
    const draft = emptyProviderDraft()
    expect(draft.serviceTypes).toEqual(['CHAT'])
    expect(draft.models).toHaveLength(1)
    expect(draft.models[0].modelType).toBe('CHAT')
  })

  it('一项能力都不勾会被前端先拦下', () => {
    const draft = draftOf({ serviceTypes: [], models: [] })
    expect(validateProviderDraft(draft, { apiKeyRequired: true, withModels: true }))
      .toContain('至少勾选一项服务能力')
  })

  it('没勾生图却挂生图模型：与后端同一条约束', () => {
    const draft = draftOf({
      serviceTypes: ['CHAT'],
      models: [{ modelKey: 'dall-e-3', displayName: '画图', modelType: 'IMAGE', supportsThinking: false }],
    })
    const problem = validateProviderDraft(draft, { apiKeyRequired: true, withModels: true })
    expect(problem).toContain('生图')
  })

  it('勾了生图就能挂生图模型', () => {
    const draft = draftOf({
      serviceTypes: ['CHAT', 'IMAGE'],
      models: [{ modelKey: 'dall-e-3', displayName: '画图', modelType: 'IMAGE', supportsThinking: false }],
    })
    expect(validateProviderDraft(draft, { apiKeyRequired: true, withModels: true })).toBeNull()
  })

  it('编辑态不校验模型（表单没有模型行）', () => {
    const draft = draftOf({ serviceTypes: ['IMAGE'], models: [] })
    expect(validateProviderDraft(draft, { apiKeyRequired: false, withModels: false })).toBeNull()
  })
})

describe('请求体', () => {
  it('create 把 serviceTypes 与 models[].modelType 一起发出去', async () => {
    const bodies: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      bodies.push(typeof init?.body === 'string' ? init.body : '')
      return new Response(
        JSON.stringify({
          code: 1,
          msg: 'success',
          data: {
            id: 7,
            providerName: '自建网关',
            protocol: 'OPENAI_COMPAT',
            baseUrl: 'https://api.example.com/v1',
            serviceTypes: ['CHAT', 'IMAGE'],
            configured: true,
            maskedKey: 'sk-t...test',
            status: 1,
            models: [
              { id: 9, modelKey: 'dall-e-3', displayName: '画图', modelType: 'IMAGE', supportsThinking: false, status: 1 },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }))

    const store = useProviders()
    const ok = await store.create({
      ...draftOf({ serviceTypes: ['CHAT', 'IMAGE'] }),
      models: [
        { modelKey: 'deepseek-chat', displayName: '聊天', modelType: 'CHAT', supportsThinking: true },
        { modelKey: 'dall-e-3', displayName: '画图', modelType: 'IMAGE', supportsThinking: false },
      ],
    })

    expect(ok).toBe(true)
    const body = JSON.parse(bodies[0]) as Record<string, unknown>
    expect(body.serviceTypes).toEqual(['CHAT', 'IMAGE'])
    const models = body.models as Array<Record<string, unknown>>
    expect(models.map(m => m.modelType)).toEqual(['CHAT', 'IMAGE'])
    // 支持思考只对聊天模型有意义，生图模型即便勾了也不会带上去
    expect(models[1].supportsThinking).toBe(false)
    expect(store.providers.value[0].serviceTypes).toEqual(['CHAT', 'IMAGE'])
  })
})
