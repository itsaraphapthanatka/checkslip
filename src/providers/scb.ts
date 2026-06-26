import type { VerificationProvider, SlipReference, VerificationResult } from './types.js'
import type { ScbGetter } from '../scb/client.js'

/**
 * SCB (Siam Commercial Bank) slip / payment verification provider.
 *
 * GET /payment/billpayment/transactions/{transRef}?sendingBank={code}
 * Verifies a QR 30 payment by its slip transaction reference.
 * Reference: https://developer.scb (QR Payments → billpayment transactions)
 */
export class ScbProvider implements VerificationProvider {
  readonly name = 'scb'

  constructor(private readonly client: ScbGetter) {}

  async verify(ref: SlipReference): Promise<VerificationResult> {
    if (!ref.sendingBank || !ref.transRef) {
      return {
        verified: false,
        provider: this.name,
        transRef: ref.transRef,
        error: 'slip QR did not contain a sendingBank/transRef (not a valid slip-verify QR)',
      }
    }

    try {
      const { httpStatus, json } = await this.client.get(
        `/payment/billpayment/transactions/${encodeURIComponent(ref.transRef)}`,
        { sendingBank: ref.sendingBank },
      )

      const code = json?.status?.code
      const d = json?.data
      if (code !== 1000 || !d) {
        return {
          verified: false,
          provider: this.name,
          transRef: ref.transRef,
          error: json?.status?.description ?? `HTTP ${httpStatus}`,
          raw: json,
        }
      }

      const transTimestamp =
        d.transDate && d.transTime ? `${d.transDate}T${d.transTime}` : (d.transDate ?? undefined)

      return {
        verified: true,
        provider: this.name,
        transRef: d.transRef ?? ref.transRef,
        amount: typeof d.amount === 'string' ? Number(d.amount) : d.amount,
        currency: 'THB',
        sender: mapParty(d.sender, d.sendingBank ?? ref.sendingBank),
        receiver: mapParty(d.receiver, d.receivingBank),
        transTimestamp,
        raw: json,
      }
    } catch (err) {
      return {
        verified: false,
        provider: this.name,
        transRef: ref.transRef,
        error: err instanceof Error ? err.message : 'request failed',
      }
    }
  }
}

function mapParty(
  p: { displayName?: string; name?: string; account?: { value?: string }; proxy?: { value?: string } } | undefined,
  bank: string | undefined,
) {
  if (!p) return undefined
  return {
    bank,
    name: p.name ?? p.displayName,
    account: p.account?.value ?? p.proxy?.value,
  }
}
