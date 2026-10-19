# Google Sign-In — สถานะ & ขั้นตอนฝั่ง Owner (2026-10-19)

> เป้าหมาย: ล็อกอิน Google ได้จริงทั้ง **เว็บ/พรีวิว** และ **แอพ Android** โดยผู้ใช้ทั่วไปไม่ต้องกรอก Client ID.

## สถานะปัจจุบัน (อัปเดตค่ำ 2026-10-19 — เว็บผ่านแล้ว, native เหลือ rebuild)

**เว็บล็อกอินได้จริง**: ปุ่มในแอปเปิด popup ไป `accounts.google.com` ด้วย
`client_id=87148179267-mtdqb71312vhe52oplho781733rbd4oa.apps.googleusercontent.com`,
`redirect_uri=http://localhost:8081` + PKCE S256 — หน้า sign-in ยอมรับ ไม่มี error
(หลักฐาน: URL จริง + screenshot; `docs/PROGRESS.md` entry ค่ำวันนี้).

OAuth clients ตอนนี้มี 2 ตัว (owner ตั้งชื่อทั้งคู่เป็น **"Nexus Architect"** แล้ว):

| Client ID | Type | ใช้กับ | สถานะ |
|---|---|---|---|
| `87148179267-edb2bou98lsdg0o8k9l1ic4ojpp9futa` | Android (SHA-1 = debug keystore ของ APK v1.0.1) | แอพ native | ✅ "Enable custom URI scheme" เปิดแล้ว — Google รับ `com.googleusercontent.apps.<id>:/oauth2redirect` (probe P2) และ `com.yuri1921.nexusarchitect:/oauth2redirect` (P3) |
| `87148179267-mtdqb71312vhe52oplho781733rbd4oa` | Web application | เว็บ/พรีวิว | ✅ origins+redirects `http://localhost:8081` / `https://nexusarchitect.online` (probe P1 ผ่าน) |

> **Web ใช้ implicit token (`response_type=token`)** — Google ปฏิเสธการแลก code
> แบบไม่มี secret ของ Web client ด้วย `{"error":"invalid_request","error_description":"client_secret is missing."}`
> (จับได้จาก network body จริง 2026-10-19) และ SPA จะถือ secret ไม่ได้ → เว็บอ่าน
> `access_token` จาก redirect fragment แล้วเรียก `openidconnect.googleapis.com/v1/userinfo`;
> native ยังใช้ authorization-code + PKCE กับ Android client (ไม่มี secret เช่นกัน).
> หลักฐาน: ล็อกอินจริงด้วย `tanayut0108@gmail.com` → userinfo 200, ไม่มี POST ไป token endpoint,
> session คงอยู่หลัง reload (localStorage fallback บนเว็บ).

- ⚠️ คำว่า **"ไปยัง Nex32"** บนหน้า Google = **OAuth consent screen → Branding → App name**
  (คนละช่องกับชื่อ client ในลิสต์) — จะเปลี่ยนเป็น "Nexus Architect" ให้แก้ที่ Branding
  (โหมด Testing แก้ได้ทันที ไม่ต้องรอรีวิว)
- ประวัติ 400 (19 ต.ค. เช้า, เก็บไว้กันสับสน): Android client อย่างเดียว + `http://localhost:8081`
  → "The loopback flow has been blocked"; `nex32://` → policy block (scheme ต้องมีจุด/domain-like);
  root cause = **ยังไม่มี Web client** ตอนนั้น — ไม่ใช่ค่าพิมพ์ผิด.

## ✅ Owner ทำครบแล้ว (2026-10-19)

- **A) Web client** — สร้างแล้ว (type: Web application) พร้อม origins/redirect URIs
  `http://localhost:8081` และ `https://nexusarchitect.online` → Client ID ถูก bake ลง
  `eas.json` (preview+production) + `.env` แล้ว; สคริปต์ตรวจความตรงกัน 4 จุด = `ALL CHECKS PASSED`
- **B) Android client** — ติ๊ก "Enable custom URI scheme" แล้ว → probe P2/P3 ผ่าน
  (Google รับทั้ง reverse-client scheme และ `com.yuri1921.nexusarchitect:/oauth2redirect`;
  `nex32://` โดน policy block) → เลือกใช้ **reverse-client** เป็น native redirect

## สิ่งที่เหลือ (native/APK)

โค้ดฝั่ง native พร้อมแล้ว: env แยก `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`,
`nativeGoogleRedirectUri()` (reverse-client scheme), `app.json` scheme เพิ่ม
`com.googleusercontent.apps.87148179267-edb2bou98lsdg0o8k9l1ic4ojpp9futa`
→ **ขั้นถัดไป: rebuild APK (recipe กัน OOM/LongPath เดิม) + ทดสอบบนเครื่องจริง**

> Consent screen โหมด Testing ต้องมีบัญชี Google ของคุณอยู่ใน **Test users** มิฉะนั้นจะชน
> "Access blocked: app not verified"
> ⚠️ อย่าลบ client ใด ๆ — client ที่ไม่ถูกใช้ 6 เดือนจะถูกลบอัตโนมัติ (การใช้งานจริงรีเซ็ตตัวนับ)

## หลักฐานอ้างอิง

- `docs/PROGRESS.md` 2026-10-19 (evening + night) — probe results P1–P4, การ bake/rebake, APK/apksigner audit
- `docs/UI-BRAND-DESIGN.md` §6 (Client-ID permanence & resilience) และ §3 (หน้าจอ sign-in)
- Google docs: Loopback IP migration; OAuth 2.0 for native apps (custom scheme ถูกจำกัด); Expo:
  แนะนำ native SDK (google-signin / Credential Manager) สำหรับ native app ในระยะยาว
