# UI/UX Design — Brand Gold Theme & Google Sign-in Gate (2026-10-19)

Status: **PROPOSED — awaiting owner sign-off** (per "ออกแบบก่อนลงมือ").
Visual preview: `docs/UI-BRAND-MOCKUP.html` (open in a browser / Review pane).

---

## สรุปสำหรับเจ้าของ (TH)

- **Google Client ID — เราใส่เอง ไม่ต้องให้คนอื่นกรอก**: ฝังค่าของเราตั้งแต่ตอนบิลด์ (ผ่าน `eas.json`)
  ตัว ID เป็นรหัสสาธารณะ (ไม่ใช่ความลับ — ไม่มี client secret ในแอพ) จึงใส่ไว้ในรีโปได้อย่างปลอดภัย
  ช่องกรอก Client ID จะเหลือไว้แค่กรณีบิลด์ที่ "ยังไม่มีค่า" (โหมดกู้ระบบ/นักพัฒนา) — ผู้ใช้ทั่วไปจะไม่เห็นเลย
- **Google Sign-in เป็นหน้าแรกถาวร**: ถ้ายังไม่ล็อกอิน เปิดแอพมาเจอหน้านี้เสมอ (ทั้งมือถือและเว็บพรีวิว)
  ล็อกอินแล้วเข้าแอพได้เลย ครั้งต่อไปยังล็อกอินอยู่ (เก็บ session) · ออกจากระบบ = กลับมาหน้านี้
  (พบว่าฝั่งเว็บพรีวิวตอนนี้ "ข้าม" หน้า sign-in ได้ — จะแก้ให้กันครบทั้งสองฝั่ง)
- **พื้นหลังหน้า Sign-in = รูปโลโก้ที่แนบมา**: navy `#0A0E17` + พีระมิดทอง + จุดฟ้า
  เรนเดอร์ใหม่ความละเอียดสูง (1290×2796) จาก "เวกเตอร์ต้นทาง" เดียวกับที่สร้างโลโก้ — คมทุกรุ่นจอ
  (ถ้าใช้ไฟล์ 192px ยืดเต็มจอจะแตก)
- **สีทั้งแอพ + เว็บ = ทองโลโก้ สบายตา**: ปุ่ม/ไฮไลต์ = `#F59E0B` ตัวอักษรบนปุ่ม = navy
  โหมดสว่างพื้นครีม `#FAF6EC` (ไม่ขาวจ้า) / โหมดมืด navy `#0A0E17` — เลิกสีฟ้า Send เดิม
- **ก่อนใช้จริงบนมือถือ**: เจ้าของต้อง (1) เพิ่ม redirect URI ใน Google Cloud Console
  (ทีมจะปริ๊นต์ค่าเป๊ะจากเครื่องให้) (2) บิลด์ APK ใหม่ — รายละเอียดอยู่ข้อ 11

---

## 1. Goals & acceptance (owner request → measurable)

| # | Goal (TH) | Acceptance (visible) |
|---|-----------|----------------------|
| 1 | Client ID ฝังจากฝั่งเรา — ผู้ใช้ไม่ต้องกรอก | เปิดแอพ/เว็บบิลด์ปกติ → กด "Continue with Google" ได้ทันที, ไม่มีช่องกรอกโผล่ |
| 2 | Google Sign-in = หน้าแรกถาวร | ยังไม่ล็อกอิน → ทุกเส้นทางถูกพาไป `/sign-in`; ล็อกอินแล้ว → เข้าแอพ; sign-out → กลับ |
| 3 | รูปโลโก้เป็นพื้นหลังหน้า sign-in | หน้าจอ navy + โลโก้ทองคมชัด เต็มจอ ทุกขนาด |
| 4 | สีเหลืองโลโก้ทั้งแอพ+เว็บ, สบายตา | ปุ่ม/แท็บ/แถบ = ทอง `#F59E0B`; โหมดสว่างพื้นครีม; WCAG AA ทุกคู่ที่ใช้ |

## 2. Brand palette (single source)

Source of truth: `apps/nex32scan/scripts/generate-brand-assets.mjs`
(NAVY `#0A0E17`, GOLD `#F59E0B`, CREAM `#FFDC82`, SKY `#38BDF8`).

