// src/composables/useProviders.ts
/**
 * 设置页「自定义 API 服务商」的状态持有处。页面只读它，不自己攒列表与提交态。
 *
 * 两个后端事实决定了这里的写法：
 * 1. 删除是软删（status 置 0），而 GET /ai/chat/providers 不过滤 status，
 *    所以 reload 必须自己剔掉 status!==1 的行，否则删掉的卡片刷新会原地复活。
 *    模型同理（modelsOf 也不过滤）。UI 因此不提供「停用」开关：在列表接口改语义之前，
 *    停用与删除对用户是不可区分的两件事，多一个按钮只会让人以为删不掉。
 * 2. 目录里的个人模型 key 是 u:{providerId}:{modelId}，增删模型后旧目录立刻失效，
 *    所以每次写操作成功都要通知 useChat 刷新目录（chat 尚未初始化时它自己会跳过）。
 */
import { computed, ref } from 'vue'
import { errorText } from '../api/practice/errors'
import {
  MODEL_TYPE_LABELS,
  modelTypesFor,
  addProviderModel,
  createProvider,
  deleteProvider,
  deleteProviderModel,
  listProviders,
  testProvider,
  updateProvider,
  updateProviderModel,
  type ModelInput,
  type ModelType,
  type Provider,
  type ProviderProbe,
  type ProviderModel,
  type ServiceType,
} from '../api/provider'
import { refreshChatCatalog } from './useChat'

export interface ModelDraft {
  /** 有 id 表示在改既有模型，没有就是新增 */
  id?: number
  modelKey: string
  displayName: string
  /** 决定它进聊天目录还是生图目录 */
  modelType: ModelType
  supportsThinking: boolean
}

export interface ProviderDraft {
  providerName: string
  baseUrl: string
  /** 编辑态留空表示不改密钥；后端也只在这种情况才不覆盖密文 */
  apiKey: string
  /** 已声明的能力；模型类型必须是它的子集 */
  serviceTypes: ServiceType[]
  /** 只有新增态会提交模型（update 接口不收模型） */
  models: ModelDraft[]
}

export const PROVIDER_NAME_MAX = 80
export const BASE_URL_MAX = 500
export const API_KEY_MAX = 4096
export const MODEL_KEY_MAX = 128
export const MODEL_NAME_MAX = 120

export function emptyModelDraft(modelType: ModelType = 'CHAT'): ModelDraft {
  return { modelKey: '', displayName: '', modelType, supportsThinking: false }
}

export function emptyProviderDraft(): ProviderDraft {
  return {
    providerName: '',
    baseUrl: '',
    apiKey: '',
    serviceTypes: ['CHAT'],
    models: [emptyModelDraft('CHAT')],
  }
}

