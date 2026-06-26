import type { FastifyInstance, FastifyReply } from 'fastify'
import type { DB } from '../db/index.js'
import { authenticate, createMerchant, emailExists, getUsage } from '../auth/merchants.js'
import { SESSION_COOKIE, createSession, destroySession, sessionMaxAgeSec } from '../auth/session.js'
import { requireSession } from './guard.js'
import { config } from '../config.js'

function setSessionCookie(reply: FastifyReply, token: string) {
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: sessionMaxAgeSec,
    secure: config.cookieSecure,
  })
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export function registerAuthRoutes(app: FastifyInstance, db: DB) {
  app.post('/auth/register', async (req, reply) => {
    const b = (req.body ?? {}) as { email?: string; password?: string; name?: string }
    const email = (b.email ?? '').trim().toLowerCase()
    const password = b.password ?? ''
    const name = (b.name ?? '').trim() || email.split('@')[0]

    if (!EMAIL_RE.test(email)) return reply.code(400).send({ error: 'อีเมลไม่ถูกต้อง' })
    if (password.length < 8) return reply.code(400).send({ error: 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร' })
    if (emailExists(db, email)) return reply.code(409).send({ error: 'อีเมลนี้ถูกใช้สมัครแล้ว' })

    const m = createMerchant(db, email, password, name)
    setSessionCookie(reply, createSession(db, m.id))
    return reply.code(201).send({ merchant: { id: m.id, email: m.email, name: m.name, plan: m.plan } })
  })

  app.post('/auth/login', async (req, reply) => {
    const b = (req.body ?? {}) as { email?: string; password?: string }
    const m = authenticate(db, (b.email ?? '').trim(), b.password ?? '')
    if (!m) return reply.code(401).send({ error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' })
    setSessionCookie(reply, createSession(db, m.id))
    return reply.send({ merchant: { id: m.id, email: m.email, name: m.name, plan: m.plan } })
  })

  app.post('/auth/logout', async (req, reply) => {
    const token = req.cookies?.[SESSION_COOKIE]
    if (token) destroySession(db, token)
    reply.clearCookie(SESSION_COOKIE, { path: '/' })
    return { ok: true }
  })

  app.get('/auth/me', async (req, reply) => {
    const m = requireSession(db, req, reply)
    if (!m) return
    return { merchant: { id: m.id, email: m.email, name: m.name, plan: m.plan }, usage: getUsage(db, m) }
  })
}
