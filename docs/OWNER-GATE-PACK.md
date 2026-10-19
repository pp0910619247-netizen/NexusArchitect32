# OWNER GATE PACK — Polygon mainnet deploy (chain 137)

> Prepared 2026-10-19 by the agent team. Everything below is verified by the
> dry-run rehearsal: `docs/E2E-DRYRUN.md` (61/61 checks, exit 0).
> **No mainnet transaction will be sent until the owner completes O1a/O1b/O2/O2b
> (O3/O4 are conveniences) and explicitly approves (O5).** Deploy scripts refuse
> to broadcast without `-Broadcast` **and** `APPROVED_MAINNET=YES` (per-instance
> approval).

## Ready state (verified)

- Contracts: chain-137 sweep done; `forge test` 59/59; deploy scripts verified
  by real `--broadcast` runs on anvil-137 (same bytecode, same EVM).
- Backend: 293/293 tests; anchor guard asserts chainId 137 on every send/read;
  signed snapshot export wired (`SNAPSHOT_SIGNING_KEY`, ed25519).
- Web/indexer: signed snapshot verify (async noble v3); tampered snapshots are
  rejected and served as empty (proven at runtime in the dry-run).
- Security: gitleaks history scan 327→0 hits (scoped allowlist); slither 26
  contracts, 0 High; keys rotated 2026-10-19.
- Dry-run: full circle green on anvil chain 137 (deploys → mining → injections →
  restart → anchor tx → signed snapshot → bake → web → tamper rejection).
- Env prep (2026-10-19, secrets stay in `packages/backend/.env` only): dead RPC
  replaced; `ANCHOR_OWNER` = node wallet (rehearsed on anvil-137: `owner()` read
  back OK); `QUIZ_ANSWER_INDEX` = the bank's own `answerIndex` for w2-000001;
  `QUIZ_ANSWER_SALT` = fresh 32 random bytes (never printed/committed); stale
  `ANCHOR_CONTRACT_ADDRESS` cleared (it has no code on mainnet). Quizset deploy
  simulated against mainnet: **SIMULATION COMPLETE, no broadcast**.

## Owner actions (in order)

### O1a — Revoke the old Alchemy Amoy key (5 min)
The Alchemy key leaked in commit `ace9bc1f` (`verify-oct12.ps1`) is still in the
git history and must be considered public. Revoke/rotate it in the Alchemy
dashboard (Apps → key → Regenerate). If history-rewrite is ever done, this key
must already be dead.

### O1b — The old address holds real funds (check done, action needed)
Old address `0xc440a6d5a28eBF685E085ED6716dcFF17e074125` (leaked-key address from
the initial commit) is treated as compromised forever. **Checked 2026-10-19: it
holds 9.694 POL on Polygon mainnet** (read-only `cast balance`, recorded in the
logs). Move that POL to a wallet whose key you control — soon, because any copy
of the leaked key can move it too. It must also never be used as the vesting
recipient (see O2b).

New wallets were generated for this launch and were never committed:
- deployer: `0x5605b5cdA64A248a150CBEaA0158F52a79bEd837`
- anchor (node signer): `0x746356f8a7B298A3905468417741C02eA434Ef76`
(private keys live only in `packages/backend/.env`, gitignored)

### O2 — Fund the two wallets on Polygon mainnet (POL)
Measured gas from the dry-run (see `docs/E2E-DRYRUN.md`):

| Item | gasUsed | needed @30 gwei | @60 gwei | @100 gwei |
|------|---------|-----------------|----------|-----------|
| Full deploy set (core+anchor+quizset) | 7,678,772 | 0.23 POL | 0.46 POL | 0.77 POL |
| One `recordMilestone` | 163,825 | 0.005 POL | 0.010 POL | 0.016 POL |
| Milestones / year (60 s blocks) | ~86M | 2.6 POL | 5.2 POL | 8.6 POL |

**Recommended:**
- deployer `0x5605…bEd837`: **1.5 POL** (one deploy set even at 100 gwei + retry buffer)
- anchor `0x7463…4Ef76`: **15 POL** (≈2–6 years of automatic milestones depending
  on gas price; top-up policy: alert below 5 POL)

