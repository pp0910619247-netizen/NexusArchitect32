# GAP REPORT — Nexus Architect (2026-10-16)

รายงานนี้มาจากการ **รันจริง** ไม่ใช่การอ่านโค้ดเดา ทุกข้อมีคำสั่งและผลลัพธ์กำกับ

---

## 1. สถานะที่วัดได้ (Measured baseline)

| Gate | คำสั่ง | ผล |
| --- | --- | --- |
| Typecheck | `pnpm typecheck` | ✅ 7/7 packages |
| Lint | `pnpm lint` | ✅ 0 error |
| Build | `pnpm build` | ✅ 4/4 (nex32scan 11 static pages) |
| Test | `pnpm test` | ❌ 203/205 — backend ล้ม 2 เคส |
| Test (timeout 30 s) | `vitest run --testTimeout=30000` | ✅ 205/205 |
| Contracts | `forge test` | ✅ 43 pass |

### Coverage จริง

| Package | Statements | Branches | Functions | วัดได้ไหม |
| --- | --- | --- | --- | --- |
| shared | 96.56% | 81.33% | 100% | ✅ |
| indexer | 93.33% | 88.67% | 88.46% | ✅ |
| backend | 81.61% | 81.89% | 85.74% | ✅ (ต้อง override `include`) |
| nex32scan | — | — | — | ❌ ไม่มี `@vitest/coverage-v8` |
| mobile | — | — | — | ❌ ไม่มี `@vitest/coverage-v8` |
| contracts | — | — | — | ❌ ไม่มี coverage/fuzz gate |

---

## 2. P0 — ความถูกต้องของเทสต์ (บล็อก "เทสต์ 99%")

### P0-1 Backend flaky 2 เคส (timeout ไม่ใช่ logic ผิด)
- `test/secretHygiene.test.ts:129` → timeout 5000 ms
- `test/worldbank2.test.ts:210` → timeout 5000 ms
- **หลักฐาน:** รันเดี่ยวผ่าน (1.2 s / 3.4 s) · รันทั้ง suite พร้อม `--testTimeout=30000` ผ่าน 205/205
- **สาเหตุ:** เทสต์ FS + scrypt/validate หนัก CPU ถูก starvation เมื่อ vitest รันไฟล์ขนานกัน `packages/backend/vitest.config.ts` ไม่มี `testTimeout` (HEAD เคยตั้ง 30 s แบบรายเคสไปแล้ว 2 เคส แต่ยังเหลือ 2 เคสนี้)
- **แนวทางแก้:** ตั้ง `testTimeout: 30_000` + `hookTimeout: 30_000` ระดับ config (ไม่แตะ assertion)

### P0-2 วัด coverage ไม่ได้ 2 ใน 3 app
- `apps/nex32scan` และ `apps/mobile` ไม่มี `@vitest/coverage-v8`
- รัน `vitest run --coverage` → `ERR_MODULE_NOT_FOUND: @vitest/coverage-v8`
- **ผลกระทบ:** ไม่มีตัวเลข coverage ของ UI เลย จึงยืนยันคำว่า "เทสต์ 99%" ไม่ได้
- **แนวทางแก้:** ติดตั้ง `@vitest/coverage-v8` (dependency ใหม่ — ต้องแจ้งเหตุผล) + เพิ่ม thresholds

### P0-3 Coverage gate ของ backend แคบเกินจริง
- `packages/backend/vitest.config.ts` → `include: ['src/forge/**/*.ts']`
- ตัวเลข 80% ที่ CI เขียวอยู่ **ครอบคลุมแค่ `src/forge`** ไม่รวม `src/chain` (quiz-chain/node/admin/peer-sync), `src/problem-bank`, `src/scheduler`, `src/generator`
- เมื่อวัด `src/**/*.ts` จริงได้ 81.61% — ผ่านเกณฑ์แบบหวุดหวิด แต่ gate เดิมไม่ได้ตรวจส่วนที่เสี่ยงที่สุด (chain + admin)
- **แนวทางแก้:** ขยาย `include` เป็น `src/**/*.ts` แล้วตั้ง ratchet threshold ตามค่าจริง + เพิ่มเทสต์ปิดช่อง

