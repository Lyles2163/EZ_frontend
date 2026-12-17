/// <reference types="vite/client" />

// matter-js 没有自带类型声明，这里做一个宽松声明避免 vue-tsc 报错。
declare module 'matter-js' {
  namespace Matter {
    type Body = any
    type Engine = any
    type Bodies = any
    type Composite = any
    type Constraint = any
  }
  const Matter: typeof Matter & {
    Bodies: any
    Body: any
    Composite: any
    Constraint: any
    Engine: any
    Events: any
    Query: any
    Sleeping: any
  }
  export default Matter
}

interface ImportMetaEnv {
  /** 运行环境标识：develop | product（由根目录 env.config.ts 统一控制） */
  readonly VITE_APP_ENV?: 'develop' | 'product' | string
  /** 线上主站点源（参考元信息，如 https://ezupwork.cn） */
  readonly VITE_PUBLIC_ORIGIN?: string
  /** API 前缀，缺省 '/gw'（开发走 vite.config.ts 代理，线上走 Nginx 同源反代） */
  readonly VITE_API_BASE?: string
  /** 是否启用桌宠挂件，缺省开启（设为 'false' 时关闭） */
  readonly VITE_PET_ENABLED?: string
  /** 是否启用 Cloudflare Turnstile 人机验证，缺省开启（设为 'false' 时静默放行，不加载 Cloudflare 脚本） */
  readonly VITE_TURNSTILE_ENABLED?: string
  /** Cloudflare Turnstile 公开站点密钥（Site Key，严禁放 Secret Key） */
  readonly VITE_TURNSTILE_SITE_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