### O2b — Give a new TEAM_VESTING_ADDRESS (blocks the core deploy)
`packages/backend/.env` currently has
`TEAM_VESTING_ADDRESS=0xc440a6d5a28eBF685E085ED6716dcFF17e074125` — the
compromised address above. The core deploy would vest the team allocation to it.
Reply with a fresh Polygon address you control (hardware wallet / multisig
recommended); it goes into `.env` before the run.

### RPC note
`POLYGON_RPC_URL` pointed at `https://polygon-rpc.com`, which now answers
`401 tenant disabled`. Replaced 2026-10-19 with the tested public endpoint
`https://polygon-bor-rpc.publicnode.com` (`.env` + all script defaults). If you
want your own paid endpoint (e.g. a fresh Alchemy key after O1a), send the URL
and it is a one-line swap before the run.

### O3 — Polygonscan API key
Create a free key at polygonscan.com → paste into
`packages/backend/.env` as `POLYGONSCAN_API_KEY=…` (do not send it in chat).
Needed for contract verification right after deploy.

### O4 — Vercel env for the web (nex32scan)
Set in the Vercel project (Production + Preview):
`NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY = a967573684250ac7a579722fd8264fb59f0d55840b612d99c6a378f9836fb0f8`
(the public half of the snapshot signing key; without it the site treats signed
snapshots as invalid and serves the empty state).

### Audit note (AGENTS.md §9)
Internal security work is complete: gitleaks history 327→0, Slither 26 contracts /
0 High (all findings triaged), tokenomics fuzz, 642 JS tests + 59 forge tests, and
the full-circle dry-run (61/61). AGENTS.md §9 additionally asks for an
expert/human security audit before a real mainnet deploy. **No third-party audit
has been commissioned.** Decide together with the approval:
  - (a) accept the internal evidence pack as the audit for this launch (fast), or
  - (b) commission an external audit first (deploy stays gated until it passes).

### O5 — Explicit approval
Reply exactly: **“อนุมัติ mainnet — deploy ได้”** (or “approved — deploy”).
That authorizes *this instance* of the deploy run only.

## After approval — what runs (P5, in order)

1. Preflight: `docs/DEPLOY-MAINNET-RUNBOOK.md` — clean `packages/contracts/broadcast/**`,
   confirm chainId 137 via RPC, `check-mainnet-funds.ps1` shows both balances.
2. Core: `deploy-mainnet-core.ps1 -Broadcast` (simulates first; then broadcasts
   with `--slow`, one tx at a time).
3. Anchor: `deploy-mainnet-anchor.ps1 -Broadcast` (owner = node wallet `0x7463…4Ef76`).
4. Quiz set: `deploy-mainnet-quizset.ps1 -Broadcast` (env prepared + rehearsed;
   mainnet simulation already reaches “SIMULATION COMPLETE”).
5. Verify: Polygonscan verify for every address (needs O3).
6. Record: create `packages/contracts/deployments/mainnet.json` (schema in
   `deployments/README.md`), update `packages/backend/.env`
   (`ANCHOR_CONTRACT_ADDRESS`), fill `apps/nex32scan/src/lib/chain-contracts.ts`
   `MAINNET_DEPLOYMENTS`, refresh web copy (“contracts pending” → live).
7. Snapshot + explorer: `chain:export` (signed) → bake → push web repo
   (auto-deploy) → smoke the live site (`/api/explorer` height matches).
8. Anchor smoke on mainnet: one real `recordMilestone(949000)` from the node
   wallet, read back.
9. Tag `v1.0.0-mainnet`; append PROGRESS/DECISIONS.
10. Rollback: contracts are owner-controlled (pause on anchor); the node’s
    `ANCHOR_CONTRACT_ADDRESS` can be repointed; no upgrade proxies are used.

## Will NOT happen without O5

- No `--broadcast` to a public RPC, no `APPROVED_MAINNET=YES`, no funding moves,
  no pushing the web repo (the live site keeps its current snapshot until the
  approved bake).
