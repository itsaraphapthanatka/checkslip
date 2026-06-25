/** What we extract from a slip's QR before verification. */
export interface SlipReference {
  /** The raw QR payload string. */
  raw: string
  /** 3-digit sending bank code, if decodable. */
  sendingBank?: string
  /** Transaction reference used to look the slip up at the source. */
  transRef?: string
}

export interface Party {
  bank?: string
  name?: string
  account?: string
}

/** Normalized verification result returned to the API caller. */
export interface VerificationResult {
  verified: boolean
  provider: string
  transRef?: string
  amount?: number
  currency?: string
  sender?: Party
  receiver?: Party
  /** ISO timestamp of the transaction, if known. */
  transTimestamp?: string
  /** Provider-specific raw response, for debugging/audit. */
  raw?: unknown
  /** Present when verified === false. */
  error?: string
}

/**
 * A verification backend. Swap implementations (mock, EasySlip, a bank API)
 * without touching the rest of the system.
 */
export interface VerificationProvider {
  readonly name: string
  verify(ref: SlipReference, opts?: { expectedAmount?: number }): Promise<VerificationResult>
}