| Token | Light | Dark | Use |
|---|---|---|---|
| background | `#FAF6EC` | `#0A0E17` | พื้นจอ (ครีมอบอุ่น / navy โลโก้) |
| surface | `#FFFFFF` | `#141B28` | การ์ด |
| surfaceRaised / selected | `#F3EEDF` | `#1F2A3D` | ปุ่มรอง, ชิป |
| border | `#E7E0CE` | `#232F42` | เส้นขอบ |
| text | `#1C1917` | `#F5F3EE` | ตัวอักษรหลัก |
| textSecondary | `#6B6259` | `#A8B3C4` | ตัวอักษรรอง |
| **accentSolid (gold fill)** | `#F59E0B` | `#F59E0B` | ปุ่มหลัก/แถบ — ตัวอักษร `#0A0E17` (≈8:1) |
| accentSolidText | `#0A0E17` | `#0A0E17` | ตัวอักษรบนทอง |
| accent (text-safe) | `#B45309` | `#F59E0B` | ลิงก์/แท็บ active (AA บนพื้นนั้น) |
| cream | `#FFDC82` | `#FFDC82` | ไฮไลต์ศิลป์ |
| sky | `#38BDF8` | `#38BDF8` | info เฉพาะจุด |

Rules:
- ทอง `#F59E0B` ใช้เป็น **พื้น (fill)** เท่านั้นในโหมดสว่าง — ห้ามใช้เป็นตัวอักษรบนครีม (contrast ไม่ถึง).
- ข้อความลิงก์โหมดสว่างคง `#B45309`; โหมดมืดใช้ทองได้ (≈8.7:1).
- `packages/shared/src/design/tokens.ts`: เพิ่มฟิลด์ `accentSolid`/`accentSolidText` + ปรับค่าให้ตรงตาราง;
  `test/design.test.ts` อัปเดตค่าคาดหวัง + เพิ่มคู่ทดสอบ contrast ใหม่.

## 3. Sign-in screen spec (หน้าแรกถาวร)

Layout (top → bottom), พื้นหลัง = `Image` absolute-fill จาก `assets/images/signin-bg.png` (ข้อ 8) + โลโก้ภาพจริง `assets/mark.png`:

1. แถบสลับภาษา `ไทย | EN` มุมขวาบน (ชิป: active = ทองโปร่งแสง + ขอบทอง, inactive = เทาเข้ม).
2. โลโก้ภาพจริง `assets/mark.png` (โปร่งใส ~120px) เหนือชื่อแอป — คมทุกขนาดจอ (แก้บั๊ก RNW: `ImageBackground` วางเลเยอร์รูปที่ natural size แล้วถูกครอปหายบนจอกว้าง).
3. ชื่อ "Nexus Architect" (ครีม `#F5F3EE`) + tagline (จาก i18n `app.tagline`).
4. ปุ่มหลัก: ทอง `#F59E0B` ตัวอักษร navy + ไอคอน Google (Ionicons `logo-google`) —
   ป้าย "Continue with Google" / "ดำเนินการต่อด้วย Google" (คีย์ i18n ใหม่ `auth.continueWithGoogle`).
5. สถานะ: idle / signing-in (spinner) / error (ข้อความสั้น) — จาก outcome ของ `signInWithGoogle()`.
6. บรรทัดเล็กท้ายจอ: `networkNotice` (มีอยู่แล้ว) — สี `#6E7A8C`.
7. **ไม่มีการกรอก Client ID ให้ผู้ใช้เห็น**: โชว์เฉพาะเมื่อบิลด์ไม่มีค่า baked (`!envGoogleClientId()`) —
   เป็นโหมดกู้ระบบ (dev/บิลด์ผิด), ไม่มีสำหรับผู้ใช้ทั่วไป. ตัดข้อความ "not configured" ซ้ำซ้อนออก.

จอนี้เป็น navy เสมอ (ไม่ขึ้นกับโหมดสว่าง/มืด) — เป็น "ช่วงแบรนด์" ตามภาพโลโก้.

## 4. App theme rules (mobile)

- `src/constants/theme.ts` → `Colors` light/dark ตามตารางข้อ 2 (+`accentSolid`,`accentSolidText`).
- `src/components/action-button.tsx` → `tone='primary'` = พื้นทอง + ตัวอักษร navy (เดิมเทา).
- `src/app/(tabs)/index.tsx` → ปุ่ม Send: `#3c87f7` (ฟ้า) → ทอง/navy.
- `src/components/themed-text.tsx` → `linkPrimary` `#3c87f7` → `theme.accent` ต่อโหมด.
- `src/app/(tabs)/explorer.tsx` → loadingBar `#ffab00` → ทอง.
- `src/components/settings/model-picker.tsx` → ชิปที่เลือก: พื้น `accentSolid` + ตัวอักษร `accentSolidText`.
- `src/app/(tabs)/_layout.tsx` → แท็บ active ใช้ `theme.accent` (สว่าง `#B45309` / มืดทอง).
- โหมดตามระบบเครื่อง (light/dark) — ทั้งคู่เป็นแบรนด์ ไม่บังคับโหมดใด.

## 5. Web theme rules (nex32scan)

