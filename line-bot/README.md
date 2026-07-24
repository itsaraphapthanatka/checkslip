# PUNSLIP — LINE self-bot

ส่งรูปสลิปในแชต LINE → บอทตรวจผ่าน **PUNSLIP API** (`/api/v1/verify`) → ตอบผลกลับในแชต

บอทนี้เป็น **client แยกต่างหาก** จาก server หลัก — คุยกับ PUNSLIP ผ่าน HTTP API ด้วย API key ของร้าน

---

## ⚠️ อ่านก่อนใช้

- ใช้ **`@evex/linejs` (unofficial)** — **ผิด ToS ของ LINE** บัญชีที่เอามารันบอท **เสี่ยงโดนแบน**
- ใช้ **บัญชี LINE สำรอง** ไม่ใช่บัญชีหลัก
- เป็น unofficial API — LINE อัปเดตแล้วอาจพัง ต้องปรับโค้ดตาม (จุดที่ต้องปรับบ่อย = `getImageBuffer()` ใน `bot.mjs`)

## ติดตั้ง

```bash
cd line-bot
cp .env.example .env          # ใส่ PUNSLIP_API_KEY
npm install
npx jsr add @evex/linejs      # ติดตั้งไลบรารีจาก JSR (ไม่ใช่ npm)
```

## รัน

```bash
# ต้องมี PUNSLIP server รันอยู่ที่ PUNSLIP_API_URL
node --env-file=.env bot.mjs
```

### การล็อกอิน

**QR (ค่าเริ่มต้น — แนะนำ):** เทอร์มินัลจะโชว์ **QR code** → เปิดแอป LINE บนมือถือ → เมนู
"เข้าสู่ระบบด้วย QR code" (Settings/ตั้งค่า → มีอุปกรณ์อื่น) → สแกน QR → อาจมี **PIN** ให้กรอกยืนยัน
เมื่อขึ้น `✅ ล็อกอิน LINE สำเร็จ` แล้วส่งรูปสลิปเข้าแชตได้เลย

**Password (ทางเลือก):** ตั้ง `LINE_LOGIN=password` + `LINE_EMAIL`/`LINE_PASSWORD`
⚠️ ใช้ได้เฉพาะบัญชีที่**เปิด "เข้าสู่ระบบด้วยอีเมล" ในแอป LINE** แล้วเท่านั้น
ถ้าขึ้น `INVALID_IDENTITY_CREDENTIAL` แปลว่าบัญชีนั้นล็อกอินด้วยรหัสไม่ได้ → ให้ใช้ **QR** แทน

## ขั้นตอนเตรียม

1. รัน PUNSLIP server หลัก (`npm run dev` ที่โฟลเดอร์บนสุด)
2. สมัคร/เข้าสู่ระบบ → Dashboard → **API Keys** → สร้าง key → ใส่ใน `PUNSLIP_API_KEY`
3. ตั้ง `LINE_EMAIL` / `LINE_PASSWORD` เป็นบัญชีสำรอง
4. `node --env-file=.env bot.mjs` → กรอก PIN → พร้อมใช้

## หมายเหตุ

- **คงสถานะล็อกอิน (ไม่ต้องกรอก PIN ทุกครั้ง):** ตั้งค่า storage ของ linejs (FileStorage) เพื่อเก็บ authToken — ดู docs `start-2.md` ที่ [linejs.evex.land](https://linejs.evex.land/)
- แต่ละการตรวจจะ **หัก 1 เครดิต** ของร้าน (ตามแพ็กเกจใน PUNSLIP)
- รองรับทั้งแชต 1:1, กลุ่มปกติ (`message`) และ OpenChat/Square (`square:message`)
