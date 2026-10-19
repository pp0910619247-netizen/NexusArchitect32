# @nexus/backend

Stateless Node.js 20 / Fastify / TypeScript backend for Nexus Architect — **mainnet-first: Polygon PoS chainId 137**. It includes the Random Hourly Block Scheduler, the YAML Problem Bank API, and the **Quiz Chain engine** (`src/chain/`) — a SHA-256 knowledge-mining blockchain. Local dry-runs use `anvil --chain-id 137`; no Amoy/testnet default remains.

## Quiz Chain (ขุดความรู้)

ระบบบล็อกเชนขุดความรู้ตามสเปคของเจ้าของโปรเจ็กต์:

| กฎ | การ implement |
| --- | --- |
| 1 บล็อก ≈ 60 วินาที (สุ่ม) | `QuizScheduler` เว้นช่วง 60 s ± 10 s jitter (ปรับได้ `BLOCK_INTERVAL_MS` / `BLOCK_JITTER_MS`) |
| บล็อกก่อนไม่จบ = บล็อกถัดไปไม่เกิด | strict sequencing — บล็อกใหม่เริ่มได้เมื่อบล็อกก่อน seal แล้วเท่านั้น (`BLOCK_ALREADY_OPEN`) |
| ทุก 10 บล็อกมี 1 บล็อกยาก | block ÷10 ใช้ PoW ยากขึ้น (+1 bit) และดึงโจทย์จากช่วงอันดับยากของคลัง |
| แฮชพิเศษทุก 1,000 บล็อก | block ÷1,000 มี `milestone.milestoneHash` = แฮชประวัติเชนทั้งหมด + cumulative work (+3 bits) |
| 100,000 คำถาม 12 วิชา | `quiz-bank.ts` เจนแบบ programmatic (deterministic) เรียงง่าย → ยาก, สุ่มวิชาตาม slot |
| คำถามข้ามวิชาไล่ระดับ (bank v2) | slot ≥ 523 ผสมข้ามสาขา **2 → 3 → 4 วิชา** (ทุก 1,000 บล็อก) — โจทย์นำหน้าด้วยชื่อวิชาที่ผสม เช่น `【คณิตศาสตร์ + ภูมิศาสตร์】`; คำตอบมาจากวิชาหลัก ส่วนเฉลยของวิชาอื่นกลายเป็นตัวลวง ทำให้ตอบผิดได้เพราะ "แก้วิชาผิด" — สลับง่าย→ยากครบสเปกของเจ้าของ; slot ที่ถูกขุดไปแล้ว (0–522 และ hard tier 90000–90520) ถูก freeze เป็นสูตร v1 เพื่อไม่ให้ verifyChain ล้มย้อนหลัง |
| คำถาม+คำตอบฝังในเชน (SHA-256) | แฮชบล็อกครอบ payload คำถามเต็ม (ไม่มีเฉลย); เฉลยถูกปิดผนึกด้วย blind commitment ต่อบล็อก + commit hash ต่อคำตอบ |
| ซ่อนเฉลยไม่ให้เดาได้ | `contentHash` ที่เผยแพร่ครอบเฉพาะโจทย์/ตัวเลือก (ไม่มี answerIndex — brute-force 4 ค่าไม่ได้); ส่วน `answerCommitment = sha256({slot, answerIndex, alternatives, v})` ผูก slot ภายในของคลัง ทำให้ตรวจเฉลยจริงได้โดยไม่รู้เฉลย — โหนด/peer ตรวจซ้ำทุกบล็อก (fail-closed) |
| หลังบ้านเปลี่ยน/เพิ่มคำตอบ | `AdminConsole` (scrypt + session token) → action ถูกฝังลงบล็อกถัดไป พร้อม audit hash |
| เชนอยู่รอดรีสตาร์ต | ทุกบล็อกที่ seal ถูก append ลง `CHAIN_DATA_DIR/blocks.jsonl` (write+fsync ต่อบล็อก, กันเสียกลางทาง), บูตใหม่ = โหลด + `verifyChain` ก่อนขุดต่อ (fail-closed) — เชนคือ state เดียว |
| ส่งแฮชไมล์สโตนขึ้น Polygon mainnet | ทุกบล็อกไมล์สโตน (÷1,000) ถูก enqueue ไป `recordMilestone(...)` บน contract `MilestoneAnchor` (Polygon PoS chainId 137) ด้วย viem — ทำงานเบื้องหลัง ไม่หยุดการขุด, retry + idempotent (`AlreadyAnchored`), ปิดได้โดยไม่ตั้ง env |
| หลายโหนดซิงก์กัน (P2P) | `PEER_URLS` = รายการโหนดเพื่อน — โหนดดึงเชนเพื่อนมาตรวจด้วยกฎ verifyChain ทั้งหมด (ความสูง/parent/แฮชตัวเอง/PoW ตามระดับ/ไมล์สโตน + ความถูกต้องของโจทย์และ answerCommitment กับคลัง deterministic) แล้วรับเฉพาะเชนที่ work สะสมมากกว่า (fork choice = เชนหนักสุดที่ valid), reorg = เขียนดิสก์แบบ atomic (temp+rename) แล้วเปิดบล็อกใหม่จาก tip ใหม่ |

