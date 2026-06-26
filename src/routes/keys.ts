import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { DB } from '../db/index.js'
import { config } from '../config.js'
import { addCredits } from '../auth/merchants.js'
import {
  ADMIN_COOKIE,
  adminSessionMaxAgeSec,
  adminSessionValid,
  createAdminSession,
  destroyAdminSession,
  isValidAdminToken,
} from '../auth/adminSession.js'

/**
 * Admin access. Two equivalent credentials are accepted:
 *  - the `cs_admin` session cookie (set by POST /admin/login), or
 *  - the legacy `x-admin-token` header (for scripts / API clients).
 * Returns true if authorized; otherwise sends 401 and returns false.
 */
function requireAdmin(db: DB, req: FastifyRequest, reply: FastifyReply): boolean {
  const cookieOk = adminSessionValid(db, req.cookies?.[ADMIN_COOKIE])
  const headerOk = isValidAdminToken(req.headers['x-admin-token'])
  if (cookieOk || headerOk) return true
  reply.code(401).send({ error: 'unauthorized' })
  return false
}

const PLANS = ['trial', 'basic', 'standard', 'premium']

export function registerAdminRoutes(app: FastifyInstance, db: DB) {
  // ---- session ----
  app.post('/admin/login', async (req, reply) => {
    const token = ((req.body ?? {}) as { token?: string }).token ?? ''
    if (!isValidAdminToken(token)) return reply.code(401).send({ error: 'รหัสผ่านผู้ดูแลไม่ถูกต้อง' })
    reply.setCookie(ADMIN_COOKIE, createAdminSession(db), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: adminSessionMaxAgeSec,
      secure: config.cookieSecure,
    })
    return { ok: true }
  })

  app.post('/admin/logout', async (req, reply) => {
    destroyAdminSession(db, req.cookies?.[ADMIN_COOKIE])
    reply.clearCookie(ADMIN_COOKIE, { path: '/' })
    return { ok: true }
  })

  app.get('/admin/me', async (req, reply) => {
    if (!requireAdmin(db, req, reply)) return
    return { ok: true, provider: config.provider }
  })

  // ---- ops data ----
  app.get('/admin/stats', async (req, reply) => {
    if (!requireAdmin(db, req, reply)) return
    const merchants = (db.prepare('SELECT COUNT(*) AS n FROM merchants').get() as { n: number }).n
    const v = db
      .prepare('SELECT COUNT(*) AS total, COALESCE(SUM(verified),0) AS verified FROM verifications')
      .get() as { total: number; verified: number }
    const credits = (db.prepare('SELECT COALESCE(SUM(credits),0) AS n FROM merchants').get() as { n: number }).n
    return {
      provider: config.provider,
      merchants,
      verifications: v.total,
      verified: v.verified,
      creditsOutstanding: credits,
    }
  })

  app.get('/admin/merchants', async (req, reply) => {
    if (!requireAdmin(db, req, reply)) return
    const merchants = db
      .prepare(
        `SELECT m.id, m.email, m.name, m.plan, m.credits, m.created_at,
                (SELECT COUNT(*) FROM verifications v WHERE v.merchant_id = m.id) AS verifications
         FROM merchants m ORDER BY m.id DESC`,
      )
      .all()
    return { merchants }
  })

  // grant credits / change plan for a merchant
  app.post('/admin/merchants/:id/credits', async (req, reply) => {
    if (!requireAdmin(db, req, reply)) return
    const id = Number((req.params as { id: string }).id)
    const b = (req.body ?? {}) as { credits?: number; plan?: string }
    const amount = Number(b.credits)
    if (!Number.isFinite(amount) || amount === 0) return reply.code(400).send({ error: 'ระบุจำนวนเครดิต (+/-)' })
    if (b.plan && !PLANS.includes(b.plan)) return reply.code(400).send({ error: 'แพ็กเกจไม่ถูกต้อง' })
    const exists = db.prepare('SELECT 1 FROM merchants WHERE id = ?').get(id)
    if (!exists) return reply.code(404).send({ error: 'ไม่พบร้านนี้' })
    addCredits(db, id, amount, b.plan)
    const m = db.prepare('SELECT id, email, plan, credits FROM merchants WHERE id = ?').get(id)
    return { ok: true, merchant: m }
  })

  app.get('/admin/verifications', async (req, reply) => {
    if (!requireAdmin(db, req, reply)) return
    const limit = Math.min(Number((req.query as { limit?: string }).limit) || 50, 200)
    const rows = db
      .prepare(
        `SELECT v.id, v.merchant_id, m.email AS merchant_email, v.trans_ref, v.sending_bank,
                v.verified, v.amount, v.provider, v.status, v.created_at
         FROM verifications v LEFT JOIN merchants m ON m.id = v.merchant_id
         ORDER BY v.id DESC LIMIT ?`,
      )
      .all(limit)
    return { verifications: rows }
  })
}
