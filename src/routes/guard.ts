import type { FastifyReply, FastifyRequest } from 'fastify'
import type { DB } from '../db/index.js'
import { findApiKey } from '../auth/apiKey.js'

/**
 * Validate the x-api-key header. On failure sends a 401 and returns null —
 * the caller should `return` immediately when null.
 */
export function requireApiKey(
  db: DB,
  req: FastifyRequest,
  reply: FastifyReply,
): { id: number; name: string } | null {
  const apiKey = req.headers['x-api-key']
  if (typeof apiKey !== 'string') {
    reply.code(401).send({ error: 'missing x-api-key header' })
    return null
  }
  const key = findApiKey(db, apiKey)
  if (!key) {
    reply.code(401).send({ error: 'invalid api key' })
    return null
  }
  return key
}
