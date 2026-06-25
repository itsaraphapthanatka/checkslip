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

export function createApiKey(db: DB, name: string): { id: number; key: string } {
  const key = generateApiKey()
  const res = db
    .prepare('INSERT INTO api_keys (name, key_hash, created_at) VALUES (?, ?, ?)')
    .run(name, hashKey(key), new Date().toISOString())
  return { id: Number(res.lastInsertRowid), key }
}

export function findApiKey(db: DB, key: string): { id: number; name: string } | null {
  const row = db
    .prepare('SELECT id, name, active FROM api_keys WHERE key_hash = ?')
    .get(hashKey(key)) as { id: number; name: string; active: number } | undefined
  if (!row || !row.active) return null
  return { id: row.id, name: row.name }
}
