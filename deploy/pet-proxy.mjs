#!/usr/bin/env node
/**
 * 生产环境桌宠鉴权反代（零外部依赖，运行在 127.0.0.1:3081）。
 *
 * 为什么不能让 Nginx 直接 proxy_pass 到 pet-server:3080：
 *   1. pet-server 每次启动都会重新随机生成 43 位 x-dsh-pet-token 并写入 $DSH_HOME/dsh-pet/standalone-runtime.json，
 *      Nginx 无法按请求热读动态令牌，pet-server 一重启写接口就会全线 403。
 *   2. pet-server 校验 Host / Origin 必须为本机回环地址，且其内置 /shutdown 与 /standalone-ai/* 绝不可暴露给公网。
 *
 * 本进程只监听回环地址 127.0.0.1，由 Nginx location ^~ /pet/dsh-pet-7340/ 转发进来：
 *   - 严格白名单：仅放行 /dsh-pet-7340/*（拒绝 /shutdown、/standalone-ai/* 及路径穿越）
 *   - 校验 Origin 白名单与 sec-fetch-site，拦截第三方跨站写操作
 *   - 每个请求现读 standalone-runtime.json，校验 pid 存活并自动注入 x-dsh-pet-token 与回环 Host/Origin
 */
import { createServer, request as httpRequest } from 'node:http'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const PET_ROUTE_PREFIX = '/dsh-pet-7340/'
export const DEFAULT_PROXY_HOST = '127.0.0.1'
export const DEFAULT_PROXY_PORT = 3081
export const DEFAULT_UPSTREAM_TIMEOUT_MS = 30_000

export const DEFAULT_ALLOWED_ORIGINS = [
  'https://ezupwork.cn',
  'http://ezupwork.cn',
  'https://www.ezupwork.cn',
  'http://www.ezupwork.cn',
  'http://103.236.98.145',
  'https://103.236.98.145',
]

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
])

/** 推导 pet-server 运行清单路径（与 pet-server 的 dshHomeDir() 保持完全一致）。 */
export function resolveManifestPath(env = process.env) {
  const customManifest = env.PET_RUNTIME_MANIFEST?.trim()
  if (customManifest) return customManifest
  const dshHome = env.DSH_HOME?.trim() || join(homedir(), '.dsh')
  return join(dshHome, 'dsh-pet', 'standalone-runtime.json')
}

/** 解析允许访问的 Origin 集合（逗号分隔环境变量 PET_ALLOWED_ORIGINS）。 */
export function parseAllowedOrigins(raw = process.env.PET_ALLOWED_ORIGINS) {
  const source =
    typeof raw === 'string' && raw.trim()
      ? raw
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      : DEFAULT_ALLOWED_ORIGINS
  const normalized = new Set()
  for (const item of source) {
    try {
      normalized.add(new URL(item).origin.toLowerCase())
    } catch {
      /* 忽略非法 Origin 配置项 */
    }
  }
  return normalized
}

/** 校验 Origin 是否在允许列表中（未携带 Origin 的同源 GET/HEAD 请求放行）。 */
export function isAllowedOrigin(originHeader, allowedOrigins) {
  if (originHeader === undefined) return true
  if (typeof originHeader !== 'string' || !originHeader.trim()) return false
  try {
    const parsed = new URL(originHeader)
    return allowedOrigins.has(parsed.origin.toLowerCase())
  } catch {
    return false
  }
}

/**
 * 校验并归一请求路径：仅允许 /dsh-pet-7340/*，拦截编码穿越、反斜杠与管理端点。
 * 返回上游路径（含 query），非法时返回 null。
 */
export function normalizeAllowedPetUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.startsWith('/')) return null
  let parsed
  try {
    parsed = new URL(rawUrl, 'http://127.0.0.1')
  } catch {
    return null
  }
  let decodedPath
  try {
    decodedPath = decodeURIComponent(parsed.pathname)
  } catch {
    return null
  }
  if (decodedPath.includes('\0') || decodedPath.includes('\\')) return null
  const segments = decodedPath.split('/')
  if (segments.some((seg) => seg === '..')) return null
  if (!decodedPath.startsWith(PET_ROUTE_PREFIX)) return null
  return `${parsed.pathname}${parsed.search}`
}

/** 读取 pet-server 运行清单；缺失或格式无效时返回 null。 */
export function readPetRuntime(manifestPath = resolveManifestPath()) {
  let raw
  try {
    raw = readFileSync(manifestPath, 'utf8')
  } catch {
    return null
  }
  try {
    const data = JSON.parse(raw)
    if (
      data &&
      typeof data.port === 'number' &&
      Number.isInteger(data.port) &&
      data.port > 0 &&
      data.port <= 65535 &&
      typeof data.token === 'string' &&
      data.token.length > 0 &&
      typeof data.pid === 'number' &&
      Number.isInteger(data.pid) &&
      data.pid > 0
    ) {
      return { port: data.port, token: data.token, pid: data.pid }
    }
  } catch {
    /* 半截写入或 JSON 损坏，按不可用处理 */
  }
  return null
}

/**
 * 校验 pid 是否存活。
 * 注意：Linux 跨用户调用 kill(pid, 0) 会返回 EPERM，代表进程依然存活（仅无权发信号），不能误判死亡。
 */
