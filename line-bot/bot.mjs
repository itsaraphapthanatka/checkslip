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

const API_URL = process.env.PUNSLIP_API_URL || 'http://localhost:3000'
const API_KEY = process.env.PUNSLIP_API_KEY
const EMAIL = process.env.LINE_EMAIL
const PASSWORD = process.env.LINE_PASSWORD
const AUTH_TOKEN = process.env.LINE_AUTH_TOKEN // ถ้ามี = ล็อกอินเลยไม่ต้องสแกน QR
// วิธีล็อกอิน: qr (แนะนำ) หรือ password
const LOGIN = (process.env.LINE_LOGIN || 'qr').toLowerCase()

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

const onPincodeRequest = (pincode) =>
  console.log('\n👉 กรอก PIN นี้ในแอป LINE บนมือถือ:', pincode, '\n')

let client
if (AUTH_TOKEN) {
  console.log('🔐 ล็อกอินด้วย authToken ที่บันทึกไว้ (ไม่ต้องสแกน QR)...')
  client = await loginWithAuthToken(AUTH_TOKEN, { device: 'IOSIPAD' })
} else if (LOGIN === 'password') {
  console.log('🔑 ล็อกอินด้วย email/password...')
  client = await loginWithPassword({ email: EMAIL, password: PASSWORD, onPincodeRequest }, { device: 'IOSIPAD' })
} else {
  console.log('📱 ล็อกอินด้วย QR — สแกน QR ด้านล่างด้วยแอป LINE (เมนู "เข้าสู่ระบบด้วย QR code")')
  client = await loginWithQR(
    {
      onReceiveQRUrl(url) {
        qrcode.generate(url, { small: true })
        console.log('หรือเปิดลิงก์นี้บนมือถือที่มี LINE:\n' + url + '\n')
      },
      onPincodeRequest,
    },
    { device: 'IOSIPAD' },
  )
}

// พิมพ์ authToken ให้เซฟไว้ → ครั้งหน้าใส่ LINE_AUTH_TOKEN ใน .env จะไม่ต้องสแกน QR อีก
if (!AUTH_TOKEN && client.authToken) {
  console.log('\n🔐 บันทึก authToken นี้ใน .env (LINE_AUTH_TOKEN=...) เพื่อข้ามการสแกน QR ครั้งหน้า:')
  console.log('LINE_AUTH_TOKEN=' + client.authToken + '\n')
}
console.log('✅ ล็อกอิน LINE สำเร็จ — PUNSLIP bot พร้อมตรวจสลิปแล้ว')
client.on('message', handle) // 1:1 และกลุ่มปกติ
client.on('square:message', handle) // OpenChat / Square
client.listen()
