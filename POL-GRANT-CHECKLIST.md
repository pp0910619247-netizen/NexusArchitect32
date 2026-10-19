# Nexus Architect — Checklist ก่อนยื่นขอทุน POL

> **⚠️ SUPERSEDED (2026-10-19):** รายการนี้จัดทำในยุค “testnet-only” — ขั้นตอน Amoy/faucet
> ทั้งหมด **ไม่ใช้แล้ว** โปรเจกต์ย้ายไป **Polygon PoS mainnet (chainId 137)** (ดู
> `docs/MAINNET-LAUNCH-PLAN.md` และ `docs/OWNER-GATE-PACK.md` สำหรับขั้นตอนจริงก่อน deploy)
> เก็บไฟล์นี้เป็นประวัติ — ก่อนยื่นขอทุนจริงต้องเขียนชุดใหม่ให้ตรงสถานะ mainnet

ไฟล์นี้คือรายการที่ **ผมทำแทนไม่ได้ / ต้องได้จากคุณ** เรียงตามลำดับที่ต้องทำ
ทุกข้อมีคำสั่งหรือที่อยู่ที่ต้องใช้กำกับไว้ให้เลย

---

## A. สถานะที่ผมยืนยันแล้ว (ไม่ต้องทำซ้ำ)

| รายการ | คำสั่งที่ใช้ตรวจ | ผล |
|---|---|---|
| Contracts (pull rewards) | `cd packages/contracts && forge test` | 46/46 ผ่าน, `forge fmt --check` สะอาด |
| แก๊สที่ประหยัดได้ | `forge test --match-test testAccruingCostsLessPerMinerThanPayingThem -vv` | 51,912 → 29,292 gas ต่อผู้ขุด 1 คน |
| Monorepo ทั้งหมด | `pnpm lint && pnpm typecheck && pnpm test` | ผ่านทุก package (mobile 128, shared 36, backend 187, nex32scan 25, indexer 3) |
| Contracts (forge) | `cd packages/contracts && forge test` | 46/46 ผ่าน |
| Lint | `pnpm lint` | exit 0 |
| APK release | `cd apps/mobile/android && ./gradlew assembleRelease` | **สร้างสำเร็จแล้ว** (BUILD SUCCESSFUL, versionCode 2 / 1.0.1) — ดูข้อ E |
| วงจรทั้งรอบบนโหนดจริง | `bash packages/contracts/script/local-e2e.sh` | **PASS 14/14** — deploy → commit โจทย์ → ผู้ขุด 3 คนส่งคำตอบ → ปิดบล็อก → แต่ละคน `claim()` เอง, ยอด wei ตรงเป๊ะรวมเศษ 2 wei ที่ทบเข้า treasury |
| เซ็น Google Sign-In ไปหน้าแรกแล้ว | unzip APK → `grep -c GoogleSignInBanner assets/index.android.bundle` | พบ 1 (อยู่ในบันเดิลจริง ไม่ใช่แค่ในโค้ด) |

---

## B. สิ่งที่ต้องได้จากคุณ (บล็อกงานจริง)

### B1. Google Cloud — Web client ID ⛔ บล็อก Google Sign-In บนเครื่องจริง
- สร้าง **OAuth client ชนิด Web application** ใน Google Cloud project `87148179267`
- ส่ง client ID (`...apps.googleusercontent.com`) มาให้ผม → ผมใส่ `apps/mobile/.env` ที่บรรทัด `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=`
  (ตอนนี้บรรทัดนั้นว่างโดยเจตนา — ห้ามใส่ Android client ID เพราะจะได้ `DEVELOPER_ERROR`)
- ตรวจใน Android client ว่ามี **package `com.yuri1921.nexusarchitect`** + **SHA-1 ด้านล่างนี้**

  ⚠️ **แก้ค่าก่อนหน้าในไฟล์นี้แล้ว:** SHA-1 ที่ต้องใส่คือของ **project keystore** ที่ APK ใช้เซ็นจริง ไม่ใช่ของ `~/.android/debug.keystore`

  | keystore | SHA-1 | ใช้กับ |
  |---|---|---|
  | `apps/mobile/android/app/debug.keystore` | `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` | **APK ทุกตัวของโปรเจกต์นี้** ← ใส่ตัวนี้ |
  | `~/.android/debug.keystore` | `ED:65:A8:D6:3F:1E:5C:25:BF:71:05:EC:F8:5D:42:4C:DA:58:C3:56` | Android Studio build ทั่วไปบนเครื่องนี้ (ไม่เกี่ยวกับ APK นี้) |

  Google Cloud ใส่ SHA-1 ได้หลายตัวต่อ Android client 1 ตัว — ใส่ทั้งสองตัวได้ ไม่เสียหาย
  ตรวจค่าจริงบนตัวไฟล์ APK ด้วยคำสั่งในข้อ E (ห้ามเชื่อเอกสารอย่างเดียว)

  **สถานะ 12 ต.ค. 2026 — ตรวจใหม่จาก console + ตัว APK จริง:**
  - Android client **สร้างแล้ว** `87148179267-edb2bou98lsdg0o8k9l1ic4ojpp9futa.apps.googleusercontent.com`
    (project `87148179267`, package `com.yuri1921.nexusarchitect` ✅ ตรงกับ APK)
  - ✅ **SHA-1 แก้แล้ว (12 ต.ค. 2026)** — console ใช้ `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`
    ตรงกับ signer ของ APK จริงทุกอักษร (`apksigner verify --print-certs` → `5e8f16062ea3cd2c4a0d547876baa6f38cabf625`)
    ⇒ ฝั่ง Android client เรียบร้อย ไม่ต้องแตะอีก
  - Web client: **ยังไม่มี** — `apps/mobile/.env` บรรทัด `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=` ยังว่าง
    (Android client ID ใส่ตรงนั้นไม่ได้ — แอป request ID token ด้วย audience ของ **Web** client)

