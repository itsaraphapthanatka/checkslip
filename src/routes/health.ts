import type { FastifyInstance } from 'fastify'
import { config } from '../config.js'

export function registerHealthRoutes(app: FastifyInstance) {
  app.get('/info', async () => ({
    name: 'checkslip',
    version: '0.1.0',
    provider: config.provider,
    endpoints: {
      landing: 'GET /',
      login: 'GET /login',
      dashboard: 'GET /app',
      health: 'GET /health',
      register: 'POST /auth/register',
      authLogin: 'POST /auth/login',
      verify: 'POST /api/v1/verify',
      qr: 'POST /api/v1/qr[/inquiry|/cancel|/void]',
      dashboardApi: 'GET /dashboard/overview · /keys · /verifications',
    },
  }))

  app.get('/health', async () => ({ status: 'ok', time: new Date().toISOString() }))
}
