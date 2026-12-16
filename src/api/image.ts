// src/api/image.ts
/**
 * AI 生图接口层：对接 AIModule 的 /ai/imagegen/*（契约见 imagegen/web/ImageGenController）。
 *
 * 五件必须知道的事：
 * 1. 模型不是写死的，只来自用户自己在设置页声明的「生图」服务商，
 *    选择器 key 形如 u:{providerId}:{modelId}，和聊天模型是两套目录，互不串台。
 * 2. 一次请求同步跑完：没有任务队列、没有进度轮询，n ∈ [1,4]，
 *    失败了整通返回错误文案（code=0），不存在"部分成功"。
 * 3. 图片本体在服务端 MinIO，接口只回 objectKey 与代理路径 /ai/imagegen/files/**，
 *    取图必须带 Authorization —— 所以只能用 requestBlob 拿字节再转 objectURL。
 * 4. 后端不落生成记录（库里只有服务商与模型两张表），历史只能是本次会话的内存态，
 *    刷新页面就没了；想留证据得自己点下载。
 * 5. 尺寸是像素值而非比例，服务端只放行下面这几档，传别的直接被拒。
 */
import { request, requestBlob } from './request'

export type ImageSize = '256x256' | '512x512' | '1024x1024' | '1024x1792' | '1792x1024'

export const SIZE_OPTIONS: { value: ImageSize; label: string; hint: string }[] = [
  { value: '1024x1024', label: '1024²', hint: '方形 1:1' },
  { value: '1024x1792', label: '1024×1792', hint: '竖版 9:16' },
  { value: '1792x1024', label: '1792×1024', hint: '横版 16:9' },
  { value: '512x512', label: '512²', hint: '小方形' },
  { value: '256x256', label: '256²', hint: '缩略图' },
]

export const MAX_PROMPT_CHARS = 2000
export const MAX_IMAGES_PER_REQUEST = 4

/** 生图上游普遍 10-60s，后端超时是 120s，前端必须比它更宽 */
const GENERATE_TIMEOUT_MS = 180000
const IMAGE_FETCH_TIMEOUT_MS = 30000

/** 目录里的一个生图模型，key 就是后端选择器的 u:{providerId}:{modelId} */
export interface ImageModelOption {
  key: string
  name: string
  tag: string
}

export interface GeneratedImage {
  /** 会话内唯一，仅用于 v-for key */
  id: string
  /** 服务端对象键，形如 {用户}/{yyyyMMdd}/{uuid}.png */
  objectKey: string
  /** blob: 地址；<img> 能直接显示，卸载时要 revoke */
  url: string
  bytes: number
  contentType: string
}

export interface GenerationRecord {
  id: string
  prompt: string
  modelKey: string
  modelName: string
  size: ImageSize | ''
  createdAt: number
  latencyMs: number
  images: GeneratedImage[]
}

export interface GenerateParams {
  modelKey: string
  prompt: string
  size?: ImageSize
  n: number
  turnstileToken?: string
}

interface ServerImage {
  objectKey: string
  url: string
  bytes: number
  contentType: string
}

interface ServerGenerateResult {
  modelKey: string
  latencyMs: number
  images: ServerImage[]
}

let seq = 0
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(seq++).toString(36)}`

export async function fetchModels(): Promise<ImageModelOption[]> {
  const data = await request<{ models: ImageModelOption[] }>('/ai/imagegen/models')
  return data.models ?? []
}

/**
 * 提交一次生成。后端同步返回全部图片，这里紧接着把字节取回来转成 objectURL，
 * 免得列表里每张缩略图再各自触发一次鉴权请求。
 */
export async function generateImage(params: GenerateParams): Promise<GenerationRecord> {
  const startedAt = Date.now()
  const data = await request<ServerGenerateResult>('/ai/imagegen/generations', {
    method: 'POST',
    body: {
      modelKey: params.modelKey,
      prompt: params.prompt,
      ...(params.size ? { size: params.size } : {}),
      n: params.n,
    },
    timeoutMs: GENERATE_TIMEOUT_MS,
    turnstileToken: params.turnstileToken,
  })

  const images: GeneratedImage[] = []
  for (const item of data.images) {
    const blob = await requestBlob(item.url, { timeoutMs: IMAGE_FETCH_TIMEOUT_MS })
    images.push({
      id: uid('img'),
      objectKey: item.objectKey,
      url: URL.createObjectURL(blob),
      bytes: item.bytes,
      contentType: item.contentType,
    })
  }

  return {
    id: uid('rec'),
    prompt: params.prompt,
    modelKey: params.modelKey,
    modelName: params.modelKey,
    size: params.size ?? '',
    createdAt: startedAt,
    latencyMs: data.latencyMs,
    images,
  }
}

/** 单张下载：把 blob 地址另存为文件，命名带上对象键里的时间与序号 */
export async function downloadImage(image: GeneratedImage, name?: string): Promise<void> {
  const link = document.createElement('a')
  link.href = image.url
  link.download = name ?? image.objectKey.split('/').pop() ?? 'image.png'
  document.body.appendChild(link)
  link.click()
  link.remove()
}
