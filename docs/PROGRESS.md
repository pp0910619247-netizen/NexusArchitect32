# PROGRESS — NexusArchitect32

## 2026-10-15 — PHASE 1 complete + P0 closed
- Cycle: Plan → Implement → Test → Self-review → Commit (this file).
- What: full repo audit (`docs/AUDIT_REPORT.md`) + closed all P0:
  1. Removed real `PRIVATE_KEY` from `packages/contracts/.env.example` (restored HEAD template).
  2. Restored root `.gitignore` to HEAD 73-line protections (private/questions/broadcast/.next/apk re-ignored; verified via `git check-ignore`).
  3. Restored `apps/nex32scan` to HEAD (fixes ~100 typecheck errors from stripped `Card/Table`, i18n keys, explorer exports, `@nexus/shared` dep).
  4. Restored `packages/indexer/src/types.ts` (`QuizExplorerAnswer`, `winnerMiner`, `answers`) and `packages/backend/src/chain/export-explorer.ts` (restores `summarizeChain`/`latestAnswers`).
  5. Fixed oracle leak: `POST /api/answer` silent-accept + sealed-only counters (`quiz-chain.ts`), `winnerMiner` derivation (`server.ts`); mobile client updated to oracle-closed contract (`AnswerOutcome {ok:true}`, `lastAnswerCorrect=null`).
  6. Fixed 12 lint errors (unused vars, type-only imports).
  7. Fixed `problemBank.test.ts` double-fixture timeout (reuse `root`).
  8. Removed root `@types/react-dom/react/node` dupes; `typeRoots` + isolated linker fix for Next build.
- Gates (all green): `pnpm typecheck` 7/7 · `pnpm lint` clean · `pnpm test` 7/7 (backend 187, mobile 148, shared 36, nex32scan 28, indexer 3) · `pnpm build` 4/4 (11 static pages).
- Residual: Lighthouse/axe/coverage, Slither/fuzz, secret rotation of exposed key (owner action), holdout-exclusion bake test, realtime/store ADRs → PHASE 2/3.
- Next: PHASE 2 Design System `packages/ui` (needs 5-line plan + confirmation per AGENTS.md §8).

## 2026-10-15 — PHASE 2.1 design tokens (in progress)
- Added `packages/shared/src/design/tokens.ts` (dark/light palettes, fonts, type/spacing/radius/elevation/motion, status tones, chart palette, vitals budgets) + `test/design.test.ts` (9 tests incl. WCAG AA contrast; caught light secondary 4.45 → fixed to `#6B6259`).
- Wired web: `globals.css` `--nex-*` vars + `tailwind.config.ts` `nex.*` colors + `font-sans/mono`, `layout.tsx` loads IBM Plex Sans Thai + JetBrains Mono via `next/font`.
- Wired mobile: `constants/theme.ts` re-exports `NexusThemes/NexusSpacing/NexusRadii` (existing `Colors` untouched).
- Gates re-verified after each step; shared README documents tokens.

## 2026-10-15 — PHASE 2.2a HashChip + states (done)
- `apps/nex32scan/src/components/hash-chip.tsx` (client): identicon + short hash + copy button (clipboard fallback, 1.5 s feedback, real `<button>` + labels).
- `apps/nex32scan/src/lib/hash-ui.ts` + `hash-ui.test.ts` (4 tests: determinism, range, distinctness, stability).
- `shell.tsx`: `EmptyState` + `ErrorState` (caller-translated props, `role="alert"`).
- i18n `copy`/`copied` added en+th (parity test green). Wired into block page (block + parent hash).
- Gates: nex32scan typecheck clean, tests 32 pass, root lint clean.

## 2026-10-15 — PHASE 2.2b Command Palette (done)
- `apps/nex32scan/src/components/command-palette.tsx` (client): Ctrl/⌘+K toggle, Esc close, 250 ms debounced `/api/search`, ArrowUp/Down + Enter, dialog/combobox/listbox/option aria, quick links when empty. Zero new i18n keys (reuses `search`, `searchHint`, `noData`, nav labels).
- `apps/nex32scan/src/lib/palette.ts` + `palette.test.ts` (4 tests: block/address/tx mapping, miss + malformed → null).
- Mounted in `Shell` header beside `SearchBox`.
- Gates: nex32scan typecheck clean, tests 36 pass, root lint clean.

## 2026-10-15 — PHASE 2.2c DataTable (done)
- `apps/nex32scan/src/lib/table.ts` + `table.test.ts` (6 tests: stable sort incl. nulls-last, case-insensitive filter, RFC 4180 CSV quoting).
- `apps/nex32scan/src/components/data-table.tsx` (client): sortable headers (`aria-sort`), filter input, client pagination, CSV export of filtered rows.
- Blocks page rewritten onto `DataTable` (all rows client-side; `?page` scheme retired — snapshot already embeds all blocks): sortable height/age/miner/answers/difficulty/reward, filter, CSV.
- i18n `csvExport` en+th (parity green).
- Gates: nex32scan typecheck clean, tests 42 pass, root lint clean.

## 2026-10-15 — PHASE 2.2d Charts (done)
- `apps/nex32scan/src/lib/chart.ts` + `chart.test.ts` (5 tests: peak normalize, flat/empty/zero, negative clamp, even centers).
- `apps/nex32scan/src/components/era-chart.tsx` (server SVG, zero deps): 10 Genesis era bars colored from shared `chartPalette`, `<title>` tooltips with exact NEX, `role="img"` label. Wired above the halving table on the token page.
- Gates: nex32scan typecheck clean, tests 47 pass, root lint clean. PHASE 2 core components complete.

## 2026-10-15 — PHASE 3.3 Problem page (done)
- `apps/nex32scan/src/app/[lang]/problem/[height]/page.tsx` (dynamic): statement EN/TH + options (reveal highlight), public metadata (discipline, difficulty bits, solve rate, miner, content hash), answer shown only after reveal + commitment seal; holdout never rendered (no holdout set published).
- Block page Problem card links to the problem view. Zero new i18n keys.
- Gates: nex32scan typecheck clean, root lint clean.

