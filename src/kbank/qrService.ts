import { config } from '../config.js'
import { isoNowWithOffset } from '../util/datetime.js'
import { getQrClient, type KBankPoster, type KBankResponse } from './client.js'

export type QrType = '3' | '4' // 3 = Thai QR (PromptPay), 4 = Credit Card

export interface QrGenerateInput {
  /** Merchant's unique transaction id for this QR. */
  partnerTxnUid: string
  qrType?: QrType
  amount: number | string
  currencyCode?: string
  reference1?: string
  reference2?: string
  reference3?: string
  reference4?: string
  /** Override the env-id (sandbox testing). */
  envId?: string
}

export interface QrTxnRefInput {
  /** Unique id for THIS request. */
  partnerTxnUid: string
  /** The original QR's partnerTxnUid to inquire/cancel/void. */
  origPartnerTxnUid: string
  envId?: string
}

export interface QrResult {
  ok: boolean
  statusCode?: string
  errorCode: string | null
  errorDesc: string | null
  httpStatus: number
  data: any
}

interface PartnerIdentity {
  partnerId: string
  partnerSecret: string
  merchantId: string
}

interface QrEnvIds {
  requestEnvId?: string
  inquiryEnvId?: string
  cancelEnvId?: string
  voidEnvId?: string
}

/**
 * KBank QR Payment operations: generate / inquiry / cancel / void.
 * Each maps onto the same partner+merchant envelope; only the endpoint,
 * env-id and a few fields differ.
 */
export class KBankQrService {
  constructor(
    private readonly client: KBankPoster,
    private readonly partner: PartnerIdentity,
    private readonly env: QrEnvIds = {},
  ) {}

  /** Shared envelope: partner identity + a fresh requestDt. */
  private envelope(partnerTxnUid: string) {
    return {
      partnerTxnUid,
      partnerId: this.partner.partnerId,
      partnerSecret: this.partner.partnerSecret,
      requestDt: isoNowWithOffset(),
      merchantId: this.partner.merchantId,
    }
  }

  async generate(input: QrGenerateInput): Promise<QrResult> {
    const body = {
      ...this.envelope(input.partnerTxnUid),
      qrType: input.qrType ?? '3',
      txnAmount: typeof input.amount === 'number' ? input.amount.toFixed(2) : input.amount,
      txnCurrencyCode: input.currencyCode ?? 'THB',
      reference1: input.reference1,
      reference2: input.reference2,
      reference3: input.reference3,
      reference4: input.reference4,
    }
    return normalize(
      await this.client.postJson('/v1/qrpayment/request', body, {
        envId: input.envId ?? this.env.requestEnvId,
      }),
    )
  }

  async inquiry(input: QrTxnRefInput): Promise<QrResult> {
    return normalize(
      await this.client.postJson(
        '/v1/qrpayment/v4/inquiry',
        { ...this.envelope(input.partnerTxnUid), origPartnerTxnUid: input.origPartnerTxnUid },
        { envId: input.envId ?? this.env.inquiryEnvId },
      ),
    )
  }

  async cancel(input: QrTxnRefInput): Promise<QrResult> {
    return normalize(
      await this.client.postJson(
        '/v1/qrpayment/cancel',
        { ...this.envelope(input.partnerTxnUid), origPartnerTxnUid: input.origPartnerTxnUid },
        { envId: input.envId ?? this.env.cancelEnvId },
      ),
    )
  }

  async voidPayment(input: QrTxnRefInput): Promise<QrResult> {
    return normalize(
      await this.client.postJson(
        '/v1/qrpayment/void',
        { ...this.envelope(input.partnerTxnUid), origPartnerTxnUid: input.origPartnerTxnUid },
        { envId: input.envId ?? this.env.voidEnvId },
      ),
    )
  }
}

function normalize(res: KBankResponse): QrResult {
  const j = res.json ?? {}
  return {
    ok: j.statusCode === '00',
    statusCode: j.statusCode,
    errorCode: j.errorCode ?? null,
    errorDesc: j.errorDesc ?? null,
    httpStatus: res.status,
    data: j,
  }
}

let cached: KBankQrService | null = null

/** Build the QR service from env config (memoized). */
export function getKBankQrService(): KBankQrService {
  if (cached) return cached
  const q = config.kbank.qr
  if (!q.partnerId || !q.partnerSecret || !q.merchantId) {
    throw new Error(
      'KBANK_PARTNER_ID, KBANK_PARTNER_SECRET and KBANK_MERCHANT_ID are required for QR operations',
    )
  }
  cached = new KBankQrService(
    getQrClient(),
    { partnerId: q.partnerId, partnerSecret: q.partnerSecret, merchantId: q.merchantId },
    {
      requestEnvId: q.requestEnvId,
      inquiryEnvId: q.inquiryEnvId,
      cancelEnvId: q.cancelEnvId,
      voidEnvId: q.voidEnvId,
    },
  )
  return cached
}