- `src/app/globals.css` → เพิ่ม `--nex-gold: #F59E0B; --nex-gold-ink: #0A0E17; --nex-gold-hover: #D97706;`
  (ค่าเดิมของ accent/พื้น คงไว้ — พื้นครีมสบายตาเดิมถือว่าถูกทางแล้ว).
- `tailwind.config.ts` → เพิ่ม `nex.gold`, `nex['gold-ink']`, `nex['gold-hover']`.
- กฎแยก "พื้น vs ตัวอักษร": องค์ประกอบที่เป็น **fill** (ปุ่มหลัก, แถบความคืบหน้า, จุดสถานะ, ชิปที่เลือก)
  → ทอง + ตัวอักษร navy. ตัวอักษร/ลิงก์เล็กบนครีม → คง `amber-700` (`#B45309`) เพื่อ AA.
- ไฟล์ที่ตรวจ/แก้: `(landing)/page.tsx`, `[lang]/page.tsx`, `[lang]/address/[addr]/page.tsx`,
  `[lang]/block/[height]/page.tsx`, `[lang]/problem/[height]/page.tsx`, `[lang]/search/page.tsx`,
  `[lang]/token/page.tsx`, `not-found.tsx`, `components/command-palette.tsx`, `data-table.tsx`,
  `hash-chip.tsx`, `live.tsx`, `shell.tsx`, `table-bits.tsx` (+avis tests ที่ยืนยันสี).

## 6. Client-ID permanence & resilience

- **Bake**: `apps/mobile/eas.json` → เพิ่ม `env: { "EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID": "<ค่าปัจจุบันใน .env>" }`
  ให้ทั้ง profile `preview` และ `production`. เหตุผล: `.env` ถูก gitignore → EAS build มองไม่เห็น
  (คือสาเหตุที่ APK ปัจจุบันขึ้น "not configured"). ค่าเป็น public identifier — commit ได้.
  `EXPO_PUBLIC_QUIZ_CHAIN_URL` **ไม่ใส่ตอนนี้** — รอ URL โหนดสาธารณะจริง (คนละงาน).
- **ลำดับความสำคัญ**: stored (Settings override, ใช้ใน dev) → env (baked) — คงเดิม.
- **Resilience (แก้บั๊กเว็บ)**: `resolveGoogleClientId()` จะไม่ค้างถ้าอ่าน SQLite ไม่ได้ —
  ครอบด้วย timeout (~800ms) แล้ว fallback ไป env; หน้า sign-in ตั้งสถานะตั้งต้นจาก `envGoogleClientId()` แบบ sync
  (สาเหตุ "not configured" บนเว็บพรีวิว: expo-sqlite worker 404 → promise ค้าง).
- **Settings**: `GoogleClientIdRow` โชว์เฉพาะ `!envGoogleClientId() || __DEV__` — ผู้ใช้ทั่วไปไม่เห็น.
- อัปเดต comment เก่าใน `google-sign-in.ts` ("no client ID is ever hard-coded or committed") ให้ตรงความจริงใหม่.

## 7. Gate enforcement (ถาวรทั้ง 2 ฝั่ง)

`src/app/_layout.tsx` → เปลี่ยนจาก conditional children เป็น `Stack.Protected`:

```tsx
<Stack screenOptions={{ headerShown: false }}>
  <Stack.Protected guard={isSignedIn}>
    <Stack.Screen name="(tabs)" />
  </Stack.Protected>
  <Stack.Protected guard={!isSignedIn}>
    <Stack.Screen name="(auth)/sign-in" />
  </Stack.Protected>
</Stack>
```

- ยังไม่ล็อกอิน + เปิด `/` หรือลิงก์ภายในใด ๆ → ถูกพาไป `/sign-in` (แก้บั๊กเว็บที่ตอนนี้ข้ามได้).
- ล็อกอินแล้วเปิด `/sign-in` → กลับเข้า `(tabs)`. Loading splash เดิมคงไว้.

## 8. Asset generation — `signin-bg.png` + `mark.png`

- ขยาย `apps/nex32scan/scripts/generate-brand-assets.mjs` (deterministic, พึ่ง zlib เท่านั้น):
  rasterizer W×H + `renderPortrait(1290, 2796)`: พื้น navy เต็มผืน + **เรืองทองนุ่ม** (`GLOW` แบบ
  radial quadratic falloff; `showMark:false`) — ไม่ฝังตราลงในภาพพื้นหลังอีก.
- เอาต์พุต: `apps/mobile/assets/images/signin-bg.png` (1290×2796) + `apps/mobile/assets/mark.png`
  (512, **โปร่งใส** — ตราพีระมิดสำหรับโลโก้ในจอ; แทน `assets/icon.png` เดิมที่ลบแล้ว).
