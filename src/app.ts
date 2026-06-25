import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import Fastify, { type FastifyInstance } from 'fastify'
import multipart from '@fastify/multipart'
import fastifyStatic from '@fastify/static'
import { config } from './config.js'
import { initDb } from './db/index.js'
import { registerHealthRoutes } from './routes/health.js'
import { registerKeyRoutes } from './routes/keys.js'
import { registerVerifyRoutes } from './routes/verify.js'
import { registerQrRoutes } from './routes/qr.js'

// public/ sits at the project root, one level up from both src/ and dist/.
const publicDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')

/** Build a fully-wired Fastify app (without calling listen). */
export async function buildServer(): Promise<FastifyInstance> {
  const app = Fastify({ logger: true })
  await app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024 } })
  // serve the web UI (index.html) at the site root
  await app.register(fastifyStatic, { root: publicDir })

  const db = initDb(config.databasePath)

  registerHealthRoutes(app)
  registerKeyRoutes(app, db)
  registerVerifyRoutes(app, db)
  registerQrRoutes(app, db)

  return app
}
