export interface Plan {
  id: string
  name: string
  /** Verifications allowed per calendar month. null = unlimited. */
  monthlyQuota: number | null
  /** Price in THB per month. */
  priceTHB: number
}

export const PLANS: Record<string, Plan> = {
  free: { id: 'free', name: 'Free', monthlyQuota: 50, priceTHB: 0 },
  starter: { id: 'starter', name: 'Starter', monthlyQuota: 5_000, priceTHB: 299 },
  pro: { id: 'pro', name: 'Pro', monthlyQuota: 30_000, priceTHB: 999 },
  unlimited: { id: 'unlimited', name: 'Unlimited', monthlyQuota: null, priceTHB: 2_500 },
}

export const DEFAULT_PLAN = 'free'

export function getPlan(id: string): Plan {
  return PLANS[id] ?? PLANS[DEFAULT_PLAN]
}