### P0-4 ไม่มี E2E แม้แต่ตัวเดียว
- ไม่มี Playwright / Detox / Maestro ในทุก `package.json`
- ไม่มีเทสต์ที่รันเว็บที่ build แล้วผ่าน HTTP จริง ทั้ง `/en` และ `/th`
- **ผลกระทบ:** DoD "รันจริงให้ผ่าน" ยังไม่ครอบคลุมเส้นทางผู้ใช้จริง (หน้า block, search, leaderboard, 2 ภาษา, a11y)

### P0-5 Contracts ไม่มี fuzz/invariant gate
- `packages/contracts/foundry.toml` ไม่ตั้ง `fuzz.runs` / `invariant`
- ไม่มี Slither ใน CI (CI job `contracts` รันแค่ `forge test`)
- โมดูลเสี่ยงสูงสุดของโปรเจกต์ (การแบ่งรางวัล + ผูก commitment) ยังไม่มี property-based test

---

## 3. P1 — ช่องโหว่ด้านความปลอดภัยและความสอดคล้องสเปค

### P1-1 Chain node API ยังไม่มี rate limit / auth ครบ
- พบ rate limit เฉพาะ `src/problem-bank/app.ts`
- `src/chain/node.ts` เปิด `0.0.0.0` (ค่า default) และมี write endpoint (`POST /api/answer`) — ต้องยืนยันว่ามี limit/validate ครบ
- **ต้องตรวจ:** admin token อายุ/session store, timing-safe compare, จำนวนครั้ง login ผิด

