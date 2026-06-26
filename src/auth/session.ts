import { createHash, randomBytes } from 'node:crypto'
import type { DB } from '../db/index.js'
import { getMerchant, type Merchant } from './merchants.js'

export const SESSION_COOKIE = 'cs_session'
const SESSION_DAYS = 30

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** Create a session for a merchant; returns the raw cookie token. */
export function createSession(db: DB, merchantId: number): string {
  const token = randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString()
  db.prepare('INSERT INTO sessions (merchant_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    merchantId,
    hashToken(token),
    expiresAt,
    new Date().toISOString(),
  )
  return token
}

/** Resolve a session token to its merchant (null if invalid/expired). */
export function merchantForToken(db: DB, token: string): Merchant | null {
  const row = db
    .prepare('SELECT merchant_id, expires_at FROM sessions WHERE token_hash = ?')
    .get(hashToken(token)) as { merchant_id: number; expires_at: string } | undefined
  if (!row) return null
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token))
    return null
  }
  return getMerchant(db, row.merchant_id)
}

export function destroySession(db: DB, token: string): void {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token))
}

export const sessionMaxAgeSec = SESSION_DAYS * 86_400
