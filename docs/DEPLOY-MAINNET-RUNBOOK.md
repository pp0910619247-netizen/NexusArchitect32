# MAINNET DEPLOY RUNBOOK — Nexus Architect (draft)

> สถานะ: **พร้อมยิง — รอ owner gate** (dry-run E2E เขียว 61/61 เมื่อ 2026-10-19 · ตัวเลข gas/address เติมจริงแล้ว)
> อ้างอิง: `docs/MAINNET-LAUNCH-PLAN.md` · `AGENTS.md` §6 (rotate keys/audit) + §9 (owner approval per instance)

## Preconditions (Owner gate — เจ้าของต้องยืนยันครบก่อน broadcast)

- [ ] **O1a** revoke/rotate Alchemy key ที่หลุดใน `verify-oct12.ps1` (ประวัติ git ยังมี)
- [ ] **O1b** ที่อยู่เก่า `0xc440a6d5a28eBF685E085ED6716dcFF17e074125` ถือว่า compromised — **ตรวจพบ 2026-10-19 ว่าถือ 9.69 POL บน mainnet**: ย้ายออกด้วยคีย์ที่ปลอดภัย + ยืนยันสถานะ
- [x] **O1** fresh keys: deployer `0x5605b5cdA64A248a150CBEaA0158F52a79bEd837` · anchor `0x746356f8a7B298A3905468417741C02eA434Ef76` (เก็บใน `packages/backend/.env` เท่านั้น)
- [ ] **O2** เติม POL: deployer **1.5 POL** · anchor **15 POL** (gas วัดจริง: deploy set 7,678,772 · recordMilestone 163,825 — คณิตใน `docs/OWNER-GATE-PACK.md`)
- [ ] **O2b** `TEAM_VESTING_ADDRESS` ปัจจุบันชี้ไปที่ `0xc440…4125` (ที่อยู่ compromised) — **ต้องเปลี่ยนเป็นกระเป๋าใหม่ของเจ้าของก่อน broadcast core**
- [ ] **Audit (§9)** เลือก (a) รับ evidence pack ภายใน (slither/gitleaks/fuzz/E2E) หรือ (b) external audit ก่อนยิง
- [ ] **O3** `POLYGONSCAN_API_KEY` ตั้งใน `.env` (ไม่ตั้งได้ แต่จะไม่มี source verify)
- [ ] **O4** ข้อความอนุมัติจากเจ้าของ + ตั้ง `APPROVED_MAINNET=YES` เฉพาะ session ที่ยิงจริง
- [ ] **P4** หลักฐาน security: slither output + gitleaks + `forge test` (fuzz) + `pnpm test` ครบ
- [ ] tree สะอาด: `git status` ไม่มีไฟล์ค้าง (ทุกอย่าง commit แล้ว)

## ขั้นตอน (ห้ามข้ามลำดับ)

1. **Preflight (read-only)**
   - ล้าง `packages/contracts/broadcast/**` (artifact จาก dry-run/local e2e) ก่อนยิงจริง — กัน forge script resume สับสนกับ deployment เก่า
   - `check-mainnet-funds.ps1` → ต้องได้ `rpc_chain_id=137` + balance เพียงพอ
   - `verify-mainnet-anchor.ps1` จะใช้ได้หลัง step 3 เท่านั้น
2. **Simulation (ไม่ broadcast)**
   - `deploy-mainnet-core.ps1` → บันทึก gas estimate ต่อ contract
   - `deploy-mainnet-anchor.ps1` → บันทึก gas estimate
   - `deploy-mainnet-quizset.ps1` → บันทึก gas estimate
   - เปรียบเทียบกับงบที่เจ้าของเติม; ถ้าไม่พอ → หยุด
3. **Broadcast core (เฉพาะเมื่อ O1–O4 ครบ)**
   - `$env:APPROVED_MAINNET='YES'; .\deploy-mainnet-core.ps1 -Broadcast`
   - บันทึก: contract addresses + tx hashes ลง `packages/contracts/deployments/mainnet.json`
4. **Broadcast anchor**
   - `.\deploy-mainnet-anchor.ps1 -Broadcast`
   - บันทึก address ลง `deployments/mainnet.json` + `ANCHOR_CONTRACT_ADDRESS` ใน `.env`
5. **Quiz set item #1 (mainnet)**
   - env เตรียมแล้ว 2026-10-19: `QUIZ_ANSWER_INDEX` (ตรงกับข้อถูกของ w2-000001 ใน bank) + `QUIZ_ANSWER_SALT` (สุ่ม 32 bytes) อยู่ใน `packages/backend/.env` เท่านั้น — ห้าม commit/ห้ามพิมพ์
   - `.\deploy-mainnet-quizset.ps1 -Broadcast` (ตรวจ chainId + `APPROVED_MAINNET=YES` + format index/salt ให้; ซ้อมผ่านบน anvil-137 แล้ว)
   - บันทึก `QuizQuestionSet` address (reveal เป็นขั้นดำเนินงานหลังเปิด — ไม่ใช่ launch gate)
6. **Verify sources (Polygonscan)** — ผ่าน `--verify` ของ forge; ถ้าพลาด: `forge verify-contract ...`
7. **Wire runtime**
   - `.env` (backend): `ANCHOR_CONTRACT_ADDRESS` = anchor mainnet
   - `.env` (web build): snapshot verify key ถ้าใช้ signed snapshot (ดู nex32scan DEPLOY.md)
   - อัปเดต `apps/nex32scan/src/lib/chain-contracts.ts` (addresses + polygonscan URLs)
8. **Smoke บน mainnet (เล็กสุด)**
   - เริ่ม backend ชี้ mainnet → รอ milestone แรกถูก anchor → `verify-mainnet-anchor.ps1` + เช็ค tx บน Polygonscan
9. **Close-out**
   - `docs/PROGRESS.md` entry + `docs/DECISIONS.md` decision + tag `v1.0.0-mainnet`
   - อัปเดตตาราง งาน→สถานะ→หลักฐาน (คำสั่ง+ผลจริง)

## Rollback / Recovery

- Contracts immutable → mitigation คือ `pause()` (owner) เมื่อพบปัญหา; แก้ไข = deploy ใหม่ + อัปเดต registry (append-only)
- Address เก่าห้ามลบจาก `deployments/mainnet.json` — เก็บเป็นประวัติ
- ถ้า anchor worker ล้ม: หยุด scheduler, ตรวจ `isAnchored(height)` ก่อน retry (กัน anchor ซ้ำ)

## หมายเหตุความปลอดภัย

- ห้าม `pnpm install` บนเครื่องนี้ (junction) — ดู `AGENTS.md` §10
- RPC สาธารณะ `https://polygon-rpc.com` เพียงพอสำหรับ deploy ไม่กี่ tx; ถ้ามี Alchemy/Infura mainnet ใช้ได้ผ่าน `POLYGON_RPC_URL`
- ห้าม copy/พิมพ์ private key ลง chat/log/รายงาน — ตรวจได้ที่ address เท่านั้น
