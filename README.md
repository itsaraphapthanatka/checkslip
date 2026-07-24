# PUNSLIP

> เดิมชื่อโปรเจกต์ `checkslip` (ชื่อไดเรกทอรี/แพ็กเกจยังเป็น checkslip)


บริการ **ตรวจสอบสลิปโอนเงิน** แบบ API (สไตล์ SlipOK / EasySlip) สำหรับให้ระบบอื่นเรียกใช้

รับรูปสลิปหรือ QR string → อ่าน QR → แกะข้อมูล (เลข ref + ธนาคาร) → กันสลิปซ้ำ → ส่งไปยืนยันกับ provider → คืนผลเป็น JSON

---

## ⚠️ เข้าใจก่อนใช้งานจริง: ระบบนี้มี 2 ชั้น

| ชั้น | สถานะในโปรเจกต์นี้ |
|------|--------------------|
| **1. แพลตฟอร์ม/API** — รับรูป, อ่าน QR, แกะข้อมูล, API key, กันซ้ำ, เก็บ log | ✅ ทำเสร็จแล้ว รันได้เลย |
| **2. ยืนยันว่าสลิป "จริง"** — เทียบกับแหล่งข้อมูลจริง | ⚙️ เป็น *provider* เสียบปลั๊กได้ — มาพร้อม `mock` (data ปลอมไว้ทดสอบ) ต้องเสียบ `easyslip`/ธนาคารเพื่อใช้จริง |

> การยืนยันว่าสลิป "ของจริง" จำเป็นต้องต่อกับแหล่งข้อมูลที่เชื่อถือได้ — API ของธนาคาร (ต้องสมัคร + มี credential) หรือ provider เช่น EasySlip/SlipOK เราเลียนแบบส่วนนี้เองทั้งหมดไม่ได้

---

## เริ่มใช้งาน

```bash
npm install
cp .env.example .env        # แก้ ADMIN_TOKEN เป็นค่าสุ่มยาว ๆ
npm run dev                 # http://localhost:3000  (โหมด provider=mock)
```

### เว็บแอป (SaaS หลายผู้ใช้)

เปิด **http://localhost:3000/** จะเจอ landing page → กด "สมัครฟรี"

| หน้า | URL | ทำอะไร |
|------|-----|--------|
| Landing | `/` | แนะนำบริการ + แพ็กเกจ |
| สมัคร/เข้าสู่ระบบ | `/login` | สร้างบัญชีร้าน (email+password) — self-service |
| Dashboard | `/app` | ภาพรวม/โควต้า, ตรวจสลิป, จัดการ API key, ประวัติ, แพ็กเกจ |

แต่ละร้าน (merchant) มีข้อมูลแยกกัน (multi-tenant) ออก API key เองได้ ใช้ **ระบบเครดิต**: สมัครได้ฟรี **100 เครดิต**, แต่ละการตรวจสลิปหัก 1 เครดิต (เครดิตหมด → `402`) เติมได้ด้วยแพ็กเกจ **BASIC / STANDARD / PREMIUM** (รายเดือน/3/6 เดือน) — การชำระเงินจริงเป็นเฟสถัดไป ข้อมูล API อ่านได้ที่ `GET /info`

