import { createHash } from 'node:crypto'
import type { VerificationProvider, SlipReference, VerificationResult } from './types.js'

/**
 * Development provider. Does NOT contact any real service.
 * Returns deterministic, fake-but-stable data derived from the slip reference
 * so you can build and test the whole pipeline without bank/API credentials.
 */
export class MockProvider implements VerificationProvider {
  readonly name = 'mock'

  async verify(ref: SlipReference, opts?: { expectedAmount?: number }): Promise<VerificationResult> {
    const seed = createHash('sha256').update(ref.transRef ?? ref.raw).digest()
    const amount = opts?.expectedAmount ?? (seed.readUInt16BE(0) % 9000) + 100

    return {
      verified: true,
      provider: this.name,
      transRef: ref.transRef ?? 'MOCK' + seed.toString('hex').slice(0, 16).toUpperCase(),
      amount,
      currency: 'THB',
      sender: { bank: ref.sendingBank ?? '002', name: 'MOCK SENDER', account: 'xxx-x-x1234-x' },
      receiver: { bank: '014', name: 'MOCK RECEIVER', account: 'xxx-x-x5678-x' },
      transTimestamp: new Date().toISOString(),
      raw: { mock: true, ref },
    }
  }
}