/** baseUrl 的合法性由后端 BaseUrlGuard 最终裁决（含 SSRF 闸门），前端只管能看懂的那部分 */
function baseUrlProblem(raw: string): string | null {
  const value = raw.trim()
  if (!value) return '请填写 Base URL'
  if (value.length > BASE_URL_MAX) return `Base URL 最多 ${BASE_URL_MAX} 个字符`
  if (!/^https?:\/\//i.test(value)) return 'Base URL 要以 http:// 或 https:// 开头'
  try {
    const url = new URL(value)
    if (!url.hostname) return 'Base URL 缺少域名'
  } catch {
    return 'Base URL 格式不合法'
  }
  return null
}

export function validateModelDraft(model: ModelDraft): string | null {
  if (!model.modelKey.trim()) return '请填写模型标识'
  if (model.modelKey.trim().length > MODEL_KEY_MAX)
    return `模型标识最多 ${MODEL_KEY_MAX} 个字符`
  if (!model.displayName.trim()) return '请填写模型显示名'
  if (model.displayName.trim().length > MODEL_NAME_MAX)
    return `模型显示名最多 ${MODEL_NAME_MAX} 个字符`
  return null
}

export function validateProviderDraft(
  draft: ProviderDraft,
  options: { apiKeyRequired: boolean; withModels: boolean }
): string | null {
  if (!draft.providerName.trim()) return '请填写服务商名称'
  if (draft.providerName.trim().length > PROVIDER_NAME_MAX)
    return `服务商名称最多 ${PROVIDER_NAME_MAX} 个字符`

  const urlProblem = baseUrlProblem(draft.baseUrl)
  if (urlProblem) return urlProblem

  const key = draft.apiKey.trim()
  if (options.apiKeyRequired && !key) return '请填写 API Key'
  if (key.length > API_KEY_MAX) return `API Key 最多 ${API_KEY_MAX} 个字符`

  // 后端 ProviderService 会拒一个都不勾的请求，这里提前给一句人话
  if (draft.serviceTypes.length === 0) return '请至少勾选一项服务能力（聊天 / 生图 / RAG）'

  if (options.withModels) {
    if (draft.models.length === 0) return '至少添加一个模型'
    const allowed = modelTypesFor(draft.serviceTypes)
    for (const model of draft.models) {
      const problem = validateModelDraft(model)
      if (problem) return problem
      // 与后端同一条约束：没声明生图就不能挂生图模型
      if (!allowed.includes(model.modelType)) {
        return `未勾选「${modelTypeServiceLabel(model.modelType)}」能力，不能添加${MODEL_TYPE_LABELS[model.modelType]}模型`
      }
    }
  }
  return null
}

/** 模型类型 → 它依赖的那项服务能力的中文名，用来拼上面那句校验文案 */
function modelTypeServiceLabel(modelType: ModelType): string {
  if (modelType === 'IMAGE') return '生图'
  if (modelType === 'EMBEDDING' || modelType === 'RERANK') return 'RAG'
  return '聊天'
}

const toModelInput = (model: ModelDraft): ModelInput => ({
  modelKey: model.modelKey.trim(),
  displayName: model.displayName.trim(),
  supportsThinking: model.supportsThinking,
  modelType: model.modelType,
})

export function useProviders() {
  const providers = ref<Provider[]>([])
  const loading = ref(false)
  const saving = ref(false)
  const error = ref<string | null>(null)
  const notice = ref<string | null>(null)
  const testingId = ref<number | null>(null)
  /** 每个供应商最近一次探活结果，按 id 存：换卡片不该把别人的结果带走 */
  const probes = ref<Record<number, ProviderProbe>>({})

  const enabledCount = computed(() => providers.value.length)
  const modelCount = computed(() =>
    providers.value.reduce((sum, p) => sum + p.models.length, 0)
  )

  /** 软删的行与停用的模型都从视图里剔掉，理由见文件头第 1 条 */
  const visible = (list: Provider[]): Provider[] =>
    list
      .filter(p => p.status === 1)
      .map(p => ({ ...p, models: p.models.filter(m => m.status === 1) }))

  function begin(): void {
    error.value = null
    notice.value = null
  }

  async function reload(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      providers.value = visible(await listProviders())
    } catch (err) {
      error.value = errorText(err)
    } finally {
      loading.value = false
    }
  }

  async function create(draft: ProviderDraft): Promise<boolean> {
    const problem = validateProviderDraft(draft, { apiKeyRequired: true, withModels: true })
    if (problem) {
      error.value = problem
      return false
    }
    begin()
    saving.value = true
    try {
      const created = await createProvider({
        providerName: draft.providerName.trim(),
        baseUrl: draft.baseUrl.trim(),
        apiKey: draft.apiKey.trim(),
        serviceTypes: [...draft.serviceTypes],
        models: draft.models.map(toModelInput),
      })
      providers.value = [visible([created])[0] ?? created, ...providers.value]
      notice.value = `「${created.providerName}」已接入，共 ${created.models.length} 个模型`
      refreshChatCatalog()
      return true
    } catch (err) {
      error.value = errorText(err)
      return false
    } finally {
      saving.value = false
    }
  }

  async function update(providerId: number, draft: ProviderDraft): Promise<boolean> {
    const problem = validateProviderDraft(draft, { apiKeyRequired: false, withModels: false })
    if (problem) {
      error.value = problem
      return false
    }
    begin()
    saving.value = true
    try {
      const key = draft.apiKey.trim()
      const saved = await updateProvider(providerId, {
        providerName: draft.providerName.trim(),
        baseUrl: draft.baseUrl.trim(),
        // 空串会被后端当成"要写一个空密钥"，这里必须整个字段不带
        ...(key ? { apiKey: key } : {}),
        serviceTypes: [...draft.serviceTypes],
      })
      providers.value = providers.value.map(p => (p.id === providerId ? visible([saved])[0] ?? saved : p))
      notice.value = `「${saved.providerName}」已保存`
      refreshChatCatalog()
      return true
    } catch (err) {
      error.value = errorText(err)
      return false
    } finally {
      saving.value = false
    }
  }

  async function remove(providerId: number): Promise<boolean> {
    begin()
    saving.value = true
    try {
      await deleteProvider(providerId)
      providers.value = providers.value.filter(p => p.id !== providerId)
      const rest = { ...probes.value }
      delete rest[providerId]
      probes.value = rest
      notice.value = '服务商已删除，其模型一并下线'
      refreshChatCatalog()
      return true
    } catch (err) {
      error.value = errorText(err)
      return false
    } finally {
      saving.value = false
    }
  }

  async function addModel(providerId: number, model: ModelDraft): Promise<boolean> {
    const problem = validateModelDraft(model)
    if (problem) {
      error.value = problem
      return false
    }
    begin()
    saving.value = true
    try {
      const saved = await addProviderModel(providerId, toModelInput(model))
      providers.value = providers.value.map(p =>
        p.id === providerId ? { ...p, models: [...p.models, saved] } : p
      )
      notice.value = `模型「${saved.displayName}」已添加`
      refreshChatCatalog()
      return true
    } catch (err) {
      error.value = errorText(err)
      return false
    } finally {
      saving.value = false
    }
  }

  async function editModel(
    providerId: number,
    modelId: number,
    model: ModelDraft
  ): Promise<boolean> {
    const problem = validateModelDraft(model)
    if (problem) {
      error.value = problem
      return false
    }
    begin()
    saving.value = true
    try {
      const saved = await updateProviderModel(providerId, modelId, toModelInput(model))
      providers.value = providers.value.map(p =>
        p.id === providerId
          ? { ...p, models: p.models.map(m => (m.id === modelId ? saved : m)) }
          : p
      )
      notice.value = `模型「${saved.displayName}」已更新`
      refreshChatCatalog()
      return true
    } catch (err) {
      error.value = errorText(err)
      return false
    } finally {
      saving.value = false
    }
  }

  async function removeModel(providerId: number, model: ProviderModel): Promise<boolean> {
    begin()
    saving.value = true
    try {
      await deleteProviderModel(providerId, model.id)
      providers.value = providers.value.map(p =>
        p.id === providerId ? { ...p, models: p.models.filter(m => m.id !== model.id) } : p
      )
      notice.value = `模型「${model.displayName}」已删除`
      refreshChatCatalog()
      return true
    } catch (err) {
      error.value = errorText(err)
      return false
    } finally {
      saving.value = false
    }
  }

  async function test(providerId: number): Promise<void> {
    begin()
    testingId.value = providerId
    try {
      probes.value = { ...probes.value, [providerId]: await testProvider(providerId) }
    } catch (err) {
      // 探活本身失败（HTTP 层）与上游失败（ok:false）是两件事，前者没有耗时数据
      const rest = { ...probes.value }
      delete rest[providerId]
      probes.value = rest
      error.value = errorText(err)
    } finally {
      testingId.value = null
    }
  }

  return {
    providers,
    loading,
    saving,
    error,
    notice,
    testingId,
    probes,
    enabledCount,
    modelCount,
    reload,
    create,
    update,
    remove,
    addModel,
    editModel,
    removeModel,
    test,
    dismiss: () => {
      error.value = null
      notice.value = null
    },
  }
}

export type Providers = ReturnType<typeof useProviders>