### P1-2 Web ไม่มี CSP
- `apps/nex32scan/next.config.mjs` มี `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `COOP`, `Permissions-Policy` แล้ว (ดี) แต่ **ไม่มี CSP** โดยมีคอมเมนต์อธิบายว่าเลี่ยง inline bootstrap ของ App Router
- **แนวทางแก้ระดับโลก:** ใช้ nonce-based CSP ผ่าน middleware (Next 14 รองรับ) แทนการไม่มี CSP

### P1-3 API key จริงอยู่ใน `7Ai_agant/.env` (6 ตัว)
- ตรวจชื่อคีย์ (ไม่พิมพ์ค่า): `GEMINI_API_KEY_1..4`, `NVIDIA_API_KEY`, `OPENROUTER_API_KEY`
- Root `.gitignore` มี `.env` และ `.env.*` → ถูก ignore อยู่ **แต่**โฟลเดอร์ `7Ai_agant/` ยัง untracked ทั้งก้อน ถ้าใคร `git add -A` ทั้งที่ `.gitignore` ถูกแก้ย้อนหลัง จะเสี่ยงหลุด
- **แนวทางแก้:** เพิ่ม `.gitignore` ชั้นใน `7Ai_agant/` + `7Ai_agant/.env.example` + ใส่ `.opencode/` ที่ไม่ควรแชร์ และกันไฟล์ `models-openrouter.json` (3 MB) ไม่ให้เข้า git history

### P1-4 ยังไม่มี holdout bake test
- `src/generated/explorer-snapshot.json` เป็นไฟล์ tracked และเข้า bundle ฝั่ง client (ตามดีไซน์หลัง reveal)
- ยังไม่มีเทสต์ยืนยันเชิงกลไกว่าข้อ holdout ไม่มีทางเข้าไฟล์นี้ (audit เดิมก็ระบุเป็น backlog)

---

## 4. P1/P2 — ความไม่สมบูรณ์เชิงผลิตภัณฑ์ (world-class)

จากตาราง parity ใน `docs/AUDIT_REPORT.md` เทียบ Etherscan/PolygonScan:

- **ยังไม่เคยรัน Lighthouse / axe-core เลย** (audit เดิมระบุ TODO ค้างตั้งแต่ PHASE 1) — ไม่มีหลักฐาน performance/a11y
- Explorer ขาด: token page (holders/transfers/distribution จริง), ABI/tx decode view, contract verify, address NEX balance, OpenAPI + rate-limit docs, hreflang, reorg/confirmation depth, realtime
- Mobile ขาด: deep links, offline cache, การยืนยันว่า Memory Book UI ครบ pin/unpin/delete
- ไม่มี `docs/MIGRATION.md` แม้ audit ระบุว่าต้องมีเมื่ออัปเกรด dependency

---

## 5. P0 — Delivery: ยังไม่ขึ้น GitHub

- `git rev-list --left-right --count origin/main...HEAD` → **0 19** → local `main` นำ remote **19 commits** ยังไม่ถูก push
- มี 71 paths ที่ค้าง (modified + untracked) รวม `7Ai_agant/`, `POL-GRANT*.md`, `docs/`, `_apkcheck/`, `nexus-architect.apk` (47 MB, ignored), `latest.html`/`latest.txt` (282 KB × 2)
- มี remote 2 ตัว: `origin` → `NexusArchitect32.git`, `ns` → `nex32scan` (docs ระบุว่าเป็น mirror เก่า)
- `apps/nex32scan/vercel.json` มี build command จริง และ `.vercel/project.json` ผูก project ไว้แล้ว — แต่ยังไม่มีหลักฐานว่า deploy ล่าสุดตรงกับ HEAD

---

## 6. P0 — AI Rooms (`7Ai_agant/`)

สแต็ก: OpenCode + 7 agents (`leader` = primary orchestrator, 6 subagents: research/architect/dev/qa/review/docs) + `team.md` = "ห้องรวม"

1. **`opencode` CLI ยังไม่ติดตั้งในเครื่องนี้** (`which opencode` → not found, ไม่มีใน `node_modules/.bin`) → config ทั้งชุดรันไม่ได้ตอนนี้
2. **ขาด `META_API_KEY`** — `default_agent: leader` ใช้โมเดล `meta/muse-spark-1.3` ผ่าน `https://api.meta.ai/v1` แต่ `.env` มีแค่ Gemini/NVIDIA/OpenRouter → **หัวหน้าทีมสตาร์ทไม่ขึ้น = ทุกห้องหยุด**
3. โมเดลอื่นตรวจกับรายการจริงในเครื่องแล้วถูกต้องทั้งหมด:
   - `gemini-2.5-pro`, `gemini-3.8-flash` → อยู่ใน `models-gemini.txt` ✅
   - `deepseek-ai/deepseek-v4.1-flash` → อยู่ใน `models-nvidia.txt` ✅
   - `google/gemma-4-31b-it:free` → อยู่ใน `models-openrouter.json` ✅
   - `meta/muse-spark-1.3` → มีจริงบน OpenRouter (`muse-spark-1.3-20260902`) และ Meta Model API (`api.meta.ai/v1`) ยืนยันจาก `https://dev.meta.ai/docs/api-reference` ✅
4. agent ทุกตัวยัง**ไม่รู้จักบริบท repo นี้** — ไม่มี reference ถึง `AGENTS.md` §4 tokenomics, §6 security, §7 DoD, หรือคำสั่ง gate (`pnpm typecheck/lint/test/build`, `forge test`)
5. ไม่มี "ห้องรวม" ที่ผูกกับ repo นี้และมี gate ในตัว (ของเดิม `team.md` เป็น generic)

---

## 7. สถานะหลังอุดช่อง (อัปเดต 2026-10-16 รอบแรก)

