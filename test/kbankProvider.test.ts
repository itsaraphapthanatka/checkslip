import { describe, it, expect } from 'vitest'
import { KBankProvider } from '../src/providers/kbank.js'
import type { KBankPoster, KBankResponse } from '../src/kbank/client.js'

/** Fake client that returns a fixed KBank response regardless of input. */
function fakeClient(json: any): KBankPoster {
  return {
    async postJson(): Promise<KBankResponse> {
      return { status: 200, json, text: JSON.stringify(json) }
    },
  }
}

// The exact example response from KBank's Slip Verification API docs.
const DOC_EXAMPLE = {
  rqUID: '783_20191108_v4UIS1K2Mobile',
  kbankTxnId: 'rrt-6584062560186912337-b-gse1-20836-48028137-3',
  statusCode: '0000',
  statusMessage: 'SUCCESS',
  data: {
    language: 'TH',
    transRef: '010092101507665143',
    sendingBank: '004',
    receivingBank: '004',
    transDate: '20200401',
    transTime: '10:15:07',
    sender: {
      displayName: 'นาย ธนาคาร ก',
      name: 'Mr. Thanakarn K',
      proxy: { type: null, value: null },
      account: { type: 'BANKAC', value: 'xxx-x-x0209-x' },
    },
    receiver: {
      displayName: 'กสิกร ร',
      name: 'KASIKORN R',
      proxy: { type: '', value: '' },
      account: { type: 'BANKAC', value: 'xxx-x-x3109-x' },
    },
    amount: 1,
    paidLocalAmount: 1,
    paidLocalCurrency: '764',
    countryCode: 'TH',
    transFeeAmount: 0,
    ref1: '',
    ref2: '',
    ref3: '',
    toMerchantId: '',
  },
}

const ref = { raw: 'qr', sendingBank: '004', transRef: '010092101507665143' }

describe('KBankProvider (against official doc example)', () => {
  it('maps a successful (statusCode 0000) response correctly', async () => {
    const p = new KBankProvider(fakeClient(DOC_EXAMPLE), '')
    const r = await p.verify(ref)

    expect(r.verified).toBe(true)
    expect(r.provider).toBe('kbank')
    expect(r.transRef).toBe('010092101507665143')
    expect(r.amount).toBe(1)
    expect(r.currency).toBe('THB')
    expect(r.sender).toEqual({ bank: '004', name: 'Mr. Thanakarn K', account: 'xxx-x-x0209-x' })
    expect(r.receiver).toEqual({ bank: '004', name: 'KASIKORN R', account: 'xxx-x-x3109-x' })
    expect(r.transTimestamp).toBe('20200401T10:15:07')
  })

  it('treats a non-0000 statusCode as not verified', async () => {
    const p = new KBankProvider(
      fakeClient({ statusCode: '1099', statusMessage: 'NOT FOUND' }),
      '',
    )
    const r = await p.verify(ref)
    expect(r.verified).toBe(false)
    expect(r.error).toBe('NOT FOUND')
  })

  it('rejects a payload without sendingBank/transRef before calling the API', async () => {
    const p = new KBankProvider(fakeClient(DOC_EXAMPLE), '')
    const r = await p.verify({ raw: 'not-a-slip' })
    expect(r.verified).toBe(false)
    expect(r.error).toMatch(/sendingBank|transRef/)
  })
})
