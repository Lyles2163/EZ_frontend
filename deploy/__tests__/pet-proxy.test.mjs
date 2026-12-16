import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  createPetProxyServer,
  isAllowedOrigin,
  normalizeAllowedPetUrl,
  parseAllowedOrigins,
  readPetRuntime,
} from '../pet-proxy.mjs'

function listenEphemeral(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      resolve(typeof addr === 'object' && addr ? addr.port : 0)
    })
  })
}

function closeServer(server) {
  return new Promise((resolve) => server.close(() => resolve()))
}

test('normalizeAllowedPetUrl 仅放行 /dsh-pet-7340/* 并拦截敏感管理路径与穿越', () => {
  assert.equal(normalizeAllowedPetUrl('/dsh-pet-7340/config'), '/dsh-pet-7340/config')
  assert.equal(normalizeAllowedPetUrl('/dsh-pet-7340/broadcast?pet=main'), '/dsh-pet-7340/broadcast?pet=main')
  assert.equal(normalizeAllowedPetUrl('/shutdown'), null)
  assert.equal(normalizeAllowedPetUrl('/standalone-ai/settings'), null)
  assert.equal(normalizeAllowedPetUrl('/dsh-pet-7340/../shutdown'), null)
  assert.equal(normalizeAllowedPetUrl('/dsh-pet-7340/%2e%2e/shutdown'), null)
  assert.equal(normalizeAllowedPetUrl('/health'), null)
})

test('isAllowedOrigin 校验白名单并支持自定义环境变量覆盖', () => {
  const allowed = parseAllowedOrigins('https://ezupwork.cn, http://www.ezupwork.cn/')
  assert.equal(isAllowedOrigin(undefined, allowed), true)
  assert.equal(isAllowedOrigin('https://ezupwork.cn', allowed), true)
  assert.equal(isAllowedOrigin('http://www.ezupwork.cn', allowed), true)
  assert.equal(isAllowedOrigin('https://evil.example.com', allowed), false)
  assert.equal(isAllowedOrigin('null', allowed), false)
})

test('createPetProxyServer 动态读取令牌、改写回环头并拦截非法路径/跨站请求', async () => {
  const received = []
  const upstream = createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => {
      body += chunk
    })
    req.on('end', () => {
      received.push({
        method: req.method,
        url: req.url,
        host: req.headers.host,
        origin: req.headers.origin,
        token: req.headers['x-dsh-pet-token'],
        body,
      })
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ ok: true, echoed: body }))
    })
  })
  const upstreamPort = await listenEphemeral(upstream)

  const tempDir = mkdtempSync(join(tmpdir(), 'ez-pet-proxy-test-'))
  const manifestPath = join(tempDir, 'standalone-runtime.json')
  const writeManifest = (token) => {
    writeFileSync(
      manifestPath,
      JSON.stringify({ port: upstreamPort, token, pid: process.pid }),
      'utf8',
    )
  }
  writeManifest('token-v1-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')

  const proxy = createPetProxyServer({
    manifestPath,
    allowedOrigins: parseAllowedOrigins('https://ezupwork.cn'),
  })
  const proxyPort = await listenEphemeral(proxy)
  const base = `http://127.0.0.1:${proxyPort}`

  try {
    // 1. 合法业务请求：注入动态令牌，改写 Host/Origin 为回环地址，忽略外部伪造令牌
    const okRes = await fetch(`${base}/dsh-pet-7340/broadcast?pet=main`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://ezupwork.cn',
        'x-dsh-pet-token': 'forged-token',
      },
      body: JSON.stringify({ text: 'hello' }),
    })
    assert.equal(okRes.status, 200)
    assert.equal(received.length, 1)
    assert.equal(received[0].token, 'token-v1-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')
    assert.equal(received[0].host, `127.0.0.1:${upstreamPort}`)
    assert.equal(received[0].origin, `http://127.0.0.1:${upstreamPort}`)

    // 2. 模拟 pet-server 重启换令牌：无需重启代理，下一个请求立即带新令牌
    writeManifest('token-v2-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb')
    assert.equal(readPetRuntime(manifestPath)?.token, 'token-v2-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb')
    const rotatedRes = await fetch(`${base}/dsh-pet-7340/work-status`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://ezupwork.cn',
      },
      body: JSON.stringify({ state: 'thinking' }),
    })
    assert.equal(rotatedRes.status, 200)
    assert.equal(received[1].token, 'token-v2-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb')

    // 3. 拦截敏感管理端点 /shutdown 与 /standalone-ai/settings
    const shutdownRes = await fetch(`${base}/shutdown`, { method: 'POST' })
    assert.equal(shutdownRes.status, 403)
    const settingsRes = await fetch(`${base}/standalone-ai/settings`)
    assert.equal(settingsRes.status, 403)

    // 4. 拦截非白名单 Origin 与 cross-site 请求
    const badOriginRes = await fetch(`${base}/dsh-pet-7340/broadcast`, {
      method: 'POST',
      headers: { origin: 'https://attacker.invalid' },
    })
    assert.equal(badOriginRes.status, 403)

    const crossSiteRes = await fetch(`${base}/dsh-pet-7340/broadcast`, {
      method: 'POST',
      headers: { origin: 'https://ezupwork.cn', 'sec-fetch-site': 'cross-site' },
    })
    assert.equal(crossSiteRes.status, 403)

    // 5. 健康检查探针
    const healthRes = await fetch(`${base}/_health`)
    assert.equal(healthRes.status, 200)
    const healthJson = await healthRes.json()
    assert.deepEqual(healthJson, { ok: true, petAlive: true, petPort: upstreamPort })
  } finally {
    await closeServer(proxy)
    await closeServer(upstream)
    rmSync(tempDir, { recursive: true, force: true })
  }
})