| ข้อ | สถานะ | หลักฐาน |
| --- | --- | --- |
| P0-1 flaky 2 เคส | ✅ ปิด | ตั้ง `testTimeout/hookTimeout = 30 s` ที่ `packages/backend/vitest.config.ts` (ไม่แตะ assertion) — รันทั้ง suite ผ่าน **271/271** |
| P0-2 วัด coverage ไม่ได้ | ✅ ปิด | ติดตั้ง `@vitest/coverage-v8` ให้ mobile (v5) + nex32scan (v3) + สร้าง `apps/nex32scan/vitest.config.ts` |
| P0-3 gate แคบเกิน | ✅ ปิด | `include: ['src/**/*.ts']` + threshold 80% — backend จริง **82.72% statements / 83.64% branches** |
| P0-4 ไม่มี E2E | ⏳ ค้าง | ยังไม่มี Playwright/axe (ผู้ใช้เลือกยังไม่ติดตั้งในรอบนี้) |
| P0-5 contracts fuzz | ⏳ ค้าง | ยังไม่ตั้ง `fuzz.runs`/invariant |
| P1-1 chain API rate limit | ⏳ ค้าง | ยังไม่ได้เพิ่ม |
| P1-2 CSP | ⏳ ค้าง | ยังไม่มี (มี header อื่นครบแล้ว) |
| P1-3 ความลับใน `7Ai_agant` | ✅ ปิด | เพิ่ม `7Ai_agant/.gitignore` (กัน `.env`, `*.key`, `models-openrouter.json`) + `.env.example`; ตรวจด้วย `git check-ignore` แล้ว |
| P5 ยังไม่ขึ้น GitHub | ✅ commit แล้ว / ⏳ ยังไม่ push | ตามที่ผู้ใช้เลือก: commit ให้เรียบร้อยแต่ยังไม่ push |
| P6 AI rooms | ✅ ปิดบางส่วน | แก้ `leader` → `gemini-1/gemini-2.5-pro` (เดิมชี้โมเดลที่ไม่มีคีย์ → สตาร์ทไม่ขึ้น), เพิ่มห้องรวม `nexus` + README; เหลือขั้นติดตั้ง `opencode` CLI (ต้องทำด้วยมือ) |
| เทสต์ใหม่ที่เพิ่ม | ✅ | `commitment.test.ts` (28) · `chainApi.test.ts` (31) · `explorer.test.ts` (19) · `core-memory.test.ts` (9) = **87 เทสต์ใหม่** |
| CI | ✅ | `gates` job สร้างคลังโจทย์ก่อนแล้วรัน `pnpm test:coverage` — เทสต์ acceptance ของคลังไม่ถูกข้ามเงียบ ๆ อีก |

### Coverage ราย package (2026-10-16)

| Package | Statements | Branches | Functions | Threshold ที่ตั้ง |
| --- | --- | --- | --- | --- |
| shared | 96.56% | 81.33% | 100% | 80 |
| indexer | 93.33% | 88.23% | 88.46% | 80 |
| nex32scan | 91.19% *(91.06% บน tree ที่ commit)* | 82.05% | 87.17% | 85 / 80 |
| backend | 82.72% | 83.64% | 86.03% | 80 |
| mobile | 62.32% *(59.73% บน tree ที่ commit)* | 63.59% | 60.34% | 58 (ratchet) |

> **หมายเหตุความซื่อสัตย์:** ตัวเลขของ backend / nex32scan / mobile ถูกวัดซ้ำโดยสลับไฟล์ที่เป็นงานค้างเดิมกลับไปเวอร์ชัน HEAD
> เพื่อยืนยันว่า gate ผ่านจริงบน tree ที่ commit ไม่ใช่ผ่านเพราะไฟล์ที่ยังไม่ commit

---

## 8. ลำดับการอุดช่อง (แนะนำ)

| ลำดับ | งาน | ผลลัพธ์ที่วัดได้ |
| --- | --- | --- |
| 1 | แก้ flaky (P0-1) + coverage provider (P0-2) + ขยาย gate (P0-3) | `pnpm test` เขียว 100% + ตัวเลข coverage ทุก package |
| 2 | Contracts fuzz/invariant + property tests การแบ่งรางวัล (P0-5) | `forge test` พร้อม fuzz runs |
| 3 | E2E Playwright 2 ภาษา + axe (P0-4) | หลักฐานรันเว็บจริง EN/TH + a11y report |
| 4 | อุดช่องโหว่ backend/web (P1-1, P1-2) | rate limit + CSP nonce + เทสต์ยืนยัน |
| 5 | ซ่อม AI rooms + สร้างห้องรวมของ repo นี้ (P6) | รัน `opencode` ได้ จบงานเป็นรอบ |
| 6 | Commit + push GitHub (P5) | remote ตรงกับ HEAD |