- หน้า sign-in ใช้ `mark.png` เป็น `<Image>` เหนือชื่อแอป; พื้นหลังเป็น `Image` absolute-fill
  (`resizeMode="cover"`). คุณสมบัติ: ไฟล์แบรนด์อื่นทุกตัว byte-identical (ตรวจ sha256 ก่อน/หลัง generate).
- ประวัติ/เหตุผล (2026-10-19): รอบแรกฝังตราในภาพพื้นหลังแล้วใช้ `ImageBackground` — บน RNW
  เลเยอร์รูปถูกวางที่ natural size (1290×2796) ไม่ถูกจำกัดตามจอ → จอกว้าง `cover` ครอปตราหาย
  และ View เดิมยังไม่วาดรูปเลย ⇒ เปลี่ยนมาใช้โลโก้ภาพจริง + พื้นหลังเรืองแสงแทน.
- อัปเดตเทสต์/manifest ที่ตรวจรายการ asset ของแบรนด์ (ถ้ามี).

## 9. Implementation plan (worker streams)

Phase 1 — Worker S (shared + assets), ทำก่อนเพื่อให้ M/W อ้างค่าเดียวกัน:
`packages/shared/src/design/tokens.ts` (+2 ฟิลด์, ปรับค่า), `test/design.test.ts`, README ตัวอย่างค่า,
i18n `auth.continueWithGoogle` (en+th), generator + `signin-bg.png` + เทสต์ asset.
Gate: `pnpm --filter @nexus/shared typecheck` + `test`.

Phase 2 — Worker M (mobile) & Worker W (web) ขนานกัน (ไฟล์ไม่ทับกัน):
- M: ข้อ 3, 4, 6, 7 + เทสต์. Files: `constants/theme.ts`, sign-in screen, `_layout.tsx`, action-button,
  themed-text, index.tsx (Send), explorer.tsx, model-picker, settings visibility, auth libs.
- W: ข้อ 5 + เทสต์/แคปหลักฐานจาก :3001.

Boss: ตรวจ diff → `pnpm typecheck` · `pnpm lint` · `pnpm test` (turbo) → smoke Expo web + explorer →
แคปหลักฐาน → commit (ระบุ paths ชัด) → อัปเดต `docs/PROGRESS.md`/`DECISIONS.md`.

## 10. Acceptance criteria & evidence

- [ ] `http://localhost:8081/` (ยังไม่ล็อกอิน) → เห็นหน้า sign-in navy + โลโก้ + ปุ่มทอง (ไม่ใช่ tabs).
- [ ] สลับ ไทย/EN บนหน้า sign-in ได้ทันที; ไม่มีช่องกรอก Client ID.
- [ ] ล็อกอินสำเร็จ → เข้าแอพ; Settings → Sign out → กลับหน้า sign-in.
- [ ] แอพ (เว็บพรีวิว) โหมดสว่าง: ครีม+ทอง; โหมดมืด: navy+ทอง.
- [ ] `:3001` ปุ่ม/แถบหลัก = ทองโลโก้; ไม่เหลือปุ่มน้ำตาล amber-700 แบบ "fill" .
- [ ] `pnpm typecheck && pnpm lint && pnpm test` เขียวครบ; forge/anvil ไม่ถูกแตะ.
- [ ] หลักฐาน: แคปภาพ + log คำสั่ง (ทุกข้ออ้างอิงได้ด้วยคำสั่ง+ผลลัพธ์).

## 11. Owner checklist (นอกโค้ด)

1. **Google Cloud Console** → OAuth client (ชนิด Web application — ตัวเดียวกับค่าใน `.env`):
   - Authorized redirect URIs: เพิ่มค่าที่แอพใช้จริง — ทีมจะปริ๊นต์ค่าเป๊ะจาก `makeRedirectUri({ scheme: 'nex32' })`
     ระหว่างทดสอบ (คาดว่า `nex32://`) + `http://localhost:8081` (เว็บพรีวิว).
   - Authorized JavaScript origins: `http://localhost:8081` (เว็บพรีวิว).
   ถ้า Console ไม่รับ custom scheme จะรายงานกลับทันทีพร้อมทางเลือกสำรอง (Android OAuth client เดิมของโปรเจกต์).
2. **บิลด์ APK ใหม่** หลัง merge (คราวนี้ Client ID ติดไปกับบิลด์จาก eas.json) — ตัดสินใจเวลากับทีม.
3. เว็บ production ไม่ต้อง deploy แยก — รอบนี้ขึ้นพร้อม mainnet P5 (เว็บพรีวิว `:3001` เห็นผลได้ทันที).
