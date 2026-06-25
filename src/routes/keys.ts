import type { FastifyInstance } from 'fastify'
import type { DB } from '../db/index.js'
import { config } from '../config.js'
import { createApiKey } from '../auth/apiKey.js'

function isAdmin(token: unknown): boolean {
  return Boolean(config.adminToken) && token === config.adminToken
}

export function registerKeyRoutes(app: FastifyInstance, db: DB) {
  app.post('/admin/keys', async (req, reply) => {
    if (!isAdmin(req.headers['x-admin-token'])) {
      return reply.code(401).send({ error: 'unauthorized' })
    }
    const body = (req.body ?? {}) as { name?: string }
    if (!body.name) return reply.code(400).send({ error: 'name is required' })

    const { id, key } = createApiKey(db, body.name)
    return reply.code(201).send({
      id,
      name: body.name,
      apiKey: key,
      note: 'Store this key now — it is shown only once and cannot be retrieved again.',
    })
  })

  app.get('/admin/keys', async (req, reply) => {
    if (!isAdmin(req.headers['x-admin-token'])) {
      return reply.code(401).send({ error: 'unauthorized' })
    }
    const keys = db
      .prepare('SELECT id, name, active, created_at FROM api_keys ORDER BY id')
      .all()
    return { keys }
  })
}
