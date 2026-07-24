import type { VerificationProvider, SlipReference, VerificationResult } from './types.js'

/** EMVCo / promptparse sending-bank code for SCB (ไทยพาณิชย์). */
const SCB_BANK_CODE = '014'

/**
 * Auto-routing provider: pick the verifier by the slip's sending bank.
 *   - SCB slips (sendingBank 014) → our own SCB API
 *   - every other bank           → Slip2Go
 *
 * The returned result keeps the *real* provider name ('scb' / 'slip2go'), so
 * callers can see which backend actually verified the slip.
 */
export class AutoProvider implements VerificationProvider {
  readonly name = 'auto'

  constructor(
    private readonly scb: VerificationProvider,
    private readonly fallback: VerificationProvider,
  ) {}

  verify(ref: SlipReference, opts?: { expectedAmount?: number }): Promise<VerificationResult> {
    const provider = ref.sendingBank === SCB_BANK_CODE ? this.scb : this.fallback
    return provider.verify(ref, opts)
  }
}