### รันโหนด

```bash
pnpm --filter @nexus/backend build
node packages/backend/dist/chain/node.js   # อ่าน packages/backend/.env อัตโนมัติ (PORT=4100)
# Dashboard (TH): http://localhost:4100/    หลังบ้าน: http://localhost:4100/admin
```

Endpoints หลัก: `GET /api/status`, `GET /api/blocks`, `GET /api/question/current`, `POST /api/answer`,
`POST /api/admin/login`, `POST /api/admin/answers/edit`, `POST /api/admin/questions/add`, `GET /api/verify`.

`POST /api/answer` รับ `{ blockHeight, miner, choice, secret? }` — `secret` (ไม่บังคับ, ≥ 16 ตัวอักษร) ใช้ blind
commitment ของคำตอบ. โหนดรับ**คำตอบแรกของ miner ต่อบล็อกเท่านั้น**: ส่งซ้ำ choice เดิมได้ผลเดิม (idempotent),
เปลี่ยน choice ภายหลังได้ 409 `ALREADY_ANSWERED` — ปิดทางยิงครบทั้ง 4 ตัวเลือกเพื่อหาคำตอบก่อนเปิดผนึก.

ตั้งค่าผ่าน env: `ADMIN_USERNAME` + `ADMIN_PASSWORD` (บังคับทั้งคู่ — โหนดและ `server.ts` ไม่สตาร์ทถ้าไม่ตั้ง),
`POW_BITS` (ค่าเริ่มต้น 12 — ลดได้สำหรับ dev), `BLOCK_INTERVAL_MS`, `BLOCK_JITTER_MS`, `CHAIN_DATA_DIR`.

**Rate limit (P1-1)** — ทุก route สำคัญมี token bucket แยก bucket ต่อ key และติดตั้งก่อน route จะถูกลงทะเบียน
(route อื่นไม่ drain bucket ของกันและกัน):

| Route | Burst | Refill | Key |
| --- | --- | --- | --- |
| `POST /api/answer` | 10 | 1 / 60 s | miner + IP |
| `GET /api/blocks` | 50 | 10 / s | IP |
| `GET /api/blocks/:height` | 100 | 20 / s | height + IP |
| `GET /api/status` | 30 | 5 / s | IP |
| `POST /api/admin/login` | 5 | 1 / 300 s | IP |

เกิน limit = `429 { error: "RATE_LIMIT_EXCEEDED" }` พร้อม `Retry-After` และ `X-RateLimit-Limit` /
`X-RateLimit-Remaining` / `X-RateLimit-Reset` (epoch seconds). `server.ts` และ `chain/node.ts` ใช้ registry เดียวกัน;
`ADMIN_PASSWORD` ถูกเทียบด้วย `crypto.timingSafeEqual` (มี length guard) และ session token อายุ 12 ชั่วโมง.