## 2026-10-15 — PHASE 3.9 Leaderboards v1 (done)
- `apps/nex32scan/src/lib/leaderboard.ts` + `leaderboard.test.ts` (4 tests): per-miner blocks/answers/correct/accuracy/wins; answers attributed ONLY from per-answer rows (block totals never credited to one address); top-3 per discipline.
- `apps/nex32scan/src/app/[lang]/leaderboard/page.tsx` (dynamic): sortable DataTable board + per-discipline top-3 cards; NO human/AI/centaur splits (chain records no solver kind — inventing them would fake data).
- Nav link + sitemap entry; i18n `leaderboard/rank/wins/accuracy` en+th.
- Gates: nex32scan typecheck clean, tests 51 pass, root lint clean.

## 2026-10-15 — PHASE 3.11/3.12 PWA + OG (done)
- `public/manifest.webmanifest` (standalone, theme cream, 192 + logo icons); layout links manifest + apple touch icon.
- Dynamic per-block OG image (`opengraph-image.tsx`, edge, `next/og` only): height + discipline-neutral title, never answers/keys.
- Verified `next build` green with new routes (leaderboard/problem/OG listed).

## 2026-10-15 — PHASE 4.1/4.2 Mobile tabs + real chat (done)
- Registered orphan `project.tsx` as 6th tab (`project.sale` title, pie-chart icon).
- Rewrote Chat tab onto `useAiChat` (real provider calls, Memory-ranked system prompt, honest unconfigured state, per-role bubbles, error line). Fixed refresh-loop hazard via stable `refreshChat` dep.
- Gates: mobile typecheck clean, tests 148 pass, root lint clean.

## 2026-10-15 — PHASE 5.1/5.3 Forge rules + pipeline skeleton (done)
- `packages/shared/src/forge/config.ts` + `test/forge.test.ts` (7 tests): 12 disciplines (taxonomy + verification + expert flags), 5 tiers × 2,500 (2,000 public + 500 holdout), single:cross ramps, pass-rate caps, `mcqPassRateCap`, `validateForgeConfig`.
- `docs/ADR/0001-forge-location.md`: pipeline lives in `packages/backend/src/forge/` (AGENTS.md §3).
- `packages/backend/src/forge/pipeline.ts`: item/stage/job types, `acceptanceGate` (all §5.4 checks), 9-stage order, resumable `nextJobState` + `shouldStop`; exported from barrel. `test/forgePipeline.test.ts` (8 tests).
- `packages/backend/src/forge/prompts/item-writer.v1.md`: versioned author prompt (plaintext answers forbidden).
- Content generation itself stays owner-gated (budget + experts + secrets).

## 2026-10-15 — PHASE 6 Innovation Lab Top-3 (done)
- `docs/INNOVATION.md`: 12 ideas with RICE scores; 9 deferred with owner-gated reasons (budget/keys/experts/content); prototypes behind `lib/lab.ts` flags (`NEX_LAB_*`, dev-default ON).
- #1 `GET /llms.txt` route: agent index (stats, 20 recent blocks, API, tokenomics facts; no answers/keys; 404 when off).
- #2 NL read-only search (`lib/nl-search.ts` + 5 tests): allowlisted EN/TH intents wired into the search page result chain.
- #3 Discipline co-occurrence map (`lib/discipline-graph.ts` + 3 tests, SVG component): node sizes from sealed blocks, edges only for genuine cross items; home-page section.
- Gates: nex32scan typecheck clean, tests 59 pass, root lint clean.

## 2026-10-15 — CI workflow (done)
- `.github/workflows/ci.yml`: gates (install/typecheck/lint/test/build + i18n parity), contracts (`forge test`), secrets (`gitleaks`, full history).

## 2026-10-16 — Coverage ≥80% + forge tests (done)
- `forge test`: 43 pass (MilestoneAnchor 11, QuizQuestionSet 18, Contracts 14).
- Coverage providers (`@vitest/coverage-v8`, reason: DoD measurement): shared 96.5%/81.3% lines/branches, indexer 93.3%/88.2% (new `test/coverage.test.ts`, 5 tests — no threshold gaming), forge `pipeline.ts` 100%.
- Flake fix: explicit 30 s timeouts on the two FS+scrypt backend tests (pass solo, starved under full parallel load; assertions untouched).
- Gates: typecheck 7/7, lint clean, test 7/7 (backend 195, mobile 148, shared 52, nex32scan 59, indexer 8 + forge 43). Next: Lighthouse/axe on served build.

## 2026-10-16 — Knowledge Forge randomizer + 12,500-item packs (done)
- Tool: `packages/backend/src/forge/randomizer.ts` + CLI `forge:random` — seeded deterministic sampling of the world bank, TRUE/FALSE verdict format (no ก/ข/ค/ง choices, no answer shown; reasoning explanation kept private for post-reveal).
- Spec coverage: tiers ALPHA(4)  BETA(6)  GAMMA(8)  DELTA(10)  OMEGA(12+QUANT), 2,500 items each = 12,500 total, generated today with 0 shortfall (ALPHA seed 7 / BETA 71 / GAMMA 73 / DELTA 79 / OMEGA 83).
- Honesty: QUANT has no world-v1 coverage  empty bank mapping, shortfall reported instead of filler (generator stage queued).
- Private separation: public YAML = statement + commit hash only; verdict + salt in `private/problems/`; `private/explanations.json` (0600) carries per-item reasoning for the reveal screen. Packs live in git-ignored `packages/.forge-packs/` (rebuild from seed).
- Gates: backend typecheck + lint clean, `forgeRandomizer.test.ts` 10 pass, full backend suite 205 pass.

