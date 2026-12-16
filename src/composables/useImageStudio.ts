// src/composables/useImageStudio.ts
/**
 * 生图页的状态持有处。页面与三个子组件只读它，不自己攒列表与提交态。
 *
 * 与聊天不同，生图没有流式与轮询：后端一次请求同步跑完，成功就是 n 张图齐活，
 * 失败就是整通拒绝（code=0 + 中文文案）。所以这里只有「提交中」一个瞬态。
 *
 * 记录只活在内存里——后端不落生成记录，图片本体在 MinIO，objectKey 虽然稳定，
 * 但没有列表接口可以回查。刷新页面等于清空，这是刻意保留的行为：
 * 与其伪造一个假的"历史记录"，不如让 UI 老老实实说"本次会话"。
 */
import { computed, onUnmounted, reactive, ref } from 'vue'
import {
  MAX_IMAGES_PER_REQUEST,
  MAX_PROMPT_CHARS,
  fetchModels,
  generateImage,
  type GenerationRecord,
  type ImageModelOption,
  type ImageSize,
} from '../api/image'
import { errorText } from '../api/practice/errors'

export interface GenerateFormState {
  prompt: string
  modelKey: string
  /** 空串表示不传，交给上游默认尺寸 */
  size: ImageSize | ''
  count: number
}

const emptyForm = (modelKey = ''): GenerateFormState => ({
  prompt: '',
  modelKey,
  size: '1024x1024',
  count: 1,
})

export function useImageStudio() {
  const models = ref<ImageModelOption[]>([])
  const records = ref<GenerationRecord[]>([])
  const loadingModels = ref(false)
  const generating = ref(false)
  /** 顶部横幅：目录加载失败、参数不合法这类"还没打上游"的问题 */
  const error = ref<string | null>(null)
  /** 结果区失败帧：请求真的发出去了但上游/网关失败，这里配一个重试按钮 */
  const generationError = ref<string | null>(null)

  const activeId = ref('')
  const checkedIds = ref<string[]>([])
  const form = reactive<GenerateFormState>(emptyForm())

  const activeRecord = computed(
    () => records.value.find(item => item.id === activeId.value) ?? null
  )
  const hasModels = computed(() => models.value.length > 0)
  const allChecked = computed(
    () => records.value.length > 0 && checkedIds.value.length === records.value.length
  )
  const selectedModel = computed(
    () => models.value.find(item => item.key === form.modelKey) ?? null
  )

  /** 模型目录是生图页的前置条件：空目录时表单只显示去设置页的引导 */
  async function reloadModels(): Promise<void> {
    loadingModels.value = true
    try {
      models.value = await fetchModels()
      // 选中的模型可能已被删除/停用，回落到第一个可用模型
      if (!models.value.some(item => item.key === form.modelKey)) {
        form.modelKey = models.value[0]?.key ?? ''
      }
    } catch (err) {
      error.value = errorText(err)
    } finally {
      loadingModels.value = false
    }
  }

  function promptProblem(): string | null {
    if (!form.modelKey) return '请先在设置页接入一个支持生图的服务商'
    if (!form.prompt.trim()) return '请填写提示词'
    if (form.prompt.trim().length > MAX_PROMPT_CHARS) return `提示词最多 ${MAX_PROMPT_CHARS} 个字符`
    if (form.count < 1 || form.count > MAX_IMAGES_PER_REQUEST) {
      return `一次最多生成 ${MAX_IMAGES_PER_REQUEST} 张`
    }
    return null
  }

  function bumpCount(delta: number): void {
    form.count = Math.min(MAX_IMAGES_PER_REQUEST, Math.max(1, form.count + delta))
  }

  async function generate(turnstileToken?: string): Promise<void> {
    if (generating.value) return
    const problem = promptProblem()
    if (problem) {
      error.value = problem
      return
    }
    error.value = null
    generationError.value = null
    generating.value = true
    try {
      const record = await generateImage({
        modelKey: form.modelKey,
        prompt: form.prompt.trim(),
        size: form.size === '' ? undefined : form.size,
        n: form.count,
        turnstileToken,
      })
      record.modelName = selectedModel.value?.name ?? form.modelKey
      records.value = [record, ...records.value]
      activeId.value = record.id
    } catch (err) {
      generationError.value = errorText(err)
    } finally {
      generating.value = false
    }
  }

  function selectRecord(id: string): void {
    activeId.value = id
  }

  function toggleChecked(id: string): void {
    const at = checkedIds.value.indexOf(id)
    if (at === -1) checkedIds.value.push(id)
    else checkedIds.value.splice(at, 1)
  }

  function toggleCheckedAll(): void {
    checkedIds.value = allChecked.value ? [] : records.value.map(item => item.id)
  }

  /** 只删本次会话的记录：服务端 minio 里的对象不动，也没有接口能删 */
  function removeChecked(): void {
    const ids = [...checkedIds.value]
    if (ids.length === 0) return
    for (const record of records.value) {
      if (!ids.includes(record.id)) continue
      record.images.forEach(image => URL.revokeObjectURL(image.url))
    }
    records.value = records.value.filter(item => !ids.includes(item.id))
    checkedIds.value = []
    if (ids.includes(activeId.value)) activeId.value = records.value[0]?.id ?? ''
  }

  function resetForm(): void {
    const keepModel = form.modelKey
    Object.assign(form, emptyForm(keepModel))
    activeId.value = ''
  }

  function dismiss(): void {
    error.value = null
    generationError.value = null
  }

  onUnmounted(() => {
    records.value.forEach(record => record.images.forEach(image => URL.revokeObjectURL(image.url)))
  })

  return {
    models, records, loadingModels, generating, error, generationError,
    activeId, activeRecord, checkedIds, allChecked, hasModels, selectedModel,
    form,
    reloadModels, generate, selectRecord, toggleChecked, toggleCheckedAll, removeChecked,
    resetForm, bumpCount, dismiss,
  }
}

export type ImageStudio = ReturnType<typeof useImageStudio>
