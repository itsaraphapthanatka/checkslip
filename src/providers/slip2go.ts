import type { VerificationProvider, SlipReference, VerificationResult, Party } from './types.js'

export interface Slip2GoOptions {
  baseUrl: string
  secretKey: string
  /** Ask Slip2Go to reject re-used slips. We also dedup locally, so default off. */
  checkDuplicate: boolean
}

/**
 * Slip verification via Slip2Go (https://slip2go.com).
 *
 * Slip2Go always replies HTTP 200; the real outcome is in the JSON `code`.
 *   200000 = slip found at the bank · 200200 = found and matched our conditions.
 *   Everything else (200404 not-found, 200500 fraud, 200501 duplicate, …) is a rejection.
 *
 * We send the decoded slip QR string to the qr-code endpoint (the image is already
 * decoded to a payload earlier in the pipeline).
 */
const SUCCESS_CODES = new Set(['200000', '200200'])

export class Slip2GoProvider implements VerificationProvider {
  readonly name = 'slip2go'

  constructor(private readonly opts: Slip2GoOptions) {}

  async verify(ref: SlipReference): Promise<VerificationResult> {
    if (!this.opts.secretKey) {
      return { verified: false, provider: this.name, transRef: ref.transRef, error: 'slip2go_not_configured' }
    }
    if (!ref.raw) {
      return { verified: false, provider: this.name, error: 'no QR payload to verify' }
    }

    let httpStatus = 0
    let body: any = {}
    try {
      const res = await fetch(`${this.opts.baseUrl.replace(/\/$/, '')}/api/verify-slip/qr-code/info`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.opts.secretKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload: { qrCode: ref.raw, checkDuplicate: this.opts.checkDuplicate } }),
      })
      httpStatus = res.status
      body = await res.json().catch(() => ({}))
    } catch (err) {
      return {
        verified: false,
        provider: this.name,
        transRef: ref.transRef,
        error: err instanceof Error ? err.message : 'slip2go request failed',
      }
    }

    const code = String(body?.code ?? '')
    const d = body?.data
    if (!SUCCESS_CODES.has(code) || !d) {
      return {
        verified: false,
        provider: this.name,
        transRef: ref.transRef,
        error: `${code} ${body?.message ?? `HTTP ${httpStatus}`}`.trim(),
        raw: body,
      }
    }

    return {
      verified: true,
      provider: this.name,
      transRef: d.transRef ?? d.referenceId ?? ref.transRef,
      amount: amountValue(d.amount),
      currency: 'THB',
      sender: mapParty(d.sender),
      receiver: mapParty(d.receiver),
      transTimestamp: d.dateTime ?? undefined,
      raw: body,
    }
  }
}

/** Slip2Go may report amount as a number or as { amount, ... }. */
function amountValue(a: unknown): number | undefined {
  if (a == null) return undefined
  if (typeof a === 'object') return amountValue((a as { amount?: unknown }).amount)
  const n = Number(a)
  return Number.isFinite(n) ? n : undefined
}

function mapParty(node: any): Party | undefined {
  if (!node) return undefined
  const bank = node.bank ?? {}
  const account = node.account ?? {}
  return {
    bank: bank.id ?? bank.name,
    name: account.name ?? undefined,
    account: account.bankAccountNo ?? account.value ?? undefined,
  }
}
