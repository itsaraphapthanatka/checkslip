import { describe, it, expect } from 'vitest'
import { KBankQrService } from '../src/kbank/qrService.js'
import type { KBankPoster, KBankResponse } from '../src/kbank/client.js'

interface Captured {
  path: string
  body: any
  envId?: string
}

function makeFake(json: any): { client: KBankPoster; calls: Captured[] } {
  const calls: Captured[] = []
  const client: KBankPoster = {
    async postJson(path, body, opts): Promise<KBankResponse> {
      calls.push({ path, body, envId: opts?.envId })
      return { status: 200, json, text: JSON.stringify(json) }
    },
  }
  return { client, calls }
}

const partner = { partnerId: 'PTR1051673', partnerSecret: 'secret', merchantId: 'KB102057149704' }

describe('KBankQrService.generate', () => {
  it('builds the request envelope and normalizes the response', async () => {
    const { client, calls } = makeFake({ statusCode: '00', qrCode: '0002...', sof: ['PP'] })
    const svc = new KBankQrService(client, partner, { requestEnvId: 'QR002' })

    const out = await svc.generate({ partnerTxnUid: 'T1', qrType: '3', amount: 100, reference1: 'INV001' })

    expect(out.ok).toBe(true)
    expect(out.data.qrCode).toBe('0002...')
    const c = calls[0]
    expect(c.path).toBe('/v1/qrpayment/request')
    expect(c.envId).toBe('QR002')
    expect(c.body.partnerId).toBe('PTR1051673')
    expect(c.body.merchantId).toBe('KB102057149704')
    expect(c.body.qrType).toBe('3')
    expect(c.body.txnAmount).toBe('100.00') // number formatted to 2dp
    expect(c.body.txnCurrencyCode).toBe('THB')
    expect(typeof c.body.requestDt).toBe('string')
  })

  it('lets a per-request envId override the default', async () => {
    const { client, calls } = makeFake({ statusCode: '00', sof: ['CC'] })
    const svc = new KBankQrService(client, partner, { requestEnvId: 'QR002' })
    await svc.generate({ partnerTxnUid: 'T2', qrType: '4', amount: '250.00', envId: 'QR003' })
    expect(calls[0].envId).toBe('QR003')
    expect(calls[0].body.qrType).toBe('4')
  })
})

describe('KBankQrService inquiry / cancel / void', () => {
  it('routes to the right endpoints with origPartnerTxnUid', async () => {
    const { client, calls } = makeFake({ statusCode: '00', txnStatus: 'REQUESTED' })
    const svc = new KBankQrService(client, partner, {
      inquiryEnvId: 'QR004',
      cancelEnvId: 'QR008',
      voidEnvId: 'QR012',
    })

    await svc.inquiry({ partnerTxnUid: 'I1', origPartnerTxnUid: 'PARTNERTEST0001' })
    await svc.cancel({ partnerTxnUid: 'C1', origPartnerTxnUid: 'PARTNERTEST0001' })
    await svc.voidPayment({ partnerTxnUid: 'V1', origPartnerTxnUid: 'PARTNERTEST0011' })

    expect(calls.map((c) => c.path)).toEqual([
      '/v1/qrpayment/v4/inquiry',
      '/v1/qrpayment/cancel',
      '/v1/qrpayment/void',
    ])
    expect(calls.map((c) => c.envId)).toEqual(['QR004', 'QR008', 'QR012'])
    expect(calls[0].body.origPartnerTxnUid).toBe('PARTNERTEST0001')
  })

  it('surfaces business errors as ok=false with errorCode/errorDesc', async () => {
    const { client } = makeFake({
      statusCode: '10',
      errorCode: 'qr_paid',
      errorDesc: 'QR already paid. (EMQRP)',
    })
    const svc = new KBankQrService(client, partner, {})
    const out = await svc.cancel({ partnerTxnUid: 'C2', origPartnerTxnUid: 'PARTNERTEST0007' })
    expect(out.ok).toBe(false)
    expect(out.errorCode).toBe('qr_paid')
    expect(out.errorDesc).toContain('already paid')
  })
})