## 2026-10-16 — P0 security fixes B1/B2/B7 (done)
- B1 NexToken: inherits `ERC20Pausable` + `_update` override — `pause()` now freezes transfers/mints for real; regression test added.
- B2 NexusMining: real commit-reveal. Problem = `keccak256(abi.encode(height, answerPlain, salt))`; miner = `keccak256(abi.encode(height, msg.sender, answerPlain, minerSalt))`; `closeBlock` reveals plaintext+salt and re-derives problem + every miner commitment on-chain (copied submissions, brute-forced hashes, cross-height replays all fail). New tests: front-run copy + wrong-salt/wrong-plaintext/unsubmitted/winner-not-verified paths.
- B7 mobile wallet: `resolveConfirmedWallet` (pure) re-validates at confirm2, canonicalizes or flags invalid; input locked while confirming; 5 new tests.
- Gates: forge 45 pass (was 43), pnpm typecheck 7/7, lint clean, tests 477 pass (backend 205, mobile 153, shared 52, nex32scan 59, indexer 8).

## 2026-10-16 — GitHub: nex32scan repo = website only (done)
- Built a standalone website-only snapshot from tracked+untracked-nonignored files: apps/nex32scan + packages/shared + packages/indexer + slim root config (package.json, pnpm-workspace, turbo, eslint, tsconfig, .npmrc, .vercelignore) + web CI (gates + gitleaks) + new README.
- Verified standalone in a clean dir: pnpm install, typecheck 5/5, lint 0, tests 119 pass (shared 52 + indexer 8 + explorer 59), next build ok (full route set).
- Force-pushed to https://github.com/pp0910619247-netizen/nex32scan main (9b393dd); verified via API: repo root has apps/nex32scan + packages/indexer + packages/shared only. Old monorepo state kept locally as tag ns-monorepo-backup-20261016.
- Cleaned apps/mobile/.env: removed the copy-pasted backend block (was carrying DEPLOYER_PRIVATE_KEY inside the mobile app env). Key now lives only in packages/backend/.env (git-ignored); mobile .env holds only EXPO_PUBLIC_* values.
- Servers live: quiz node :4100 (healthy), explorer :3000, Expo web :8081.

## 2026-10-16 — P1 audit fixes B3/B4/B5/B8 (done)
- B3 chain guards: NexToken / NexusMining / ImpactTreasury / TeamVesting bind AMOY_CHAIN_ID (80002) immutably (chainIdBound); constructor + every write path revert ChainMismatch on any other chain (mirrors MilestoneAnchor/QuizQuestionSet pattern).
- B4 backend anchor: every send/read asserts the RPC answers chain id 80002 (ANCHOR_CHAIN_ID_MISMATCH:<id>); non-Amoy chain descriptor rejected before building clients (ANCHOR_CHAIN_MISMATCH); URL regex kept only as a fast pre-filter.
- B5: ImpactTreasury.vote() emits VoteCast(id, voter, support, forVotes, againstVotes).
- B8: zero-address InvalidAddress guards on NexusMining(token, treasury), ImpactTreasury(token), TeamVesting(token, team).
- Gates: forge 48 pass (+3), backend 266 pass (+2), full suite 566 pass (indexer 8 / shared 52 / mobile 162 / nex32scan 78 / backend 266), typecheck 7/7, lint clean.

## 2026-10-16 — Forge: QUANT bridge to world-v2 (physics & quantum) (done)
- CODE_TO_BANK.QUANT maps to `v2-physics` — the forge randomizer now samples the pure-compute world-v2 research bank; v2 items carry `v2-`-prefixed matching ids so only tiers that map them (OMEGA today) can draw them (proven: ALPHA problems/1.yaml sha256 unchanged).
- v2BankItems(): subjects mapped onto the 12 chain discipline ids (2–4, deduped — explorer + admin injector safe); per-language option renderings give TRUE/FALSE claims real bilingual EN/TH text; items collapsing below 2 chain disciplines are skipped (shortfall reported, never filled).
- OMEGA pack regenerated (seed 83, count 2500, start-height 10001): made 2500 / shortfall 0 / sources v1=1548, v2=952 / subjectCount mix now 2,3,4,6,8,10,12 / verdicts true 1229 false 1271.
- CLI manifest gains `sources`; README forge section updated.
- Gates: backend 271 pass (+5 bridge tests), full suite 571 pass, typecheck 7/7, lint clean.

## 2026-10-16 — Explorer fix: /blocks + /leaderboard 500 (RSC boundary) (done)
- Found live: every /en/blocks and /en/leaderboard request 500'd (Next: `Functions cannot be passed directly to Client Components`) — async server pages passed column defs (sortValue/text/render) + pageLabel closures into the client DataTable.
- Fix: columns build inside new client wrappers (blocks-table.tsx, leaderboard-table.tsx); pages pass only plain rows via the new pure mapper toBlocksTableRows() (+3 tests incl. JSON round-trip proof); Badge/ShortAddress/AddressCell + LINK_CLASS moved to client-safe table-bits.tsx (shell re-exports; page imports unchanged).
- Verified live: all routes 200 on :3001 (en/th blocks, leaderboard, block/1, problem/1, token, impact, search, api/explorer); nex32scan 81 pass, suite 574, typecheck/lint clean, next build green.
- Pushed the same fix to the website-only repo (ns main 5010746; snapshot gates install/typecheck/lint/test/build all 0 before push).
- Note: explorer now runs on :3001 (the backend problems API dist/server.js holds :3000); quiz node :4100 healthy.

