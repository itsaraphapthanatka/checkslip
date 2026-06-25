import 'dotenv/config'

export type ProviderName = 'mock' | 'easyslip' | 'kbank'

export const config = {
  port: Number(process.env.PORT ?? 3000),
  adminToken: process.env.ADMIN_TOKEN ?? '',
  provider: (process.env.PROVIDER ?? 'mock') as ProviderName,
  easyslipToken: process.env.EASYSLIP_TOKEN ?? '',
  easyslipBaseUrl: process.env.EASYSLIP_BASE_URL ?? 'https://developer.easyslip.com/api/v1',
  kbank: {
    consumerId: process.env.KBANK_CONSUMER_ID ?? '',
    consumerSecret: process.env.KBANK_CONSUMER_SECRET ?? '',
    // sandbox: https://openapi-sandbox.kasikornbank.com | production: https://openapi.kasikornbank.com
    baseUrl: process.env.KBANK_BASE_URL ?? 'https://openapi-sandbox.kasikornbank.com',
    oauthPath: process.env.KBANK_OAUTH_PATH ?? '/v2/oauth/token',
    // "env-id" header required by the sandbox: OAUTH2 for the token call.
    oauthEnvId: process.env.KBANK_OAUTH_ENV_ID ?? 'OAUTH2',
    // "env-id" for the slip-verify call (product-specific; leave blank if not needed).
    verifyEnvId: process.env.KBANK_VERIFY_ENV_ID ?? '',
    // send "x-test-mode: true" header (sandbox / test data)
    testMode: (process.env.KBANK_TEST_MODE ?? 'true') !== 'false',
    // optional Two-Way SSL (required in production)
    certPath: process.env.KBANK_CERT_PATH ?? '',
    keyPath: process.env.KBANK_KEY_PATH ?? '',
    // QR Payment: partner/merchant identity (sandbox exercise values by default)
    partnerId: process.env.KBANK_PARTNER_ID ?? '',
    partnerSecret: process.env.KBANK_PARTNER_SECRET ?? '',
    merchantId: process.env.KBANK_MERCHANT_ID ?? '',
    // default sandbox env-id per QR operation (override per-request via body)
    qr: {
      requestEnvId: process.env.KBANK_QR_REQUEST_ENV_ID ?? '',
      inquiryEnvId: process.env.KBANK_QR_INQUIRY_ENV_ID ?? '',
      cancelEnvId: process.env.KBANK_QR_CANCEL_ENV_ID ?? '',
      voidEnvId: process.env.KBANK_QR_VOID_ENV_ID ?? '',
    },
  },
  databasePath: process.env.DATABASE_PATH ?? './data/checkslip.db',
}
