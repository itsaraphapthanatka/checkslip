import { randomUUID } from 'node:crypto'
import { config } from '../config.js'

export interface ScbClientOptions {
  apiKey: string
  apiSecret: string
  baseUrl: string
  apiPrefix: string
  lang: string
}

export interface ScbResponse {
  httpStatus: number
  json: any
}

/** Minimal surface the provider depends on — lets tests inject a fake. */
export interface ScbGetter {
  get(path: string, query?: Record<string, string>): Promise<ScbResponse>
}

/**
 * SCB (Siam Commercial Bank) Open API client.
 *
 * Auth differs from KBank: a 2-legged OAuth where the token is requested with a
 * JSON body { applicationKey, applicationSecret } plus the resourceOwnerId /
 * requestUId headers; every call then carries `authorization: Bearer <token>`
 * and a fresh requestUId. No mutual TLS required.
 * Reference: https://developer.scb
 */
export class ScbClient implements ScbGetter {
  private token: string | null = null
  private tokenExpiresAt = 0

  constructor(private readonly opts: ScbClientOptions) {}

  private base(): string {
    return this.opts.baseUrl + this.opts.apiPrefix
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      resourceOwnerId: this.opts.apiKey,
      requestUId: randomUUID(),
      'accept-language': this.opts.lang,
      ...extra,
    }
  }

  async getToken(): Promise<string> {
    if (this.token && Date.now() < this.tokenExpiresAt) return this.token

    const res = await fetch(`${this.base()}/oauth/token`, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        applicationKey: this.opts.apiKey,
        applicationSecret: this.opts.apiSecret,
      }),
    })
    const json: any = await res.json().catch(() => ({}))
    const token: string | undefined = json?.data?.accessToken
    if (!token) {
      throw new Error(
        `SCB OAuth failed (HTTP ${res.status}): ${json?.status?.description ?? 'no accessToken in response'}`,
      )
    }
    const expiresIn = Number(json.data.expiresIn ?? 1800)
    this.token = token
    this.tokenExpiresAt = Date.now() + (expiresIn - 60) * 1000
    return token
  }

  async get(path: string, query: Record<string, string> = {}): Promise<ScbResponse> {
    const token = await this.getToken()
    const qs = new URLSearchParams(query).toString()
    const res = await fetch(`${this.base()}${path}${qs ? `?${qs}` : ''}`, {
      headers: this.headers({ authorization: `Bearer ${token}` }),
    })
    const json: any = await res.json().catch(() => ({}))
    return { httpStatus: res.status, json }
  }
}

let cached: ScbClient | null = null

/** Build the SCB client from env config (memoized — one token cache). */
export function getScbClient(): ScbClient {
  if (cached) return cached
  const s = config.scb
  if (!s.apiKey || !s.apiSecret) {
    throw new Error('SCB_API_KEY and SCB_API_SECRET are required when PROVIDER=scb')
  }
  cached = new ScbClient(s)
  return cached
}
