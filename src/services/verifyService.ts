import type { DB } from '../db/index.js'
import { getProvider } from '../providers/index.js'
import { parseSlipPayload } from '../qr/parseSlip.js'
import type { VerificationProvider, VerificationResult } from '../providers/types.js'

export interface VerifyInput {
  apiKeyId?: number | null
  merchantId?: number | null
  payload: string
  expectedAmount?: number
}

export interface VerifyOutput {
  ok: boolean
  /** True if this transRef was already verified before by the same API key. */
  duplicate: boolean
  reference: { transRef?: string; sendingBank?: string }
  /** Present only when an expectedAmount was supplied. */
  amountMatched?: boolean
  result: VerificationResult
}

/**
 * Full verification pipeline: parse → duplicate check → provider → persist.
 * The provider defaults to the env-configured one; tests may inject a mock.
 */
export async function verifySlip(
  db: DB,
  input: VerifyInput,
  provider: VerificationProvider = getProvider(),
): Promise<VerifyOutput> {
  const ref = parseSlipPayload(input.payload)

  // a slip is a duplicate if the same transRef was already verified for this
  // merchant (or, when there's no merchant, the same API key).
  let duplicate = false
  if (ref.transRef) {
    const existing =
      input.merchantId != null
        ? db
            .prepare('SELECT id FROM verifications WHERE merchant_id = ? AND trans_ref = ? AND verified = 1 LIMIT 1')
            .get(input.merchantId, ref.transRef)
        : db
            .prepare('SELECT id FROM verifications WHERE api_key_id = ? AND trans_ref = ? AND verified = 1 LIMIT 1')
            .get(input.apiKeyId ?? null, ref.transRef)
    duplicate = !!existing
  }

  const result = await provider.verify(ref, { expectedAmount: input.expectedAmount })

  let amountMatched: boolean | undefined
  if (input.expectedAmount != null && result.amount != null) {
    amountMatched = Math.abs(result.amount - input.expectedAmount) < 0.01
  }

  db.prepare(
    `INSERT INTO verifications
       (merchant_id, api_key_id, trans_ref, sending_bank, payload, verified, amount, provider, status, result_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    input.merchantId ?? null,
    input.apiKeyId ?? null,
    ref.transRef ?? null,
    ref.sendingBank ?? null,
    input.payload,
    result.verified ? 1 : 0,
    result.amount ?? null,
    result.provider,
    result.verified ? 'verified' : 'failed',
    JSON.stringify(result),
    new Date().toISOString(),
  )

  return {
    ok: result.verified,
    duplicate,
    reference: { transRef: ref.transRef, sendingBank: ref.sendingBank },
    amountMatched,
    result,
  }
}