export function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return Boolean(err && typeof err === 'object' && 'code' in err && err.code === 'EPERM')
  }
}

function sendJson(res, status, payload) {
  if (res.headersSent) return
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(payload))
}

/**
 * 构造生产桌宠鉴权反代 HTTP Server（可独立测试，也可直接运行）。
 */
export function createPetProxyServer(options = {}) {
  const manifestPath = options.manifestPath ?? resolveManifestPath()
  const allowedOrigins = options.allowedOrigins ?? parseAllowedOrigins()
  const upstreamHost = options.upstreamHost ?? '127.0.0.1'
  const upstreamTimeoutMs = options.upstreamTimeoutMs ?? DEFAULT_UPSTREAM_TIMEOUT_MS
  const pidCheck = options.isPidAlive ?? isPidAlive
  const runtimeReader = options.readPetRuntime ?? (() => readPetRuntime(manifestPath))

  return createServer((req, res) => {
    const rawUrl = req.url ?? '/'

    // 本机监控探针（不暴露给公网 Nginx，仅供服务器 localhost 巡检使用）
    if (rawUrl === '/_health' && (req.method === 'GET' || req.method === 'HEAD')) {
      const rt = runtimeReader()
      const alive = Boolean(rt && pidCheck(rt.pid))
      sendJson(res, alive ? 200 : 503, {
        ok: alive,
        petAlive: alive,
        petPort: alive && rt ? rt.port : null,
      })
      return
    }

    // 1. 严格路径白名单：阻断 /shutdown、/standalone-ai/* 等敏感端点
    const upstreamPath = normalizeAllowedPetUrl(rawUrl)
    if (!upstreamPath) {
      sendJson(res, 403, { error: '禁止访问非桌宠业务路径' })
      return
    }

    // 2. CSRF / 来源校验：拦截跨站请求与非白名单 Origin
    if (req.headers['sec-fetch-site'] === 'cross-site') {
      sendJson(res, 403, { error: '不允许跨站请求' })
      return
    }
    if (!isAllowedOrigin(req.headers.origin, allowedOrigins)) {
      sendJson(res, 403, { error: 'Origin 不在允许白名单中' })
      return
    }

    // 3. 动态读取当前存活的 pet-server 端口与能力令牌
    const runtime = runtimeReader()
    if (!runtime || !pidCheck(runtime.pid)) {
      sendJson(res, 503, { error: '桌宠服务暂未就绪，请检查 ez-pet-server 状态' })
      return
    }

    // 4. 组装上游请求头：清理 hop-by-hop 与外部伪造令牌，改写为回环 Host/Origin 并注入真实令牌
    const headers = {}
    for (const [key, value] of Object.entries(req.headers)) {
      const lower = key.toLowerCase()
      if (value === undefined) continue
      if (HOP_BY_HOP_HEADERS.has(lower)) continue
      if (lower === 'host' || lower === 'origin' || lower === 'x-dsh-pet-token') continue
      headers[lower] = value
    }
    headers.host = `127.0.0.1:${runtime.port}`
    headers['x-dsh-pet-token'] = runtime.token
    if (req.headers.origin !== undefined) {
      headers.origin = `http://127.0.0.1:${runtime.port}`
    }

    const upstreamReq = httpRequest(
      {
        hostname: upstreamHost,
        port: runtime.port,
        method: req.method,
        path: upstreamPath,
        headers,
        timeout: upstreamTimeoutMs,
      },
      (upstreamRes) => {
        const resHeaders = {}
        for (const [key, value] of Object.entries(upstreamRes.headers)) {
          if (value === undefined) continue
          if (HOP_BY_HOP_HEADERS.has(key.toLowerCase())) continue
          resHeaders[key] = value
        }
        res.writeHead(upstreamRes.statusCode ?? 502, resHeaders)
        upstreamRes.pipe(res)
      },
    )

    upstreamReq.on('timeout', () => {
      upstreamReq.destroy(new Error('upstream timeout'))
    })

    upstreamReq.on('error', () => {
      sendJson(res, 502, { error: '连接桌宠后端失败' })
    })

    res.on('close', () => {
      if (!res.writableEnded) upstreamReq.destroy()
    })

    req.pipe(upstreamReq)
  })
}

const isMain = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMain) {
  const host = process.env.PET_PROXY_HOST?.trim() || DEFAULT_PROXY_HOST
  const port = Number(process.env.PET_PROXY_PORT || DEFAULT_PROXY_PORT) || DEFAULT_PROXY_PORT
  const manifestPath = resolveManifestPath()
  const allowedOrigins = parseAllowedOrigins()
  const server = createPetProxyServer({ manifestPath, allowedOrigins })

  server.listen(port, host, () => {
    console.log(
      `[ez-pet-proxy] listening on http://${host}:${port} (manifest=${manifestPath}, origins=${[...allowedOrigins].join(',')})`,
    )
  })

  const shutdown = (signal) => {
    console.log(`[ez-pet-proxy] received ${signal}, closing...`)
    server.close(() => process.exit(0))
  }
  process.once('SIGINT', () => shutdown('SIGINT'))
  process.once('SIGTERM', () => shutdown('SIGTERM'))
}
