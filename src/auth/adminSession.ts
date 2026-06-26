import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { DB } from '../db/index.js'
import { config } from '../config.js'

export const ADMIN_COOKIE = 'cs_admin'
const ADMIN_SESSION_DAYS = 7

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** Constant-time check of a candidate token against the configured ADMIN_TOKEN. */
export function isValidAdminToken(candidate: unknown): boolean {
  if (!config.adminToken || typeof candidate !== 'string') return false
  // hash both sides → equal-length buffers, so timingSafeEqual never throws
  const a = Buffer.from(hashToken(candidate), 'hex')
  const b = Buffer.from(hashToken(config.adminToken), 'hex')
  return timingSafeEqual(a, b)
}

/** Create an admin session; returns the raw cookie token. */
export function createAdminSession(db: DB): string {
  const token = randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_DAYS * 86_400_000).toISOString()
  db.prepare('INSERT INTO admin_sessions (token_hash, expires_at, created_at) VALUES (?, ?, ?)').run(
    hashToken(token),
    expiresAt,
    new Date().toISOString(),
  )
  return token
}

/** True if the cookie token maps to a live admin session. */
export function adminSessionValid(db: DB, token: string | undefined): boolean {
  if (!token) return false
  const row = db
    .prepare('SELECT expires_at FROM admin_sessions WHERE token_hash = ?')
    .get(hashToken(token)) as { expires_at: string } | undefined
  if (!row) return false
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(hashToken(token))
    return false
  }
  return true
}

export function destroyAdminSession(db: DB, token: string | undefined): void {
  if (token) db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(hashToken(token))
}

export const adminSessionMaxAgeSec = ADMIN_SESSION_DAYS * 86_400
