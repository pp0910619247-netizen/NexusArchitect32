# @nexus/indexer

Stateless explorer data service. It reads immutable public Problem Bank YAML and an optional indexed-event snapshot supplied by a server-side chain event adapter. It never calls an RPC endpoint itself.

## Signed snapshots (Ed25519)

`FileEventAdapter.ts` exports `signSnapshot` / `verifySnapshot` for the explorer
snapshot pipeline:

- `signSnapshot(snapshot)` — reads the 32-byte private key from
  `SNAPSHOT_SIGNING_KEY` (64 hex chars), signs the canonical JSON of
  `latestBlockHeight`, `impactTreasuryWei`, `blocks`, `proposals`, `quizBlocks`,
  and returns the snapshot plus `signature`, `signedAt`, `publicKey`.
- `verifySnapshot(signed)` — reads the expected 32-byte public key from
  `NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY` (64 hex chars) and throws on a missing/
  malformed signature, a key mismatch, or any tampered field.

The private key belongs on the signing/export machine only — never in the web
build environment. `test/snapshot.test.ts` covers the roundtrip, tampering
(blocks + quizBlocks), key mismatch, and missing-env paths.

## Commands

```bash
pnpm --filter @nexus/indexer build
pnpm --filter @nexus/indexer test
```

Set `NEX_PROBLEM_BANK_ROOT` and, optionally, `NEX_INDEXED_EVENTS_FILE` in the deployment environment. Secrets and private Problem Bank files are never read by this package.
