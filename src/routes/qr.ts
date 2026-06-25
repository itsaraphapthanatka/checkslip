import type { FastifyInstance } from 'fastify'
import type { DB } from '../db/index.js'
import { requireApiKey } from './guard.js'
import { getKBankQrService, type QrType } from '../kbank/qrService.js'

/**
 * KBank QR Payment endpoints. All require the x-api-key header.
 *
 *   POST /api/v1/qr          generate a QR (Thai QR / Credit Card)
 *   POST /api/v1/qr/inquiry  query a QR's status
 *   POST /api/v1/qr/cancel   cancel an unpaid QR
 *   POST /api/v1/qr/void     void (refund) a paid QR
 *
 * In sandbox you can pass "envId" in the body to target a specific test
 * scenario (e.g. QR002 Thai QR, QR003 credit card, QR004-007 inquiry states).
 */
export function registerQrRoutes(app: FastifyInstance, db: DB) {
  app.post('/api/v1/qr', async (req, reply) => {
    if (!requireApiKey(db, req, reply)) return
    const b = (req.body ?? {}) as {
      partnerTxnUid?: string
      qrType?: QrType
      amount?: number | string
      currencyCode?: string
      reference1?: string
      reference2?: string
      reference3?: string
      reference4?: string
      envId?: string
    }
    if (!b.partnerTxnUid) return reply.code(400).send({ error: 'partnerTxnUid is required' })
    if (b.amount == null) return reply.code(400).send({ error: 'amount is required' })

    try {
      return reply.send(
        await getKBankQrService().generate({ ...b, partnerTxnUid: b.partnerTxnUid, amount: b.amount }),
      )
    } catch (err) {
      return reply.code(502).send({ ok: false, error: errMsg(err) })
    }
  })

  for (const op of ['inquiry', 'cancel', 'void'] as const) {
    app.post(`/api/v1/qr/${op}`, async (req, reply) => {
      if (!requireApiKey(db, req, reply)) return
      const b = (req.body ?? {}) as {
        partnerTxnUid?: string
        origPartnerTxnUid?: string
        envId?: string
      }
      if (!b.partnerTxnUid) return reply.code(400).send({ error: 'partnerTxnUid is required' })
      if (!b.origPartnerTxnUid) return reply.code(400).send({ error: 'origPartnerTxnUid is required' })

      const input = {
        partnerTxnUid: b.partnerTxnUid,
        origPartnerTxnUid: b.origPartnerTxnUid,
        envId: b.envId,
      }
      try {
        const svc = getKBankQrService()
        const result =
          op === 'inquiry'
            ? await svc.inquiry(input)
            : op === 'cancel'
              ? await svc.cancel(input)
              : await svc.voidPayment(input)
        return reply.send(result)
      } catch (err) {
        return reply.code(502).send({ ok: false, error: errMsg(err) })
      }
    })
  }
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : 'KBank request failed'
}
