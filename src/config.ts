import 'dotenv/config'

export type ProviderName = 'mock' | 'easyslip' | 'kbank' | 'scb' | 'slip2go' | 'auto'

export const config = {
  port: Number(process.env.PORT ?? 3000),
  adminToken: process.env.ADMIN_TOKEN ?? '',
  // set COOKIE_SECURE=true behind HTTPS in production
  cookieSecure: (process.env.COOKIE_SECURE ?? 'false') === 'true',
  provider: (process.env.PROVIDER ?? 'mock') as ProviderName,
  easyslipToken: process.env.EASYSLIP_TOKEN ?? '',
  easyslipBaseUrl: process.env.EASYSLIP_BASE_URL ?? 'https://developer.easyslip.com/api/v1',
  kbank: {
    // ---- shared transport / auth (both apps hit the same gateway) ----
    // sandbox: https://openapi-sandbox.kasikornbank.com | production: https://openapi.kasikornbank.com
    baseUrl: process.env.KBANK_BASE_URL ?? 'https://openapi-sandbox.kasikornbank.com',
    oauthPath: process.env.KBANK_OAUTH_PATH ?? '/v2/oauth/token',
    // "env-id" header required by the sandbox for the token call.
    oauthEnvId: process.env.KBANK_OAUTH_ENV_ID ?? 'OAUTH2',
    // send "x-test-mode: true" header (sandbox / test data)
    testMode: (process.env.KBANK_TEST_MODE ?? 'true') !== 'false',
    // optional Two-Way SSL (required in production)
    certPath: process.env.KBANK_CERT_PATH ?? '',
    keyPath: process.env.KBANK_KEY_PATH ?? '',

    // ---- QR Payment app (its own Consumer ID/Secret) ----
    qr: {
      // falls back to legacy KBANK_CONSUMER_ID/SECRET for backward compatibility
      consumerId: process.env.KBANK_QR_CONSUMER_ID ?? process.env.KBANK_CONSUMER_ID ?? '',
      consumerSecret: process.env.KBANK_QR_CONSUMER_SECRET ?? process.env.KBANK_CONSUMER_SECRET ?? '',
      partnerId: process.env.KBANK_PARTNER_ID ?? '',
      partnerSecret: process.env.KBANK_PARTNER_SECRET ?? '',
      merchantId: process.env.KBANK_MERCHANT_ID ?? '',
      // default sandbox env-id per QR operation (override per-request via body)
      requestEnvId: process.env.KBANK_QR_REQUEST_ENV_ID ?? '',
      inquiryEnvId: process.env.KBANK_QR_INQUIRY_ENV_ID ?? '',
      cancelEnvId: process.env.KBANK_QR_CANCEL_ENV_ID ?? '',
      voidEnvId: process.env.KBANK_QR_VOID_ENV_ID ?? '',
    },

    // ---- Slip Verification app (its own Consumer ID/Secret) ----
    slip: {
      consumerId: process.env.KBANK_SLIP_CONSUMER_ID ?? '',
      consumerSecret: process.env.KBANK_SLIP_CONSUMER_SECRET ?? '',
      // "env-id" for the slip-verify call (leave blank if not needed)
      verifyEnvId: process.env.KBANK_SLIP_VERIFY_ENV_ID ?? process.env.KBANK_VERIFY_ENV_ID ?? '',
    },
  },
  scb: {
    apiKey: process.env.SCB_API_KEY ?? '',
    apiSecret: process.env.SCB_API_SECRET ?? '',
    // sandbox: https://api-sandbox.partners.scb (+ /partners/sandbox/v1)
    // production: https://api.partners.scb (+ /partners/v1)
    baseUrl: process.env.SCB_BASE_URL ?? 'https://api-sandbox.partners.scb',
    apiPrefix: process.env.SCB_API_PREFIX ?? '/partners/sandbox/v1',
    lang: process.env.SCB_LANG ?? 'EN',
  },
  // Slip2Go (https://slip2go.com) — used for non-SCB slips when PROVIDER=auto, or on its own when PROVIDER=slip2go
  slip2go: {
    baseUrl: process.env.SLIP2GO_BASE_URL ?? 'https://connect.slip2go.com',
    secretKey: process.env.SLIP2GO_SECRET_KEY ?? '',
    checkDuplicate: (process.env.SLIP2GO_CHECK_DUPLICATE ?? 'false') === 'true',
  },
  databasePath: process.env.DATABASE_PATH ?? './data/checkslip.db',
}
