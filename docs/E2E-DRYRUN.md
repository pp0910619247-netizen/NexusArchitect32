# E2E DRY-RUN REPORT — mainnet rehearsal on anvil chain 137

> Status: **PASS — 61/61 checks, exit 0** (last run 2026-10-19 14:15 local, stamp `20261019-141554`).
> Confirmed again on the final pre-gate tree (after the late ops hardening): stamp
> `20261019-143534`, 61/61, exit 0 — same harness, same result.
> Command: `powershell -NoProfile -ExecutionPolicy Bypass -File .\e2e-mainnet-dryrun.ps1`
> Logs + snapshots: `%TEMP%\nexus-e2e-<stamp>\` (kept for evidence; SUMMARY.txt inside).

## What this proves

One command rehearses the entire mainnet launch on a local chain that reports
**chainId 137**, so every guard, script and anchor path runs byte-for-byte the
same as on Polygon PoS mainnet — only the RPC differs:

| # | Step | Result |
|---|------|--------|
| 0 | Preflight: tools (anvil/forge/cast), ports cleared, `packages/contracts/broadcast` wiped (no forge resume) | ✓ |
| 1 | `anvil --chain-id 137`; `cast chain-id` = **137** | ✓ |
| 2 | `forge script --broadcast`: `Deploy.s.sol` (6 tx), `DeployMilestoneAnchor.s.sol` (1 tx), `DeployQuizQuestionSet.s.sol` (3 tx) — real deployments, addresses parsed from broadcast receipts | ✓ |
| 3-4 | Backend + indexer builds; quiz node (`dist/chain/node.js`) boot, block 1 open | ✓ |
| 5 | 4 miners × distinct choices → blocks #1-2 sealed with 4 answers each | ✓ |
| 6 | Injections: idempotent retry `200`, duplicate (different choice) `409`, 11th request `429` + `Retry-After: 52` (bucket 10/IP/60s) | ✓ |
| 7 | Node restart → height intact, `/api/verify` valid=True; rounds 3-4 → blocks #3-4 | ✓ |
| 7c | Every answered block: 4 answers, ≥1 correct, winner recorded | ✓ |
| 8 | `anchor:smoke` — real `recordMilestone` tx on chain 137 (anvil), read back `isAnchored(949000)=true` via `cast call` | ✓ |
| 9 | `chain:export` → snapshot with ed25519 `signature`/`publicKey`/`signedAt`; independent verify via `@nexus/indexer` (VERIFY_OK height=4 quizBlocks=4) | ✓ |
| 10 | Bake → `next build` → web serves **with the mining node stopped**: baked signed snapshot (4 blocks, 16 answers) via `/api/explorer`, `/th` renders 200 | ✓ |
| 11 | Tamper negative: `EXPLORER_RUNTIME_JSON` (height+1) → **0 blocks served**, server stderr shows `Rejected an invalid or tampered explorer snapshot — serving an empty snapshot: Error: Snapshot signature verification failed` | ✓ |
| 12 | File mode (`INDEXER_SNAPSHOT_PATH`, .env parked to reach the branch): tampered file → 0 blocks (branch really reads it); real signed file → 4 blocks | ✓ |

## Measured costs on this EVM (mainnet gas math input)

| Action | gasUsed | @30 gwei | @60 gwei | @100 gwei |
|--------|---------|----------|----------|-----------|
| Deploy all (core 4,026,938 + anchor 489,104 + quizset 3,162,730) | **7,678,772** | 0.230 POL | 0.461 POL | 0.768 POL |
| `recordMilestone` (one call, 6 args + event) | **163,825** | 0.0049 POL | 0.0098 POL | 0.0164 POL |

Milestone cadence at production defaults (60 s blocks): 1,000 blocks ≈ 16.7 h →
~525 milestones/year → **≈2.6 POL/yr @30 gwei, 5.2 @60, 8.6 @100**.

## Honest coverage notes

- **Live web against the node (hybrid/remote mode)** — proven incidentally: an
  early rehearsal (before the harness fixed empty-env semantics) served
  `/api/explorer` from the live node (13 blocks read over HTTP). The final
  harness tests the offline path on purpose (`node stopped`, snapshot-driven).
- **Milestone auto-anchor at height 1,000** is not reachable in a dev rehearsal
  (the bank tops out at 100,000 blocks; a run needs hours). The manual anchor
  path is E2E-proven (step 8); the node's anchor worker logic is covered by the
  backend suite (`milestoneAnchor.test.ts`, `anchor.test.ts`).
- **Peer sync / reorg** — covered by backend unit/integration tests, not live
  dual-node here.
- **Polygonscan verification** (`verify-mainnet-anchor.ps1`) — runs only against
  the real API key (owner item O3); script itself is the verified-simulation path.

## Operational notes baked into the harness (learned the hard way)

1. **Node entry point**: the mining node is `packages/backend/dist/chain/node.js`.
   `dist/server.js` is the problem-bank API — it registers the chain API plugin
   but never starts the chain (openHeight stays 0). The harness pins this.
2. **Answer rate limit** is 10 requests/IP/60 s → a 16-answer rehearsal must
   restart the node mid-run to reset the bucket (that restart doubles as the
   persistence test).
3. **Windows env quirk**: PowerShell cannot set an env var to `''` (it deletes
   it, and Next's `.env` refills it). To force "no remote", the harness points
   `QUIZ_CHAIN_API_URL` at a dead port instead.
4. **Process trees**: `cmd → pnpm → node` chains survive killing `cmd.exe`;
   teardown uses `taskkill /T /F`, otherwise the next server cannot bind and the
   caller's stdout pipe never closes.
5. **Next logs warnings to stderr** (`.log.err` files) — tamper assertions check
   both streams.
6. The harness restores every mutated file in `finally`: the baked
   `src/generated/explorer-snapshot.json` and the two nex32scan `.env` files.

## Reproduce

```powershell
cd D:\nex3.2
powershell -NoProfile -ExecutionPolicy Bypass -File .\e2e-mainnet-dryrun.ps1
# exit 0 = all green; artifacts under %TEMP%\nexus-e2e-<stamp>\
```
