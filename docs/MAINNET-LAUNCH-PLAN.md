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

### P1 — Mainnet sweep + ปิด WIP (ขนาน 4 สาย) — ✅ เสร็จ 2026-10-19
สถานะ: A `9b936e4` (forge 59/59) · B `e098042` (293/293) · C = web/indexer/shared commit (94+20+52) · D `48bb634` (183/183) · security `d87e01c`/`2420d29` · ops `02e032f`
| สาย | ขอบเขต | งานหลัก |
|---|---|---|
| A | `packages/contracts/**` | 137 ทั้งหมด + ซ่อม forge แดง + fuzz/invariant + dry-run scripts |
| B | `packages/backend/**` | anchor default 137 + env names (POLYGON_RPC_URL) + rate-limit tests + admin hardening |
| C | `apps/nex32scan`, `packages/indexer`, `packages/shared` | copy mainnet + chain-contracts registry (ว่างจน deploy จริง) + signed-snapshot tests |
| D | `apps/mobile/**` | integrity flag (default off) + copy + tests |

เกตต่อสาย: typecheck/lint/test ของ package (contracts = forge) + แนบหลักฐานในรายงาน

### P2 — Dry-run E2E บนเครื่อง (เทสเน็ต) — ✅ เสร็จ 2026-10-19: **61/61, exit 0**
- หลักฐาน + วิธีรัน: `docs/E2E-DRYRUN.md` (stamp `20261019-141554`) — anvil chain 137 → forge broadcast deploy ครบ (core/anchor/quizset) → quiz node จริง → 4 บล็อกมีผู้ชนะ → 409/429 + Retry-After → restart node → `recordMilestone` tx จริง + read-back → signed export + verify อิสระ → bake + `next build` → เว็บเสิร์ฟ signed snapshot ขณะโหนดปิด → tamper ถูกปฏิเสธทั้ง baked และ file mode
- ไม่ครอบคลุมสด (มี unit/integration แทน): milestone อัตโนมัติที่ height 1,000 (ต้องรันหลายชั่วโมง) · peer reorg สด · Playwright/axe (ย้ายไป P3-deferred)
- gas วัดจริง: deploy set **7,678,772** · `recordMilestone` **163,825** → เป็นฐานคิดงบ O2 ใน `docs/OWNER-GATE-PACK.md`

### P3 — Pro-grade extras (บางส่วน)
- ✅ contracts fuzz (Tokenomics fuzz ผ่าน; forge 59/59) — invariant เต็มรูปแบบทดแทนด้วย fuzz + happy-path tests (รายงานสาย A)
- ✅ CI mainnet-only guard — job `gates` fail ถ้า shippable code กลับไปอ้าง Amoy/80002
- ☐ E2E web (Playwright + axe) — deferred: เลี่ยง npm นอก workspace ในช่วงก่อน deploy; บันทึกพร้อมเหตุผล
- ☐ CSP nonce — deferred (เดิม) — บันทึกพร้อมเหตุผล

### P4 — Security & owner gate — ✅ ฝั่งเราเสร็จ 2026-10-19 (รอเจ้าของ O1a/O1b/O2/O3/O4)
- ✅ gitleaks history 327→0 (scoped allowlist; `docs/SECURITY-NOTES.md`) · slither 26 contracts 0 High triaged · keys หมุนแล้ว (key ใหม่ใน `packages/backend/.env` เท่านั้น)
- Owner queue (คำสั่ง/ตัวเลขครบใน `docs/OWNER-GATE-PACK.md`):
  - **O1a revoke/rotate** Alchemy key ที่หลุดใน `verify-oct12.ps1` (ประวัติ git ยังมี — ถือว่า public)
  - **O1b ยืนยัน** deployer เดิม `0xc440…4125` ไม่เคยถูกใช้/ไม่มีเงิน (compromised ตลอดไป)
  - **O2 งบ gas** — เติม deployer `0x5605…bEd837` **1.5 POL** · anchor `0x7463…4Ef76` **15 POL**
  - **O3 Polygonscan API key** — ใส่ `packages/backend/.env` เอง (ห้ามส่งในแชท)
  - **O4 Vercel env** — ตั้ง `NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY` (public key ครึ่งเดียว ดู OWNER-GATE-PACK)
  - **O5 อนุมัติ broadcast ต่อครั้ง** (§9) — ข้อความ: “อนุมัติ mainnet — deploy ได้”
  - O6 hosting quiz node — defer (ไม่บล็อก contracts)

### P5 — Deploy mainnet (หลัง O1–O5) — ⏳ รอเจ้าของ
- preflight: เคลียร์ `packages/contracts/broadcast/**` (กัน forge resume), เช็ค chainId 137, รัน `check-mainnet-funds.ps1`
- simulate: `deploy-mainnet-core.ps1` (default = simulation เท่านั้น) → ตรวจ gas/address คาดหมาย
- broadcast: `deploy-mainnet-core.ps1 -Broadcast` + `APPROVED_MAINNET=YES` → `deploy-mainnet-anchor.ps1 -Broadcast`; `--slow` ทีละ tx
- verify source (Polygonscan) → `deployments/mainnet.json` (schema ใน `deployments/README.md`) + web registry (`chain-contracts.ts`) + backend `.env`
- snapshot: `chain:export` (signed) → bake → push เว็บ repo (auto-deploy) → smoke `/api/explorer` เทียบ height
- smoke: anchor 1 milestone จริงบน mainnet + read-back; ตรวจ explorer/เว็บ EN/TH

### P6 — Close-out
- PROGRESS.md + DECISIONS entry + tag `v1.0.0-mainnet` + ตาราง งาน→สถานะ→หลักฐาน
- deferred list (Next 14→15, tinypool, protobuf pin, hosting ฯลฯ) พร้อมเหตุผล

## กฎทีม (ห้ามละเมิด)
- ห้าม `pnpm install` (junction พัง) · foundry: `C:\Users\tanay\.foundry\bin\forge.exe`
- ห้ามแตะ `.env` จริง / `D:\nm` / `node_modules`; secrets อยู่กับหัวหน้าเท่านั้น
- ห้าม commit/push เอง — หัวหน้า QA + commit; push = owner decision (origin main นำ remote ~20 commits)
- รายงานต้องมีคำสั่ง+ผลจริง; ห้ามอ้าง "เสร็จ" จาก mock/simulation

## Owner decisions queue
O1a revoke Alchemy key · O1b ยืนยันที่อยู่เดิม · O2 gas funding (1.5 + 15 POL) · O3 polygonscan key · O4 Vercel verify key · O5 per-instance approval · O6 hosting (defer)