### เชื่อม Polygon mainnet (anchor ไมล์สโตน)

ทุกครั้งที่บล็อกไมล์สโตน (1,000, 2,000, …) ถูก append ลงดิสก์ โหนดจะส่ง `recordMilestone(blockHeight, milestoneHash, spanFromBlockHash, spanToBlockHash, spanBlocks, totalCumulativeWork)` ไปยัง contract `MilestoneAnchor` บน **Polygon PoS mainnet (chainId 137)** ในแบ็กกราวด์:

- **ไม่บล็อกการขุด** — คิวถูก drain คนละเธรด, tx ล้ม = retry สูงสุด 3 ครั้ง, หมดครั้ง = เลื่อนไปรอบถัดไป (ปิดโหนดจะรอ drain ก่อนออก)
- **idempotent** — ก่อนส่งจะอ่าน `isAnchored(height)` ก่อน ส่งซ้ำหลังรีสตาร์ตได้อย่างปลอดภัย
- **MAINNET ONLY** — chain ถูก fix เป็น 137; ทุก send/read อ่าน chain id จาก RPC จริงและปฏิเสธถ้าไม่ใช่ 137 (`ANCHOR_CHAIN_ID_MISMATCH`), URL ที่มี `amoy` ถูกปฏิเสธก่อนต่อ (`ANCHOR_TESTNET_RPC_FORBIDDEN`), key อยู่ในหน่วยความจำเท่านั้น ไม่ลง log/ดิสก์
- **dry-run** — `anvil --chain-id 137` ผ่าน guard เดียวกัน; ตั้ง `POLYGON_RPC_URL=http://127.0.0.1:8545` แล้ว deploy contract บน anvil เพื่อซ้อมได้โดยไม่ broadcast mainnet

ตั้งค่า (ดู `.env.example`):

```bash
POLYGON_RPC_URL=https://polygon-bor-rpc.publicnode.com   # override ได้ (ต้องตอบ chainId 137)
ANCHOR_CONTRACT_ADDRESS=0x…        # deploy ด้วย script ใน packages/contracts (DeployMilestoneAnchor)
ANCHOR_PRIVATE_KEY=0x…             # wallet ที่เป็น owner ของ contract และมี POL บน Polygon mainnet สำหรับ gas
POLYGONSCAN_API_KEY=               # ใช้เฉพาะตอน verify source (O3) — ไม่ใส่ค่าจริงในไฟล์ที่ commit
SNAPSHOT_SIGNING_KEY=              # Ed25519 seed สำหรับ signed snapshot — hex 64 ตัวอักษร, เก็บนอก repo
```

ไม่ตั้ง `ANCHOR_CONTRACT_ADDRESS` + `ANCHOR_PRIVATE_KEY` = anchor ปิด (โหนดขุดต่อได้ปกติ) • ตั้งครึ่ง ๆ / key เพี้ยน = บูตไม่ผ่าน (fail-closed)

ทดสอบ: unit tests (`pnpm --filter @nexus/backend test`) ครอบคลุมคิว/retry/idempotence/การปฏิเสธ RPC testnet และ chain id ผิด ด้วย fake client — ส่วนการยิงจริงให้ deploy contract ก่อนแล้วรันโหนดจนถึงบล็อก 1,000 (หรือใช้ `POST /api/admin/mine` ถ้าตั้ง POW_BITS ต่ำและขุดเร็ว) แล้วดู log `[anchor] ✅ milestone #1000 anchored — tx 0x…` • smoke จริง: `pnpm --filter @nexus/backend anchor:smoke` (อ่าน `.env`, ต้องมี gas)

### P2P peer sync (fork choice ด้วย verifyChain)

โหนดหนึ่ง ๆ สามารถตั้ง `PEER_URLS` ชี้ไปโหนดอื่นได้ เช่น `PEER_URLS=http://192.168.1.10:4100,http://192.168.1.11:4100`:

