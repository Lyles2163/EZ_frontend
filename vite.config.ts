import { fileURLToPath, URL } from 'node:url'

import { defineConfig, type ProxyOptions } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

import { getEnvConfig, type EnvProfile } from './env.config.ts'
import { PET_DEFAULT_PORT, petServer, readPetRuntime, resolvePetPort } from './vite-plugins/petServer.ts'

function createSharedProxy(profile: EnvProfile): Record<string, ProxyOptions> {
  return {
    // 网关没有任何 CORS 配置，浏览器直连 8100 必被同源策略拦掉，所以统一走同源代理。
    // 前缀必须是 /gw 而非 /user、/ai —— 那两个同时也是前端路由，代理会吃掉页面导航。
    '/gw': {
      target: profile.gwTarget,
      changeOrigin: true,
      ...(profile.gwStripPrefix ? { rewrite: (path) => path.replace(/^\/gw/, '') } : {}),
    },
    // dsh-pet 独立模式：/pet -> http://127.0.0.1:<端口>
    // iframe 渲染页 + HTTP API 控制都走这条，避免浏览器跨域。
    // 进程由 petServer() 插件随 dev server 起停，这里只负责转发。
    '/pet': {
      target: `http://127.0.0.1:${resolvePetPort()}`,
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/pet/, ''),
      // 写操作要 x-dsh-pet-token 鉴权。令牌每次桌宠启动都会换，所以必须在每个请求上
      // 现读运行清单，不能在启动时读死——否则桌宠一重启，前端这边就全程 403，
      // 只能连带重启 dev server。
      configure: (proxy) => {
        proxy.on('proxyReq', (proxyReq) => {
          const runtime = readPetRuntime()
          if (runtime?.token) proxyReq.setHeader('x-dsh-pet-token', runtime.token)
          // 通过公网隧道或局域网访问前端时，同源请求会携带公网 Origin；
          // pet-server 安全校验只放行本机回环 Origin，这里仅对非跨站请求改写为回环地址，
          // 保留对第三方跨站请求（sec-fetch-site: cross-site）的拦截。
          if (proxyReq.getHeader('origin') && proxyReq.getHeader('sec-fetch-site') !== 'cross-site') {
            proxyReq.setHeader('origin', `http://127.0.0.1:${runtime?.port ?? PET_DEFAULT_PORT}`)
          }
        })
      },
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // 优先级：显式 APP_ENV 环境变量 > 显式 --mode develop|product > env.config.ts 顶部的 ACTIVE_ENV
  const profile = getEnvConfig(process.env.APP_ENV || mode)
  const proxy = createSharedProxy(profile)

  console.log(
    `[env.config] active=${profile.env} | apiBase=${profile.apiBase} -> ${profile.gwTarget} (stripPrefix=${profile.gwStripPrefix}) | pet=${profile.petEnabled} | turnstile=${profile.turnstileEnabled}`,
  )

  return {
    base: '/',
    plugins: [
      vue(),
      tailwindcss(),
      ...(profile.petEnabled ? [petServer()] : []),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    define: {
      'import.meta.env.VITE_APP_ENV': JSON.stringify(profile.env),
      'import.meta.env.VITE_PUBLIC_ORIGIN': JSON.stringify(profile.publicOrigin),
      'import.meta.env.VITE_API_BASE': JSON.stringify(profile.apiBase),
      'import.meta.env.VITE_PET_ENABLED': JSON.stringify(String(profile.petEnabled)),
      'import.meta.env.VITE_TURNSTILE_ENABLED': JSON.stringify(String(profile.turnstileEnabled)),
      'import.meta.env.VITE_TURNSTILE_SITE_KEY': JSON.stringify(profile.turnstileSiteKey),
    },
    server: {
      host: '0.0.0.0',
      port: profile.devPort,
      allowedHosts: true,
      proxy,
    },
    preview: {
      host: '0.0.0.0',
      port: profile.previewPort,
      allowedHosts: true,
      proxy,
    },
    build: {
      outDir: 'dist',
      assetsDir: 'assets',
      target: 'es2020',
      sourcemap: profile.sourcemap,
      chunkSizeWarningLimit: 1000,
    },
  }
})
