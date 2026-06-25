import type { VerificationProvider, SlipReference, VerificationResult } from './types.js'

/**
 * EasySlip provider (https://easyslip.com).
 *
 * Sends the raw QR payload to EasySlip's /verify endpoint and maps its response
 * onto our normalized VerificationResult. Requires a real bearer token.
 *
 * NOTE: EasySlip's exact response field names may change — adjust the mapping
 * below against their current docs. Until then the shape here matches their
 * documented v1 response.
 */
export class EasySlipProvider implements VerificationProvider {
  readonly name = 'easyslip'

  constructor(
    private readonly token: string,
    private readonly baseUrl: string,
  ) {}

  async verify(ref: SlipReference): Promise<VerificationResult> {
    let json: any = {}
    try {
      const res = await fetch(`${this.baseUrl}/verify`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ payload: ref.raw }),
      })
      json = await res.json().catch(() => ({}))
      if (!res.ok || !json?.data) {
        return {
          verified: false,
          provider: this.name,
          transRef: ref.transRef,
          error: json?.message ?? `HTTP ${res.status}`,
          raw: json,
        }
      }
    } catch (err) {
      return {
        verified: false,
        provider: this.name,
        transRef: ref.transRef,
        error: err instanceof Error ? err.message : 'request failed',
      }
    }

    const d = json.data
    return {
      verified: true,
      provider: this.name,
      transRef: d.transRef ?? ref.transRef,
      amount: d.amount?.amount ?? d.amount,
      currency: d.amount?.local?.currency ?? 'THB',
      sender: {
        bank: d.sender?.bank?.id,
        name: d.sender?.account?.name?.th ?? d.sender?.account?.name?.en,
        account: d.sender?.account?.bank?.account ?? d.sender?.account?.proxy?.account,
      },
      receiver: {
        bank: d.receiver?.bank?.id,
        name: d.receiver?.account?.name?.th ?? d.receiver?.account?.name?.en,
        account: d.receiver?.account?.bank?.account ?? d.receiver?.account?.proxy?.account,
      },
      transTimestamp: d.date,
      raw: json,
    }
  }
}
