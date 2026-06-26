import { config } from '../config.js'
import { MockProvider } from './mock.js'
import { EasySlipProvider } from './easyslip.js'
import { KBankProvider } from './kbank.js'
import { getSlipClient } from '../kbank/client.js'
import { ScbProvider } from './scb.js'
import { getScbClient } from '../scb/client.js'
import type { VerificationProvider } from './types.js'

let cached: VerificationProvider | null = null

/** Build the configured verification provider (memoized). */
export function getProvider(): VerificationProvider {
  if (cached) return cached
  switch (config.provider) {
    case 'easyslip':
      if (!config.easyslipToken) {
        throw new Error('EASYSLIP_TOKEN is required when PROVIDER=easyslip')
      }
      cached = new EasySlipProvider(config.easyslipToken, config.easyslipBaseUrl)
      break
    case 'kbank':
      cached = new KBankProvider(getSlipClient(), config.kbank.slip.verifyEnvId)
      break
    case 'scb':
      cached = new ScbProvider(getScbClient())
      break
    case 'mock':
    default:
      cached = new MockProvider()
  }
  return cached
}
