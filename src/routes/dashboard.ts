import type { FastifyInstance } from 'fastify'
import type { DB } from '../db/index.js'
import { requireSession } from './guard.js'
import { createApiKey, listApiKeys, revokeApiKey } from '../auth/apiKey.js'
import { getUsage, spendCredits } from '../auth/merchants.js'
import { PACKAGES, BILLING_PERIODS, getPackage, quote } from '../plans.js'
import { decodeQrFromImage } from '../qr/decodeImage.js'
import { verifySlip } from '../services/verifyService.js'

export function registerDashboardRoutes(app: FastifyInstance, db: DB) {
  app.get('/dashboard/overview', async (req, reply) => {
    const m = requireSession(db, req, reply)
    if (!m) return
    return {
      merchant: { id: m.id, email: m.email, name: m.name, plan: m.plan },
      usage: getUsage(db, m),
      packages: Object.values(PACKAGES),
      billingPeriods: BILLING_PERIODS,
    }
  })

  app.get('/dashboard/keys', async (req, reply) => {
    const m = requireSession(db, req, reply)
    if (!m) return
    return { keys: listApiKeys(db, m.id) }
  })

  app.post('/dashboard/keys', async (req, reply) => {
    const m = requireSession(db, req, reply)
    if (!m) return
    const name = (((req.body ?? {}) as { name?: string }).name ?? '').trim() || 'default'
    const { id, key } = createApiKey(db, m.id, name)
    return reply.code(201).send({ id, name, apiKey: key, note: 'คัดลอกเก็บไว้ทันที — แสดงครั้งเดียว' })
  })

  app.post('/dashboard/keys/:id/revoke', async (req, reply) => {
    const m = requireSession(db, req, reply)
    if (!m) return
    const ok = revokeApiKey(db, m.id, Number((req.params as { id: string }).id))
    return ok ? { ok: true } : reply.code(404).send({ error: 'ไม่พบ key นี้' })
  })

  app.get('/dashboard/verifications', async (req, reply) => {
    const m = requireSession(db, req, reply)
    if (!m) return
    const limit = Math.min(Number((req.query as { limit?: string }).limit) || 50, 200)
    const rows = db
      .prepare(
        `SELECT id, trans_ref, sending_bank, verified, amount, provider, status, created_at
         FROM verifications WHERE merchant_id = ? ORDER BY id DESC LIMIT ?`,
      )
      .all(m.id, limit)
    return { verifications: rows }
  })

  // "Try it" verify from the dashboard — authenticated by session, no API key needed.
  app.post('/dashboard/verify', async (req, reply) => {
    const m = requireSession(db, req, reply)
    if (!m) return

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
    if (!payload) return reply.code(400).send({ error: 'ไม่พบ QR ในรูป หรือยังไม่ได้ใส่ payload' })

    if (!spendCredits(db, m.id, 1)) {
      return reply.code(402).send({ error: 'out of credits', message: 'เครดิตหมด — กรุณาเติมแพ็กเกจ' })
    }
    return reply.send(await verifySlip(db, { merchantId: m.id, payload, expectedAmount }))
  })

  // Buy a credit package. Payment integration is the next phase, so for now this
  // returns the price quote + a 402 (payment required) instead of granting credits.
  app.post('/dashboard/purchase', async (req, reply) => {
    const m = requireSession(db, req, reply)
    if (!m) return
    const b = (req.body ?? {}) as { package?: string; months?: number }
    const pkg = getPackage((b.package ?? '').trim())
    if (!pkg) return reply.code(400).send({ error: 'ไม่รู้จักแพ็กเกจนี้' })
    const period = BILLING_PERIODS.find((p) => p.months === Number(b.months)) ?? BILLING_PERIODS[0]
    const q = quote(pkg, period.months, period.discount)

    return reply.code(402).send({
      error: 'payment_required',
      message: 'ระบบชำระเงินจะเปิดในเฟสถัดไป (จะใช้ PromptPay QR)',
      package: pkg.id,
      quote: q,
    })
  })
}
