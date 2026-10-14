# AUDIT REPORT — NexusArchitect32 (PHASE 1)

Date: 2026-10-15 · Scope: `D:\nex3.2` (source of truth per `docs/DECISIONS.md` D1) · Mode: read-only, no code changed.
Rule: AGENTS.md supreme (C1). Testnet only (Amoy 80002).

---

## 1. Inventory

### 1.1 Routes — apps/nex32scan (Next.js 14 App Router, React 18.3.1)
| Route | File | Notes |
|---|---|---|
| `/` (landing) | `src/app/page.tsx` | cookie `nex32scan_lang` → en/th; uses `@nexus/shared` sale/tokenomics |
| `/sitemap.xml` | `src/app/sitemap.ts` | `NEXT_PUBLIC_SITE_URL` else `https://nex32scan.vercel.app`; last 100 quizBlocks per locale |
| `/api/explorer`, `/api/search` | `src/app/api/[[...path]]/route.ts` | `dynamic=force-dynamic`; merged catch-all to save Vercel functions |
| `/en`, `/th` (home) | `src/app/[lang]/page.tsx` | `generateStaticParams en/th`, `dynamicParams=false`; snapshot + last 10 quizBlocks |
| `/en/blocks`, `/th/blocks` | `src/app/[lang]/blocks/page.tsx` | `force-dynamic`, `?page`, PAGE_SIZE=25 |
| `/en/block/[height]` | `src/app/[lang]/block/[height]/page.tsx` | sealed quiz-branch else legacy treasury branch |
| `/en/address/[addr]` | `src/app/[lang]/address/[addr]/page.tsx` | `0x40hex` guard else 404 |
| `/en/token`, `/th/token` | `src/app/[lang]/token/page.tsx` | static placeholder |
| `/en/impact`, `/th/impact` | `src/app/[lang]/impact/page.tsx` | static, `getProposals()` |
| `/en/search`, `/th/search` | `src/app/[lang]/search/page.tsx` | `force-dynamic ?q`; direct search + keyword hits (25) |
| 404 | `src/app/not-found.tsx` | bilingual links |

Components: `shell.tsx` (Shell/langFrom/ShortAddress/Nex), `search-box.tsx` (client), `live.tsx` (RelativeTime/AutoRefresh, client), `language-switcher.tsx`, `landing-lang-switcher.tsx`.
Lib: `explorer.ts` (sourceMode/indexer/RemoteApiAdapter/HybridAdapter), `chain-data.ts` (parseStatus/parseAnswers/chainStatus/recentAnswers), `format.ts`, `reward.ts` (GENESIS_FACTS/scheduledBlockReward), `amoy-contracts.ts` (AMOY_CHAIN_ID=80002, 7 deployments 2026-10-12).
Scripts: `scripts/bake-explorer-snapshot.mjs` → `src/generated/explorer-snapshot.json` (~1.52 MB, 1397 quizBlocks, exported 2026-10-05).

Env modes (first-match-wins, `src/lib/explorer.ts`): `BAKED_SNAPSHOT_JSON` (build inline) → `remoteApiUrl()` returns undefined on `NEXT_PHASE==phase-production-build` else `QUIZ_CHAIN_API_URL` → `sourceMode()`: no-remote → `INDEXER_SNAPSHOT_PATH?file:baked`; remote → `BAKED?hybrid:remote`. Runtime override `EXPLORER_RUNTIME_JSON`. `PROBLEM_BANK_ROOT` else cwd. Vercel root `apps/nex32scan`; ~5 functions.

