import type { DB } from '../db/index.js'
import { hashPassword, verifyPassword } from './password.js'
import { TRIAL_CREDITS } from '../plans.js'

export interface Merchant {
  id: number
  email: string
  name: string
  plan: string
  credits: number
  created_at: string
}

const COLS = 'id, email, name, plan, credits, created_at'

export function createMerchant(db: DB, email: string, password: string, name: string): Merchant {
  const res = db
    .prepare('INSERT INTO merchants (email, password_hash, name, plan, credits, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(email.toLowerCase(), hashPassword(password), name, 'trial', TRIAL_CREDITS, new Date().toISOString())
  return getMerchant(db, Number(res.lastInsertRowid))!
}

export function getMerchant(db: DB, id: number): Merchant | null {
  return (db.prepare(`SELECT ${COLS} FROM merchants WHERE id = ?`).get(id) as Merchant | undefined) ?? null
}

export function authenticate(db: DB, email: string, password: string): Merchant | null {
  const row = db
    .prepare(`SELECT ${COLS}, password_hash FROM merchants WHERE email = ?`)
    .get(email.toLowerCase()) as (Merchant & { password_hash: string }) | undefined
  if (!row || !verifyPassword(password, row.password_hash)) return null
  const { password_hash, ...merchant } = row
  return merchant
}

export function emailExists(db: DB, email: string): boolean {
  return !!db.prepare('SELECT 1 FROM merchants WHERE email = ?').get(email.toLowerCase())
}

/** Total verifications this merchant has ever run. */
export function totalVerifications(db: DB, merchantId: number): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM verifications WHERE merchant_id = ?').get(merchantId) as { n: number }).n
}

export interface UsageInfo {
  credits: number
  totalVerified: number
  plan: string
}

export function getUsage(db: DB, merchant: Merchant): UsageInfo {
  const fresh = getMerchant(db, merchant.id) ?? merchant
  return { credits: fresh.credits, totalVerified: totalVerifications(db, merchant.id), plan: fresh.plan }
}

/** Atomically spend `n` credits. Returns true if the balance was sufficient. */
export function spendCredits(db: DB, merchantId: number, n = 1): boolean {
  const res = db
    .prepare('UPDATE merchants SET credits = credits - ? WHERE id = ? AND credits >= ?')
    .run(n, merchantId, n)
  return res.changes > 0
}

export function addCredits(db: DB, merchantId: number, n: number, plan?: string): void {
  if (plan) db.prepare('UPDATE merchants SET credits = credits + ?, plan = ? WHERE id = ?').run(n, plan, merchantId)
  else db.prepare('UPDATE merchants SET credits = credits + ? WHERE id = ?').run(n, merchantId)
}
