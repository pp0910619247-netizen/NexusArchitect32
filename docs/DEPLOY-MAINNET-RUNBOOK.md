# MAINNET DEPLOY RUNBOOK — Nexus Architect (draft)

> สถานะ: **draft** — เติมค่าจริง (address/งบ gas/output) หลัง dry-run E2E และหลังผ่าน owner gate
> อ้างอิง: `docs/MAINNET-LAUNCH-PLAN.md` · `AGENTS.md` §6 (rotate keys/audit) + §9 (owner approval per instance)

## Preconditions (Owner gate — เจ้าของต้องยืนยันครบก่อน broadcast)

- [ ] **O1** fresh keys: deployer + anchor ใน `packages/backend/.env` (ห้ามใช้ key ที่เคยหลุดใน git history)
  - deployer address: `<fill>`
  - anchor address: `<fill>`
- [ ] **O2** เติม POL: deployer ≥ `<fill ตอน simulation>` POL · anchor ≥ `<fill ตอน simulation>` POL (ตอนนี้มี 0)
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
   - เปรียบเทียบกับงบที่เจ้าของเติม; ถ้าไม่พอ → หยุด
3. **Broadcast core (เฉพาะเมื่อ O1–O4 ครบ)**
   - `$env:APPROVED_MAINNET='YES'; .\deploy-mainnet-core.ps1 -Broadcast`
   - บันทึก: contract addresses + tx hashes ลง `packages/contracts/deployments/mainnet.json`
4. **Broadcast anchor**
   - `.\deploy-mainnet-anchor.ps1 -Broadcast`
   - บันทึก address ลง `deployments/mainnet.json` + `ANCHOR_CONTRACT_ADDRESS` ใน `.env`
5. **Quiz set item #1 (mainnet)**
   - ต้องมี `QUIZ_ANSWER_INDEX` + `QUIZ_ANSWER_SALT` (salt 32 bytes สุ่มใหม่ — เก็บเฉพาะ `.env` ห้าม commit)
   - `forge script script/DeployQuizQuestionSet.s.sol --rpc-url $POLYGON_RPC_URL --broadcast --verify`
   - บันทึก `QuizQuestionSet` address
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