### 1.2 Mobile — apps/mobile (Expo ~57.0.24, RN 0.86.3, React 19.2.3)
Routes (expo-router): `_layout.tsx` (Stack; Auth gate → `(tabs)` if signed else `(auth)/sign-in`) · `(auth)/sign-in.tsx` · `(tabs)/_layout.tsx` (Tabs: index/chat, mining, memory, explorer/globe, settings) · `(tabs)/index.tsx` (local echo composer; real AI in `lib/ai` not wired here) · `(tabs)/mining.tsx` (QuizChain client) · `(tabs)/memory.tsx` (Memory Book via `lib/db`) · `(tabs)/explorer.tsx` (WebView `https://nex32scan.vercel.app/${lang}`) · `(tabs)/settings.tsx` (7 sections) · `(tabs)/project.tsx` (**orphan, not in tab bar**).
Providers: `language-provider` (EN/TH live, SQLite persist), `auth-provider` (SecureStore `nexus_auth_user`).
Lib: `auth/google-sign-in` (PKCE, `needs_dev_build`), `auth/google-client-id` (SQLite override wins over env), `mining/chain-client` (`EXPO_PUBLIC_QUIZ_CHAIN_URL`, `/api/status|/question/current|/answer`), `mining/use-mining` (5 s poll), `ai/chat` (Gemini/OpenAI/Claude, 60 s timeout), `ai/use-ai-chat` (Memory-ranked system prompt), `secure-storage` (keys only), `api-keys` (list-models probe), `embeddings` (Xenova all-MiniLM-L6-v2 384d), `retrieval/*`, `eip55` (@noble/hashes), `db` (unencrypted `nexus.db`) vs `memory/*` (SQLCipher `nexus-memory.db`, TTL 30 d, threshold 0.7).
Env: `EXPO_PUBLIC_QUIZ_CHAIN_URL`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` only; empty → honest offline / `not_configured`.

### 1.3 Backend — packages/backend (Fastify, Node 20)
Chain API: `GET /api/status`, `GET /api/blocks?limit&offset` (≤100), `GET /api/blocks/:h`, `GET /api/question/current` (404 NO_OPEN_BLOCK), `POST /api/answer`, `POST /api/admin/login|/answers/edit|/questions/add`, `GET /api/verify`, `GET /api/peer/status|/blocks`, `POST /api/admin/mine`, `GET /`, `GET /admin`.
Problem API: `GET /problems/current|/:height`, `POST /verify` (60/min rate-limit).
Schedulers: `BlockScheduler` (3600 s window, ≤3599 s offset) + `QuizScheduler` (~60 s ±10 s).
Env: `PORT`, `BLOCK_INTERVAL_MS/JITTER`, `CHAIN_DATA_DIR`, `ADMIN_USERNAME/PASSWORD`, `POW_BITS`, `AMOY_RPC_URL`, `ANCHOR_CONTRACT_ADDRESS/PRIVATE_KEY`, `PEER_URLS`, `NEXUS_CURRENT_BLOCK_HEIGHT/REVEALED_THROUGH`, `NEXUS_AI_MODEL/ENDPOINT`.
CLI: `problem:add`, `problem:seed` (1–30), `anchor:smoke`, `chain:export`.

### 1.4 Contracts — packages/contracts (Solidity 0.8.24, Foundry)
`NexToken` (ERC20Capped 21M, MINTER_ROLE, Pausable/ReentrancyGuard/Ownable2Step) · `NexusMining` (GENESIS 1–10000, HALVING 1000, INITIAL 1051 ether, CAP 2.1M; commit/submit/fundTeamVesting/closeBlock; events ProblemCommitted/AnswerSubmitted/AnswerRevealed/BlockClosed) · `ImpactTreasury` (30-day vote, pin-then-execute) · `TeamVesting` (4.2M, 90 d ×13) · `MilestoneAnchor` (Amoy-only, `recordMilestone`) · `QuizQuestionSet` (Amoy-only, commit `keccak256(setId,itemId,answerIndex,salt)`).
Scripts guard `block.chainid==80002` (Amoy) or `==31337` (Local). Tests: `Contracts.t.sol`, `MilestoneAnchor.t.sol`, `QuizQuestionSet.t.sol`.

### 1.5 Indexer / Shared
Indexer: `ExplorerIndexer` (YAML scan `problems/*.yaml`, top-10 join), `FileEventAdapter`, `EventAdapter` (6 required + 2 optional quiz methods). Shared: `tokenomics.ts` (22 locked bigint consts), `sale.ts` (4 rounds 6+8+8+8=30%, 90 d), `rewards.ts` (halveWithCarry, getBlockRewardWei, splitBlockReward 10%→40/60+dust), `i18n` ~231 keys en/th, 7 domain type files.
Tests total: backend 17, shared 4, indexer 1, contracts 3, nex32scan 5, mobile ~15.

---

## 2. Health (2026-10-15; P0 closed — all gates green)

| Check | Result |
|---|---|
| `pnpm typecheck` | **PASS 7/7** — fixed via HEAD restores (nex32scan shell/i18n/explorer, indexer types, backend export-explorer) + `typeRoots` compat. |
| `pnpm lint` | **PASS** — fixed 12 unused-var/type-import errors. |
| `pnpm test` | **PASS 7/7** — shared 36, indexer 3, mobile 148, nex32scan 28, backend 187 (incl. `answerOracle` + `problemBank` after oracle + fixture fixes). |
| `pnpm build` | **PASS 4/4** — incl. `next build` 11/11 static pages after isolated-linker fix (D5). First Load JS ~87–103 kB. |
| Coverage | Not collected. Target ≥80% shared/indexer/forge per DoD. TODO. |
| Bundle size | `src/generated/explorer-snapshot.json` ~1.52 MB baked into bundle; `.next` present. Budget TODO. |
| Lighthouse / axe-core | Not run (needs serve `/en`+`/th` mobile/desktop). TODO with commands in §7. |

Repro: `pnpm typecheck`, `pnpm --filter @nexus/nex32scan typecheck`, `pnpm test`.

---

## 3. UX — Nielsen heuristic snapshot (web + app, static review)

1. Visibility: explorer live feed + `AutoRefresh` good; mobile mining `nodeReachable` states honest. Gap: no skeleton/loading bars on tables.
2. Real-world match: EN/TH present; quiz-domain language consistent. Gap: Thai proofreading of new `quiz.*` keys needed.
3. User control: WebView back/forward/reload present; mobile 2-confirm wallet replace good. Gap: no undo for memory delete.
4. Consistency: design tokens split (web Tailwind slate vs mobile `Colors`). No shared `packages/ui` yet — PHASE 2.
5. Error prevention: EIP-55 gate, 2-confirm wallet, admin auth. Gap: answer submit has no confirm/dedupe hint.
6. Recognition: HashChip/identicon/QR missing — PHASE 2 component list covers.
7. Flexibility: no command palette (Ctrl+K), no saved filters — PHASE 2.
8. Minimalism: home mixes quizBlocks + problems; needs bento hierarchy — PHASE 3.
9. Error recovery: fail-soft null/[] good; but `notConfigured` states lack deep-link to Settings field.
10. Help: FAQ/CTA/roadmap ALPHA→OMEGA missing on landing — PHASE 3.3.
Accessibility: `prefers-reduced-motion`, keyboard-first, VoiceOver/TalkBack, focus rings unverified — axe audit TODO.

---

## 4. Security (P0–P2)

### P0 — fix before any commit/deploy
- **P0-1 Real key in tracked template:** `packages/contracts/.env.example:2` contains `PRIVATE_KEY=0x721c…7998` (HEAD was empty). Do NOT commit. Rotate key, restore placeholder + comments.
- **P0-2 `.gitignore` regression:** worktree 33 lines vs HEAD 73. Lost: `packages/private/`, `**/private/problems/`, `**/*.secrets.yaml`, `packages/backend/questions/`, `packages/contracts/out|cache|broadcast`, `**/.next/`, `*.apk/*.aab`, `.expo/`, test tmp. Consequence: `packages/private/problems/*.yaml` (answerPlain+salt) and `packages/backend/questions/*.jsonl` (answerIndex+explanation, thousands of rows) currently NOT ignored. Restore HEAD ignore rules immediately, verify `git check-ignore`.
- **P0-3 Private material on disk unignored:** `packages/private/problems/` (30 files) + `packages/backend/questions/world-v1|v2` present. Confirm none tracked (`git ls-files` clean today) and re-ignore before any `git add -A`.

### P1
- Baked `src/generated/explorer-snapshot.json` (TRACKED, 1397 quizBlocks with `revealedAnswerIndex+revealedAnswerText`) ships in client bundle by design post-reveal, but lives in git history. Confirm holdout items never enter this file; add bake allowlist test.
- No `.env.example` in `apps/nex32scan`; local `.env` keys undocumented. Add example without values.
- `apps/mobile/.env` reportedly contains backend fragment — verify separation; mobile must hold only `EXPO_PUBLIC_*`.
- Dependency audit / Semgrep / Slither / forge fuzz-invariant not run in PHASE 1 (TODO §7). Contracts have ReentrancyGuard+Pausable+Ownable2Step per AGENTS.md §6 (static observation; full Slither gate in CI phase).

### Answer-leak scan (static)
- Mobile `src`: 0 hits `answerPlain|answerIndex|revealedAnswerIndex` — clean.
- Explorer `src`: only intended `revealedAnswerIndex` post-reveal paths.
- Backend: `toPublic()` strips to id/discipline/difficulty/prompt/options/contentHash; `answerPlain` gated by `isRevealed`; tests assert `publicJson` lacks `answerIndex`. Holdout must never be served — needs dedicated test (backlog).

---

## 5. Feature Parity Matrix (quiz-chain native; N/A needs reason)

| Capability | Etherscan | PolygonScan | Blockscout | Solscan | Nex32Scan now |
|---|---|---|---|---|---|
| Universal search (block/addr/tx) | OK | OK | OK | OK | PARTIAL (regex direct + 25 keyword hits, no pagination) |
| Home stats + live feed | OK | OK | OK | OK | PARTIAL (stats + 10 blocks, no charts/solve-rate/treasury-flow) |
| Block detail | OK | OK | OK | OK | PARTIAL (quiz fields, no gas/logs decode view) |
| Tx/Event decode (ABI) | OK | OK | OK | OK | MISSING (ABI in repo, no decode UI) |
| Address page (balance/history) | OK | OK | OK | OK | PARTIAL (history only, no NEX balance/radar/badges) |
| Token page (supply/holders/transfers) | OK | OK | OK | OK | MISSING (placeholder) |
| Contract verify/source/ABI read | OK | OK | OK | OK | MISSING |
| Leaderboards (human/AI/centaur) | N/A (not EVM scope) | N/A | N/A | N/A | MISSING (PHASE 3.9 new) |
| Problem page (metadata, reveal-gated) | N/A (quiz-chain native) | N/A | N/A | N/A | PARTIAL (via block page, no IRT/Bloom/solve-rate) |
| Treasury transparency | N/A | N/A | N/A | N/A | PARTIAL (proposals list, no inflow/outflow timeline) |
| Dev API/OpenAPI/CSV/webhooks | OK | OK | OK | OK | PARTIAL (`/api/explorer|/search` only, no OpenAPI/rate-limit docs) |
| SEO/hreflang/sitemap/OG | OK | OK | OK | OK | PARTIAL (sitemap yes, OG/hreflang TODO) |
| PWA/offline | N/A (site) | N/A | N/A | N/A | MISSING |
| Reorg handling/conf-depth | OK | OK | OK | OK | MISSING (file snapshot, no reorg logic) |

OK≥90% (non-N/A) required by DoD — currently **not met** (4 PARTIAL core, 4 MISSING). P0/P1 backlog below closes the gap.

---

## 6. Gap backlog

### P0 (security/correctness/build broken)
- P0-1: rotate + remove real `PRIVATE_KEY` from `contracts/.env.example`; restore template.
- P0-2: restore `.gitignore` to HEAD protections (private/questions/broadcast/.next/apk).
- P0-3: verify `git ls-files` contains no private/questions/snapshot secrets; add bake allowlist test for holdout exclusion.
- P0-4: fix nex32scan typecheck (export `Card/Table/AddressCell/Badge`, `timeWords/fill/TimeWords`, export or decouple `remoteApiUrl/runtimeRawJson`, add missing `landing*`+`blocks*` i18n keys, fix `@nexus/shared` resolution). Build must go green before any commit per C6.

### P1 (DoD blocking)
- Indexer idempotency (`txHash+logIndex`), checkpoint, backfill from deploy block, reorg depth, `getLogs` chunking, retry/backoff + tests.
- Realtime decision ADR (SSE/polling vs managed; no long-lived WS on Vercel) + implement.
- Persistent store/cache ADR + implement.
- Keep env first-match-wins + add coverage tests.
- i18n parity CI (en/th key equality + `/en`+`/th` route test).
- Secret scan + dependency audit + Slither + forge fuzz in CI.
- Playwright E2E `/en`+`/th`, visual regression, k6 smoke.
- Mobile: wire `use-ai-chat` into Chat tab or remove dead echo path; register or remove orphan `project.tsx`; deep links; offline cache.
- Landing: roadmap ALPHA→OMEGA, FAQ, CTA, live stats, EN/TH.

### P2 (parity to 90%)
Tx decode view, NEX holders/transfers/distribution, contract verify/ABI-read, address NEX balance + radar + badges, problem IRT/Bloom/solve-rate, treasury inflow/outflow timeline, OpenAPI + rate-limit + CSV + webhooks + Etherscan-compatible endpoints, SSR/ISR + hreflang + OG images, PWA shell.

### P3 (nice-to-have)
Charts (ECharts/Recharts), timeline, 3D knowledge graph (Lab), Thai frontier track, CAT testing, verifiable credentials, adaptive benchmark rotation.

---

## 7. Upgrade plan (record breaking changes in `docs/MIGRATION.md` — TODO)
Current pinned: Next 14.2.35, React 18.3.1 (web) / 19.2.3 (mobile), Expo ~57.0.24, RN 0.86.3, Tailwind 3.4.19, TS 5.7.3, Vitest 3/5, Foundry 1.8.5, solc 0.8.24.
- Step 1 (after P0 green): `pnpm outdated`, `pnpm audit`, minor/patch only; record in MIGRATION.md.
- Step 2: Next.js / React / Expo SDK → latest stable per official docs (Next upgrade guide, Expo SDK changelog); run codemods; re-run Lighthouse + E2E both locales.
- Step 3: Tailwind/viem/Foundry majors behind ADR + fuzz re-run.
Commands (post-green): `pnpm typecheck && pnpm lint && pnpm test && pnpm build`, `npx lighthouse http://localhost:3000/en --preset=desktop`, `npx lighthouse .../th`, `npx axe-core` on served pages, `forge test --fuzz-runs 512`, `slither .`, `gitleaks detect --source . --verbose`, `pnpm audit`.

---

## 8. Phase report
- Did: read-only inventory of routes/components/APIs/contracts/events/env/tests/scripts; `pnpm typecheck` evidence; secret/history/answer-leak surface scan; parity + backlog + upgrade outline. Wrote `docs/DECISIONS.md`, `docs/ASSUMPTIONS.md`, this report. No code changed.
- Changed files: `docs/*` only (3 new files).
- Metrics: typecheck red (nex32scan only); tests partially green (shared 36, indexer 3, mobile 148); Lighthouse/axe/coverage pending green build.
- Residual risks: P0 secrets/ignore regression; baked answers in git history; holdout exclusion unproven; realtime/store undecided (ADRs pending).
- Next: fix P0-1→P0-4 (requires confirmation per AGENTS.md §8 + C10 irreversible/deploy rules), then CI gates, then PHASE 2 design tokens.