> ดีไซน์: **Binance design system** — canvas ดำเข้ม (#0b0e11) + เหลือง Binance (#FCD535) เป็น accent เดียว, ปุ่ม primary เหลือง-ตัวอักษรดำ, การ์ดแบนไม่มี gradient, footer สว่าง (signature), ฟอนต์ Inter + IBM Plex Sans Thai + IBM Plex Mono (ตัวเลข) · verified→เขียว trading-up, failed→แดง trading-down · ดีไซน์รวมที่ `public/theme.css`

> auth ใช้ session cookie (httpOnly) + รหัสผ่าน hash ด้วย scrypt · ตั้ง `COOKIE_SECURE=true` เมื่อรันหลัง HTTPS

### 1. สร้าง API key (สำหรับลูกค้า/ระบบที่จะมาเรียก)

```bash
curl -X POST http://localhost:3000/admin/keys \
  -H "x-admin-token: <ADMIN_TOKEN ของคุณ>" \
  -H "content-type: application/json" \
  -d '{"name":"my-shop"}'
# => { "apiKey": "cs_xxxx…" }  (เก็บไว้เลย แสดงครั้งเดียว)
```

### 2. ตรวจสลิป

ด้วย QR string:

```bash
curl -X POST http://localhost:3000/api/v1/verify \
  -H "x-api-key: cs_xxxxx" \
  -H "content-type: application/json" \
  -d '{"payload":"<qr string จากสลิป>","expectedAmount":250}'
```

ด้วยไฟล์รูปสลิป (ระบบจะอ่าน QR ในรูปเอง):

```bash
curl -X POST http://localhost:3000/api/v1/verify \
  -H "x-api-key: cs_xxxxx" \
  -F "file=@slip.jpg" \
  -F "expectedAmount=250"
```

ตัวอย่างผลลัพธ์:

```json
{
  "ok": true,
  "duplicate": false,
  "reference": { "transRef": "0123...", "sendingBank": "002" },
  "amountMatched": true,
  "result": {
    "verified": true,
    "provider": "mock",
    "amount": 250,
    "currency": "THB",
    "sender":   { "bank": "002", "name": "...", "account": "xxx-x-x1234-x" },
    "receiver": { "bank": "014", "name": "...", "account": "xxx-x-x5678-x" },
    "transTimestamp": "..."
  }
}
```

---

## KBank QR Payment (สร้าง/สอบถาม/ยกเลิก/คืนเงิน QR)

ต้องตั้งค่า QR app ของ KBank ใน `.env` (`KBANK_QR_CONSUMER_ID/SECRET`, `KBANK_PARTNER_ID/SECRET`, `KBANK_MERCHANT_ID`) ทุก endpoint ใช้ `x-api-key` เหมือน `/verify`

> **KBank มี 2 app แยก product:** QR Payment (`KBANK_QR_*`) กับ Slip Verification (`KBANK_SLIP_*`) — ใช้ Consumer ID/Secret คนละชุด โปรเจกต์สร้าง client + token cache แยกให้อัตโนมัติ (ดู `src/kbank/client.ts`)

```bash
# สร้าง Thai QR (qrType 3) — ใส่ qrType:"4" สำหรับบัตรเครดิต
curl -X POST http://localhost:3000/api/v1/qr -H "x-api-key: cs_xxx" -H "content-type: application/json" \
  -d '{"partnerTxnUid":"INV0001","qrType":"3","amount":100,"reference1":"INV001"}'
# => { ok, statusCode, data: { qrCode, sof, ... } }

# สอบถามสถานะ
curl -X POST http://localhost:3000/api/v1/qr/inquiry -H "x-api-key: cs_xxx" -H "content-type: application/json" \
  -d '{"partnerTxnUid":"REQ0001","origPartnerTxnUid":"INV0001"}'
# => { ok, data: { txnStatus: "REQUESTED|PAID|CANCELLED|VOIDED", ... } }

# ยกเลิก QR ที่ยังไม่จ่าย
curl -X POST http://localhost:3000/api/v1/qr/cancel -H "x-api-key: cs_xxx" -H "content-type: application/json" \
  -d '{"partnerTxnUid":"CXL0001","origPartnerTxnUid":"INV0001"}'

# void (คืนเงิน) QR ที่จ่ายแล้ว (ภายในวันเดียวกัน)
curl -X POST http://localhost:3000/api/v1/qr/void -H "x-api-key: cs_xxx" -H "content-type: application/json" \
  -d '{"partnerTxnUid":"VOID0001","origPartnerTxnUid":"INV0001"}'
```

> **Sandbox/แบบทดสอบ:** ใส่ `"envId"` ใน body เพื่อเจาะ scenario เฉพาะ (เช่น `QR002` Thai QR, `QR003` บัตรเครดิต, `QR004` inquiry-requested ฯลฯ) — env-id ของแบบทดสอบจะบังคับให้ใช้ `partnerTxnUid` ตรงตามโจทย์ ค่า default ต่อ operation ตั้งใน `.env` (`KBANK_QR_*_ENV_ID`) บน production ตั้ง `KBANK_TEST_MODE=false`

## เปลี่ยนไปใช้ SCB (PROVIDER=scb)

แก้ `.env` → `PROVIDER=scb` แล้วใส่ `SCB_API_KEY` / `SCB_API_SECRET` (จาก developer.scb)
SCB ตรวจรายการที่จ่ายเข้า **QR 30 / biller ของ merchant SCB** ผ่าน
`GET /payment/billpayment/transactions/{transRef}?sendingBank=...`

> ขอบเขตต่างจาก KBank: SCB ยืนยันเฉพาะรายการที่เกี่ยวกับ SCB ส่วน **KBank ตรวจสลิปข้ามธนาคารได้กว้างกว่า** (ปลายทาง KBank และต่างธนาคาร ผ่านระบบกลาง) — เลือก provider ตามบัญชีที่ร้านใช้รับเงิน

## เปลี่ยนไปใช้ provider จริง (EasySlip)

แก้ `.env`:

```
PROVIDER=easyslip
EASYSLIP_TOKEN=<token จาก https://easyslip.com>
```

ไม่ต้องแก้โค้ดส่วนอื่นเลย ถ้าจะต่อ API ธนาคารโดยตรง (KBank/SCB) ให้สร้างไฟล์ provider ใหม่ใน
`src/providers/` ที่ implement interface `VerificationProvider` แล้วเพิ่มใน `src/providers/index.ts`

---

## Deploy ด้วย Docker

```bash
cp .env.example .env     # ใส่ค่าจริง (ไฟล์นี้ไม่ถูก commit/ไม่เข้า image)
docker compose up -d     # build + รันที่ port 3000, เก็บ DB ไว้ใน ./data
```

`.env` ถูกอ่านตอน runtime ผ่าน `env_file` (ไม่ฝังลงใน image) และ SQLite ถูก mount ไว้ที่ `./data` เพื่อคงข้อมูลข้ามการ restart

## ตรวจสลิปผ่าน LINE (self-bot)

โฟลเดอร์ [`line-bot/`](line-bot/) — บอท LINE แยกต่างหาก (unofficial, `@evex/linejs`) ที่รับรูปสลิปในแชตแล้วเรียก `/api/v1/verify` ของ PUNSLIP ด้วย API key ของร้าน → ตอบผลกลับ

```bash
cd line-bot && cp .env.example .env   # ใส่ PUNSLIP_API_KEY + บัญชี LINE
npm install && npx jsr add @evex/linejs
node --env-file=.env bot.mjs          # ครั้งแรกกรอก PIN ในแอป LINE
```

> ⚠️ `linejs` เป็น unofficial = **ผิด ToS ของ LINE บัญชีเสี่ยงโดนแบน** ใช้บัญชีสำรอง · รายละเอียดใน [line-bot/README.md](line-bot/README.md)

## คำสั่งที่ใช้บ่อย

```bash
npm run dev        # รันโหมด dev (auto-reload)
npm run typecheck  # ตรวจชนิดข้อมูล
npm test           # รันเทสต์
npm run build      # คอมไพล์ไป dist/
npm start          # รันจาก dist/
```

## โครงสร้าง

```
src/
  server.ts            bootstrap (listen)
  app.ts               ประกอบ Fastify + routes
  config.ts            อ่าน env
  db/index.ts          SQLite (node:sqlite) + ตาราง
  auth/apiKey.ts       สร้าง/ตรวจ API key (เก็บแค่ hash)
  util/datetime.ts     ISO-8601 +07:00 (requestDt/rqDt ของ KBank)
  qr/decodeImage.ts    รูป -> QR string (jimp + jsqr)
  qr/parseSlip.ts      QR string -> {transRef, sendingBank} (promptparse)
  kbank/client.ts      KBank client ใช้ร่วม (OAuth token cache + https/mTLS)
  kbank/qrService.ts   QR Payment: generate / inquiry / cancel / void
  providers/           ชั้นยืนยันสลิป (mock, easyslip, kbank) แบบเสียบปลั๊ก
  services/            pipeline ตรวจสลิป + กันซ้ำ + บันทึก
  routes/              verify, qr, keys, health (+ guard.ts = x-api-key)
```
