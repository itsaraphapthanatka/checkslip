import { describe, it, expect } from 'vitest'
import { initDb } from '../src/db/index.js'
import { createApiKey, findApiKey, listApiKeys, revokeApiKey } from '../src/auth/apiKey.js'
import { createMerchant, getUsage, getMerchant, spendCredits } from '../src/auth/merchants.js'
import { TRIAL_CREDITS } from '../src/plans.js'
import { verifySlip } from '../src/services/verifyService.js'
import { MockProvider } from '../src/providers/mock.js'

const mock = new MockProvider()

function seedMerchant(db = initDb(':memory:')) {
  const m = createMerchant(db, 'shop@example.com', 'password123', 'Shop')
  return { db, m }
}

describe('api keys (per merchant)', () => {
  it('creates a key bound to a merchant and finds it again', () => {
    const { db, m } = seedMerchant()
    const { id, key } = createApiKey(db, m.id, 'test')
    const found = findApiKey(db, key)
    expect(found?.id).toBe(id)
    expect(found?.merchantId).toBe(m.id)
  })

  it('lists and revokes keys', () => {
    const { db, m } = seedMerchant()
    const { id, key } = createApiKey(db, m.id, 'k1')
    expect(listApiKeys(db, m.id)).toHaveLength(1)
    expect(revokeApiKey(db, m.id, id)).toBe(true)
    expect(findApiKey(db, key)).toBeNull() // revoked → inactive
  })

  it('rejects unknown keys', () => {
    const { db } = seedMerchant()
    expect(findApiKey(db, 'cs_does_not_exist')).toBeNull()
  })
})

describe('verifySlip (mock provider)', () => {
  it('verifies a payload and records it under the merchant', async () => {
    const { db, m } = seedMerchant()
    const { id } = createApiKey(db, m.id, 'test')

    const out = await verifySlip(db, { apiKeyId: id, merchantId: m.id, payload: 'RAW-0001' }, mock)
    expect(out.ok).toBe(true)
    expect(getUsage(db, m).totalVerified).toBe(1)
  })

  it('matches expectedAmount when provided', async () => {
    const { db, m } = seedMerchant()
    const { id } = createApiKey(db, m.id, 'test')
    const out = await verifySlip(
      db,
      { apiKeyId: id, merchantId: m.id, payload: 'RAW-0002', expectedAmount: 250 },
      mock,
    )
    expect(out.amountMatched).toBe(true)
    expect(out.result.amount).toBe(250)
  })
})

describe('credits', () => {
  it('grants the trial credits on sign-up', () => {
    const { db, m } = seedMerchant()
    expect(getUsage(db, m).credits).toBe(TRIAL_CREDITS)
  })

  it('spends credits atomically and stops at zero', () => {
    const { db, m } = seedMerchant()
    // drain to 1 credit left
    expect(spendCredits(db, m.id, TRIAL_CREDITS - 1)).toBe(true)
    expect(getMerchant(db, m.id)!.credits).toBe(1)
    expect(spendCredits(db, m.id, 1)).toBe(true)
    expect(getMerchant(db, m.id)!.credits).toBe(0)
    expect(spendCredits(db, m.id, 1)).toBe(false) // insufficient
  })
})
