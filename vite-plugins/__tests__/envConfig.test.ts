import test from 'node:test'
import assert from 'node:assert/strict'

import { ACTIVE_ENV, ENV_CONFIG, getEnvConfig, resolveEnvName } from '../../env.config.ts'

test('resolveEnvName 在未显式传入 develop/product 时回落到 ACTIVE_ENV', () => {
  assert.equal(resolveEnvName(undefined), ACTIVE_ENV)
  assert.equal(resolveEnvName(''), ACTIVE_ENV)
  // Vite 默认隐式 mode 不会覆盖 env.config.ts 里的 ACTIVE_ENV
  assert.equal(resolveEnvName('development'), ACTIVE_ENV)
  assert.equal(resolveEnvName('production'), ACTIVE_ENV)
})

test('resolveEnvName 显式指定 develop 或 product 时直接切换', () => {
  assert.equal(resolveEnvName('develop'), 'develop')
  assert.equal(resolveEnvName('product'), 'product')
})

test('develop 与 product 两套配置字段完整且指向正确的本地/线上地址', () => {
  const dev = getEnvConfig('develop')
  const prod = getEnvConfig('product')

  assert.equal(dev.env, 'develop')
  assert.equal(dev.apiBase, '/gw')
  assert.equal(dev.gwTarget, 'http://127.0.0.1:8100')
  assert.equal(dev.gwStripPrefix, true)
  assert.equal(dev.turnstileSiteKey, '1x00000000000000000000AA')

  assert.equal(prod.env, 'product')
  assert.equal(prod.apiBase, '/gw')
  assert.equal(prod.serverHost, '103.236.98.145')
  assert.equal(prod.domain, 'ezupwork.l2.ink')
  assert.equal(prod.publicOrigin, 'https://ezupwork.l2.ink')
  assert.equal(prod.gwTarget, 'http://103.236.98.145')
  assert.equal(prod.gwStripPrefix, false)
  assert.equal(prod.petEnabled, true)
  assert.equal(prod.turnstileEnabled, true)
  assert.equal(prod.sourcemap, false)
  assert.equal(prod.turnstileSiteKey, ENV_CONFIG.product.turnstileSiteKey)
  assert.ok(!prod.turnstileSiteKey.startsWith('1x00000000000000000000'))
})
