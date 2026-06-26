import { describe, it, expect } from 'vitest'
import { ScbProvider } from '../src/providers/scb.js'
import type { ScbGetter, ScbResponse } from '../src/scb/client.js'

function fakeClient(json: any, httpStatus = 200): ScbGetter {
  return {
    async get(): Promise<ScbResponse> {
      return { httpStatus, json }
    },
  }
}

const SUCCESS = {
  status: { code: 1000, description: 'success' },
  data: {
    transRef: '5023440000123456789',
    sendingBank: '014',
    receivingBank: '004',
    amount: 120.5,
    transDate: '20240115',
    transTime: '09:30:00',
    sender: {
      displayName: 'นาย สยาม พ',
      name: 'Mr. Siam P',
      account: { type: 'BANKAC', value: 'xxx-x-x1111-x' },
    },
    receiver: {
      displayName: 'นาง กสิกร ก',
      name: 'Mrs. Kasikorn K',
      account: { type: 'BANKAC', value: 'xxx-x-x2222-x' },
    },
    ref1: 'INV001',
  },
}

const ref = { raw: 'qr', sendingBank: '014', transRef: '5023440000123456789' }

describe('ScbProvider', () => {
  it('maps a successful (status.code 1000) response', async () => {
    const p = new ScbProvider(fakeClient(SUCCESS))
    const r = await p.verify(ref)
    expect(r.verified).toBe(true)
    expect(r.provider).toBe('scb')
    expect(r.transRef).toBe('5023440000123456789')
    expect(r.amount).toBe(120.5)
    expect(r.currency).toBe('THB')
    expect(r.sender).toEqual({ bank: '014', name: 'Mr. Siam P', account: 'xxx-x-x1111-x' })
    expect(r.receiver).toEqual({ bank: '004', name: 'Mrs. Kasikorn K', account: 'xxx-x-x2222-x' })
    expect(r.transTimestamp).toBe('20240115T09:30:00')
  })

  it('treats a non-1000 status as not verified and surfaces the description', async () => {
    const p = new ScbProvider(
      fakeClient({ status: { code: 8101, description: 'Invalid response from downstream service' } }, 400),
    )
    const r = await p.verify(ref)
    expect(r.verified).toBe(false)
    expect(r.error).toBe('Invalid response from downstream service')
  })

  it('rejects a payload without sendingBank/transRef before calling SCB', async () => {
    const p = new ScbProvider(fakeClient(SUCCESS))
    const r = await p.verify({ raw: 'x' })
    expect(r.verified).toBe(false)
    expect(r.error).toMatch(/sendingBank|transRef/)
  })
})