### B2. Google Cloud — OAuth consent screen
- ตั้งชื่อแอป, support email, scopes (`openid`, `profile`, `email`) และใส่บัญชี Google ของคุณเป็น test user
- ถ้าไม่ตั้ง ขั้น sign-in จะถูก Google บล็อกไม่ให้ทดสอบ

### B3. ตัดสินใจเรื่อง APK — ✅ ไม่ต้องตัดสินใจแล้ว
ดูข้อ E: build ที่เครื่องผ่านแล้ว ได้ `app-release.apk` (versionCode 2 / 1.0.1) พร้อมติดตั้ง

### B4. Amoy testnet — กระเป๋าและ RPC
- กระเป๋าเทสต์ใหม่ (ห้ามใช้กระเป๋าจริง): สร้างแล้วส่งที่อยู่มาให้ผม
- ขอ POL จาก faucet: [Alchemy](https://www.alchemy.com/faucets/polygon-amoy) · [QuickNode](https://faucet.quicknode.com/polygon/amoy) · [Chainstack](https://chainstack.com/amoy-faucet/)
- RPC URL ของ Amoy (เช่น จาก Alchemy/Infura) — `AMOY_RPC_URL`
- ตรวจยอด: `cast balance <address> --rpc-url $AMOY_RPC_URL`

> **ห้ามส่ง private key มาในแชต** ใส่เองใน `packages/contracts/.env` แล้วบอกผมแค่ "ใส่แล้ว"
> ดูว่าเลย: `cast wallet address --private-key $PRIVATE_KEY`

### B5. เนื้อหาที่ผมไม่จัดให้ (ขอบเขตของ AI / ข้อ 9 ของ AGENTS.md)
- เอกสารกฎหมาย, KYC, เอกสารเสนอขายเหรียญ, คำแนะนำการลงทุน → ต้องใช้ที่ปรึกษามนุษย์
- Security audit ระดับจริง → ต้องจ้างบริษัทตรวจสอบ (อยู่ใน milestone M5 ของไฟล์ขอทุน)

### B6. ข้อมูลในไฟล์ขอทุนที่ต้องเติมเอง
- ที่อยู่ในข้อ 8 ของ [POL-GRANT.md](POL-GRANT.md): ยอดงบเป็นสัดส่วน % ไม่ใช่ตัวเลขจริง → **คุณต้องกำหนดยอดเอง**
- ที่อยู่ในข้อ 10: ชื่อ-นามสกุลจริง/นิติบุคคล, GitHub org, ผลงานที่ผ่านมา
- ที่อยู่ในข้อ 11: ลิงก์ repo, ลิงก์ explorer, อีเมลติดต่อ
- เปิดตรวจ `https://polygon.questbook.xyz/` เองว่ารอบรับสมัครเปิดจริงหรือยัง (ผมหาไม่พบประกาศทางการปี 2026)

---

## C. สิ่งที่ผมทำได้ทันทีเมื่อคุณให้ข้อมูลข้างบน

1. ใส่ Web client ID ลง `.env` + ตรวจว่าผ่าน validator ของแอป
2. Deploy contracts ขึ้น Amoy แล้วคัดลอก address ที่ได้ใส่ `POL-GRANT.md` ข้อ 11
3. Anchor milestone แรกจากโหนด quiz-chain ขึ้น Amoy (`ANCHOR_CONTRACT_ADDRESS` + `ANCHOR_PRIVATE_KEY`)
4. ยิงโหนด quiz-chain ให้เดินจริง แล้วแคปหลักฐาน (sealed block + revealed answer) ใส่แอปพลิเคชัน

---

## D. ลำดับที่ผมแนะนำ

1. **ติดตั้ง APK ที่เสร็จแล้ว (ข้อ E) + B1 + B2** → ให้ Google Sign-In ทำงานจริง
   *ไม่ต้องรอ build อะไรอีก* — APK ที่ได้มี native module พร้อมแล้ว
2. **D-doc**: เติมข้อมูล B6 ใน [POL-GRANT.md](POL-GRANT.md) ให้ครบ
3. **B4** → deploy Amoy (ยังไม่ deploy อะไรเลยตอนนี้) แล้วบันทึก address ทุกตัว
4. **B5** → เริ่มคุยเรื่อง audit + กฎหมายคู่ขนานไป อย่ารอให้ครบก่อน
5. ยื่นเมื่อยืนยันแล้วว่ารอบเปิด

---

## E. APK — ✅ แก้เสร็จแล้ว (ไม่ต้องเลือกทางอีก)

blocker เดิมคือ `ninja: error: manifest 'build.ninja' still dirty after 100 tries`
แก้ด้วยทางเลือกที่ 2 (`node-linker=hoisted` ใน `.npmrc`) + ลด `reactNativeArchitectures`
เหลือ `arm64-v8a` (เครื่องคุณไม่ต้องการ x86_64/armeabi-v7a สำหรับติดตั้งบนมือถือจริง)

`./gradlew assembleRelease` → **BUILD SUCCESSFUL** แล้ว ไฟล์ที่ได้:

```
apps/mobile/android/app/build/outputs/apk/release/app-release.apk
```

| รายการ | ค่า |
|---|---|
| เวอร์ชัน | `versionCode 2` / `versionName 1.0.1` (เก่ากว่า: 1 / 1.0.0) |
| package | `com.yuri1921.nexusarchitect` |
| ABI | arm64-v8a เท่านั้น (โทรศัพท์ Android รุ่นใหม่ทั้งหมด) |
| ขนาด | 39,923,723 ไบต์ (~38.1 MB) |
| SHA-256 ตัวไฟล์ | `4b27c677ef528d97a81fccdebf9af04eaf0fcf441da60c163c7043f67f513370` |
| SHA-1 ที่ใช้เซ็น | `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` ← ใส่ตัวนี้ใน Google Cloud |
| ตรวจแล้วว่ามี | `libNitroGoogleSignin.so` + `libNitroModules.so` (Google Sign-In ทำงานได้) |
| ตรวจแล้วว่า JS bundle มี | `GoogleSignInBanner` + คีย์ `home.googleHint` (ปุ่ม Sign in อยู่หน้าแรกจริง) |

### วิธีติดตั้ง

1. คัดลอก `app-release.apk` ไปที่โทรศัพท์แล้วเปิดติดตั้ง (ต้องอนุญาต "ติดตั้งจากแหล่งที่ไม่รู้จัก")
2. ถ้าเคยลงเวอร์ชันเก่าที่เซ็นด้วยคีย์อื่น จะขึ้น `App not installed` → **ถอนแอพเก่าออกก่อน** แล้วติดตั้งใหม่
   (APK ทุกตัวของโปรเจกต์นี้เซ็นด้วยคีย์เดียวกัน จึงลงทับกันได้ตามปกติ)

### หลังติดตั้ง ต้องทำอะไรต่อ Google Sign-In ถึงจะทำงาน

1. หน้าจอแรก (แท็บแชต) จะขึ้นบรรทัด `Google Sign-In ยังไม่ได้ตั้งค่า` — ยังไม่ใช่บั๊ก
2. เอา SHA-1 ข้างบนไปใส่ใน **Android OAuth client** (package `com.yuri1921.nexusarchitect`) — ข้อ B1
3. สร้าง **Web** client ID แล้ววางในแอพ: Settings → Account → *Google Web Client ID*
   (ไม่ต้อง rebuild — แอพอ่านค่าจากเครื่องทันที แล้ว One Tap รอบถัดไปใช้ค่านั้น)

> ถ้าอยากฝัง client ID มากับ APK ตั้งแต่แรก: ใส่ `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=` ใน
> `apps/mobile/.env` (gitignored) แล้ว `./gradlew assembleRelease` ใหม่ — ต้อง rebuild ทุกครั้งที่เปลี่ยนค่า

### ถ้าจะ build ใหม่ด้วยตัวเอง

```bash
cd apps/mobile/android
export JAVA_TOOL_OPTIONS="-Duser.language=en -Duser.country=US"   # กันบั๊กพุทธศักราชใน ZIP date
./gradlew assembleRelease
```

**อย่าลบ `-Duser.language=en`** — เครื่องที่ตั้ง locale ไทยจะล้มด้วย `VerifyException` จาก
`MsDosDateTimeUtils.packDate` เพราะปี พ.ศ. (2569) เกินช่วง 1980–2107 ของ ZIP date
(ค่านี้ใส่ไว้ใน `gradle.properties` แล้ว, บรรทัด `org.gradle.jvmargs`)
