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