## 2026-10-16 — Brand assets: one detailed set for web + app (done)
- Audit ("ไฟล์ซ้ำทุกหน้า"): the 1,309-byte 192px pyramid PNG was doing 8 jobs (explorer header logo, `favicon.ico` that was really a renamed PNG, `icon-192` + mobile icon/adaptive-icon/favicon/splash/logo) and the mobile app still shipped Expo template art: a 799KB blue "A" `icon.png`, the `expo.icon` composer bundle, `react-logo*`/`expo-badge*`/`expo-logo`/`tutorial-web` leftovers, unused `tabIcons`, and splash `#208AEF` (Expo blue, not the brand).
- New source of truth: `apps/nex32scan/scripts/generate-brand-assets.mjs` — pure Node (own zlib-only PNG encoder + ICO container), 4×4 supersampling, palette/geometry measured pixel-exact from the original mark (navy `#0A0E17`, gold `#F59E0B`, cream `#FFDC82`, sky `#38BDF8`; apex y 0.217, base y 0.779, base half-width 0.351, dot 0.0703r at (0.677, 0.177)). Deterministic bytes; `--out` stages for review.
- Emitted: web `logo.png` 512 (manifest claimed 512 while the file was 192 — now true), `icon-192.png`, new `apple-touch-icon.png` 180, real multi-size `favicon.ico` (16/32/48 PNG entries); mobile `icon.png` 1024, adaptive foreground + monochrome 1024 (inside the 66dp safe circle), tight-crop `splash-icon.png` 1024, web favicon 96 rounded, sign-in mark 384. `app.json`: splash/adaptive background navy `#0A0E17`, dropped `backgroundImage` + dead `ios.icon` composer bundle; template leftovers deleted (17 files + 6 tab icons).
- Stray duplicate `packages/problems/` (30 byte-identical YAMLs; the backend server/seed roots resolve to `packages/backend`) deleted; `secretHygiene` test second representative path is now `packages/backend/problems/30.yaml`.
- New gates: `brand-assets.test.ts` (PNG IHDR sizes vs manifest claims + ICO structure → web 84 pass) and `app-config-assets.test.ts` (app.json refs exist / pairwise distinct / 1024px roles / retired template files stay gone → mobile 166 pass). Web+mobile+backend typecheck 0.
- Verified live on :3001: EN/TH pages + all icon assets 200, HTML carries favicon.ico / apple-touch-icon / icon-192 links.
- Pushed to the website-only repo from a fresh clone (ns main `b8b776c`; gates install/typecheck/lint/test/build all 0; Actions run queued). Found live: `nex32scan.vercel.app` serves a stale pre-`/blocks` build and the new repo has NO Vercel deployment integration — the project must be re-linked in the Vercel dashboard (Root Directory `apps/nex32scan`) before the site picks any of this up.

## 2026-10-17 — Mainnet policy + Vercel live fix (done; one owner action left)
- Owner directive: ยกเลิก testnet → go MAINNET. AGENTS.md §1 Stage → `MAINNET — Polygon PoS (chainId 137)`; §2 Chain row → `Polygon Mainnet (chainId 137)`; §6 adds: security audit + rotate all git-history keys before any mainnet deploy, every RPC/chainId/address defaults to mainnet (testnet/local only via explicit env for dry-run); §9: real mainnet deploy allowed only with per-instance owner approval (agent prepares everything, never broadcasts unapproved).
- Vercel root cause (corrects the earlier note): project `nex32scan` (scope tanayut) did not need re-linking — it never had a **git link at all**; every deploy so far was a manual CLI upload (newest one 12 days old = the stale site). Fixed live: `npx vercel deploy --prod` from the fresh website clone → production `nex32scan-9mgm8ya30` aliased to https://nex32scan.vercel.app. Verified live: `/en`, `/th`, `/en/blocks` all 200 (blocks was 404 before), favicon.ico 1,380 B, logo.png 6,341 B, icon-192 2,096 B, apple-touch-icon 2,010 B, HTML icon links present.
- Auto-deploy on push still needs one owner action: Vercel → Account Settings → Login Connections → connect GitHub, then `npx vercel git connect https://github.com/pp0910619247-netizen/nex32scan.git` once (CLI refuses without a login connection). DEPLOY.md updated with the exact steps + post-deploy checklist (kept in sync in both repos).
- Mainnet migration inventory (not started — awaiting owner answers): 68 files still reference testnet/Amoy/80002 — contracts 23 (`AMOY_CHAIN_ID = 80_002` chainIdBound in 6 contracts + tests + deploy scripts), nex32scan 11, backend 8, shared 4, mobile 3, docs 4, plus root scripts (`start_anvil_amoy.bat`, `verify-anchor.ps1`, `package.json`).

## 2026-10-17 — Vercel git auto-deploy (done, verified end-to-end)
- `npx vercel git connect https://github.com/pp0910619247-netizen/nex32scan.git` → **Connected**: project link = github `nex32scan` (org `pp0910619247-netizen`), productionBranch `main`. Earlier attempts failed with "add a Login Connection" then 400 "need admin or write access" — resolved once the owner account `pp0910619247-netizen` was connected in Vercel sign-in methods.
- Live test: pushed `e09db06` (DEPLOY.md git-link rows) → Vercel auto-created git-sourced production deployment `nex32scan-7zj6s5ni8` (sha e09db06) within ~40 s, reached READY with zero manual commands. Production verified: `/en` 200, `/en/blocks` 200, favicon.ico 1,380 B, logo.png 6,341 B.
- DEPLOY.md (kept in sync in both repos): git-link row = connected; push to `main` = auto-deploy; manual `npx vercel deploy --prod --yes` remains the fallback.
- Owner decision (same day): chain confirmed Polygon PoS 137; Amoy kept as **opt-in dry-run only**; Phase A (contracts) started.

