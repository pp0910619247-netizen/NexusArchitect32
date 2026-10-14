# ASSUMPTIONS — PHASE 1 Audit

Recorded per C10 (proceed without asking, assumptions logged).

## A1 — Secrets not provided
- Owner inputs ([deployed URL] [contract addresses] [API budget] [expert reviewers] [timeline]) not in chat.
- Assumption: use values found in repo (`.env`, `deployments/amoy.json`, `amoy-contracts.ts`) as observed-only; never commit real keys.

## A2 — Health tooling
- `pnpm typecheck` run 2026-10-15: fails only in `@nexus/nex32scan` (missing `Card/Table/timeWords/fill/TimeWords/remoteApiUrl/runtimeRawJson`, missing `landing*`/`blocksPage` i18n keys, `@nexus/shared` resolution in `page.tsx/lib`). Other workspaces pass.
- Lighthouse / axe-core / bundle-size / coverage not run in PHASE 1 because nex32scan build is red and audit is read-only. Marked TODO in AUDIT_REPORT with reproduction commands.

## A3 — Mirror repo
- Separate `nex32scan` folder on Desktop treated as stale mirror (see DECISIONS.md D1). No separate git remote found for it in this session.

## A4 — Forge knowledge scope
- 12-discipline / 12,500-item plan (ALPHA→OMEGA) is future work. Current bank observed: world-v1 + world-v2 (~10k JSONL each) + 30 YAML problems. No new items generated in PHASE 1.

## A5 — No Harvard/endorsement naming
- Audit and future UI copy must use "ระดับ PhD qualifying examination ของมหาวิทยาลัยวิจัยชั้นนำ" (C8).

## A6 — Block cadence + build env (2026-10-15)
- `packages/backend` worktree uses ~60 s block cadence vs HEAD's 60 min comments. Untouched in this pass (no failing test depends on it); needs owner confirmation before PHASE 3.
- nex32scan `tsconfig.json` `typeRoots` extended with `../../node_modules/@types` (hoisted-compat, harmless under isolated layout).
- Root `@types/react/@types/react-dom/@types/node` removed (were uncommitted prior-session additions duplicating workspace deps).
