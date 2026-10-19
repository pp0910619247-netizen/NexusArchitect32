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
| 2.4 | `packages/contracts/.env.example` | `5db18ff` (initial) | **PRIVATE_KEY จริง (32 bytes)** | ⛔ **ร้ายแรง** — address `0xc440a6d5a28eBF685E085ED6716dcFF17e074125` (anchor/deployer ยุค Amoy) อยู่ใน history ของ repo ตั้งแต่ 2 ต.ค. | **rotate แล้ว 2026-10-19** — deployer ใหม่ `0x5605b5cdA64A248a150CBEaA0158F52a79bEd837`, anchor ใหม่ `0x746356f8a7B298A3905468417741C02eA434Ef76`; key เก่า = ตาย ห้ามใช้/ห้ามเติมเงินเด็จขาด |
| 2.5 | `verify-oct12.ps1` | `ace9bc1f` | Alchemy Amoy RPC key | ไฟล์ legacy ถูกแทนแล้ว + key ฝัง URL | ลบไฟล์ (commit `02e032f`) + **owner action O1: revoke ที่ Alchemy dashboard** |

## 3. ข้อสรุปด้านความปลอดภัย

1. **Key ที่ต้อง rotate ถูกจัดการครบแล้ว (2026-10-19)**: deployer + anchor ใหม่ถูก generate สดบนเครื่องนี้ เก็บเฉพาะ `packages/backend/.env` (gitignored) — ไม่เคยพิมพ์ค่าออกที่ใด
2. **Old address `0xc440a6d5…` = compromised forever** — ถึงจะ rotate แล้วก็ห้ามนำมาใช้กับ mainnet ไม่ว่ากรณีใด และห้ามส่ง POL เข้า address นี้
3. History เป็น immutable — ตัวคีย์ยังอยู่ใน commit เก่าโดยธรรมชาติ การบรรเทาคือ **rotation** (ทำแล้ว) ไม่ใช่ history rewrite
   - ถ้าอนาคตต้องการ repo สาธารณะแบบสะอาด 100% ค่อยพิจารณา `git filter-repo` + force-push **เป็นรายการตัดสินใจของเจ้าของ** (ไม่ทำโดยพลการ)
4. `.gitleaks.toml` ใช้ allowlist แคบ (commit/path เจาะจง) — ความลับใหม่ในไฟล์เดิมจะยังถูกจับ
5. CI job `secrets` (gitleaks-action v2, fetch-depth 0) จะใช้ policy นี้โดยอัตโนมัติเมื่อ push

## 4. Owner actions ที่ยังค้าง (อัปเดต)

- **O1a** revoke Alchemy Amoy key (ใน `verify-oct12.ps1` เดิม) ที่ dashboard — ฟรีและเร็ว
- **O1b** ยืนยันว่า address เก่า `0xc440a6d5…` ไม่ถูกใช้ที่ไหนอีก (เป็นคีย์ compromised)
- **O2** เติม POL เข้า deployer/anchor ใหม่ (ยอดเป๊ะจาก simulation — runbook `docs/DEPLOY-MAINNET-RUNBOOK.md`)