## 2026-10-17 — Web explorer: canonical/hreflang/lang restructure + chain-dir consistency + foundry evidence (done, verified)
- Layout: deleted `apps/nex32scan/src/app/layout.tsx` (hardcoded `lang="en"` + one global canonical `/` applied to every page). Now two root layouts: `app/[lang]/layout.tsx` (`<html lang>` = URL locale) and `app/(landing)/layout.tsx` (`<html lang>` = `nex32scan_lang` cookie); fonts → `app/fonts.ts`, shared base metadata → `src/lib/site.ts`, per-page canonical + hreflang (en/th/x-default) → `src/lib/seo.ts`, used by `generateMetadata` on all 9 `[lang]` pages; landing moved to `app/(landing)/page.tsx`.
- Verified on a real production build in an isolated distDir (`NEXT_DIST_DIR=.next-verify` — new `distDir` env support in `next.config.mjs`) served on :3002: `/en` `/th` → lang=en/th + self-canonical + alternates; `/th/blocks` `/th/leaderboard` `/en/token` `/th/impact` `/en/search` `/en/problem/10` `/en/block/10` `/en/address/…` all self-canonical; `/` respects the cookie for `lang`; `/xyz` + `/en/nope` → 404; sitemap 26 KB lists both locales + block links; `/api/status` 200 from the baked snapshot. Dev :3001 matches.
- 404 model (README updated): `notFound()` renders `app/[lang]/not-found.tsx` — verified in a real browser (`lang` → `en`, bilingual copy, home links present); unmatched paths use Next's built-in 404 — with two root layouts a global `app/not-found.tsx` is invalid (reproduced the exact error "not-found.tsx doesn't have a root layout").
- DEPLOY.md function ledger rewritten from the real build: **9 node functions + 1 edge** (≤ 12): `/`, `/api/[[...path]]`, `/[lang]/block/[height]`, `/[lang]/address/[addr]`, `/[lang]/blocks`, `/[lang]/leaderboard`, `/[lang]/problem/[height]`, `/[lang]/search`, `/llms.txt`; `/_not-found` + `/sitemap.xml` are now static (previously functions); `/llms.txt` 404s in production by design (lab flag — `NEX_LAB_LLMS_TXT=1` opts in); stale "`/` → `/th` redirect" claim removed (only `/search` → `/th/search` exists).
- Chain-dir consistency: canonical dir = `packages/.chain-data` (node/export/compat). The bake script default pointed at the stale repo-root `.chain-data` (1,762-block Oct 6 chain) → fixed to `packages/.chain-data`; `packages/backend/.env.example` now documents the shared default + absolute-path rule. End-to-end proof: rebuilt backend → `chain:export` wrote 526 blocks to `packages/.chain-data/explorer-snapshot.json` → `bake:snapshot` baked it (`latestBlockHeight=526`) into `src/generated/explorer-snapshot.json`. Root `.chain-data` left untouched (historical data).
- Foundry: new keeper test `packages/contracts/test/QuizSetFileAccess.t.sol` guards the `fs_permissions` entry (vm.readFile of `data/quiz-set-1.json`); real anvil dry-run (`--chain-id 80002`) of `DeployQuizQuestionSet.s.sol` → "Script ran successfully", answerCommit logged, exit 0, no readFile permission error. `forge test` 49/49 (4 suites), `forge build` clean.
- Copy (metadata artifacts only; the visible testnet UI copy is Phase C): landing meta description + block OG-image subtitle → "Polygon mainnet".
- CI: fixed the i18n parity step (`pnpm --filter … vitest` → `pnpm --filter … exec vitest`, was `ERR_PNPM_RECURSIVE_RUN_NO_SCRIPT`) — both commands re-verified locally.
- Gates: `pnpm typecheck` 7/7 · `pnpm lint` clean · `pnpm test` 7/7 tasks (backend 271 pass, web 84 pass) · `next build` exit 0 · `forge test` 49/49.
- Ops note: services :3000 (API) / :4100 (quiz node) / :8081 (Expo) were found DOWN during this round (explorer dev :3001 restored); live chain data frozen at height 526 (18:18).

## 2026-10-17 — Domain switch: nexusarchitect.online live on Vercel (done, verified)
- Domain `nexusarchitect.online` (external registrar, DNS at Hostinger) added to Vercel project `nex32scan`, plus `www` alias; owner set the exact Vercel records (A @ `216.198.79.1` + `64.29.17.1`, CNAME www → `a116e1f10f7589c3.vercel-dns-017.com`, old GitHub-Pages A records removed); SSL auto-issued.
- Verified from the build machine: `http://` → 308 → `https://`; apex 200; www 200 (both domains attached to the project).
- Code: `SITE_URL` default → `https://nexusarchitect.online` (single source of truth — canonical/hreflang/sitemap/OG all derive from it); `public/robots.txt` sitemap line updated; PWA manifest description fixed (was the stale "Polygon Amoy" testnet copy). `nex32scan.vercel.app` remains a working alias.

## 2026-10-17 (night) — API "no data" answer + backend dedupe + mobile hardening + native toolchain fixes (done; APK r7b below)

- **API "no data" complaint (explained + fixed earlier tonight):** the website was serving a stale snapshot because export/bake read different chain dirs (repo-root `.chain-data`, frozen Oct 6) — the canonical dir is `packages/.chain-data`. Bake now reads the canonical dir, re-exported live chain data (snapshot height 642 → 6xx verified at `https://nexusarchitect.online/api/explorer`). Enrichment is strictly additive: `stats` keeps its **legacy Polygon semantics** (blockCount/txCount exactly as before — no redefinition for existing consumers); only new fields were added (open block, answer activity, Genesis progress).
- **Backend `/api/answer` — first-answer-wins dedupe (server-side):** same block + same miner + same choice = idempotent 200 (same `commitmentHash`); different choice = **409 `ALREADY_ANSWERED`**. Optional `secret` (≥16 chars, else **400 `INVALID_ANSWER_INPUT`**; omitted = backward compatible). Admin auth env handling fixed. 276/276 backend tests. **Live-verified on :4100 (new dist):** duplicate answer → 200 + identical hash, conflicting choice → 409, short secret → 400.
- **Locale trap (build killer):** apkzlib `MsDosDateTimeUtils` uses `Calendar.getInstance()` → with the machine's th-TH JVM locale it packs the Buddhist year (2569) and crashes MergeJavaResWorkAction with a bare VerifyException. Every build JVM now runs with `JAVA_TOOL_OPTIONS='-Duser.language=en -Duser.country=US'` (baked into the build script).
- **Native long-path saga (two layers):**
  - `.pnpm` real paths (~180+ chars) push CMake/ninja object paths past the 260-char Win32 limit → `ninja: error: manifest 'build.ninja' still dirty after 100 tries` (×100 "Re-running CMake") on `expo-modules-core` + `react-native-reanimated`.
  - Layer 1: **junction migration** — `expo-modules-core`, `react-native-reanimated`, `expo-sqlite` moved to short real dirs `D:\nm\<name>` with junctions back into `.pnpm`, plus per-dep junctions inside `D:\nm\<name>\node_modules` (same pattern as the earlier worklets/screens/safe-area moves). ⚠️ Never run `pnpm install` in this repo — it would flatten the junctions.
  - Layer 2: reanimated is the only module using CMake `CONFIGURE_DEPENDS` globs, and cmake 3.22.1's bundled **ninja 1.10.2 loops "still dirty" even at short paths**; swapping in **ninja 1.12.1** (from cmake 3.31.6; original kept as `ninja.exe.orig-1.10.2.bak`) → task **BUILD SUCCESSFUL in 2m36s**. The APK build script re-asserts ninja 1.12.1 before every build.
