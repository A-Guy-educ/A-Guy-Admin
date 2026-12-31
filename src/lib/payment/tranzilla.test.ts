/**
 * Tests for verifyTranzillaWebhook + TRANZILLA_REQUIRE_SIGNATURE (#845).
 *
 * Run: npx vitest run src/lib/payment/tranzilla.test.ts
 * (Set TRANZILLA_PRIVATE_KEY in env for the harness, or mock getPaymentEnv.)
 */
import crypto from 'node:crypto'

import { describe, expect, it } from 'vitest'

import { resetPaymentEnvCache } from './env'
import { verifyTranzillaWebhook } from './tranzilla'

const PRIVATE_KEY = 'test-private-key'

function sign(body: Record<string, string>): string {
  const payload = `${body.index ?? ''}|${body.sum ?? ''}|${body.currency ?? ''}|${body.Response ?? body.response ?? ''}`
  return crypto.createHmac('sha256', PRIVATE_KEY).update(payload).digest('hex')
}

function loadWithEnv(env: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
  resetPaymentEnvCache()
}

describe('verifyTranzillaWebhook (#845)', () => {
  const baseEnv = {
    TRANZILLA_TERMINAL: 'fxpaguy',
    TRANZILLA_PUBLIC_KEY: 'pub',
    TRANZILLA_PRIVATE_KEY: PRIVATE_KEY,
  }

  it('accepts a correctly signed body', () => {
    loadWithEnv(baseEnv)
    const body = { index: '12345', sum: '100', currency: '1', Response: '000' }
    expect(verifyTranzillaWebhook({ ...body, response_hash: sign(body) })).toBe(true)
  })

  it('rejects a tampered body', () => {
    loadWithEnv(baseEnv)
    const body = { index: '12345', sum: '100', currency: '1', Response: '000' }
    const hash = sign(body)
    expect(verifyTranzillaWebhook({ ...body, sum: '999', response_hash: hash })).toBe(false)
  })

  it('rejects a missing response_hash', () => {
    loadWithEnv(baseEnv)
    expect(verifyTranzillaWebhook({ index: '1', sum: '1', currency: '1', Response: '000' })).toBe(false)
  })

  it('exposes TRANZILLA_REQUIRE_SIGNATURE via getPaymentEnv', async () => {
    loadWithEnv({ ...baseEnv, TRANZILLA_REQUIRE_SIGNATURE: 'true' })
    const { getPaymentEnv } = await import('./env')
    expect(getPaymentEnv().tranzillaRequireSignature).toBe(true)

    loadWithEnv({ ...baseEnv, TRANZILLA_REQUIRE_SIGNATURE: undefined })
    expect(getPaymentEnv().tranzillaRequireSignature).toBe(false)
  })
})
