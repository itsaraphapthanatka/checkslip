import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import Fastify, { type FastifyInstance } from 'fastify'
import multipart from '@fastify/multipart'
import fastifyStatic from '@fastify/static'
import cookie from '@fastify/cookie'
import { config } from './config.js'
import { initDb } from './db/index.js'
import { registerHealthRoutes } from './routes/health.js'
import { registerAdminRoutes } from './routes/keys.js'
import { registerVerifyRoutes } from './routes/verify.js'
import { registerQrRoutes } from './routes/qr.js'
import { registerAuthRoutes } from './routes/auth.js'
import { registerDashboardRoutes } from './routes/dashboard.js'

// public/ sits at the project root, one level up from both src/ and dist/.
const publicDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')

/** Build a fully-wired Fastify app (without calling listen). */
export async function buildServer(): Promise<FastifyInstance> {
  const app = Fastify({ logger: true })
  await app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024 } })
  await app.register(cookie)
  await app.register(fastifyStatic, { root: publicDir })

  const db = initDb(config.databasePath)

  registerHealthRoutes(app)
  registerAuthRoutes(app, db)
  registerDashboardRoutes(app, db)
  registerAdminRoutes(app, db)
  registerVerifyRoutes(app, db)
  registerQrRoutes(app, db)

  // dashboard / auth pages (static files served by name)
  app.get('/login', (_req, reply) => reply.sendFile('login.html'))
  app.get('/app', (_req, reply) => reply.sendFile('app.html'))
  app.get('/admin/login', (_req, reply) => reply.sendFile('admin-login.html'))
  app.get('/admin', (_req, reply) => reply.sendFile('admin.html'))

  return app
}