- **Mobile hardening (bug-hunt fixes — all applied, tested):**
  - Answer flow: `submitAnswer(choice, { miner?, secret?, onCommitted? })`; all quiz-chain calls get 10s timeouts (AbortController); auto-generated 48-hex blinding secret; miner identity resolved **at submit time** — wallet (EIP-55, canonical) → `google:<id>` → `'expo-app'`; double-submit guards (`submitting`/`submitted`); `stop()` resets answer state; new commitment log `nexus_answer_commitments` (SecureStore, cap 100, never blocks mining).
  - EN options: index-locked guard — `optionsEn` is used only when lengths match, else Thai fallback. **EN never shows Thai answer options.**
  - Auth: single source of truth = `AuthProvider` (banner + settings call `auth.signIn/signOut`; sign-out clears BOTH storage keys; migration adopts pre-existing Google key). Sign-in gate in `_layout` unchanged (final APK must show it).
  - Explorer WebView: default `https://nexusarchitect.online` (env-overridable), https-only `originWhitelist`, `mixedContentMode: 'never'`, outside links open in the system browser.
  - Secrets: Gemini key now sent as `x-goog-api-key` header everywhere (chat + key validation; URL-key tests inverted). Web `secure-item` fallback now warns (localStorage has no OS protection; web is not a shipped target).
  - Config: `allowBackup: false`, stale LAN env removed from `eas.json`, `debug-keystore.backup` gitignored, dead `reset-project` script removed, embeddings docstring corrected (weights download on first use).
- Gates: mobile typecheck clean · lint clean · **mobile 172/172** (+5 vs 167) · backend 276/276 · reanimated+expo-modules-core native tasks pass at short paths.

## 2026-10-18 (early AM) — APK v1.0.1 FINAL: build saga (OOM → long-path) + artifacts (done, verified)

- **r7b (default 8 workers): FAILED — native OOM.** Three simultaneous deaths: reanimated arm64 (`ninja: error: exception: 0xE06D7363`), expo-modules-core armeabi-v7a (clang PCH crash), react-native-screens Kotlin (`insufficient memory … malloc failed / Chunk::new`, hs_err). Root cause: this machine has **NO page file configured** (commit limit ≈ 23.9 GB RAM) + 8 parallel workers × 4 ABIs of native CMake + Kotlin daemon + leftover gradle daemons (~3 GB WS each) from earlier runs.
- **r7c (kill all daemons first, then `--no-parallel --max-workers=1 --no-watch-fs`): OOM gone**, reached 14m → new failure: `:react-native-gesture-handler:buildCMakeRelWithDebInfo[arm64-v8a]` → `ninja: error: rebuilding 'build.ninja': Stat(...) Filename longer than 260 characters` on `prefab/…/ReactAndroidConfig.cmake` (gesture-handler was the one module never migrated; its `.pnpm` dir is name-truncated so it hid from earlier scans: `react-native-gesture-handle_b1a…`).
- **Fix: migrate gesture-handler → `D:\nm\gesture-handler`** (robocopy /MOVE /E; purge stale `android/.cxx` first with robocopy empty-mirror due to long paths; junction old `.pnpm` path back; per-dep junctions: @egjs, @types, hoist-non-react-statics, invariant, react, react-native). Resolution verified both ways. The complete native CMake set (worklets, reanimated, screens, safe-area, expo-modules-core, expo-sqlite, gesture-handler, app) now lives at short paths.
- **r7d: BUILD SUCCESSFUL in 23m36s.** `nexus-architect.apk` = **113,687,948 bytes** @ 2026-10-18 00:17:31 · ABIs arm64-v8a + armeabi-v7a + x86 + x86_64 · published to `nexus-architect.apk` + `nexus-architect-1.0.1.apk`; Oct-5 APK preserved as `nexus-architect-old-backup.apk`.
- **APK verification**: allowBackup=false ✓ · usesCleartextTraffic=true ✓ · bundle has LAN quiz URL `192.168.1.35` ✓ · `localhost:4100` absent ✓ · Google client id present ✓ · `nexusarchitect.online` explorer ✓ · `x-goog-api-key` marker ✓ · **apksigner V2 SHA-1 `5E:8F:16:…:F6:25` = GCP-registered debug keystore** ✓.
- **Post-build gates**: mobile coverage exit 0 (statements 63.09% / branches 63.61% vs thresholds 58/56) · full monorepo typecheck 7/7 · quiz node live on :4100 (height 741+).
- Notes: bundle still contains `nex32scan` via `project.explorerHint` — that is the explorer's current brand (site metadata `NEX32SCAN — Nexus Architect explorer`); the Amoy/testnet disclaimer copy in app + site matches the still-Amoy-anchored dev node. **Both wait on the owner-gated mainnet sweep** (anchor needs owner-approved mainnet contract).
- Ops note: no page file on this machine — use the serial build recipe (daemon-kill + `--max-workers=1`) or add a page file (admin) before returning to parallel builds.

## 2026-10-19 — Mainnet sweep P0–P2: dry-run 61/61 green (awaiting owner gate)

