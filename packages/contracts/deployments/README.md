# Deployment records

Public, key-free records of contract deployments. These files never contain
private keys, seeds, salts, or answer indices — only addresses, transaction
hashes, and block numbers.

| File | Network | Status |
|---|---|---|
| `amoy.json` | Polygon Amoy testnet (chainId 80002) | Historical record of the retired testnet deployment — do not edit. |
| `mainnet.json` | Polygon PoS mainnet (chainId 137) | **Not created yet.** It appears only after a real, owner-approved broadcast (see below). |

## Schema

```jsonc
{
  "network": "Polygon PoS mainnet",     // human-readable network name
  "chainId": 137,                        // must match the chain the txs were sent to
  "note": "…",                           // provenance note (no secrets)
  "deployedAt": "YYYY-MM-DD",            // date of the deployment run
  "deployer": "0x…",                     // public deployer address
  "contracts": [
    {
      "name": "NexToken",                // contract name as in src/
      "address": "0x…",                  // deployed address (checksummed or lowercase)
      "deployTx": "0x…",                 // deployment transaction hash
      "block": 12345678                  // block number, or null if not recorded
    }
  ],
  "setupCalls": [
    {
      "script": "Deploy.s.sol",          // script that made the call
      "contract": "NexToken",            // contract whose function was called
      "function": "grantRole(bytes32,address)",
      "tx": "0x…",                       // transaction hash, or null if not recorded
      "block": 12345678                  // block number, or null if not recorded
    }
  ]
}
```

`deployTx` / `tx` are the primary audit trail: anyone can fetch the receipt and
re-derive the address, so a record with a fake address is caught immediately.
**Never write an address that has not been broadcast to the target chain.**

## How to create `deployments/mainnet.json`

Only after the owner approves the broadcast (AGENTS.md §9) and keys are rotated
(§6):

1. Run the deploy scripts in order — see `../README.md` (“Mainnet deployment”).
   `--broadcast` writes `broadcast/<Script>.s.sol/137/run-latest.json`, which
   holds `contractAddress` and `hash` for every transaction.
2. Verify every contract on Polygonscan (`--verify`, or `forge verify-contract`).
3. Build the record from the broadcast artifacts, not from notes:

   ```bash
   # shell, from packages/contracts — prints the fields the schema needs
   node -e '
     const run = require("./broadcast/Deploy.s.sol/137/run-latest.json");
     for (const tx of run.transactions) {
       if (tx.contractName) {
         console.log(tx.contractName, tx.contractAddress, tx.hash, tx.blockNumber ?? null);
       }
     }
   '
   ```

   Repeat for `DeployMilestoneAnchor.s.sol/137` and
   `DeployQuizQuestionSet.s.sol/137`, then assemble `deployments/mainnet.json`
   in the schema above.
4. Cross-check at least one address + hash against a public RPC/Polygonscan
   before committing.
5. The `note` must state that the file was generated from broadcast artifacts
   and contains no key material (same wording as `amoy.json`).

Until steps 1–5 have actually happened, `mainnet.json` must not exist — there
is nothing true to put in it.
