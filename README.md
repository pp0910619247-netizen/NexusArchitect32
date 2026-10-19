# Nexus Architect (NEX)

Knowledge-Mining Blockchain + Personal AI Agent (Digital Twin) + Impact Treasury.

> **MAINNET** — Polygon PoS (chainId 137). Testnet is retired. A local dry-run chain
> (`anvil --chain-id 137`) satisfies the same chain-id checks, so every deploy command
> can be rehearsed before the real broadcast. See `AGENTS.md` for the rulebook and
> `docs/MAINNET-LAUNCH-PLAN.md` for the launch plan.

## Monorepo layout

```
nexus-architect/
├── apps/mobile/        # React Native (Expo) app
├── apps/nex32scan/     # Block Explorer (EN/TH)
├── packages/contracts/ # Solidity + Foundry tests
├── packages/backend/   # Problem Bank API + quiz-chain node + mainnet anchor
├── packages/indexer/   # Reads chain events / signed snapshots for the explorer
├── packages/shared/    # types, constants, i18n dictionaries
└── AGENTS.md
```

## Commands

| Command | Description |
| --- | --- |
| `pnpm install` | Install all workspace dependencies (see `AGENTS.md` §10 before running on the original build machine) |
| `pnpm build` | Build every package (Turborepo pipeline) |
| `pnpm typecheck` | `tsc --noEmit` across all packages |
| `pnpm test` | Run all Vitest suites |
| `pnpm test:coverage` | Run all suites and enforce each package's coverage thresholds |
| `cd packages/contracts && forge test` | Solidity suites (dev box: `C:\Users\tanay\.foundry\bin\forge.exe`) |

## Mainnet rehearsal (local, no funds)

1. `start_anvil_mainnet_dryrun.bat` — anvil on chainId 137
2. `deploy-mainnet-core.ps1` — simulation by default; `-Broadcast` only after owner approval (`AGENTS.md` §9)
3. `packages/contracts/script/local-e2e.sh` — full Genesis-era proof: deploy → commit → mine → claim → wei-exact reward check

## Packages

- [`packages/shared`](packages/shared/README.md) — tokenomics constants (bigint), domain types, EN/TH i18n.
- [`packages/backend`](packages/backend/README.md) — quiz-chain node, problem bank API, mainnet milestone anchor.
- [`packages/contracts`](packages/contracts/README.md) — NEX token, mining, treasury, vesting, milestone anchor, quiz set.
- [`packages/indexer`](packages/indexer/README.md) — explorer data adapters incl. Ed25519-signed snapshots.
- [`apps/nex32scan`](apps/nex32scan/README.md) — bilingual block explorer (Next.js).
- [`apps/mobile`](apps/mobile/README.md) — Expo app (mining, AI chat, memory book).