- Team streams landed: Worker A contracts `9b936e4` (chain-137 sweep, `Contracts.t.sol` root-cause fix, tokenomics fuzz, forge 59/59) · Worker B backend `e098042` (real chainId-137 guard on every send/read, rate-limiter hook fix, no 'changeme' fallback, 291→293/293) · Worker C web+indexer (signed-snapshot async noble fix, canonicalization before defaults, `chain-contracts.ts` registry with MAINNET_DEPLOYMENTS empty until the real deploy, i18n sweep) · Worker D mobile `48bb634` (device-integrity opt-in OFF by default, 183/183).
- Security: gitleaks 327→0 hits (scoped allowlist, `docs/SECURITY-NOTES.md`, `d87e01c`) · slither 26 contracts, 0 High, all 15 findings reviewed (`2420d29`) · keys rotated 2026-10-19 — new deployer `0x5605…bEd837`, new anchor `0x7463…4Ef76` (live only in `packages/backend/.env`; old `0xc440…4125` compromised forever).
- Signed snapshot pipeline end-to-end `7f7eacf`: `chain:export` signs when `SNAPSHOT_SIGNING_KEY` is set (canonical 5 fields; exportedAt/status/recentAnswers stay derived+unsigned); invalid configured key fails loud; web/indexer verify any signed payload and drop tampered ones to the empty snapshot with a warning.
- E2E dry-run harness `e2e-mainnet-dryrun.ps1` (`cc00e33`): **61/61 checks, exit 0** on `anvil --chain-id 137` — forge-broadcast deploys (core 6 tx + anchor 1 tx + quizset 3 tx) → quiz node real scheduler → 4 answered blocks with winners → duplicate 409 / 429 + Retry-After injections → node-restart persistence + verify → real `recordMilestone` tx + read-back → signed export + independent ed25519 verify → bake + `next build` → web serves the signed snapshot with the node stopped → tamper rejection in baked AND file mode. Report: `docs/E2E-DRYRUN.md`.
- Gas measured for the owner funding math: deploy set **7,678,772** gas; `recordMilestone` **163,825** gas → owner pack `docs/OWNER-GATE-PACK.md` (deployer 1.5 POL, anchor 15 POL ≈ 2–6 years at 60 s blocks).
- CI: mainnet-only guard added to the gates job — fails if shippable code reintroduces Amoy/80002 patterns.
- Final gates on the frozen tree: `pnpm typecheck` 0 · `pnpm lint` 0 · `pnpm test` 0 (backend 293 · mobile 183 · nex32scan 94 · shared 52 · indexer 20 = 642) · `forge test` 0 (5 suites, 59 tests).
- Node entry note (documented in the E2E report): the mining node is `dist/chain/node.js`; `dist/server.js` never starts the chain.
- **State: awaiting owner items O1-O5** (Alchemy key revoke, old-address confirmation, funding, Polygonscan key, Vercel verify key, explicit approval) before the P5 mainnet broadcast per `docs/DEPLOY-MAINNET-RUNBOOK.md`.
- ปิดท้าย sweep 2026-10-19: POL-GRANT.md/-CHECKLIST.md ติดป้าย **SUPERSEDED** (ยุค testnet-only — ก่อนยื่นทุนต้องเขียนใหม่) · ข้อความ “TESTNET เท่านั้น” ใน worldbank report generator (`validate.ts`) เปลี่ยนเป็น mainnet แล้ว (re-gate หลังแก้: backend typecheck 0 · 293/293) · แผน P0–P6 อัปเดตสถานะจริง + owner queue ใหม่ (O1a/O1b/O2/O3/O4/O5 + O6 hosting defer) · OWNER-GATE-PACK เพิ่มหมายเหตุ audit ตาม AGENTS.md §9: ยังไม่มี third-party audit — เจ้าของเลือก (a) รับ evidence pack ภายใน หรือ (b) จ้างสอบทานภายนอกก่อน broadcast
- ก่อนขอ gate รอบสุดท้าย เจอ+แก้ 5 จุดจริง (audit .env/สคริปต์กับ mainnet จริง): (1) `POLYGON_RPC_URL` ชี้ endpoint ที่ตายแล้ว (polygon-rpc.com → 401 tenant disabled) → เปลี่ยนเป็น `https://polygon-bor-rpc.publicnode.com` (ทดสอบ chainId 137 ได้) ทั้ง `.env` + default ใน `anchor.ts`/ps1/.env.example; (2) `ANCHOR_OWNER` ไม่ได้ตั้ง → deploy anchor จะตั้ง owner=deployer แล้วโหนดจะ anchor ไม่ได้ → ตั้งเป็นกระเป๋าโหนด และซ้อมบน anvil-137 (owner() อ่านกลับตรง); (3) `ANCHOR_CONTRACT_ADDRESS` เก่า (0x54E1…) บน mainnet ไม่มีโค้ด → เคลียร์ (ตั้งใหม่ตอน P5); (4) ที่อยู่เก่า `0xc440…4125` **ถือ 9.694 POL บน mainnet** → owner action O1b (ย้ายออก) + **O2b** `TEAM_VESTING_ADDRESS` ต้องเปลี่ยนเป็นกระเป๋าใหม่ก่อน deploy core; (5) เตรียม `QUIZ_ANSWER_INDEX` (ใช้ค่าจาก bank เองของ w2-000001) + `QUIZ_ANSWER_SALT` (สุ่ม 32 bytes, ไม่พิมพ์/ไม่ commit) + เพิ่มสคริปต์ gated `deploy-mainnet-quizset.ps1` — mainnet simulation ด้วย .env จริง = SIMULATION COMPLETE (ไม่ broadcast); backend re-gate หลังแตะโค้ด: typecheck 0 · 293/293 · E2E รอบสุดท้ายก่อน gate บน tree ปัจจุบัน: **61/61, exit 0** (stamp `20261019-143534`)

## 2026-10-19 (evening) — UX แบรนด์ทอง + sign-in ถาวร (visuals fixed) + Google client audit (owner gate)

