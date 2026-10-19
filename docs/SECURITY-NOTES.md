# SECURITY NOTES — Nexus Architect

> เอกสารนี้คือหลักฐานการ triage ความลับใน git history ก่อนขึ้น mainnet (2026-10-19)
> หลักการ: ทุกข้อมีคำสั่ง/ผลจริงกำกับ — ไม่สรุปจากการเดา

## 1. การสแกน

| รายการ | ค่า |
|---|---|
| เครื่องมือ | gitleaks v8.30.1 (winget install) |
| คำสั่ง | `gitleaks detect --source D:\nex3.2 -v --report-format json` |
| ขอบเขต | git history ทั้งหมด (47 commits, ~37 MB) |
| ผลรอบแรก | **327 findings — rule `generic-api-key` ทั้งหมด** |
| ผลหลัง triage + policy | `0` (ดู `.gitleaks.toml` — allowlist แคบ ผูก commit/path) |

## 2. ตาราง triage (เจาะเฉพาะที่ไม่ใช่ vendored lib)

| # | ไฟล์ | commit | secret | คำตัดสิน | การจัดการ |
|---|---|---|---|---|---|
| 2.1 | `packages/contracts/lib/**` (×316) | หลาย commit | OpenZeppelin test vectors (RSA/ECDSA fixtures) | ไม่ใช่ secret ของโปรเจกต์ | allowlist path `lib/` |
| 2.2 | `packages/backend/test/.tmp-admin-*/admin-sessions.json` | `5db18ff` (initial) | test session tokens | หมดอายุตั้งแต่ 2026-10-02 (เกิดจาก test run ที่ commit ก่อน `.gitignore` แข็ง) | allowlist ผูกกับ initial commit |
| 2.3 | `apps/nex32scan/.next/**` | `5db18ff` (initial) | Next.js build-time keys (previewMode/server-reference) | build artifact — regenerate ทุก build ไม่ใช่ credential | allowlist ผูกกับ initial commit |
| 2.4 | `packages/contracts/.env.example` | `5db18ff` (initial) | **PRIVATE_KEY จริง (32 bytes)** | ⛔ **ร้ายแรง** — address `0xc440a6d5a28eBF685E085ED6716dcFF17e074125` (anchor/deployer ยุค Amoy) อยู่ใน history ของ repo ตั้งแต่ 2 ต.ค. | **rotate แล้ว 2026-10-19** — deployer ใหม่ `0x5605b5cdA64A248a150CBEaA0158F52a79bEd837`, anchor ใหม่ `0x746356f8a7B298A3905468417741C02eA434Ef76`; key เก่า = ตาย ห้ามใช้/ห้ามเติมเงินเด็จขาด · **2026-10-19 ตรวจ mainnet พบว่าที่อยู่นี้ถือ 9.694 POL** และ repo เป็น **public** (คีย์ใน history อ่านได้โดยใครก็ได้) → ต้องย้ายเงินออกด่วน (owner action O1b) |
| 2.5 | `verify-oct12.ps1` | `ace9bc1f` | Alchemy Amoy RPC key | ไฟล์ legacy ถูกแทนแล้ว + key ฝัง URL | ลบไฟล์ (commit `02e032f`) + **owner action O1: revoke ที่ Alchemy dashboard** |

## 3. ข้อสรุปด้านความปลอดภัย

1. **Key ที่ต้อง rotate ถูกจัดการครบแล้ว (2026-10-19)**: deployer + anchor ใหม่ถูก generate สดบนเครื่องนี้ เก็บเฉพาะ `packages/backend/.env` (gitignored) — ไม่เคยพิมพ์ค่าออกที่ใด
2. **Old address `0xc440a6d5…` = compromised forever** — ถึงจะ rotate แล้วก็ห้ามนำมาใช้กับ mainnet ไม่ว่ากรณีใด และห้ามส่ง POL เข้า address นี้ · **สถานะ 2026-10-19: ยังถือ 9.694 POL** บน mainnet ขณะที่ repo เป็น public → การย้ายเงินออกคือ owner action ด่วนที่สุดในลิสต์ (O1b) · และห้ามใช้เป็นผู้รับ vesting (ดู O2b ใน `docs/OWNER-GATE-PACK.md`)
3. History เป็น immutable — ตัวคีย์ยังอยู่ใน commit เก่าโดยธรรมชาติ การบรรเทาคือ **rotation** (ทำแล้ว) ไม่ใช่ history rewrite
   - ถ้าอนาคตต้องการ repo สาธารณะแบบสะอาด 100% ค่อยพิจารณา `git filter-repo` + force-push **เป็นรายการตัดสินใจของเจ้าของ** (ไม่ทำโดยพลการ)
