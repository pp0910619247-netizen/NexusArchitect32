# DECISIONS — NexusArchitect32

> Source of truth log. AGENTS.md wins over MASTER PROMPT on conflict (C1).

## D1 — Source of truth: monorepo
- Date: 2026-10-15
- Decision: `D:\nex3.2` is the sole source of truth.
- Rationale: only copy with git history (3 commits), full packages (mobile, nex32scan, backend, contracts, indexer, shared), build artifacts, POL-GRANT docs.
- Rejected: `C:\Users\tanay\Desktop\nex32` (no .git, subset), `C:\Users\tanay\Desktop\nex32scan` (Oct 8 snapshot, explorer-only).
- Action: do not develop in Desktop copies. If backup needed, `xcopy` from monorepo outward only.

## D2 — AGENTS.md vs MASTER PROMPT
- AGENTS.md §8 requires 5-line plan + confirmation before writing code; MASTER C10 asks autonomous.
- Decision: follow AGENTS.md (C1). PHASE 1 is read-only audit so no confirmation needed. Code changes in PHASE 2+ will present 5-line plan per task.
- AGENTS.md §3 forbids folders outside prescribed structure. `docs/` is used because MASTER mandates `docs/AUDIT_REPORT.md`, `docs/DECISIONS.md`, `docs/ASSUMPTIONS.md`, `docs/MIGRATION.md`. Interpreted as documentation exception, not product code. Recorded here.

## D3 — Testnet only
- Chain: Polygon Amoy chainId 80002 only. No mainnet code/config. Explorer read-only, holds no keys.

## D4 — Tokenomics locked
- No changes to `packages/shared` tokenomics constants or `rewards.ts` without ADR + full tests (C3).

## D5 — nodeLinker back to pnpm default (isolated)
- Date: 2026-10-15
- Decision: removed `nodeLinker: hoisted` override from `pnpm-workspace.yaml` (kept `allowBuilds` for esbuild/protobufjs/sharp/onnxruntime).
- Rationale: hoisted layout placed mobile's `react@19.2.3` at repo root while `styled-jsx` nested `react@18.3.1`, crashing Next 14 prerender (`useContext` null on `/404`, `/500`). Isolated layout gives each workspace its own React. Reversible; if Android `.cxx` paths exceed Windows limits later, revisit with ADR.
- Verified: `pnpm build` 4/4 green after reinstall.

## D6 — Mainnet target: Polygon PoS chain 137 (supersedes D3)
- Date: 2026-10-19
- Decision: the launch target is Polygon PoS mainnet (chainId 137). D3 (“testnet only”) is retired: every Amoy config/path was swept out; the explorer registry uses `MAINNET_DEPLOYMENTS` and stays empty (honest pending) until the real deploy — no placeholder addresses anywhere.
- Enforcement: the dry-run chain is `anvil --chain-id 137` so mainnet-requiring deploy scripts run unchanged; every anchor send/read asserts the RPC reports chainId 137 (URL blocklist is only the first gate).
- Guard: CI step “mainnet-only guard” fails on Amoy/80002 patterns in shippable code (libs/docs/tests/historical deployment records allowlisted).

## D7 — Real broadcasts need two owner gates
- Date: 2026-10-19
- Decision: every deploy/rehearse script simulates by default; broadcasting to a public RPC requires `-Broadcast` AND `APPROVED_MAINNET=YES` in the same session (per-instance owner approval).
- Owner actions and funding math live in `docs/OWNER-GATE-PACK.md`; runbook in `docs/DEPLOY-MAINNET-RUNBOOK.md`.

## D8 — Signed explorer snapshots (ed25519), fail-closed
- Date: 2026-10-19
- Decision: `chain:export` signs when `SNAPSHOT_SIGNING_KEY` is set; the signature covers the canonical fields (latestBlockHeight, impactTreasuryWei, blocks, proposals, quizBlocks). Derived fields (exportedAt, status, recentAnswers) stay unsigned on purpose and are recomputed by the explorer.
- Behavior: any snapshot carrying signature fields is verified; verification failure drops the payload to the empty snapshot (page never crashes) and logs a warning. Unsigned legacy snapshots keep working. An invalid configured key fails loud.
- Evidence: E2E step 9-12 (independent verify + runtime tamper rejection in baked and file modes).

## D9 — Mining node entry point
- Date: 2026-10-19
- Decision: the quiz mining node is `packages/backend/dist/chain/node.js`. `dist/server.js` is the problem-bank API and never starts the chain (openHeight stays 0 there). Scripts/harness pin the chain entry explicitly; recorded in `docs/E2E-DRYRUN.md`.
