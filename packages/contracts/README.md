# Nexus contracts

Solidity 0.8.24 contracts for NEX mining, impact treasury, quarterly team
vesting, milestone anchoring, and the on-chain quiz set.

Target network: **Polygon PoS mainnet — chainId 137**. Every constructor and
state-changing entry point refuses any other chain with `ChainMismatch()`.
There is no testnet path in this package; local work uses Anvil started with
`--chain-id 137` so the very same guards and deploy scripts are exercised.

## Commands

```bash
forge build
forge test -vvv
forge test --match-contract TokenomicsFuzzTest -vv   # §4 tokenomics properties
forge coverage --ir-minimum --report summary
```

`foundry.toml` sets `fuzz.runs = 256`. The tokenomics fuzz suite covers the
1,000-block halving schedule, the 2,100,000 NEX Genesis cap, the 10% / 40% / 60%
split, and the rule that integer-division dust goes to the treasury.

## Environment

Copy `.env.example` to an ignored `.env` and fill it there. Never commit a
private key, mnemonic, API key, answer salt, or answer index.

| Variable | Purpose |
|---|---|
| `POLYGON_RPC_URL` | Polygon mainnet JSON-RPC endpoint (or `http://127.0.0.1:8545` for Anvil) |
| `PRIVATE_KEY` | Deployer/anchor key — a freshly rotated mainnet key, never one exposed in Git history |
| `TEAM_ADDRESS` | Beneficiary of the 20% `TeamVesting` allocation |
| `ANCHOR_OWNER` | Optional owner for `MilestoneAnchor` (defaults to the deployer) |
| `ETHERSCAN_API_KEY` | Optional Polygonscan key for `--verify` |
| `QUIZ_ANSWER_INDEX`, `QUIZ_ANSWER_SALT` | Secrets used to build the quiz commitment — never written to a tracked file |
| `QUIZ_REGISTRY`, `QUIZ_SET_ID`, `QUIZ_SET_FILE` | Optional quiz address/set/file overrides |

## Local dry run (Anvil, chainId 137)

Run the full Genesis end-to-end proof (deploy → commit problem → 3 miners
submit → close → wei-exact balance checks). The script starts its own Anvil:

```bash
bash script/local-e2e.sh
```

Or drive the deploy scripts by hand against an Anvil already running with the
mainnet chain id:

```bash
anvil --chain-id 137
# in a second shell, from packages/contracts:
export POLYGON_RPC_URL=http://127.0.0.1:8545
export PRIVATE_KEY=<anvil dev key printed at startup — local only>
export TEAM_ADDRESS=<anvil dev address>
forge script script/Deploy.s.sol:Deploy --rpc-url "$POLYGON_RPC_URL" --broadcast
```

`script/Deploy.s.sol` and every other deploy/quiz script contain
`require(block.chainid == 137, "Mainnet only")`, so a wrong `--chain-id` fails
before any transaction is signed. `DeployLocal.s.sol` and
`DeployMilestoneAnchorLocal.s.sol` are thin local entry points and enforce the
same 137 guard; they are not a separate testnet path.

`script/local-e2e.sh` writes a `LOCAL-ANVIL-ONLY.txt` marker into
`broadcast/Deploy.s.sol/137/` so local addresses can never be mistaken for a
real deployment. Delete that folder before recording a mainnet deployment.

## Mainnet deployment

Prerequisites (AGENTS.md §6 and §9):

1. Security audit passed and **all** keys rotated; the deployer key has never
   appeared in Git history.
2. Deployer funded with enough POL for gas (simulate first — never guess).
3. Owner approval for this specific broadcast.
4. Optional: `POLYGONSCAN_API_KEY` for source verification.

```bash
cd packages/contracts
cp .env.example .env    # fill PRIVATE_KEY, TEAM_ADDRESS, POLYGON_RPC_URL

# 1) Core stack: NexToken, ImpactTreasury, NexusMining, TeamVesting
#    (grants MINTER_ROLE to NexusMining and funds TeamVesting once)
forge script script/Deploy.s.sol:Deploy \
  --rpc-url "$POLYGON_RPC_URL" --broadcast --slow \
  --verify --etherscan-api-key "$ETHERSCAN_API_KEY"

# 2) Milestone anchor (owner = anchor node wallet by default)
forge script script/DeployMilestoneAnchor.s.sol:DeployMilestoneAnchor \
  --rpc-url "$POLYGON_RPC_URL" --broadcast --slow \
  --verify --etherscan-api-key "$ETHERSCAN_API_KEY"

# 3) Quiz registry: publishes set 1 + one item
forge script script/DeployQuizQuestionSet.s.sol:DeployQuizQuestionSet \
  --rpc-url "$POLYGON_RPC_URL" --broadcast --slow \
  --verify --etherscan-api-key "$ETHERSCAN_API_KEY"

# 4) Optional: store another item into the existing registry
QUIZ_REGISTRY=<address> forge script script/StoreQuizItem.s.sol:StoreQuizItem \
  --rpc-url "$POLYGON_RPC_URL" --broadcast --slow

# 5) Reveal the committed answer (same index + salt used in step 3)
QUIZ_REGISTRY=<address> forge script script/RevealQuizAnswer.s.sol:RevealQuizAnswer \
  --rpc-url "$POLYGON_RPC_URL" --broadcast --slow
```

Always simulate first: run the same command **without** `--broadcast` and read
the gas estimate. Deployment order matters — steps 1–3 are independent scripts,
but step 5 needs the registry from step 3 and the same commitment preimage.

After a real broadcast, record addresses and tx hashes in
`deployments/mainnet.json` following `deployments/README.md`. Do not invent
addresses and do not write them before the transaction exists. Then point the
backend/mobile env at the new addresses (`ANCHOR_CONTRACT_ADDRESS`, quiz
registry, etc.) — those packages are updated separately.

`script/mainnet-finish-quiz.sh` wraps the store + reveal + read-back flow for an
already-published registry (requires `QUIZ_REGISTRY`, `POLYGON_RPC_URL`, and the
quiz secrets in `.env`; it refuses any RPC whose chain id is not 137).

## Contracts

- `NexToken` — ERC20 capped at 21,000,000 NEX, `MINTER_ROLE` held by mining,
  pausable transfers/mints.
- `NexusMining` — commit/reveal mining for the Genesis Era (blocks 1–10,000),
  impact-first reward split, per-block push payments.
- `ImpactTreasury` — 30-day community proposals with impact funding.
- `TeamVesting` — 20% allocation, 13 equal quarterly installments.
- `MilestoneAnchor` — quiz-chain milestone hashes (one per 1,000 blocks).
- `QuizQuestionSet` — bank root + bilingual items + salted answer commitments.

All state-changing contracts use `Ownable2Step` + `Pausable`; external token
transfers use `SafeERC20` and checks-effects-interactions. `NexusMining`,
`QuizQuestionSet`, and `ImpactTreasury` also use `ReentrancyGuard` where value
moves. Pause/unpause paths are chain-guarded so a signature produced on a fork
or foreign chain cannot flip the kill switch.

## Tests

```bash
forge test
forge test --match-contract ContractsTest -vvvv
forge test --match-contract TokenomicsFuzzTest -vv
```

All tests run under `vm.chainId(137)`. `testContractsRefuseNonMainnetDeployment`
proves every constructor rejects a foreign chain.
