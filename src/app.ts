import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import QRCode from 'qrcode'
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

/** Wrap the live LINE-login QR (or a status message) in an auto-refreshing page. */
function linePage(inner: string): string {
  return `<!doctype html><html lang="th"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="refresh" content="6" />
<title>LINE Login · PUNSLIP</title>
<style>:root{color-scheme:dark}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#0b0e11;font-family:system-ui,"IBM Plex Sans Thai",sans-serif}
.card{width:100%;max-width:420px;background:#1e2329;border:1px solid #2b3139;border-radius:16px;padding:28px;text-align:center}
.mark{width:40px;height:40px;border-radius:9px;display:grid;place-items:center;background:#fcd535;color:#181a20;font-weight:800;font-size:22px;margin:0 auto 14px}
h1{color:#eaecef;font-size:20px;margin:0 0 8px}
.sub{color:#929aa5;font-size:13.5px;line-height:1.6;margin:0 0 18px}.sub b{color:#eaecef}
.qr{background:#fff;border-radius:12px;padding:16px;width:280px;height:280px;margin:0 auto 14px}
.msg{color:#eaecef;font-size:15px;line-height:1.7;padding:16px 0}
.pin{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:46px;font-weight:700;letter-spacing:.18em;color:#fcd535;background:#0b0e11;border:1px solid #2b3139;border-radius:12px;padding:18px 10px;margin:6px 0 4px}
.tiny{color:#707a8a;font-size:11.5px;margin:6px 0 0}</style></head>
<body><div class="card"><div class="mark">✓</div>
<h1>เข้าสู่ระบบ LINE — PUNSLIP bot</h1>
<p class="sub">เปิดแอป LINE บนมือถือ → <b>ตั้งค่า → เข้าสู่ระบบด้วย QR code</b> → สแกน QR นี้</p>
${inner}</div></body></html>`
}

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
  app.get('/docs', (_req, reply) => reply.sendFile('docs.html'))

  // Live LINE-login QR for the self-bot: reads the URL the bot writes to the shared data dir,
  // renders a scannable QR, auto-refreshes every 6s so an expired QR is replaced seamlessly.
  app.get('/linelogin', async (_req, reply) => {
    reply.type('text/html')
    const dataDir = dirname(config.databasePath)
    const readJson = (name: string): { [k: string]: unknown } | null => {
      try {
        const p = join(dataDir, name)
        return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null
      } catch {
        return null
      }
    }

    // If a PIN was just issued (i.e. you already scanned), show it big — this is the step
    // that kept timing out over chat. Freshness 120s.
    const pin = readJson('line-pin.txt')
    if (pin?.pin && Date.now() - Number(pin.ts ?? 0) < 120_000) {
      return reply.send(
        linePage(
          `<div class="msg">📲 สแกนแล้ว! กรอก PIN นี้ในแอป LINE ทันที:</div>
           <div class="pin">${String(pin.pin).replace(/[^0-9]/g, '')}</div>
           <p class="tiny">รีบกรอกในแอป · หน้านี้รีเฟรชเองทุก 6 วิ</p>`,
        ),
      )
    }

    const qr = readJson('line-qr.txt')
    const fresh = !!qr?.url && Date.now() - Number(qr.ts ?? 0) < 90_000
    if (!fresh) {
      return reply.send(
        linePage(
          `<div class="msg">ตอนนี้ยังไม่มี QR ที่ใช้ได้<br><span class="tiny">บอทอาจล็อกอินสำเร็จแล้ว หรือยังไม่ได้เริ่มโหมด QR</span></div>`,
        ),
      )
    }
    const svg = (await QRCode.toString(String(qr.url), { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })).replace(
      '<svg ',
      '<svg style="width:100%;height:100%;display:block" ',
    )
    return reply.send(linePage(`<div class="qr">${svg}</div><p class="tiny">QR รีเฟรชอัตโนมัติทุก 6 วินาที</p>`))
  })

  return app
}
