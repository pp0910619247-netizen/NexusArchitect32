# TEAM PROMPT — Nexus Architect: ปิดช่องว่างก่อน Mainnet

> บันทึก 2026-10-17 · ใช้ได้ทั้งกับ AI team (แยก 5 ตัว) และ /team command
> เป้าหมาย: ระบบสมบูรณ์ 100% ก่อน deploy จริงบน Polygon PoS (chainId 137)

---

## ▶ ฉบับเต็ม (Master prompt — คัดลอกทั้งบล็อกได้เลย)

```text
/team ตรวจสอบโปรเจกต์ D:\nex3.2 ตั้งแต่ไฟล์ที่ 1 ถึงไฟล์สุดท้ายแบบละเอียด — โหมด "ปิดช่องว่างก่อน mainnet" (audit + แก้จริง)

[ภารกิจ]
ระบบต้องสมบูรณ์ 100% ก่อน deploy mainnet — ทุกอย่างที่ผู้ใช้เห็นต้องทำงานจริง ไม่มีหน้า/ปุ่ม/เมนู/คำ ที่โชว์แต่ข้างในว่าง (เช่นหน้าเว็บที่มีคำว่า API แต่ไม่มีอะไร → ปิด/ซ่อนไปก่อน แล้วจดเหตุผลไว้)

[ขอบเขตสแกน]
ทุกไฟล์ที่ git track (ยกเว้น node_modules, lib, .next, dist, .git) ไล่ทีละแพ็กเกจ:
apps/mobile → apps/nex32scan → packages/contracts → packages/backend → packages/indexer → packages/shared → root/scripts/docs

[กติกาการแก้]
1. เจอของโชว์เปล่า → ปิด/ซ่อนก่อน + จดใน docs/PROGRESS.md ว่าปิดเพราะอะไร จะเปิดเมื่อไหร่
2. ห้าม mock data ปลอมแล้วบอกว่าเสร็จ — ต้องรันจริงให้ผ่าน รายงานตัวเลขจริง
3. UI ทุกบรรทัดต้องมี EN+TH จาก i18n ห้าม hardcode
4. ห้ามเขียน key/seed/private key ลงโค้ด/log/.env — ใช้ .env.example เท่านั้น
5. แก้ทีละงานย่อย commit ทีละเรื่อง — ห้าม push ขึ้น branch ที่ deploy production, ห้าม deploy, ห้าม broadcast ธุรกรรม mainnet (เจ้าของอนุมัติรายครั้งเท่านั้น)
6. สเปคกำกวม → ถามเจ้าของ ห้ามเดา
7. ก่อน publish/mirror ใด ๆ: purge กุญแจที่หลุดใน git history (commit 5db18ff) + rotate — เจ้าของอนุมัติ

[จุดวิกฤตที่ต้องตรวจเข้ม — mainnet]
- chainId: config default ทุกจุด = 137 (Polygon PoS); testnet/local เปิดได้เฉพาะผ่าน env dry-run ที่ระบุชัดเจน
- Tokenomics (AGENTS.md §4): 21,000,000 NEX · Mining 50 / Public Sale 30 / Team 20 · Genesis 2,100,000 NEX (block 1–10,000) · halving ทุก 1,000 blocks · 1,051 NEX/block · หัก impact 10% ก่อนเสมอ · ที่เหลือ 40% ให้ winner / 60% แบ่งตามสัดส่วน · เศษเข้า ImpactTreasury
- Memory (AGENTS.md §5): TTL 30 วัน "ต่อเรคคอร์ด" (per-record), sliding window รายวัน, significance classifier → promote เป็น core ก่อนหมดอายุ, pin/ลบได้, ข้อมูลอยู่เครื่องเท่านั้น
- สัญญา: ReentrancyGuard + Pausable + Ownable2Step, checks-effects-interactions ทุก external call

[เกตบังคับ — รันจริง]
pnpm typecheck · pnpm lint · unit tests ทุกแพ็กเกจ · forge test (packages/contracts)

[ลิสต์ที่รู้แล้ว — เคลียร์ก่อน (ผลตรวจ 5 AI, 2026-10-17)]
1. [contracts·blocker] script/DeployLocal.s.sol ใช้ console2.log โดยไม่ได้ import → forge build แดง (CI หลุดเพราะรันแค่ forge test)
2. [contracts·major] foundry.toml ขาด fs_permissions → vm.readFile("data/quiz-set-1.json") รันไม่ได้ (DeployQuizQuestionSet:37, StoreQuizItem:47, RevealQuizAnswer:35)
3. [backend·major] chain data ไม่ตรงกัน: export-explorer ชี้ .chain-data เก่า (root) แต่ node เขียน packages/.chain-data (ใหม่) → export/compat-check/bake เห็นข้อมูลค้าง
4. [web·major] canonical+hreflang ใน layout ชี้หน้าแรกทุกหน้า (หน้าลึกถูก de-index) · <html lang="en"> ฮาร์ดโค้ดในหน้าไทย · DEPLOY.md นับ serverless function ไม่ตรงจริง
5. [mobile·blocker] TTL/expiry engine (runExpiryPass) ไม่ได้ต่อกับแอปจริง (มีแค่เทสต์เรียก) → นโยบาย §5 ยังไม่ทำงานบนเครื่อง · [major] SQLCipher ยังไม่จริงสำหรับ expo-sqlite 57
6. [root·major] CI step i18n ใช้คำสั่งพัง (ERR_PNPM_RECURSIVE_RUN_NO_SCRIPT) · [blocker] กุญแจจริงค้างใน git history (5db18ff) — purge+rotate ก่อน publish

[รายงานผล]
ตาราง: ไฟล์/โมดูล → สถานะ [ผ่าน | แก้แล้ว | ซ่อนไว้ | รอเจ้าของ] + หลักฐาน (คำสั่งที่รัน + ผลลัพธ์)
สรุปท้าย: พร้อม deploy / ยังไม่พร้อม+เหตุผล / รอเจ้าของตัดสินใจ

[DoD]
เกตผ่านครบ · ไม่มี UI หลอก · i18n ครบ EN+TH · README ทุกแพ็กเกจตรงจริง · รายงานครบทุกไฟล์
```

---

## ▶ ฉบับย่อ (สำหรับช่องพิมพ์บรรทัดเดียว)

```text
/team ตรวจ D:\nex3.2 ละเอียดตั้งแต่ไฟล์แรกถึงไฟล์สุดท้าย ทุกแพ็กเกจ แก้/เพิ่ม/ปิดของที่โชว์เปล่า (เช่นหน้า link api ที่ว่าง → ซ่อนก่อน + จดเหตุผล) รันเกตจริง typecheck+lint+test+forge test ห้าม mock ห้าม push/deploy เอง เพราะทำ mainnet chainId 137 ระบบต้องสมบูรณ์ 100% ก่อน deploy — รายงานเป็นตารางไฟล์→สถานะ+หลักฐาน และสรุปพร้อม/ไม่พร้อม deploy
```

---

## ▶ แบ่ง 5 agents (ตามรอบตรวจ)

- **A1** — packages/contracts (Solidity, scripts, tests, foundry.toml)
- **A2** — packages/backend + packages/indexer
- **A3** — apps/nex32scan (เว็บ explorer)
- **A4** — apps/mobile
- **A5** — packages/shared + root scripts + docs + CI + secret scan

> หมายเหตุ: งานค้างที่อนุมัติแล้วและต้องรวมในรอบนี้ — Phase A: contracts mainnet default (137) + dry-run env ต่อด้วย Phase B (backend/indexer), C (website), D (mobile + root scripts)
