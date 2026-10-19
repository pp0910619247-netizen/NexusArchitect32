# Google Sign-In — สถานะ & ขั้นตอนฝั่ง Owner (2026-10-19)

> เป้าหมาย: ล็อกอิน Google ได้จริงทั้ง **เว็บ/พรีวิว** และ **แอพ Android** โดยผู้ใช้ทั่วไปไม่ต้องกรอก Client ID.

## สถานะปัจจุบัน (วินิจฉัยจากหลักฐานจริง ไม่ใช่การเดา)

- GCP project มี OAuth client **ตัวเดียว: "Android client 1"** (type: **Android**)
  - package `com.yuri1921.nexusarchitect`
  - SHA-1 `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`
    = debug keystore ที่ใช้เซ็น APK v1.0.1 จริง (ตรวจ `apksigner` แล้ว 2026-10-18, `docs/PROGRESS.md`)
  - → **ฝั่ง Android client ถูกต้องแล้ว** (เก็บไว้)
- Client ID ตัวนี้ถูก bake ลงแอปแล้ว (`apps/mobile/eas.json` preview+production, `.env`)
  ในชื่อ env แบบเดิม `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (ชื่อ legacy — ค่าคือ client ข้างบน)
- **สาเหตุ Google 400 ที่เจอบนเว็บ** (probe จากเบราว์เซอร์จริงด้วยคำขอเดียวกับที่แอปส่ง, 2026-10-19):
  - `redirect_uri=http://localhost:8081` → **`invalid_request` + "The loopback flow has been blocked"**
    (loopback ถูกปิดสำหรับ Android/iOS/Chrome client types ตามนโยบาย Google ตั้งแต่ 2022)
  - `redirect_uri=https://nexusarchitect.online/…` (ยังไม่ลงทะเบียน) → `redirect_uri_mismatch`
  - `redirect_uri=com.googleusercontent.apps.….apps.googleusercontent.com:/oauth2redirect`
    → **`invalid_request` + "Custom URI scheme is not enabled for your Android client"**
  - ⇒ ค่าที่ bake **ไม่ได้พิมพ์ผิด** — เป็น **client ผิดชนิดสำหรับงานเว็บ** (Android client ใช้กับ
    browser flow ไม่ได้ เพราะไม่มีรายการ redirect URI สำหรับเว็บ).

## Owner ทำ 2 อย่าง (ครั้งเดียว ~3 นาที)

### A) สร้าง OAuth client ใหม่ — type "Web application" (สำหรับเว็บ/พรีวิว)

GCP Console → APIs & Services → Credentials → **Create credentials → OAuth client ID** →
Application type: **Web application**

- **Authorized JavaScript origins** (ADD URI ทีละบรรทัด):
  - `http://localhost:8081`
  - `https://nexusarchitect.online`  (โดเมน production — ใส่ตอนนี้ได้เลย)
- **Authorized redirect URIs**:
  - `http://localhost:8081`  ← ต้องตรงเป๊ะ **ไม่มี `/` ต่อท้าย** (แอปส่งค่านี้จริง — ตรวจแล้ว)
  - `https://nexusarchitect.online`

→ **CREATE** → คัดลอก **Client ID ตัวใหม่ส่งให้บอส** (ค่าสาธารณะ ไม่ใช่ความลับ)
→ บอสจะ rebake ลง `eas.json` + `.env`, รีโหลดพรีวิว และทดสอบ flow จนถึงหน้า consent จริง

> Consent screen โหมด Testing ต้องมีบัญชี Google ของคุณอยู่ใน **Test users** มิฉะนั้นจะชน
> "Access blocked: app not verified"

### B) เปิด custom URI scheme ให้ "Android client 1" (สำหรับแอพมือถือ)

หน้า client ("Client ID for Android") → ติ๊ก **Enable custom URI scheme** (อยู่ในฟอร์มเดียวกัน
อาจต้องเลื่อนลง) → **SAVE** → แจ้งบอส

จากนั้นบอสจะ:
1. ยิง probe จากเบราว์เซอร์ว่า scheme ไหนที่ Google รับจริง (คาดว่า
   `com.googleusercontent.apps.87148179267-edb2bou98lsdg0o8k9l1ic4ojpp9futa:/oauth2redirect`)
2. ปรับ native redirect ใน `google-sign-in.ts` + เพิ่ม scheme ใน `app.json` +
   ใช้ Android client ID เฉพาะ native (เว็บใช้ Web client ID)
3. rebuild APK (ตาม recipe กัน OOM/LongPath เดิม) แล้วทดสอบบนเครื่องจริง

> ⚠️ อย่าลบ "Android client 1" — client ที่ไม่ถูกใช้ 6 เดือนจะถูกลบอัตโนมัติ
> (การ rebuild + ใช้งานจริงจะรีเซ็ตตัวนับ)

## หลักฐานอ้างอิง

- `docs/PROGRESS.md` 2026-10-19 (evening) — probe results + APK/apksigner audit
- `docs/UI-BRAND-DESIGN.md` §6 (Client-ID permanence & resilience) และ §3 (หน้าจอ sign-in)
- Google docs: Loopback IP migration; OAuth 2.0 for native apps (custom scheme ถูกจำกัด); Expo:
  แนะนำ native SDK (google-signin / Credential Manager) สำหรับ native app ในระยะยาว
