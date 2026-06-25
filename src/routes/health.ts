import type { FastifyInstance } from 'fastify'
import { config } from '../config.js'

export function registerHealthRoutes(app: FastifyInstance) {
  app.get('/info', async () => ({
    name: 'checkslip',
    version: '0.1.0',
    provider: config.provider,
    endpoints: {
      ui: 'GET /',
      health: 'GET /health',
      verify: 'POST /api/v1/verify',
      qrGenerate: 'POST /api/v1/qr',
      qrInquiry: 'POST /api/v1/qr/inquiry',
      qrCancel: 'POST /api/v1/qr/cancel',
      qrVoid: 'POST /api/v1/qr/void',
      createKey: 'POST /admin/keys',
      listKeys: 'GET /admin/keys',
    },
  }))

  app.get('/health', async () => ({ status: 'ok', time: new Date().toISOString() }))
}