4. `.gitleaks.toml` ใช้ allowlist แคบ (commit/path เจาะจง) — ความลับใหม่ในไฟล์เดิมจะยังถูกจับ
5. CI job `secrets` (gitleaks-action v2, fetch-depth 0) จะใช้ policy นี้โดยอัตโนมัติเมื่อ push

## 4. Owner actions ที่ยังค้าง (อัปเดต)

- **O1a** revoke Alchemy Amoy key (ใน `verify-oct12.ps1` เดิม) ที่ dashboard — ฟรีและเร็ว
- **O1b — ด่วน:** address เก่า `0xc440a6d5…` (คีย์ compromised, repo public) **ถือ 9.694 POL บน mainnet** (ตรวจ 2026-10-19 ด้วย `cast balance`) → ย้ายออกด้วยกระเป๋าที่ปลอดภัยทันที และห้ามรับเงินเพิ่ม (ดู O2b: `TEAM_VESTING_ADDRESS` ต้องเปลี่ยนด้วย)
- **O2** เติม POL เข้า deployer/anchor ใหม่ (ยอดเป๊ะจาก simulation — runbook `docs/DEPLOY-MAINNET-RUNBOOK.md`)

## 5. Static analysis — Slither (2026-10-19)

| รายการ | ค่า |
|---|---|
| เครื่องมือ | slither 0.11.6 + solc 0.8.24 (solc-select) |
| คำสั่ง | `python -m slither . --filter-paths "lib|script" --solc <solc-0.8.24> --json` (ใน `packages/contracts`) |
| ขอบเขต | 26 contracts, 102 detectors |
| ผล | **15 findings — 0 High** (6 Medium, 5 Low, 3 Info, 1 Optimization) |

### Triage รายข้อ (ทั้งหมด reviewed & accepted — ไม่มีข้อใดบล็อก deploy)

| Checker | ตำแหน่ง | คำตัดสิน |
|---|---|---|
| divide-before-multiply ×2 | `TeamVesting.vestedAmount` | **ตั้งใจ** — ฐาน `(ALLOCATION/13)*n` + เศษ 12 NEX เพิ่มในงวดสุดท้าย (รวม = 4,200,000 NEX เป๊ะ); หารก่อนคูณไม่ทำให้สูญค่า เพราะ remainder ถูกเติมครบที่งวดที่ 13 — คุมด้วยเทสต์ vesting |
| uninitialized-local ×2 | `NexusMining.closeBlock` (`totalWeight`, `winnerVerified`) | **ไม่ใช่บั๊ก** — Solidity กำหนด default (0/false) ให้ local; ค่าถูกสะสม/ตั้งในลูป และถูกตรวจหลังลูป (`totalWeight==0`, `!winnerVerified` revert) — คุมด้วย fuzz `testFuzzCloseBlockSendsRoundingDustToTreasury` |
| incorrect-equality ×2 | `TeamVesting` (`amount==0`, `installments==13`) | style FP — เงื่อนไข guard/cap ที่ตั้งใจ |
| timestamp ×5 | `ImpactTreasury` (voting), `TeamVesting` (vesting) | ตั้งใจ — โครงสร้าง time-based (90 วัน/รอบโหวต); ไม่มี surface จัดการในบล็อกเดียวกัน |
| cyclomatic-complexity | `NexusMining.closeBlock` (14) | ยอมรับ — ฟังก์ชันวิกฤตจุดเดียว ถูกคุมด้วย fuzz + commitment re-derivation |
| missing-inheritance | `NexToken` ควร inherit `INexMintable` | ยอมรับ — ใช้ structural interface (ใน NexusMining) โดยตั้งใจ; ไม่ผูก inheritance เพิ่ม |
| naming-convention | `QuizQuestionSet.MAINNET_CHAIN_ID()` | FP — public constant ใช้ CONSTANT_CASE ตามแบบแผน Solidity |
| immutable-states | `TeamVesting.startTime` | ยอมรับ — ตั้งค่าใน constructor ครั้งเดียว; ปรับเป็น immutable = micro gas-opt (เลื่อน ไม่คุ้ม bytecode churn ก่อน deploy) |

> หมายเหตุ: การแก้ cosmetic (immutable/initializer เติม `= 0`) จะทำให้ bytecode เปลี่ยนและต้อง re-run verification ใหม่ทั้งชุด — บันทึกเป็น deferred ไม่ใช่ blocker