- โปรโตคอล peer (read-only): `GET /api/peer/status` → `{height, totalCumulativeWork, protocol}` และ `GET /api/peer/blocks?offset&limit` → บล็อกที่ seal แล้วทั้งหมดแบบแบ่งหน้า
- **เกณฑ์ตัดสิน**: เชนเพื่อนต้องผ่านกฎเดียวกับ `verifyChain` ทั้งหมดก่อน (`validateCandidateBlocks`) จากนั้นเทียบ **work สะสม** (ผลรวม attempts ทุกบล็อก) — รับเฉพาะเมื่อหนักกว่าเชนตัวเอง ไม่เช่นนั้นคงเชนตัวเอง (`kept-own`)
- **การ reorg**: เขียนบล็อกใหม่ทั้งชุดลง `blocks.jsonl` แบบ atomic (temp + fsync + rename) ก่อน แล้วค่อยแทน state ในหน่วยความจำ (`replaceFromBlocks`) และเปิดบล็อกใหม่จาก tip ใหม่ — ถ้าเขียนดิสก์พัง state เดิมยังอยู่ (fail-closed)
- **ปลอดภัยตอนบูต**: เชนที่ยืมมาถูกตรวจซ้ำอีกชั้นที่ commit point; เชนไม่ผ่าน = ไม่มีการเปลี่ยน และยัง fail-stop ตามปกติถ้าดิสก์เขียนไม่ได้
- ทดสอบแล้ว E2E: โหนด A ขุด 3 บล็อก, โหนด B ว่าง → B รับเชน A (แฮชตรงกันทุกบล็อก) + โหนดที่มีเชนยาวกว่าจะไม่ยอมรับเชนสั้นกว่า (`peer-not-ahead`)

## Problem Bank security

Public problem metadata is stored at `problems/{blockHeight}.yaml` and may be committed. `answerPlain` and `salt` are written with mode `0600` to `private/problems/{blockHeight}.yaml`; the entire private directory is ignored by Git. The public YAML contains `answerCommitHash = sha256(answerPlain + salt)` but never plaintext answers or salts.

## Offline admin CLI

Build the package, prepare a UTF-8 JSON file matching `ProblemInput`, and run:

```bash
pnpm --filter @nexus/backend build
pnpm --filter @nexus/backend problem:add -- ./problem.json
```

The command writes public/private YAML and prints `{ blockHeight, answerCommitHash, calldata }`. The calldata targets `submitProblemCommitment(uint256,bytes32)`; adjust the ABI in `src/problem-bank/ProblemBank.ts` if the final contract interface differs.

Generate the 30-item, 12-discipline bilingual seed set:

```bash
pnpm --filter @nexus/backend problem:seed
```

The set cycles difficulty 1–10 and uses 2 disciplines per item. The deterministic answers/salts remain ignored.

## Knowledge Forge randomizer (สุ่มข้อสอบ 2,500/ระดับ)

Samples the deterministic world bank with a seeded RNG and repackages items as
**TRUE/FALSE verdict** questions (ผู้ขุดตัดสิน ถูก/ผิด พร้อมเหตุผล — ไม่มีตัวเลือก ก/ข/ค/ง):

```bash
pnpm --filter @nexus/backend forge:random -- --tier ALPHA --count 2500 --seed 7 --start-height 1 --out <dir>
```

| Flag | Default | Meaning |
| --- | --- | --- |
| `--tier` | `ALPHA` | `ALPHA`(4) → `BETA`(6) → `GAMMA`(8) → `DELTA`(10) → `OMEGA`(12+QUANT) |
| `--count` | `100` | items per pack (เป้าหมาย 2,500) |
| `--seed` | `7` | deterministic RNG seed — same seed + same bank ⇒ identical pack |
| `--start-height` | `1` | first block height assigned via `ProblemBank` |
| `--out` | temp dir | output root (`problems/` public YAML + `private/` secrets) |

