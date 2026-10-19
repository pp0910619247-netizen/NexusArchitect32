# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Mining tab (ขุดความรู้ — quiz-chain)

แท็บ "ขุด" ดึงโจทย์แบบปรนัยจากโหนด quiz-chain (`packages/backend`) แล้วส่งคำตอบได้จริง:

1. รันโหนด (เครื่องเดียวกันหรือ LAN):

   ```bash
   pnpm --filter @nexus/backend build
   ADMIN_PASSWORD=my-secret PORT=4100 node packages/backend/dist/chain/node.js
   ```

2. คัดลอก `apps/mobile/.env.example` → `apps/mobile/.env` แล้วใส่ URL โหนด (เช่น `EXPO_PUBLIC_QUIZ_CHAIN_URL=http://192.168.1.10:4100`) — ต้องรีสตาร์ต `expo start` หลังแก้ .env
3. เปิดแอป → แท็บ "ขุด" → กด "เริ่มขุด" → เลือกคำตอบ → โหนดบันทึกคำตอบและตอบกลับว่า **รับแล้ว** เท่านั้น (ข้อความไทย/อังกฤษตามภาษาแอป)

พฤติกรรมการส่งคำตอบ (hardening รอบ 2026-10-17):
- ทุกคำขอมี timeout 10 วินาที (`AbortController`) — โหนดค้างไม่ทำให้แอปค้าง
- แนบ `secret` แบบ blind commitment (48 hex, สุ่มในเครื่อง); commitment hash ที่โหนดคืนมาถูกเก็บใน
  SecureStore (`nexus_answer_commitments`, สูงสุด 100 รายการ) — อยู่บนเครื่องเท่านั้น ไม่ sync ขึ้น server
- miner identity เลือกตอนกดส่ง: wallet (EIP-55, canonical) → `google:<id>` → ค่า default ของไคลเอนต์ `'expo-app'`
- กันกดซ้ำ/แก้คำตอบ: ระหว่าง `submitting`/`submitted` ปุ่มถูกปิด และโหนดฝั่ง server ตอบ 409 `ALREADY_ANSWERED`
  เมื่อ miner เดิมเปลี่ยน choice ของบล็อกเดิม (ส่ง choice เดิมซ้ำ = idempotent 200)
- โจทย์โหมด EN ใช้ `optionsEn` เฉพาะเมื่อจำนวนตัวเลือกตรงกับชุดไทย (index ตรงกัน) — EN ไม่แสดงตัวเลือกภาษาไทย

> **Oracle-closed โดยตั้งใจ (AGENTS.md §4):** โหนดจะไม่บอกว่าคำตอบถูกหรือผิดขณะบล็อกยังเปิดอยู่
> มิฉะนั้นผู้ขุดยิงครบ 4 ตัวเลือกแล้วรู้คำตอบก่อนเวลาได้ ผลจริงปรากฏเมื่อบล็อกถูกปิดผนึก (ดูที่ Block Explorer
> หรือ `GET /api/blocks/:height`) สัญญาฝั่งแอปคือ `AnswerOutcome = { ok: true } | { ok: false, kind }`
> และ `POST /api/answer` ต้องไม่ส่ง verdict กลับมาระหว่างเปิดบล็อก

ไม่ตั้ง `EXPO_PUBLIC_QUIZ_CHAIN_URL` = แท็บขุดแสดงสถานะ "ยังไม่ได้เชื่อมต่อ" แบบตรงไปตรงมา ไม่มีข้อมูลปลอม

## Device integrity (opt-in, OFF by default)

`verifyDeviceIntegrity()` (`src/lib/integrity/`) returns `true` immediately unless
`EXPO_PUBLIC_REQUIRE_DEVICE_INTEGRITY=1` — mining is never blocked by a missing
attestation provider. When enabled, Android calls Play Integrity and iOS calls
App Attest; **both are mocks today and always report TRUSTED** until the real
native modules are wired in a dev build. `UNTRUSTED` blocks mining; `ERROR`
degrades gracefully (allows mining and logs a warning).

## Tests

เทสต์ใช้ **Vitest** (ไม่ใช่ Jest) รันแบบ Node ไม่ต้องมี native runtime:

```bash
pnpm --filter @nexus/mobile test
pnpm --filter @nexus/mobile test:coverage   # รันชุดเดิม + บังคับ threshold
```

ขอบเขตที่ gate วัด (`vitest.config.ts`): `src/lib/**` + `src/memory/**` — AI chat/parsers,
Memory Policy + expiry, retrieval ranking, wallet/EIP-55 validation, quiz-chain client
(วัดได้ **62.3% statements / 63.6% branches** ณ 2026-10-16)

> ยังไม่ถูก gate: ไฟล์ `.tsx`/hooks (`use-ai-chat`, `use-mining`) และชั้น SQLite (`db.ts`)
> เพราะต้องใช้ React renderer และ SQLite harness — threshold ปัจจุบันเป็น "ratchet" กันถอยหลัง
> ตั้งไว้ที่ 58% (ต่ำกว่าค่าที่วัดได้ราว 2 จุด เพื่อให้ผ่านทั้งกรณีที่ไฟล์ memory/AI บางส่วนยังไม่ถูก commit)
> เป้าหมายถัดไปคือยกขึ้นไปที่ 80% เท่ากับ gate ของ backend/shared/indexer

## App icons & brand assets

ไอคอนทุกตัวเรนเดอร์จากแหล่งเดียวกับเว็บ explorer — พีระมิดทองบนพื้น navy `#0A0E17`
ผ่านสคริปต์ deterministic (Node ล้วน ไม่พึ่ง native image tooling):

```bash
node apps/nex32scan/scripts/generate-brand-assets.mjs
```

| ไฟล์ | ขนาด | ใช้กับ |
| --- | --- | --- |
| `assets/images/icon.png` | 1024 | ไอคอนแอป (iOS / Android / web) |
| `assets/images/android-icon-foreground.png` | 1024 | Android adaptive foreground (อยู่ใน safe circle) |
| `assets/images/android-icon-monochrome.png` | 1024 | themed icon (silhouette ขาว) |
| `assets/images/splash-icon.png` | 1024 | splash (พื้นหลัง navy ตั้งใน `app.json`) |
| `assets/images/favicon.png` | 96 | favicon ของ web build |
| `assets/mark.png` | 512 | โลโก้ภาพหน้า sign-in (โปร่งใส, แสดง 120px → ~4x) |

`src/lib/app-config-assets.test.ts` กันไฟล์อ้างอิงใน `app.json` หายไป/ซ้ำกัน/กลับมาเป็น
art ของเทมเพลต Expo ที่ถูกลบแล้ว

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- Unit testing is already configured with Vitest — see the **Tests** section above
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
