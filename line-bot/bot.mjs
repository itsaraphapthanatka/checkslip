/**
 * PUNSLIP — LINE self-bot (unofficial, via @evex/linejs)
 *
 * รับรูปสลิปในแชต LINE → ส่งไปตรวจที่ PUNSLIP API (/api/v1/verify) → ตอบผลกลับ
 *
 * ⚠️ ใช้ linejs (unofficial) = ผิด ToS ของ LINE, บัญชีมีความเสี่ยงโดนแบน
 *    ควรใช้บัญชี LINE สำรอง ไม่ใช่บัญชีหลัก
 *
 * ติดตั้ง:  cd line-bot && npm i && npx jsr add @evex/linejs
 * รัน:      node bot.mjs   (ครั้งแรกจะขอ PIN ให้กรอกในแอป LINE บนมือถือ)
 */
import { loginWithQR, loginWithPassword, loginWithAuthToken } from '@evex/linejs'
import qrcode from 'qrcode-terminal'
import { writeFileSync, readFileSync, existsSync, unlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dir = dirname(fileURLToPath(import.meta.url))
// written on every fresh QR, read by the PUNSLIP server's /linelogin live page (shared ./data volume)
const QR_FILE = join(__dir, '..', 'data', 'line-qr.txt')
const PIN_FILE = join(__dir, '..', 'data', 'line-pin.txt')
const ENV_FILE = join(__dir, '.env')

const API_URL = process.env.PUNSLIP_API_URL || 'http://localhost:3000'
const API_KEY = process.env.PUNSLIP_API_KEY
const EMAIL = process.env.LINE_EMAIL
const PASSWORD = process.env.LINE_PASSWORD
const AUTH_TOKEN = process.env.LINE_AUTH_TOKEN // ถ้ามี = ล็อกอินเลยไม่ต้องสแกน QR
// วิธีล็อกอิน: qr (แนะนำ) หรือ password
const LOGIN = (process.env.LINE_LOGIN || 'qr').toLowerCase()

// 🔒 ANTI-SPAM: ตอบเฉพาะแชท/กลุ่มที่อยู่ในรายการนี้ (คั่นด้วย ,) — ว่าง = ไม่ตอบที่ไหนเลย
// หา id ได้จาก log ("ids=[...]") เมื่อมีข้อความเข้ามาในแชทที่ต้องการ แล้วเอามาใส่ ALLOWED_CHAT_IDS
const ALLOWED_CHAT_IDS = (process.env.ALLOWED_CHAT_IDS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

/** id ที่เกี่ยวข้องกับแชทของข้อความ (กลุ่ม/ห้อง = to ; 1:1 = คู่สนทนา) */
function chatIds(message) {
  const m = message?.raw ?? {}
  return [message?.to, message?.from, message?._from, m.to, m.from, m._from].filter(Boolean)
}

if (!API_KEY) {
  console.error('❌ ต้องตั้งค่า PUNSLIP_API_KEY (สร้างได้จาก Dashboard → API Keys)')
  process.exit(1)
}
if (LOGIN === 'password' && (!EMAIL || !PASSWORD)) {
  console.error('❌ โหมด password ต้องตั้งค่า LINE_EMAIL และ LINE_PASSWORD')
  process.exit(1)
}

/** ส่ง buffer รูปสลิปไปตรวจที่ PUNSLIP API */
async function verifySlip(buffer) {
  const fd = new FormData()
  fd.append('file', new Blob([buffer]), 'slip.jpg')
  const res = await fetch(`${API_URL}/api/v1/verify`, {
    method: 'POST',
    headers: { 'x-api-key': API_KEY },
    body: fd,
  })
  return { status: res.status, data: await res.json().catch(() => ({})) }
}

const fmtAmt = (n) => Number(n).toLocaleString('th-TH', { minimumFractionDigits: 2 })

function formatReply({ status, data }) {
  if (status === 401) return '⚠️ API key ไม่ถูกต้อง'
  if (status === 402) return '⚠️ เครดิตหมด — กรุณาเติมแพ็กเกจที่ PUNSLIP'
  const r = data.result
  if (!r) return '⚠️ ตรวจไม่สำเร็จ: ' + (data.error || 'unknown')
  if (!(data.ok && r.verified)) return '❌ ตรวจไม่ผ่าน: ' + (r.error || 'ไม่ผ่าน')

  const lines = ['✅ สลิปถูกต้อง']
  if (r.amount != null) lines.push(`💰 ยอด: ${fmtAmt(r.amount)} ${r.currency || 'THB'}`)
  if (r.sender?.name) lines.push(`👤 ผู้โอน: ${r.sender.name}`)
  if (r.receiver?.name) lines.push(`🏦 ผู้รับ: ${r.receiver.name}`)
  if (r.transRef) lines.push(`🔖 อ้างอิง: ${r.transRef}`)
  if (data.duplicate) lines.push('⚠️ สลิปนี้เคยตรวจแล้ว (ซ้ำ)')
  if (data.amountMatched === false) lines.push('⚠️ ยอดไม่ตรงกับที่คาดไว้')
  return lines.join('\n')
}

/** ดึง buffer รูปจาก message ของ linejs — message.getData() คืน Blob/File */
async function getImageBuffer(message) {
  const blob = await message.getData()
  if (!blob || typeof blob.arrayBuffer !== 'function') return null
  return Buffer.from(await blob.arrayBuffer())
}

function isImage(message) {
  return (message.raw?.contentType ?? message.contentType) === 'IMAGE'
}

async function handle(message) {
  // เมินข้อความของบอทเอง "ยกเว้นรูป" — คำตอบ (ข้อความ) ของบอทจะถูกเมิน → ไม่ loop
  // แต่ยังตรวจสลิป (รูป) ที่ส่งจากบัญชีเดียวกันได้ → ทดสอบด้วยบัญชีเดียวได้
  if (message.isMyMessage && (message.raw?.contentType ?? message.contentType) !== 'IMAGE') return

  // 🔒 ANTI-SPAM: ตอบเฉพาะแชทที่อยู่ใน allowlist — ที่เหลือเงียบ (log id ไว้ให้หา)
  const ids = chatIds(message)
  if (ALLOWED_CHAT_IDS.length === 0 || !ids.some((id) => ALLOWED_CHAT_IDS.includes(id))) {
    console.log(`🔕 ข้าม (ไม่อยู่ใน allowlist) ids=${JSON.stringify(ids)} text=${JSON.stringify(message.text)}`)
    return
  }

  console.log(`📩 ข้อความเข้า: contentType=${message.raw?.contentType} text=${JSON.stringify(message.text)}`)
  try {
    if (isImage(message)) {
      console.log('   → เป็นรูป กำลังดาวน์โหลด...')
      await message.reply('⏳ กำลังตรวจสลิป...')
      const buf = await getImageBuffer(message)
      console.log('   → ดาวน์โหลดรูป', buf ? `${buf.length} bytes` : 'ไม่ได้')
      if (!buf) return void message.reply('⚠️ อ่านรูปไม่ได้ ลองส่งใหม่อีกครั้ง')
      const out = await verifySlip(buf)
      console.log('   → verify:', out.status, JSON.stringify(out.data).slice(0, 200))
      await message.reply(formatReply(out))
    } else if (typeof message.text === 'string' && /ตรวจ|สลิป|check/i.test(message.text)) {
      await message.reply('ส่งรูปสลิปมาได้เลยครับ 📷 แล้วผมจะตรวจให้ทันที')
    }
  } catch (err) {
    console.error('❌ error:', err)
    try {
      await message.reply('เกิดข้อผิดพลาด: ' + (err?.message ?? err))
    } catch {
      /* ignore */
    }
  }
}

const onPincodeRequest = (pincode) => {
  console.log('\n👉 กรอก PIN นี้ในแอป LINE บนมือถือ:', pincode, '\n')
  // publish the PIN so the /linelogin page can show it instantly (no chat round-trip)
  try {
    writeFileSync(PIN_FILE, JSON.stringify({ pin: pincode, ts: Date.now() }))
  } catch {
    /* ignore */
  }
}

/** publish the current QR url so the /linelogin live page can show it */
function publishQr(url) {
  try {
    writeFileSync(QR_FILE, JSON.stringify({ url, ts: Date.now() }))
    if (existsSync(PIN_FILE)) unlinkSync(PIN_FILE) // new QR = fresh attempt, old PIN is stale
  } catch (e) {
    console.error('เขียนไฟล์ QR ไม่ได้:', e?.message ?? e)
  }
}
function clearQr() {
  try {
    if (existsSync(QR_FILE)) unlinkSync(QR_FILE)
    if (existsSync(PIN_FILE)) unlinkSync(PIN_FILE)
  } catch {
    /* ignore */
  }
}
/** persist authToken into .env (replace or append LINE_AUTH_TOKEN) so restarts skip QR */
function saveAuthToken(token) {
  try {
    let env = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, 'utf8') : ''
    if (/^#?\s*LINE_AUTH_TOKEN=.*$/m.test(env)) env = env.replace(/^#?\s*LINE_AUTH_TOKEN=.*$/m, 'LINE_AUTH_TOKEN=' + token)
    else env += (env.endsWith('\n') ? '' : '\n') + 'LINE_AUTH_TOKEN=' + token + '\n'
    writeFileSync(ENV_FILE, env)
    console.log('🔐 บันทึก authToken ลง .env แล้ว — ครั้งหน้าไม่ต้องสแกน QR')
  } catch (e) {
    console.error('บันทึก authToken ไม่ได้:', e?.message ?? e)
  }
}

let client
if (AUTH_TOKEN) {
  console.log('🔐 ล็อกอินด้วย authToken ที่บันทึกไว้ (ไม่ต้องสแกน QR)...')
  client = await loginWithAuthToken(AUTH_TOKEN, { device: 'IOSIPAD' })
} else if (LOGIN === 'password') {
  console.log('🔑 ล็อกอินด้วย email/password...')
  client = await loginWithPassword({ email: EMAIL, password: PASSWORD, onPincodeRequest }, { device: 'IOSIPAD' })
} else {
  console.log('📱 ล็อกอินด้วย QR — เปิดหน้า /linelogin แล้วสแกนด้วยแอป LINE')
  // LINE expires each QR in ~30s → keep requesting fresh ones in ONE process instead of crashing
  for (let attempt = 1; ; attempt++) {
    try {
      client = await loginWithQR(
        {
          onReceiveQRUrl(url) {
            publishQr(url)
            qrcode.generate(url, { small: true })
            console.log(`(QR #${attempt}) หรือเปิดลิงก์นี้บนมือถือที่มี LINE:\n` + url + '\n')
          },
          onPincodeRequest,
        },
        { device: 'IOSIPAD' },
      )
      break
    } catch (err) {
      const msg = err?.message ?? String(err)
      // 410 = QR หมดอายุก่อนสแกน → ขอ QR ใหม่ (ไม่ให้ process ตาย)
      if (/410|expire|หมดเวลา/i.test(msg)) {
        console.log('⏳ QR หมดอายุ กำลังออก QR ใหม่...')
        continue
      }
      throw err
    }
  }
}

clearQr()
// เซฟ authToken → ครั้งหน้า/รีบูตไม่ต้องสแกน QR อีก
if (!AUTH_TOKEN && client.authToken) saveAuthToken(client.authToken)
console.log('✅ ล็อกอิน LINE สำเร็จ — PUNSLIP bot พร้อมตรวจสลิปแล้ว')
client.on('message', handle) // 1:1 และกลุ่มปกติ
client.on('square:message', handle) // OpenChat / Square
client.listen()