Prints a JSON manifest: `{ tier, seed, requested, made, shortfall, verdicts, subjects, sources, heights }`.
`sources` splits items by origin bank (`v1` = world curriculum, `v2` = research bank).
`shortfall > 0` means the bank has no coverage for those slots — items are **never**
invented to fill gaps. Every draft stays `draft` until the acceptance gate + human
experts pass it.

QUANT bridges to the pure-compute world-v2 bank (`v2-physics` = “physics &
quantum”), so OMEGA packs carry physics & quantum items with per-language option
renderings. Draft disciplines are mapped onto the 12 chain discipline ids before
saving (`science`, `math`, …), so the explorer and the admin injector accept them.
Only tiers that map a `v2-` id build the v2 bank — every other tier keeps
byte-identical v1-only output.

Deterministic guarantee: public YAML carries only statement + commitment hash;
`true/false` answers and salts live in `private/problems/` and are revealed
post-block. `private/explanations.json` (mode 0600) carries the per-item
verdict + bilingual reasoning for the post-reveal screen.

## API

| Method | Route | Result |
| --- | --- | --- |
| GET | `/problems/current` | Bilingual public problem, never plaintext answer |
| GET | `/problems/:height` | Historical problem; plaintext only after `isRevealed(height)` is true |
| POST | `/verify` | `{ "blockHeight": 7, "answerCommitHash": "0x..." }` → `{ "correct": true }` |

Responses use a process-local 60-second TTL cache. `@fastify/rate-limit` enforces 60 requests/minute per IP. Current height and reveal state are injected providers; the default server reads `NEXUS_CURRENT_BLOCK_HEIGHT` and `NEXUS_REVEALED_THROUGH`, keeping deployment stateless and suitable for serverless environments.

```bash
pnpm --filter @nexus/backend start
```

## BlockScheduler

`BlockScheduler` closes exactly one block per 60-minute window, samples a fresh 0–3,599 second offset after each attempt, calls `prepareProblems` before `closeBlock`, and immediately arms the next random hour. Hooks are injected, so the service is stateless and deterministic under tests.

## Verification

```bash
pnpm --filter @nexus/backend typecheck
pnpm --filter @nexus/backend test
pnpm --filter @nexus/backend build

# Coverage gate — สร้างคลังโจทย์ก่อน ไม่งั้นเทสต์ acceptance จะถูกข้าม
pnpm --filter @nexus/backend build
pnpm --filter @nexus/backend world2:generate
pnpm --filter @nexus/backend test:coverage
```

### Coverage gate (สำคัญ)

`vitest.config.ts` บังคับ threshold 80% บน `include: ['src/**/*.ts']` คือ **ทั้ง backend**
ไม่ใช่แค่ `src/forge` เหมือนเดิม — โมดูลเสี่ยงสูงอย่าง `src/chain` (quiz-chain/admin/peer-sync)
และ `src/problem-bank` จึงอยู่ใน gate แล้ว (วัดได้ **82.7% statements / 83.4% branches** ณ 2026-10-16)

**ต้องรัน `world2:generate` ก่อนเสมอ** — `questions/` ถูก gitignore ถ้าไม่มีคลัง เทสต์ acceptance
ของคลังจะถูก `describe.skipIf` ข้ามเงียบ ๆ และตัวเลข coverage จะตกลงเหลือ ~72% จนไม่ผ่าน threshold
(CI ทำขั้นนี้ให้แล้วใน job `gates`)

`testTimeout` ถูกตั้งเป็น 30 วินาที เพราะ suite ที่แตะดิสก์จริง (append/fsync/rewrite) และ scrypt
กิน CPU หนักและถูก starvation เมื่อ vitest รันไฟล์ขนานกัน — ค่า 5 วินาทีเดิมทำให้เกิด flaky
โดยที่ตรรกะไม่ได้ผิด

Vitest covers SHA-256 commitment equality, secret/public separation, bilingual current data, 60-second caching, reveal gating, true/false verification, malformed input, 60-request rate limiting, calldata, and the existing scheduler.
