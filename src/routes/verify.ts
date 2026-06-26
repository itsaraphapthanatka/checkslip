import type { FastifyInstance } from 'fastify'
import type { DB } from '../db/index.js'
import { requireApiKey } from './guard.js'
import { decodeQrFromImage } from '../qr/decodeImage.js'
import { verifySlip } from '../services/verifyService.js'
import { getMerchant, spendCredits } from '../auth/merchants.js'

export function registerVerifyRoutes(app: FastifyInstance, db: DB) {
  /**
   * POST /api/v1/verify
   * Auth:  x-api-key header
   * Body:  either
   *   - application/json   { "payload": "<qr string>", "expectedAmount"?: number }
   *   - multipart/form-data  file=<slip image>  [payload=<qr>]  [expectedAmount=<n>]
   */
  app.post('/api/v1/verify', async (req, reply) => {
    const key = requireApiKey(db, req, reply)
    if (!key) return

    let payload: string | undefined
    let expectedAmount: number | undefined

    if (req.isMultipart()) {
      for await (const part of req.parts()) {
        if (part.type === 'file') {
          const decoded = await decodeQrFromImage(await part.toBuffer())
          if (decoded) payload = decoded
        } else if (part.fieldname === 'payload' && typeof part.value === 'string') {
          payload = part.value
        } else if (part.fieldname === 'expectedAmount') {
          expectedAmount = Number(part.value)
        }
      }
    } else {
      const body = (req.body ?? {}) as { payload?: string; expectedAmount?: number }
      payload = body.payload
      expectedAmount = body.expectedAmount
    }

    if (!payload) {
      return reply.code(400).send({
        error:
          'no QR payload found. Send JSON { payload } or upload a slip image (field "file") that contains a QR code.',
      })
    }

    // spend one credit per verification (atomic; rejects when the balance is empty)
    const merchant = key.merchantId ? getMerchant(db, key.merchantId) : null
    if (merchant && !spendCredits(db, merchant.id, 1)) {
      return reply.code(402).send({ error: 'out of credits', message: 'เครดิตหมด — กรุณาเติมแพ็กเกจ' })
    }

    const out = await verifySlip(db, {
      apiKeyId: key.id,
      merchantId: key.merchantId,
      payload,
      expectedAmount,
    })
    return reply.send(out)
  })
}
