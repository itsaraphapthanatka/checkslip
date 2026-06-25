import { validate } from 'promptparse'
import type { SlipReference } from '../providers/types.js'

/**
 * Parse a Thai bank-slip "verify" QR payload into a structured reference.
 *
 * Thai slips carry a small EMVCo TLV QR that encodes the sending bank and a
 * transaction reference. `promptparse` decodes this for us. If the payload is
 * not a recognizable slip QR, we still return the raw string so providers that
 * accept the raw payload (e.g. EasySlip) can try anyway.
 */
export function parseSlipPayload(payload: string): SlipReference {
  try {
    // crcAutoFix=true: some bank apps emit a slightly-wrong CRC; fix it before parsing.
    const data = validate.slipVerify(payload, true)
    if (data) {
      return {
        raw: payload,
        sendingBank: data.sendingBank,
        transRef: data.transRef,
      }
    }
  } catch {
    // not a slip QR — fall through
  }
  return { raw: payload }
}
