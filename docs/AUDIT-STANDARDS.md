# Standards audit — vs international practice & top-10 crypto projects (2026-10-16)

Method: two read-only subagent audits (explorer conventions; contracts/wallet).
Legend: OK = meets standard · PARTIAL = present but incomplete · MISSING =
absent · N/A = not applicable **with reason** (quiz-chain is not an EVM chain).

## A. Explorer (Etherscan/PolygonScan/Blockscout/Solscan conventions)

| Area | Verdict | Evidence | Action |
|---|---|---|---|
| Address page exists | PARTIAL | `address/[addr]/page.tsx` quiz-only | P2: add NEX balance + history via Amoy RPC |
| EIP-55 checksum display | MISSING | `shell.tsx:117-130` lowercases | P1: checksum display, keep lowercase URLs |
| Native/token balances, holdings | MISSING | no `getBalance` anywhere | P2: Amoy RPC read-only calls |
| Address tx list | PARTIAL | quiz answers only; `RemoteApiAdapter.getAddressHistory()` returns `[]` | P1: wire node answers |
| Tx page `tx/[hash]` + status/gas/nonce | MISSING | search dead-ends at `notFound` | P1: new route, Amoy data for anchor txs |
| Input decode / logs | MISSING | no decode matches in `src` | P2: ABI decode via `packages/contracts` |
| Block miner/validator | PARTIAL | miner often literal `"scheduler"` | OK-by-design: quiz identity, label it |
| Gas used/limit, burnt | N/A | quiz blocks have no gas | reason: no EVM execution on quiz chain |
| Block rewards card | PARTIAL | scheduled Genesis split shown | OK: our native reward concept |
| Contract verification tab | MISSING | only static 6-row list | P2: link Sourcify/PolygonScan per address |
| Search exact | OK | SearchBox + Ctrl+K palette | — |
| ENS / token-name search | N/A | — | reason: no naming registry on quiz chain |
| API custom read-only | OK | catch-all route, 12-function budget | — |
| Etherscan-compatible API | MISSING | no `module=account` etc. | P3 |
| Testnet labeling | OK | amber banner EN+TH | — |
| `amoyAddressUrl/amoyTxUrl` dead code | MISSING (wiring) | zero imports in `app/**` | P1 quick win: "View on Polygonscan" links |

## B. Contracts / wallet / backend

| # | Finding | Severity | Status / Fix |
|---|---|---|---|
| B1 | `pause()` is no-op on transfers (no `ERC20Pausable`) — `NexToken.sol:13,33-40` | Critical | **FIXED** — inherits `ERC20Pausable`, `_update` override enforces `whenNotPaused`; regression test `testPauseBlocksTransfers` |
| B2 | Commit-reveal front-runnable + salt never verified — `NexusMining.sol:67,109` | Critical | **FIXED** — problem commits `keccak256(abi.encode(height, answerPlain, salt))`; miners commit `keccak256(abi.encode(height, msg.sender, answerPlain, minerSalt))`; `closeBlock` re-derives problem + every miner commitment on-chain; copy/brute-force/replay tests added |
| B3 | Token/mining/treasury/vesting deployable to mainnet (no chainid guard) | High | open — `AMOY_CHAIN_ID` guard planned |
| B4 | Backend RPC guard bypassable (regex only), no `chain.id` assert | High | open — assert `80002` before send/read |
| B5 | `ImpactTreasury.vote()` emits no event | Medium | open — emit `VoteCast` |
| B6 | Indexer is file-only; `blocks/proposals` ship empty | Medium | open — viem event watcher (ADR) |
| B7 | Wallet `confirm2` skips validation → uncaught throw | Medium | **FIXED** — `resolveConfirmedWallet` re-validates + canonicalizes; input locked while confirming; 5 tests |
| B8 | No zero-address checks on 3 constructors | Low→Medium | open |
| B9 | O(n²) duplicate-miner scan | Minor | open |
| B10 | Single-EOA ownership, no timelock/quorum | By design (testnet) | document + Safe multisig runbook pre-mainnet |
| B11 | Immutable = no upgrade path | By design | document redeploy-only posture |

OK as-is: ERC-20 surface, Ownable2Step everywhere, ReentrancyGuard + checks-effects-interactions, QuizQuestionSet commit-reveal (template), EIP-55 impl, SecureStore isolation, Amoy guards on anchor/quiz contracts.

## C. Priority order for testnet-90%
P0: ~~B1, B2 (+ wallet B7)~~ — **all fixed 2026-10-16** (forge 45 pass incl. 2 new anti-front-run/anti-pause tests; mobile 153 pass). P1: B3, B4, EIP-55 display, tx page, address history wiring, Polygonscan links. P2: balances, decode, verify tab, indexer watcher. Documented-only: B10, B11, N/A rows above.
