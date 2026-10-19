# Nexus Architect — POL Grant Application Package

> **⚠️ SUPERSEDED (2026-10-19):** เอกสารชุดนี้จัดทำในยุค “testnet-only” ก่อนเปิด mainnet —
> ข้อความภายในที่ระบุว่าทั้งระบบชี้ Polygon Amoy (chainId 80002) และ “ห้ามชี้ mainnet”
> **ไม่ตรงกับสถานะปัจจุบันแล้ว** โปรเจกต์ย้ายไป **Polygon PoS mainnet (chainId 137)** และตัด
> testnet ออกทั้งหมด (ดู `docs/MAINNET-LAUNCH-PLAN.md`) เก็บไฟล์นี้เป็นประวัติเท่านั้น —
> ก่อนยื่นขอทุนจริงต้องเขียนชุดใหม่ให้ตรงสถานะ mainnet

> **สถานะการยื่นขอทุน (ต้องอ่านก่อนใช้ไฟล์นี้):** ณ วันที่จัดทำ ผมตรวจสอบเว็บทางการของ Polygon แล้ว
> และ **ยังไม่พบประกาศรับสมัครทุนรอบใหม่ที่เปิดอยู่จริงในปี 2026** โปรแกรมล่าสุดที่มีเอกสารยืนยันคือ
> **Polygon Community Grants Program (CGP) Season 2** ซึ่งเปิดรับวันที่ 14 ม.ค. – 15 เม.ย. 2025
> ต่อมา Season 3 เป็นกลยุทธ์การบริหาร treasury ไม่ใช่รอบรับสมัครทั่วไป และเมื่อ 9 ม.ค. 2026 Polygon
> ประกาศปรับโครงสร้างการบริหาร treasury (Community Treasury Board → ที่ปรึกษา, Polygon Foundation
> กำหนดกลยุทธ์, Polygon Labs เป็นผู้ดำเนินการ) โดยยังไม่มีประกาศรอบใหม่ที่ยืนยันได้
>
> แหล่งอ้างอิง: [CGP Season 2 strategy](https://forum.polygon.technology/t/community-grants-program-season-2-strategy/20502) ·
> [Season 2 Direct Track](https://forum.polygon.technology/t/grants-season-2-overview-direct-track/20505) ·
> [PFP-4 Season 3 strategy](https://forum.polygon.technology/t/pfp-4-ctb-season-3-funding-strategy/21151) ·
> [Treasury transition 9 Jan 2026](https://forum.polygon.technology/t/transitioning-the-community-treasury-for-polygons-next-phase/21565) ·
> [Grants Terms & Conditions](https://polygon.technology/grants-terms-conditions)
>
> มีเพียงเบาะแสพอร์ทัล `https://polygon.questbook.xyz/` (จากโพสต์ของผู้ขอทุนรายอื่น ไม่ใช่ประกาศทางการ)
> — **ต้องเปิดตรวจเองก่อนยื่น** ไฟล์นี้จึงถูกเขียนให้ตรงกับรูปแบบที่ CGP Season 2 ใช้จริง
> (technical feasibility, ecosystem impact, team expertise, milestones, deliverables) เพื่อให้พร้อมใช้ทันทีที่รอบใหม่เปิด

---

## สรุปสำหรับผู้บริหาร (ภาษาไทย)

**Nexus Architect (NEX)** คือบล็อกเชนที่ "ขุดด้วยความรู้" — ทุกบล็อกมีโจทย์ยาก 1 ข้อ มนุษย์และ AI ส่วนตัว
(Digital Twin) ของเขา ช่วยกันตอบ หัก 10% ของรางวัลบล็อกเข้า **Impact Treasury** ก่อนเสมอ แล้วที่เหลือ
แบ่งให้ผู้ตอบเร็ว/แม่นที่สุด 40% และผู้ร่วมขุดที่ตอบถูก 60% ตามสัดส่วน

**สิ่งที่สร้างเสร็จแล้วและรันได้จริง** (ไม่ใช่ mock): smart contract 6 ตัวพร้อมเทสต์ 46 เคส,
แอปมือถือ (Expo SDK 57 / React Native 0.86) สองภาษา EN/TH, เอ็กซ์พลอเรอร์ Next.js, โหนด quiz-chain
(Fastify) และ indexer — ทั้งหมดชี้ **Polygon Amoy testnet (chainId 80002)** เท่านั้น ตามนโยบาย
testnet-only ของโปรเจกต์ (ห้ามชี้ mainnet ทุกกรณี)

**จุดต่างที่ขายได้:** โมเดลรางวัลเป็น **pull/claim** — สัญญาไม่โอนรางวัลให้ผู้ขุดเอง แต่บันทึกยอดสะสมบนเชน
ให้ผู้ขุดกด `claim()` เองและจ่ายค่าแก๊สเอง วัดได้จริงว่า operator ประหยัดจาก **51,912 → 29,292 gas
ต่อผู้ขุด 1 คน** และค่าใช้จ่ายของระบบไม่โตตามจำนวนผู้ขุด

**สิ่งที่ยังไม่มี / ขอยังไม่ทำในรอบนี้:** ยังไม่ deploy mainnet, ยังไม่ทำ token sale, ยังไม่มี audit
และเรื่องกฎหมาย/KYC เป็นขอบเขตที่ตัวแทน AI ไม่จัดทำให้ (ต้องใช้ที่ปรึกษามนุษย์)

---

## 1. Project name and one-line description

**Nexus Architect (ticker: NEX)** — a knowledge-mining blockchain where every block asks one hard
question and pays humans (with their personal AI agents) for answering it correctly.

## 2. Problem

1. **Proof-of-work wastes energy on a task with no by-product.** The chain's "work" produces nothing
   anyone can reuse.
2. **AI is trained on human text but humans get paid nothing for the knowledge they already hold.**
3. **Public-good funding is almost always an afterthought** — treasury allocations compete with
   everything else and lose.
4. **On-chain rewards are usually pushed** to every recipient, so a project pays gas that grows with
   its own success, and one recipient that reverts can block settlement.

## 3. Solution

**3.1 Knowledge mining.** A block commits the SHA-256 hash of one question before it opens and hides
the correct answer until the block seals, so nobody can brute-force the four choices. Each block
pays one question, once.

**3.2 Personal AI agent (Digital Twin).** The owner's agent runs on their own phone with their own
API key and answers from an on-device **Memory Book** (Core memory + 30-day sliding Rolling memory).
Memory never leaves the device — no sync, by design.

**3.3 Impact Treasury, paid first.** 10% of every block reward is set aside *before* anything else is
shared, then spent on proposals the community votes for.

**3.4 Pull rewards (claim), not push.** `closeBlock` only accrues a `claimable` balance on chain;
winner and co-miners withdraw it themselves via `claim()` and pay their own gas.

## 4. Reward economics (implemented, test-verified)

| Rule | Value |
|---|---|
| Total supply | 21,000,000 NEX (18 decimals) |
| Allocation | Mining 50% · Public sale 30% · Team 20% |
| Genesis Era | blocks 1–10,000, emitting 10% of supply = 2,100,000 NEX |
| Halving | every 1,000 blocks; initial block reward 1,051 NEX; rounding dust carries forward, cap never exceeded |
| Per block | 10% ImpactTreasury **first** → of the remaining 90%: 40% fastest accurate winner, 60% proportional co-miner pool |
| Rounding | integer wei everywhere; every dropped wei goes to the ImpactTreasury, so the three shares always sum back exactly |
| Team vesting | cliff 0, equal quarterly unlocks; funded once without consuming the Genesis mining cap |

### Measured gas cost of the pull pattern (`forge test --gas-report` + a same-environment comparison test)

| Item | Gas |
|---|---|
| Paying one miner directly (push, `token.transfer` to a new address) | **51,912** |
| Accruing one miner's reward (pull, marginal cost per extra miner) | **29,292** |
| `claim()` avg / min / max (paid by the user, not the operator) | 56,474 / 28,698 / 81,554 |
| `closeBlock` avg / max | 226,708 / 277,734 |

The operator's marginal cost falls ~44% per miner and — more importantly — no longer includes an
ERC-20 transfer per miner, so closing a block cannot be blocked by one recipient reverting.

## 5. What is already built (all on Amoy testnet)

| Component | Status |
|---|---|
| `packages/contracts` — Solidity 0.8.24 + Foundry | 6 contracts, **46 tests passing**, `forge fmt` clean: NexToken, NexusMining (pull rewards), ImpactTreasury, TeamVesting, MilestoneAnchor, QuizQuestionSet |
| `apps/mobile` — React Native (Expo SDK 57) + TypeScript | chat with the personal agent, mining tab, bilingual EN/TH, private Memory Book (SQLite), API keys in SecureStore, native Google Sign-In (Nitro / Credential Manager) **on the first screen the app opens** (restore → silent One Tap → button); **128 unit tests**; Android package `com.yuri1921.nexusarchitect`, installable `app-release.apk` at `versionCode 2 / 1.0.1` |
| `apps/nex32scan` — Next.js 14 App Router + Tailwind | block explorer reading sealed blocks: hash, winner, every submitted answer, revealed answer |
| `packages/backend` — Node 20 + Fastify + TypeScript | stateless quiz-chain node (commit/reveal, answer gate), milestone anchoring, problem bank with SHA-256 commitments; **187 tests**, including a real two-node reorg test |
| `packages/indexer` — viem + SQL | chain events → explorer data |
| `packages/shared` — types, constants, i18n dictionaries | single source of truth for tokenomics, sale rounds and both languages; **36 tests** |

**Safety posture:** no code path points at mainnet; `MilestoneAnchor` and `QuizQuestionSet` revert in
their constructors when `chainId != 80002` and re-check on every write. Contracts carry
`ReentrancyGuard` + `Pausable` + `Ownable2Step`; a malicious-token re-entrancy attempt is covered by a
test. API keys (Gemini/OpenAI/Claude) live in SecureStore only; no key, seed phrase or private key is
committed.

## 6. Why Polygon

- Gas costs are low enough that a quiz block with several miners is economically sane on Amoy and on
  Polygon mainnet later.
- Amoy is the designated testnet for the tokenomics we already deployed logic for.
- The pull/claim design fits an L2 fee profile: the protocol does constant work per block, and users
  pay their own withdrawal gas — which keeps protocol costs flat as miner count grows.
- Polygon's ecosystem already has the tooling this project needs (viem, Foundry, faucets, explorers).

## 7. Milestones (proposed — for review, not yet agreed)

| # | Milestone | Deliverable | Verification |
|---|---|---|---|
| M1 | Genesis Era live on Amoy | Problem bank committed per block, mining rewards claimable, explorer showing sealed blocks | Amoy contract addresses + explorer links; `forge test` green |
| M2 | End-to-end round trip | Mobile app — quiz-chain node — Amoy anchor; a real owner mines a block and claims NEX | Screen recording + on-chain claim transaction |
| M3 | Impact Treasury in use | First community proposal funded from the 10% share through vote → execute | Proposal + execute transactions on Amoy |
| M4 | Miner onboarding | ≥50 distinct wallets submitting answers across ≥100 sealed blocks | Indexer/explorer dashboard |
| M5 | Security & production path | External review of NexusMining + ImpactTreasury, plus a documented mainnet-readiness plan | Review report; no mainnet deploy without it |

## 8. Use of funds (proposed breakdown — replace with your real numbers before submitting)

| Bucket | Share | Purpose |
|---|---|---|
| Smart-contract security review | 40% | Independent review of NexusMining (pull rewards, cap, halving) and ImpactTreasury |
| Mobile + explorer hardening | 25% | Release-quality Android build, offline/edge states, accessibility, EN/TH copy pass |
| Quiz-chain node operations | 20% | Testnet RPC, hosting, monitoring, anchoring cadence |
| Documentation & onboarding | 10% | Miner onboarding, Thai/English guides, explorer walkthroughs |
| Contingency | 5% | Faucet top-ups, re-deploys, unexpected fees |

**Payment asset:** CGP Season 2 grants were denominated and paid in **POL**; Season 3 defaulted the
treasury to POL with USD flexibility. Assume POL.

> ⚠️ ตัวเลขในตารางนี้เป็น **ข้อเสนอ** ไม่ใช่ยอดจริง — ต้องให้คุณกำหนดเองก่อนยื่น

## 9. Honest limitations (state these in the application)

- **Testnet only.** Nothing is on Polygon mainnet; no token sale has happened; no vesting has started.
- **No external security audit yet** — this is exactly what the grant would fund (M5).
- **The question bank is generated and machine-verifiable**, but open-ended answers are deliberately
  out of scope: they require human peer review, so the chain does not pay out for them yet.
- **Google Sign-In needs a development/production build** (native module) and a Google Cloud Web
  client ID; a binary without either reports that honestly instead of faking a session.
- **Legal, KYC and token-sale documentation are not included here** — those need a human/legal
  advisor and are outside what this project's AI agent produces.

## 10. Team

Fill in before submitting: legal name / entity, GitHub org, prior work, and the Polygon ecosystem
projects the team has shipped. (The repository shows one human contributor today — reviewers weigh a
plan for who executes each milestone, so name the people behind M1–M5.)

## 11. Links

| What | Where |
|---|---|
| Repository | `https://github.com/pp0910619247-netizen/NexusArchitect32` |
| Explorer (Amoy) | `https://<your-nex32scan-deployment>` |
| Android test build | `apps/mobile/android/app/build/outputs/apk/release/app-release.apk` — versionCode 2 / 1.0.1, arm64-v8a, SHA-256 `4b27c677ef528d97a81fccdebf9af04eaf0fcf441da60c163c7043f67f513370` |
| Contract addresses | see `packages/contracts/broadcast/` after a real Amoy deploy (folder is gitignored) |
| Contact | `<your email>` |

## 12. Runtime facts a reviewer can verify themselves

```bash
# contracts: 46 tests
cd packages/contracts && forge test

# whole monorepo: lint / typecheck / tests
pnpm lint && pnpm typecheck && pnpm test

# full Genesis-Era lifecycle with real transactions on a real JSON-RPC node,
# no testnet funds needed (Anvil pinned to chainId 80002)
bash packages/contracts/script/local-e2e.sh

# Android release APK (development build, signed with the local debug keystore)
cd apps/mobile/android && ./gradlew assembleRelease
```

### Measured on the local node (`local-e2e.sh`, block 1, miner weights 3/2/2)

| Item | Value |
|---|---|
| Block reward | 1,051 NEX |
| Winner (fastest accurate) receives | 621.591428571428571428 NEX — the 40% share **plus** its own slice of the co-miner pool |
| Each co-miner receives | 162.154285714285714285 NEX |
| ImpactTreasury receives | 105.100000000000000002 NEX — the first 10% **plus 2 wei** of rounding dust |
| `totalClaimable` after sealing | 945.899999999999999998 NEX, exactly what the three can pull |
| After every `claim()` | contract NEX balance 0, `totalClaimable` 0, each claim cost the user 56,829–63,436 gas |
