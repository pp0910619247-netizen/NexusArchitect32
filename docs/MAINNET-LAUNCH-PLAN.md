# MAINNET LAUNCH PLAN — Nexus Architect (2026-10-19)

> หัวหน้า: OpenCode session (agent-managed) · ทุกข้อมีคำสั่ง/หลักฐานกำกับ — วัดจริง ไม่เดา
> เจ้าของอนุมัติต่อครั้งก่อน broadcast mainnet (AGENTS.md §9) — แผนนี้ทำให้ทุกอย่าง "พร้อมยิง" ก่อนขออนุมัติ

## เส้นชัย (Definition of Finished — รอบนี้)

Mainnet live = ครบทุกข้อ:

1. `pnpm typecheck` 7/7 · `pnpm lint` 0 · `pnpm test` เขียวทุก suite · `forge test` เขียว + มี fuzz
2. Dry-run เต็มวงจรบน `anvil --chain-id 137` ผ่าน + evidence pack (คำสั่ง+ผล+log)
3. Contracts deploy บน Polygon mainnet (137) + verify บน Polygonscan + `deployments/mainnet.json`
4. Backend anchor default = 137 + smoke anchor จริง 1 รายการ
5. Explorer/เว็บแสดงข้อมูลจริง + signed snapshot ผ่าน + copy mainnet ถูกต้อง (ไม่ overclaim)
6. `docs/PROGRESS.md` + runbook อัปเดต; tag `v1.0.0-mainnet`
7. งานนอกขอบเขตถูกจดเป็น "deferred" พร้อมเหตุผล — ไม่ปล่อยค้างแบบคลุมเครือ

## Baseline วัดจริง 2026-10-19 (ก่อนเริ่ม)

| Gate | ผล |
|---|---|
| typecheck | 7/7 ✅ (turbo) |
| lint | 0 ✅ |
| test | 7/7 tasks ✅ (backend 276 pass) |
| forge test | 30 ✅ / 1 ❌ `Contracts.t.sol::setUp` → `ChainMismatch()` (จาก WIP guards) |
| WIP ค้างจากรอบก่อน | commit `e064cac` (checkpoint): pause-guards 6 contracts, rate limiter, Ed25519 signed snapshot, Play Integrity/App Attest modules, explorer verify wiring |
| Amoy refs | ~49 ไฟล์ tracked (contracts/backend/web/mobile/shared/scripts/docs) |
| Services | ไม่มีอะไรรัน (8545/4100/3000/3001 ปิด) |

## เฟส

### P0 — Safety & truth (เสร็จแล้ววันนี้)
- tag `pre-mainnet-sweep-20261019` + checkpoint commit `e064cac`
- กัน secret: `packages/backend/data/` → `.gitignore` (admin credential store)
- ตรวจ junction native `D:\nm` ยังสมบูรณ์ (LinkType: Junction) — **ห้ามรัน `pnpm install`** ตลอดงานนี้

### P1 — Mainnet sweep + ปิด WIP (ขนาน 4 สาย)
| สาย | ขอบเขต | งานหลัก |
|---|---|---|
| A | `packages/contracts/**` | 137 ทั้งหมด + ซ่อม forge แดง + fuzz/invariant + dry-run scripts |
| B | `packages/backend/**` | anchor default 137 + env names (POLYGON_RPC_URL) + rate-limit tests + admin hardening |
| C | `apps/nex32scan`, `packages/indexer`, `packages/shared` | copy mainnet + chain-contracts registry (ว่างจน deploy จริง) + signed-snapshot tests |
| D | `apps/mobile/**` | integrity flag (default off) + copy + tests |

เกตต่อสาย: typecheck/lint/test ของ package (contracts = forge) + แนบหลักฐานในรายงาน

### P2 — Dry-run E2E บนเครื่อง (เทสเน็ต)
- `anvil --chain-id 137` → deploy ครบ → quiz set → 3 miners → close → claim → wei-check
- backend chain node + anchor worker ชี้ anvil → milestone anchored จริง
- export → bake (signed) → explorer serve → ตรวจ EN/TH + snapshot verify
- failure injection: duplicate answer 409 · wrong salt · rate limit 429 · restart/resume · peer reorg (มีเทสต์เดิม — รันซ้ำเป็นหลักฐาน)

### P3 — Pro-grade extras
- contracts fuzz/invariant (อยู่ในสาย A)
- E2E web (Playwright + axe) — standalone tool dir (npm; ไม่แตะ pnpm workspace)
- CSP nonce (P1-2) — ถ้าเสี่ยง/เกินเวลา: เลื่อนพร้อมเหตุผลบันทึก
- CI: contracts fuzz, snapshot-signing docs, mainnet refs

### P4 — Security & owner gate
- Slither (ถ้าติดตั้งได้) + triage · gitleaks history scan (หรือหลักฐาน CI) · pnpm audit อัปเดต accepted-risk
- Owner queue (รอเจ้าของ):
  - **O1 key rotation** — สร้าง deployer/anchor key ชุดใหม่ (ห้ามใช้ชุดที่เคยหลุด; §6) · รวม Alchemy RPC key ที่เคยฝังใน `verify-oct12.ps1` (ถูกลบในรอบนี้ — ต้อง revoke/rotate ที่ Alchemy dashboard เช่นกัน)
  - **O2 งบ gas** — เติม POL เข้า address ที่แจ้ง (ประเมินจาก dry-run)
  - **O3 Polygonscan API key** — สำหรับ verify source
  - **O4 อนุมัติ broadcast ต่อครั้ง** (§9) — จะขอพร้อมคำสั่งเป๊ะ + ประมาณการ gas
  - **O5 hosting quiz node** — ตอนนี้เป็น LAN dev; ตัดสินใจรอบถัดไป (ไม่บล็อก mainnet contracts)

### P5 — Deploy mainnet (หลัง O1–O4)
- simulate ก่อน (`forge script --rpc-url` ไม่ broadcast) → ตรวจ gas
- broadcast ลำดับ: `Deploy.s.sol` → `DeployMilestoneAnchor` → `DeployQuizQuestionSet` + บันทึก address/tx
- verify source → `deployments/mainnet.json` + web registry + backend `.env`
- smoke: anchor 1 milestone จริง + ตรวจ explorer/เว็บ

### P6 — Close-out
- PROGRESS.md + DECISIONS entry + tag `v1.0.0-mainnet` + ตาราง งาน→สถานะ→หลักฐาน
- deferred list (Next 14→15, tinypool, protobuf pin, hosting ฯลฯ) พร้อมเหตุผล

## กฎทีม (ห้ามละเมิด)
- ห้าม `pnpm install` (junction พัง) · foundry: `C:\Users\tanay\.foundry\bin\forge.exe`
- ห้ามแตะ `.env` จริง / `D:\nm` / `node_modules`; secrets อยู่กับหัวหน้าเท่านั้น
- ห้าม commit/push เอง — หัวหน้า QA + commit; push = owner decision (origin main นำ remote ~20 commits)
- รายงานต้องมีคำสั่ง+ผลจริง; ห้ามอ้าง "เสร็จ" จาก mock/simulation

## Owner decisions queue
O1 key rotation · O2 gas funding · O3 polygonscan key · O4 per-instance approval · O5 hosting (defer)
