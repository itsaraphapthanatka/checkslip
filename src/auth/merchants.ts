import type { DB } from '../db/index.js'
import { hashPassword, verifyPassword } from './password.js'
import { DEFAULT_PLAN, getPlan } from '../plans.js'

export interface Merchant {
  id: number
  email: string
  name: string
  plan: string
  created_at: string
}

export function createMerchant(
  db: DB,
  email: string,
  password: string,
  name: string,
): Merchant {
  const res = db
    .prepare('INSERT INTO merchants (email, password_hash, name, plan, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(email.toLowerCase(), hashPassword(password), name, DEFAULT_PLAN, new Date().toISOString())
  return getMerchant(db, Number(res.lastInsertRowid))!
}

export function getMerchant(db: DB, id: number): Merchant | null {
  return (db
    .prepare('SELECT id, email, name, plan, created_at FROM merchants WHERE id = ?')
    .get(id) as Merchant | undefined) ?? null
}

export function authenticate(db: DB, email: string, password: string): Merchant | null {
  const row = db
    .prepare('SELECT id, email, name, plan, created_at, password_hash FROM merchants WHERE email = ?')
    .get(email.toLowerCase()) as (Merchant & { password_hash: string }) | undefined
  if (!row || !verifyPassword(password, row.password_hash)) return null
  const { password_hash, ...merchant } = row
  return merchant
}

export function emailExists(db: DB, email: string): boolean {
  return !!db.prepare('SELECT 1 FROM merchants WHERE email = ?').get(email.toLowerCase())
}

/** Verifications used by this merchant in the current calendar month (UTC). */
export function usageThisMonth(db: DB, merchantId: number): number {
  const since = new Date()
  const monthStart = new Date(Date.UTC(since.getUTCFullYear(), since.getUTCMonth(), 1)).toISOString()
  const row = db
    .prepare('SELECT COUNT(*) AS n FROM verifications WHERE merchant_id = ? AND created_at >= ?')
    .get(merchantId, monthStart) as { n: number }
  return row.n
}

export interface UsageInfo {
  used: number
  quota: number | null
  plan: string
  remaining: number | null
  exceeded: boolean
}

export function getUsage(db: DB, merchant: Merchant): UsageInfo {
  const plan = getPlan(merchant.plan)
  const used = usageThisMonth(db, merchant.id)
  const quota = plan.monthlyQuota
  return {
    used,
    quota,
    plan: plan.id,
    remaining: quota == null ? null : Math.max(0, quota - used),
    exceeded: quota != null && used >= quota,
  }
}

export function setPlan(db: DB, merchantId: number, plan: string): void {
  db.prepare('UPDATE merchants SET plan = ? WHERE id = ?').run(getPlan(plan).id, merchantId)
}
