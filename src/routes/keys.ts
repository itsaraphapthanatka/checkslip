import type { FastifyInstance } from 'fastify'
import type { DB } from '../db/index.js'
import { config } from '../config.js'

function isAdmin(token: unknown): boolean {
  return Boolean(config.adminToken) && token === config.adminToken
}

/** Ops endpoints, protected by x-admin-token. API keys are now self-service per merchant. */
export function registerAdminRoutes(app: FastifyInstance, db: DB) {
  app.get('/admin/merchants', async (req, reply) => {
    if (!isAdmin(req.headers['x-admin-token'])) return reply.code(401).send({ error: 'unauthorized' })
    const merchants = db
      .prepare(
        `SELECT m.id, m.email, m.name, m.plan, m.created_at,
                (SELECT COUNT(*) FROM verifications v WHERE v.merchant_id = m.id) AS verifications
         FROM merchants m ORDER BY m.id DESC`,
      )
      .all()
    return { merchants }
  })
}
