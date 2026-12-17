/**
 * ============================================================================
 * EZ-Up 统一环境配置文件（修改 ACTIVE_ENV 即可在 develop / product 间一键切换）
 * ----------------------------------------------------------------------------
 * 使用方式：
 *   直接把下方 `ACTIVE_ENV` 改为 'develop' 或 'product'，保存后：
 *   - npm run dev     自动热重启并切换到对应环境的代理、Turnstile 密钥与桌宠配置
 *   - npm run build   直接按当前 ACTIVE_ENV 打包
 *   - npm run preview 直接按当前 ACTIVE_ENV 预览
 *
 * 命令行临时覆盖（无需改动本文件）：
 *   - npm run dev:dev    / npm run dev:prod
 *   - npm run build:dev  / npm run build:prod
 *   - deploy/build-release.ps1 始终按 product 配置打包发布
 * ============================================================================
 */

export type EnvName = 'develop' | 'product'

/**
 * ▼ 只需修改这里即可直接切换全项目配置：'develop' | 'product'
 */
export const ACTIVE_ENV: EnvName = 'develop'
// export const ACTIVE_ENV: EnvName = 'product'

export interface EnvProfile {
  /** 环境标识 */
  readonly env: EnvName
  /** 前端公开访问源（参考元信息；请求实际走相对同源前缀，兼容 HTTP/HTTPS） */
  readonly publicOrigin: string
  /** 部署服务器 IP */
  readonly serverHost: string
  /** 绑定域名 */
  readonly domain: string
  /** 前端 API 网关前缀（缺省 /gw；开发走 Vite 代理，生产走 Nginx 同源反代） */
  readonly apiBase: string
  /** Vite dev / preview 代理 /gw 的上游目标地址 */
  readonly gwTarget: string
  /**
   * 代理转发到 gwTarget 时是否剥离 /gw 前缀：
   * - true  : 直连网关端口（如本地 http://127.0.0.1:8100，网关直接匹配 /auth/**、/ai/**）
   * - false : 经由 Nginx 入口（如线上 http://103.236.98.145，Nginx 侧已配置 location /gw/）
   */
  readonly gwStripPrefix: boolean
  /** Vite 本地开发端口 */
  readonly devPort: number
  /** Vite 本地预览端口 */
  readonly previewPort: number
  /** 是否启用桌宠挂件（true 开启 / false 关闭） */
  readonly petEnabled: boolean
  /** 是否启用 Cloudflare Turnstile 人机验证弹窗（纯 IP 直连或不用 Cloudflare 时设 false） */
  readonly turnstileEnabled: boolean
  /** Cloudflare Turnstile 公开站点密钥（仅公钥 Site Key，严禁写入 Secret Key） */
  readonly turnstileSiteKey: string
  /** 构建产物是否生成 SourceMap */
  readonly sourcemap: boolean
}

export const ENV_CONFIG: Record<EnvName, EnvProfile> = {
  /** 本地开发环境（连本机网关 127.0.0.1:8100） */
  develop: {
    env: 'develop',
    publicOrigin: 'http://localhost:5173',
    serverHost: '127.0.0.1',
    domain: 'localhost',
    apiBase: '/gw',
    gwTarget: 'http://127.0.0.1:8100',
    gwStripPrefix: true,
    devPort: 5173,
    previewPort: 4173,
    petEnabled: true,
    turnstileEnabled: true,
    // Cloudflare 官方本地测试密钥（始终静默通过，避免 localhost 触发 110200）
    // 测试失败态可临时改 2x00000000000000000000AB；测试交互勾选框可改 3x00000000000000000000FF
    turnstileSiteKey: '1x00000000000000000000AA',
    sourcemap: true,
  },

  /** 线上生产环境（服务器 103.236.98.145 / 域名 ezupwork.l2.ink） */
  product: {
    env: 'product',
    publicOrigin: 'https://ezupwork.l2.ink',
    serverHost: '103.236.98.145',
    domain: 'ezupwork.l2.ink',
    apiBase: '/gw',
    // 本地切到 product 联调时，/gw 原样转发到线上 Nginx 的 /gw/
    gwTarget: 'http://103.236.98.145',
    gwStripPrefix: false,
    devPort: 5173,
    previewPort: 4173,
    petEnabled: true,
    // 线上域名（https://ezupwork.l2.ink）已启用 HTTPS，开启 Turnstile 弹窗验证；
    // 纯 IP 备用地址访问时由 turnstile.ts 自动旁路，避免触发 110200 站点密钥无效
    turnstileEnabled: true,
    // Cloudflare Turnstile 正式站点密钥（需在 Cloudflare Hostname Management 放行 ezupwork.l2.ink）
    turnstileSiteKey: '0x4AAAAAAGwv9IQVvq6cLBYa',
    sourcemap: false,
  },
}

/**
 * 解析当前生效环境：
 * - 显式指定 'develop' 或 'product'（如 --mode product 或 APP_ENV=product）时优先生效
 * - Vite 默认隐式模式（'development' / 'production'）不会覆盖本文件里的 ACTIVE_ENV，
 *   确保只需修改本文件顶部的 ACTIVE_ENV 即可直接切换 dev / build / preview。
 */
export function resolveEnvName(explicit?: string): EnvName {
  if (explicit === 'develop' || explicit === 'product') return explicit
  return ACTIVE_ENV
}

/** 获取指定（或当前激活）环境的完整配置 */
export function getEnvConfig(explicit?: string): EnvProfile {
  return ENV_CONFIG[resolveEnvName(explicit)]
}
