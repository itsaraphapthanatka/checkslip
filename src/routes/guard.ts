import type { FastifyReply, FastifyRequest } from 'fastify'
import type { DB } from '../db/index.js'
import { findApiKey, type ApiKeyOwner } from '../auth/apiKey.js'
import { SESSION_COOKIE, merchantForToken } from '../auth/session.js'
import type { Merchant } from '../auth/merchants.js'

/**
 * Validate the x-api-key header. On failure sends a 401 and returns null —
 * the caller should `return` immediately when null.
 */
export function requireApiKey(db: DB, req: FastifyRequest, reply: FastifyReply): ApiKeyOwner | null {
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

/** Resolve the logged-in merchant from the session cookie, or 401. */
export function requireSession(db: DB, req: FastifyRequest, reply: FastifyReply): Merchant | null {
  const token = req.cookies?.[SESSION_COOKIE]
  const merchant = token ? merchantForToken(db, token) : null
  if (!merchant) {
    reply.code(401).send({ error: 'not authenticated' })
    return null
  }
  return merchant
}
