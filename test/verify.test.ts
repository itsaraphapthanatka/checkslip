import { describe, it, expect } from 'vitest'
import { initDb } from '../src/db/index.js'
import { createApiKey, findApiKey } from '../src/auth/apiKey.js'
import { verifySlip } from '../src/services/verifyService.js'
import { MockProvider } from '../src/providers/mock.js'

const mock = new MockProvider()

describe('api keys', () => {
  it('creates a key and finds it again', () => {
    const db = initDb(':memory:')
    const { id, key } = createApiKey(db, 'test')
    expect(findApiKey(db, key)?.id).toBe(id)
  })

  it('rejects unknown keys', () => {
    const db = initDb(':memory:')
    createApiKey(db, 'test')
    expect(findApiKey(db, 'cs_does_not_exist')).toBeNull()
  })
})

describe('verifySlip (mock provider)', () => {
  it('verifies a payload and records it', async () => {
    const db = initDb(':memory:')
    const { id } = createApiKey(db, 'test')

    const out = await verifySlip(db, { apiKeyId: id, payload: 'RAW-PAYLOAD-0001' }, mock)
    expect(out.ok).toBe(true)
    expect(out.result.provider).toBe('mock')

    const count = db
      .prepare('SELECT COUNT(*) AS n FROM verifications WHERE api_key_id = ?')
      .get(id) as { n: number }
    expect(count.n).toBe(1)
  })

  it('matches expectedAmount when provided', async () => {
    const db = initDb(':memory:')
    const { id } = createApiKey(db, 'test')

    const out = await verifySlip(db, {
      apiKeyId: id,
      payload: 'RAW-PAYLOAD-0002',
      expectedAmount: 250,
    }, mock)
    expect(out.amountMatched).toBe(true)
    expect(out.result.amount).toBe(250)
  })
})
