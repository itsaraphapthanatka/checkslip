import { createHash, randomBytes } from 'node:crypto'
import type { DB } from '../db/index.js'

/** SHA-256 hash of an API key. We only ever store the hash, never the plaintext. */
export function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex')
}

/** Generate a new opaque API key, e.g. "cs_3f9a...". */
export function generateApiKey(): string {
  return 'cs_' + randomBytes(24).toString('hex')
}

export function createApiKey(db: DB, merchantId: number, name: string): { id: number; key: string } {
  const key = generateApiKey()
  const res = db
    .prepare('INSERT INTO api_keys (merchant_id, name, key_hash, created_at) VALUES (?, ?, ?, ?)')
    .run(merchantId, name, hashKey(key), new Date().toISOString())
  return { id: Number(res.lastInsertRowid), key }
}

export interface ApiKeyOwner {
  id: number
  name: string
  merchantId: number | null
}

/** Resolve an API key to its row (incl. owning merchant). */
export function findApiKey(db: DB, key: string): ApiKeyOwner | null {
  const row = db
    .prepare('SELECT id, name, merchant_id, active FROM api_keys WHERE key_hash = ?')
    .get(hashKey(key)) as { id: number; name: string; merchant_id: number | null; active: number } | undefined
  if (!row || !row.active) return null
  return { id: row.id, name: row.name, merchantId: row.merchant_id }
}

export interface ApiKeyRow {
  id: number
  name: string
  active: number
  created_at: string
}

export function listApiKeys(db: DB, merchantId: number): ApiKeyRow[] {
  return db
    .prepare('SELECT id, name, active, created_at FROM api_keys WHERE merchant_id = ? ORDER BY id DESC')
    .all(merchantId) as unknown as ApiKeyRow[]
}

/** Revoke (deactivate) a key the merchant owns. Returns true if a row changed. */
export function revokeApiKey(db: DB, merchantId: number, keyId: number): boolean {
  const res = db
    .prepare('UPDATE api_keys SET active = 0 WHERE id = ? AND merchant_id = ?')
    .run(keyId, merchantId)
  return res.changes > 0
}
