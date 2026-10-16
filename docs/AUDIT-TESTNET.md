# Pre-testnet security & gap audit — 2026-10-16

Scope: testnet (Polygon Amoy) + local. Evidence-first; every claim cites a file.

## 1. Secrets — CLEAN
- No `.env` / `.env.local` tracked (`git ls-files` empty for both).
- No `sk-ant-` / `AIzaSy` / `sk-proj-` / `ghp_` strings under `packages/`.
- `packages/contracts/.env.example` holds placeholders only (`PRIVATE_KEY=` empty).
- Mobile keys live in SecureStore (`api-key-*`, `nexus_auth_user`, `nexus_google_user`); model picks in SQLite. Nothing in logs.

## 2. Dependencies (`pnpm audit`, 52 findings)
| Finding | Verdict for testnet |
|---|---|
| tinypool ≤2.1.0 RCE (CVE-2026-104848, CVSS 9.5) — installed 1.1.1, **same spread pattern verified** at `node_modules/.pnpm/tinypool@1.1.1/.../dist/index.js:509-514,546-550` | dev-pipeline only (vitest workers). Exploitable only with a prototype-pollution primitive in the tree. Shipped APK / Next server do **not** contain tinypool. Accepted risk for testnet; fix = vitest upgrade post-testnet. |
| Next.js RCE Windows-hosted + AVIF image-opt (critical) | **Not exploitable here**: deploy target is Vercel (Linux, `vercel.json`), no custom `images` config (no AVIF), PNG logo only. Upgrade Next 14→15 tracked post-testnet (breaking). |
| Next.js SSRF/DoS highs | Same deployment reasoning; explorer is read-only, no Server Actions, no rewrites with attacker hostnames. |
| protobufjs RCE + DoS (via onnxruntime-web ← @xenova/transformers, mobile) | App parses only its own bundled model files, never user-supplied protos. Low exploitability on-device; pin/upgrade post-testnet. |
| sharp/libvips/libheif/librsvg highs (via transformers) | Node-side build dep; not shipped in the RN bundle (Metro excludes node-only `sharp`). |
| node-forge / braces (no patch) / source-map-js / shell-quote | Dev-tooling only (Expo CLI, Tailwind, vitest). Not shipped. |
| postcss ≤8.5.17 file-read/traversal | Build-time CSS only. Patch to ≥8.5.18 post-testnet. |

## 3. Chain guards — PASS
- Deploy scripts `require(block.chainid == 80002)` (`Deploy.s.sol:15`, `DeployMilestoneAnchor.s.sol:15`, quiz scripts).
- `MilestoneAnchor` binds `chainIdBound` at construction, reverts otherwise.
- Backend `anchor.ts:68` rejects `*mainnet*` RPC substrings; key memory-only.
- Indexer has **no RPC client** (file snapshot + quiz bridge) — nothing to mis-point at mainnet.
- Mobile mining talks HTTP to the quiz node; the app holds no private keys (AGENTS.md §6).

## 4. Answer protection — PASS
- `POST /api/answer` silent-accept (`accepted:true`, no `correct`) — `server.ts:146`.
- Counters count sealed blocks only (`quiz-chain.ts:136`).
- Mobile client honors oracle-closed contract (`AnswerOutcome {ok:true}`).
- `toPublic()` strips answers; holdout never published.

## 5. Gaps before testnet run (owner actions)
1. Faucet POL for the deployer wallet (Amoy) — deploy scripts ready, funds missing.
2. Rotate the previously exposed anchor key; it now lives only in local `.env`.
3. Set `EXPO_PUBLIC_QUIZ_CHAIN_URL` + Google Client ID in the test build.
4. Post-testnet (not blockers): Next 14→15, vitest+tinypool, protobufjs/onnx pin, postcss bump, Slither re-run.