- ธีมทอง "สบายตา" ทั้งแอพ + explorer web: shared tokens เพิ่ม `accentSolid` `#F59E0B` (fill + ตัวอักษร navy ≈8:1), dark = navy โลโก้; mobile (ปุ่ม/chip/tab/ลิงก์/send/loading) + web 11 ไฟล์ (gold fill; ลิงก์โหมดสว่างคง amber-700 ตาม contrast) — ดีไซน์อนุมัติแล้ว: `docs/UI-BRAND-DESIGN.md` + `UI-BRAND-MOCKUP.html`.
- Sign-in เป็นหน้าแรกถาวรทุกโหมด: gate `Stack.Protected` (แก้เว็บ fail-open) · navy เสมอ · ชิป ไทย/EN · ปุ่มทอง · ผู้ใช้ทั่วไปไม่เห็นช่องกรอก Client ID (เหลือเฉพาะ dev).
- Bake Client ID: `eas.json` preview+production `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (ค่าเดียวกับ `.env`, ค่าสาธารณะ) — APK เก่าขึ้น "not configured" เพราะ `.env` ถูก gitignore; `resolveGoogleClientId()` เพิ่ม timeout 800ms กัน expo-sqlite worker ค้างบนเว็บ (unit tests ครอบ).
- **แก้ sign-in visuals (feedback เจ้าของ)**: `ImageBackground` บน RNW วางเลเยอร์รูปที่ natural size (1290×2796) → บนจอกว้างถูกครอป/รูปไม่ถูกวาด ⇒ เปลี่ยนเป็น `Image` absolute-fill (พื้น navy + เรืองทองนุ่มจาก `signin-bg.png`; generator เพิ่ม `GLOW` + `showMark:false`) และ **โลโก้ภาพจริง `assets/mark.png`** (512 โปร่งใส, ไฟล์ใหม่) เหนือชื่อแอป; ไฟล์แบรนด์อื่นทุกตัว byte-identical (sha256 ก่อน/หลัง); ลบ `assets/icon.png` เดิม (ไม่มีผู้ใช้); ยืนยันผลด้วย screenshot พรีวิวจริง (โลโก้ + glow แสดง, ไม่มี overlay error).
- **Google client-ID audit (หลักฐานจริง)**: console มี client เดียว = type **Android** (package `com.yuri1921.nexusarchitect` + SHA-1 debug keystore ที่ตรงกับ APK v1.0.1) — ค่าที่ bake **ไม่ได้พิมพ์ผิด**: loopback `http://localhost:8081` → "The loopback flow has been blocked"; https อื่น → `redirect_uri_mismatch`; reverse-client scheme → "Custom URI scheme is not enabled for your Android client" ⇒ เว็บต้องมี **Web application client** ใหม่ และมือถือต้องติ๊ก **Enable custom URI scheme**. คู่มือ owner: `docs/GOOGLE-SIGNIN-SETUP.md`.
- Gates รอบนี้: `pnpm typecheck` 0 (7 tasks) · `pnpm lint` 0 · `pnpm test` 0 (7 tasks; mobile 185/185 ตรงรันสด, backend 293/293 จาก run เดียวกัน).
- ค้างรอ owner: (A) สร้าง Web client (localhost:8081 + โดเมน prod) ส่ง ID มา rebake, (B) ติ๊ก Enable custom URI scheme → probe + ปรับ native redirect + rebuild APK.

## 2026-10-19 (night) — Google Sign-In ปลดล็อกครบ: เว็บผ่านจริง + native พร้อม rebuild

- Owner ทำครบ: สร้าง **Web application client** (`87148179267-mtdqb71312vhe52oplho781733rbd4oa…`) + เปิด **"Enable custom URI scheme"** ให้ Android client; เปลี่ยนชื่อ client ทั้ง 2 เป็น "Nexus Architect" (ชื่อ consent brand บนหน้า Google ยังเป็น "Nex32" — อยู่ที่ Branding → App name).
- Probe จากเบราว์เซอร์จริง 4 ตัว: P1 web+`localhost:8081` → ถึงหน้า sign-in (loopback ไม่ block แล้ว) · P2 android+`com.googleusercontent.apps.<id>:/oauth2redirect` → ผ่าน · P3 android+`com.yuri1921.nexusarchitect:/oauth2redirect` → ผ่าน · P4 `nex32://` → policy block (scheme ต้องมีจุด).
- Rebake: `eas.json` (preview+production) web var = web client ใหม่ + เพิ่ม `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`; `.env` + `.env.example` ตรงกัน; `app.json` scheme = `["nex32", "com.googleusercontent.apps.87148179267-edb2bou98lsdg0o8k9l1ic4ojpp9futa"]`; สคริปต์เช็ค 4 จุด = `ALL CHECKS PASSED`.
- โค้ด: `envGoogleClientId(platform)` / `resolveGoogleClientId(platform)` แยก web/native (ไฟล์ google-client-id ยัง node-safe ไม่มี import react-native) + `nativeGoogleRedirectUri()` pure function + `google-sign-in.ts` เลือก redirect ตาม `Platform.OS`; เทสต์ใหม่ 3 ตัว.
- ทดสอบจริงบนพรีวิว: รีสตาร์ท dev server (`.env` ต้อง restart ถึงจะ inline ใหม่) → กดปุ่ม → popup เปิดด้วย client_id ใหม่ + `redirect_uri=http://localhost:8081` + PKCE S256 + state, หน้า sign-in ของ Google ยอมรับ → รอ owner กรอกบัญชีเพื่อจบ flow (ถ้าโดน "Access blocked" ต้องเพิ่มบัญชีใน Test users).
- Gates: mobile tests **188/188** · mobile typecheck 0 · repo lint 0.
- เหลือ: rebuild APK เพื่อทดสอบ native redirect บนเครื่องจริง.

### แก้ web flow: implicit token (หลังเจอ 400 จาก token endpoint)

- หลักฐานจาก network body: `POST https://oauth2.googleapis.com/token` → `400 {"error":"invalid_request","error_description":"client_secret is missing."}` (4 ครั้ง) — Google Web-application client เป็น confidential client, SPA แลก code แบบ secretless ไม่ได้
- แก้: เว็บใช้ `response_type=token` (implicit) อ่าน `access_token` จาก fragment + userinfo; native คง authorization-code + PKCE; เพิ่ม `google-auth-response.ts` (pure helpers) + 6 tests
- ผลจริง: ล็อกอิน `tanayut0108@gmail.com` สำเร็จ → main app; `userinfo` 200, ไม่มี POST ไป token endpoint; reload แล้วยังล็อกอิน (session persist)
- Gates: mobile **194/194** · typecheck 0 · lint 0
