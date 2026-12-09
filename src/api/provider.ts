// src/api/provider.ts
/**
 * 自定义 API 服务商接口层（设置页）。契约见 AIModule/chat/provider/ProviderController。
 *
 * 三件必须知道的事：
 * 1. 归属取网关注入的 X-User-Name，请求体里没有任何身份字段 —— 前端传谁的 id 都不构成授权。
 * 2. DELETE 在服务端是软删（status 置 0），而 GET 列表并不过滤 status，
 *    已删的行仍会随列表回来。过滤只能放在前端（见 useProviders 里的说明）。
 * 3. 响应里永远没有明文密钥，只有 maskedKey 与 configured 两个派生字段。
 */
import { request } from './request'

/**
 * 服务能力 / 模型类型。
 *
 * 后端把「这个服务商能干什么」和「这个模型是什么类型」拆成两个字段（varchar 存枚举名），
 * 模型类型必须是服务商已声明能力的子集（ProviderService.save 会校验），
 * 所以前端的两组下拉必须联动，否则只能等后端拒。
 */
export type ServiceType = 'CHAT' | 'IMAGE' | 'RAG'
export type ModelType = 'CHAT' | 'IMAGE' | 'EMBEDDING' | 'RERANK'

export const SERVICE_TYPES: ServiceType[] = ['CHAT', 'IMAGE', 'RAG']

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  CHAT: '聊天',
  IMAGE: '生图',
  RAG: 'RAG',
}

export const MODEL_TYPE_LABELS: Record<ModelType, string> = {
  CHAT: '聊天',
  IMAGE: '生图',
  EMBEDDING: '文本嵌入',
  RERANK: '重排',
}

/** 某组服务能力下允许添加的模型类型：聊天只要 CHAT，生图只要 IMAGE，RAG 要嵌入与重排 */
export function modelTypesFor(serviceTypes: ServiceType[]): ModelType[] {
  const out: ModelType[] = []
  if (serviceTypes.includes('CHAT')) out.push('CHAT')
  if (serviceTypes.includes('IMAGE')) out.push('IMAGE')
  if (serviceTypes.includes('RAG')) out.push('EMBEDDING', 'RERANK')
  return out
}

export interface ProviderModel {
  id: number
  modelKey: string
  displayName: string
  /** 缺省按 CHAT 处理：能力拆分之前建的模型都是聊天模型 */
  modelType: ModelType
  supportsThinking: boolean
  /** 1 启用 / 0 已删除 */
  status: number
}

export interface Provider {
  id: number
  providerName: string
  /** 后端目前只落 OPENAI_COMPAT，展示时翻译成「OpenAI 兼容」 */
  protocol: string
  /** 已归一化：去掉尾斜杠、路径不是 /v1 结尾时补齐 /v1 */
  baseUrl: string
  /** 这个服务商对外开放的能力，决定它的模型能出现在聊天还是生图的选择器里 */
  serviceTypes: ServiceType[]
  /** 库里是否有密文；密文损坏时也可能是 false */
  configured: boolean
  maskedKey: string
  status: number
  models: ProviderModel[]
}

export interface ProviderProbe {
  ok: boolean
  latencyMs: number
  /** 失败时是短文案（可能带上游错误体前 200 字符），绝不包含我们发出去的 key */
  message: string
}

export interface ModelInput {
  modelKey: string
  displayName: string
  supportsThinking: boolean
  modelType?: ModelType
}

export interface CreateProviderBody {
  providerName: string
  baseUrl: string
  apiKey: string
  /** 不传则后端按 CHAT 处理（历史行为），新前端总是显式给 */
  serviceTypes?: ServiceType[]
  /** 后端要求至少 1 个，否则「测试连接」没有模型可探 */
  models: ModelInput[]
}

export interface UpdateProviderBody {
  providerName: string
  baseUrl: string
  /** 留空表示不修改密钥 */
  apiKey?: string
  /** 传空数组等于不改；要摘掉某项能力用非空数组，且不能留下孤立的模型类型 */
  serviceTypes?: ServiceType[]
  status?: number
}

export const listProviders = (): Promise<Provider[]> =>
  request<Provider[]>('/ai/chat/providers')

export const createProvider = (body: CreateProviderBody): Promise<Provider> =>
  request<Provider>('/ai/chat/providers', { method: 'POST', body })

export const updateProvider = (providerId: number, body: UpdateProviderBody): Promise<Provider> =>
  request<Provider>(`/ai/chat/providers/${providerId}`, { method: 'PUT', body })

export const deleteProvider = (providerId: number): Promise<null> =>
  request<null>(`/ai/chat/providers/${providerId}`, { method: 'DELETE' })

export const addProviderModel = (providerId: number, body: ModelInput): Promise<ProviderModel> =>
  request<ProviderModel>(`/ai/chat/providers/${providerId}/models`, { method: 'POST', body })

export const updateProviderModel = (
  providerId: number,
  modelId: number,
  body: ModelInput
): Promise<ProviderModel> =>
  request<ProviderModel>(`/ai/chat/providers/${providerId}/models/${modelId}`, {
    method: 'PUT',
    body,
  })

export const deleteProviderModel = (providerId: number, modelId: number): Promise<null> =>
  request<null>(`/ai/chat/providers/${providerId}/models/${modelId}`, { method: 'DELETE' })

/**
 * 「测试连接」是服务端拿密钥向真实上游发一次 max_tokens=1 的请求，
 * 后端探活超时默认 15s，前端默认的 15s 会和它打平（谁先到谁掐），所以放宽到 25s。
 */
export const testProvider = (providerId: number): Promise<ProviderProbe> =>
  request<ProviderProbe>(`/ai/chat/providers/${providerId}/test`, {
    method: 'POST',
    timeoutMs: 25000,
  })
