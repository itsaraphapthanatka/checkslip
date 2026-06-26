/** Credits granted to a new account on sign-up (free trial). */
export const TRIAL_CREDITS = 100

export interface Package {
  id: string
  name: string
  /** Verification credits granted per month of the package. */
  creditsPerMonth: number
  /** Price per month in THB. */
  priceTHB: number
  popular?: boolean
}

export const PACKAGES: Record<string, Package> = {
  basic: { id: 'basic', name: 'BASIC', creditsPerMonth: 3_000, priceTHB: 199 },
  standard: { id: 'standard', name: 'STANDARD', creditsPerMonth: 10_000, priceTHB: 590, popular: true },
  premium: { id: 'premium', name: 'PREMIUM', creditsPerMonth: 30_000, priceTHB: 1_490 },
}

export interface BillingPeriod {
  months: number
  label: string
  /** Fractional discount applied to the total (e.g. 0.1 = 10% off). */
  discount: number
}

export const BILLING_PERIODS: BillingPeriod[] = [
  { months: 1, label: 'รายเดือน', discount: 0 },
  { months: 3, label: '3 เดือน', discount: 0.05 },
  { months: 6, label: '6 เดือน', discount: 0.1 },
]

export function getPackage(id: string): Package | null {
  return PACKAGES[id] ?? null
}

/** Total price + credits for a package over a billing period. */
export function quote(pkg: Package, months: number, discount: number) {
  const gross = pkg.priceTHB * months
  return {
    months,
    credits: pkg.creditsPerMonth * months,
    priceTHB: Math.round(gross * (1 - discount)),
    fullPriceTHB: gross,
  }
}
