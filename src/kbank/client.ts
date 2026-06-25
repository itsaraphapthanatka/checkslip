import https from 'node:https'
import { readFileSync } from 'node:fs'
import { config } from '../config.js'

export interface KBankClientOptions {
  consumerId: string
  consumerSecret: string
  baseUrl: string
  oauthPath: string
  /** "env-id" header for the OAuth token call (sandbox requires "OAUTH2"). */
  oauthEnvId: string
  testMode: boolean
  /** Optional client certificate for Two-Way SSL (required in production). */
  certPath?: string
  keyPath?: string
}

export interface KBankResponse {
  status: number
  json: any
  text: string
}

/** Minimal surface the services depend on — lets tests inject a fake. */
export interface KBankPoster {
  postJson(path: string, body: unknown, opts?: { envId?: string }): Promise<KBankResponse>
}

/**
 * Shared KBank Open API client.
 *
 * Handles OAuth2 client-credentials (token cached until ~1 min before expiry,
 * which respects KBank's "max 5 token requests / 30 min" limit) and signs every
 * call with the bearer token + x-test-mode + optional per-call env-id. Supports
 * Two-Way SSL via a client certificate (required in production).
 */
export class KBankClient implements KBankPoster {
  private token: string | null = null
  private tokenExpiresAt = 0
  private readonly agent?: https.Agent

  constructor(private readonly opts: KBankClientOptions) {
    if (opts.certPath && opts.keyPath) {
      this.agent = new https.Agent({
        cert: readFileSync(opts.certPath),
        key: readFileSync(opts.keyPath),
      })
    }
  }

  async postJson(path: string, body: unknown, opts?: { envId?: string }): Promise<KBankResponse> {
    const token = await this.getToken()
    return this.rawRequest({
      method: 'POST',
      url: `${this.opts.baseUrl}${path}`,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(opts?.envId ? { 'env-id': opts.envId } : {}),
        ...(this.opts.testMode ? { 'x-test-mode': 'true' } : {}),
      },
      body: JSON.stringify(body),
    })
  }

  async getToken(): Promise<string> {
    if (this.token && Date.now() < this.tokenExpiresAt) return this.token

    const basic = Buffer.from(`${this.opts.consumerId}:${this.opts.consumerSecret}`).toString('base64')
    const res = await this.rawRequest({
      method: 'POST',
      url: `${this.opts.baseUrl}${this.opts.oauthPath}`,
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        ...(this.opts.oauthEnvId ? { 'env-id': this.opts.oauthEnvId } : {}),
        ...(this.opts.testMode ? { 'x-test-mode': 'true' } : {}),
      },
      body: 'grant_type=client_credentials',
    })

    const accessToken: string | undefined = res.json?.access_token
    if (!accessToken) {
      throw new Error(
        `KBank OAuth failed (HTTP ${res.status}): ${res.json?.error_description ?? res.json?.error ?? res.text.slice(0, 200)}`,
      )
    }
    const expiresIn = Number(res.json?.expires_in ?? 1800)
    this.token = accessToken
    this.tokenExpiresAt = Date.now() + (expiresIn - 60) * 1000
    return accessToken
  }

  private rawRequest(o: {
    method: string
    url: string
    headers: Record<string, string>
    body?: string
  }): Promise<KBankResponse> {
    return new Promise((resolve, reject) => {
      const u = new URL(o.url)
      const req = https.request(
        {
          method: o.method,
          hostname: u.hostname,
          port: u.port || 443,
          path: u.pathname + u.search,
          headers: o.headers,
          agent: this.agent,
        },
        (res) => {
          let data = ''
          res.setEncoding('utf8')
          res.on('data', (c) => (data += c))
          res.on('end', () => {
            let json: any
            try {
              json = JSON.parse(data)
            } catch {
              json = undefined
            }
            resolve({ status: res.statusCode ?? 0, json, text: data })
          })
        },
      )
      req.on('error', reject)
      if (o.body) req.write(o.body)
      req.end()
    })
  }
}

// One client (and one token cache) per Consumer ID. KBank issues a separate app
// per product, so QR Payment and Slip Verification use different credentials.
const clients = new Map<string, KBankClient>()

function clientFor(consumerId: string, consumerSecret: string): KBankClient {
  const existing = clients.get(consumerId)
  if (existing) return existing
  const k = config.kbank
  const client = new KBankClient({
    consumerId,
    consumerSecret,
    baseUrl: k.baseUrl,
    oauthPath: k.oauthPath,
    oauthEnvId: k.oauthEnvId,
    testMode: k.testMode,
    certPath: k.certPath || undefined,
    keyPath: k.keyPath || undefined,
  })
  clients.set(consumerId, client)
  return client
}

/** KBank client for the QR Payment app. */
export function getQrClient(): KBankClient {
  const { consumerId, consumerSecret } = config.kbank.qr
  if (!consumerId || !consumerSecret) {
    throw new Error('QR Payment needs KBANK_QR_CONSUMER_ID and KBANK_QR_CONSUMER_SECRET (legacy KBANK_CONSUMER_ID/SECRET also accepted)')
  }
  return clientFor(consumerId, consumerSecret)
}

/** KBank client for the Slip Verification app. */
export function getSlipClient(): KBankClient {
  const { consumerId, consumerSecret } = config.kbank.slip
  if (!consumerId || !consumerSecret) {
    throw new Error('Slip verification needs KBANK_SLIP_CONSUMER_ID and KBANK_SLIP_CONSUMER_SECRET')
  }
  return clientFor(consumerId, consumerSecret)
}
