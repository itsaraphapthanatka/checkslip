import { randomUUID } from 'node:crypto'
import type { VerificationProvider, SlipReference, VerificationResult } from './types.js'
import type { KBankPoster } from '../kbank/client.js'
import { isoNowWithOffset } from '../util/datetime.js'

/**
 * KBank (Kasikornbank) Slip Verification provider.
 *
 * POST /v1/verslip/kbank/verify  { rqUID, rqDt, data: { sendingBank, transRef } }
 * via the shared KBankClient (which handles OAuth + Two-Way SSL).
 * Reference: https://apiportal.kasikornbank.com (Slip Verification)
 */
export class KBankProvider implements VerificationProvider {
  readonly name = 'kbank'

  constructor(
    private readonly client: KBankPoster,
    private readonly verifyEnvId: string,
  ) {}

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
      const res = await this.client.postJson(
        '/v1/verslip/kbank/verify',
        {
          rqUID: randomUUID().replace(/-/g, ''),
          rqDt: isoNowWithOffset(),
          data: { sendingBank: ref.sendingBank, transRef: ref.transRef },
        },
        { envId: this.verifyEnvId || undefined },
      )

      const code = res.json?.statusCode ?? res.json?.status_code
      if (code !== '0000' || !res.json?.data) {
        return {
          verified: false,
          provider: this.name,
          transRef: ref.transRef,
          error:
            res.json?.statusMessage ??
            res.json?.status_message ??
            res.json?.message ??
            `HTTP ${res.status}`,
          raw: res.json ?? res.text,
        }
      }

      const d = res.json.data
      const transTimestamp =
        d.transDate && d.transTime ? `${d.transDate}T${d.transTime}` : (d.transDate ?? undefined)

      return {
        verified: true,
        provider: this.name,
        transRef: d.transRef ?? ref.transRef,
        amount: typeof d.amount === 'string' ? Number(d.amount) : d.amount,
        currency: 'THB',
        sender: mapParty(d.sender, d.sendingBank),
        receiver: mapParty(d.receiver, d.receivingBank),
        transTimestamp,
        raw: res.json,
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
