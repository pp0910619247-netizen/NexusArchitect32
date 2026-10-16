#!/usr/bin/env bash
#
# Nexus Architect — Genesis Era end-to-end proof on a real JSON-RPC node.
#
# สคริปต์นี้พิสูจน์วงจรทั้งรอบด้วยธุรกรรมจริงบนโหนดจริง (Anvil ที่ตั้ง chainId 80002
# ให้เหมือน Amoy เป๊ะ) โดยไม่ต้องมี POL จริงแม้แต่หน่วยเดียว — คำสั่งทุกบรรทัด
# เป็นคำสั่งเดียวกับที่จะใช้ยิงใส่ Amoy จริง ต่างกันแค่ --rpc-url
#
# ขั้นตอน: deploy → commit โจทย์ → ผู้ขุด 3 คนส่งคำตอบ → ปิดบล็อก → ผู้ชนะ/ผู้ขุดกด
# claim() เอง (pull) → ตรวจยอด NEX ที่ได้กับที่คำนวณไว้แบบ wei ต่อ wei
#
#   ./script/local-e2e.sh
#
# ต้องมี: forge, cast, anvil (Foundry) และ node อยู่ในเครื่อง
set -euo pipefail

export PATH="$PATH:$HOME/.foundry/bin"

ANVIL_PORT="${NEXUS_E2E_PORT:-8546}"
RPC="http://127.0.0.1:$ANVIL_PORT"
CHAIN_ID=80002 # Amoy — Anvil ถูกบังคับให้ใช้ chainId นี้เพื่อให้ Deploy.s.sol ผ่าน
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

for tool in forge cast anvil node; do
  command -v "$tool" >/dev/null || {
    echo "missing tool: $tool" >&2
    exit 1
  }
done

# Anvil's well-known development accounts (public, never used for real funds).
PK0=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 # winner
PK1=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d # co-miner
PK2=0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a # co-miner
TEAM_ADDRESS=0x90F79bf6EB2c4f870365E785982E1f101E93b906

A0=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
A1=0x70997970C51812dc3A010C7d01b50e0d17dc79C8
A2=0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC

ANVIL_LOG="$(mktemp -t nexus-anvil-XXXXXX.log)"
cleanup() {
  if [[ -n "${ANVIL_PID:-}" ]]; then
    kill "$ANVIL_PID" 2>/dev/null || true
    wait "$ANVIL_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT

echo "== 1. starting Anvil with chainId $CHAIN_ID (local stand-in for Amoy) =="
anvil --chain-id "$CHAIN_ID" --port "$ANVIL_PORT" >"$ANVIL_LOG" 2>&1 &
ANVIL_PID=$!

for _ in $(seq 1 40); do
  if cast block-number --rpc-url "$RPC" >/dev/null 2>&1; then
    break
  fi
  sleep 0.25
done
cast block-number --rpc-url "$RPC" >/dev/null || {
  echo "anvil did not become ready; log:" >&2
  cat "$ANVIL_LOG" >&2
  exit 1
}
echo "   node ready: $(cast chain-id --rpc-url "$RPC") (chainId)"

echo "== 2. deploying the whole stack with the real Deploy.s.sol =="
PRIVATE_KEY="$PK0" TEAM_ADDRESS="$TEAM_ADDRESS" \
  forge script script/Deploy.s.sol --rpc-url "$RPC" --broadcast >/dev/null

# The broadcast artefact lands under the 80002 dir a real Amoy deploy would use.
# Mark it so nobody mistakes local Anvil addresses for a testnet deployment.
MARKER="broadcast/Deploy.s.sol/$CHAIN_ID/LOCAL-ANVIL-ONLY.txt"
cat >"$MARKER" <<EOF
This run is from script/local-e2e.sh against a local Anvil node started with
--chain-id $CHAIN_ID. It is NOT a Polygon Amoy deployment: none of these
addresses exist on the public testnet. Delete this folder before recording a
real Amoy deploy.
EOF

eval "$(node -e '
const run = require("./broadcast/Deploy.s.sol/80002/run-latest.json");
const find = (name) => run.transactions.find((t) => t.contractName === name).contractAddress;
console.log(`TOKEN=${find("NexToken")}`);
console.log(`IMPACT=${find("ImpactTreasury")}`);
console.log(`MINING=${find("NexusMining")}`);
console.log(`VESTING=${find("TeamVesting")}`);
')"
echo "   NexToken=$TOKEN"
echo "   ImpactTreasury=$IMPACT"
echo "   NexusMining=$MINING"
echo "   TeamVesting=$VESTING"

HEIGHT=1
ANSWER_PLAIN="B"
SALT="nexus-architect-local-salt"
# Same commitment convention as packages/backend/src/problem-bank/commitment.ts:
# answerCommitHash = sha256(answerPlain + salt)
COMMIT="0x$(node -e "process.stdout.write(require('node:crypto').createHash('sha256').update('$ANSWER_PLAIN'+'$SALT','utf8').digest('hex'))")"
REVEAL_SALT="$(cast to-bytes32 7)" # arbitrary 32-byte reveal salt

echo "== 3. committing block $HEIGHT (answer hidden behind sha256 commitment) =="
cast send "$MINING" "commitProblem(uint256,bytes32)" "$HEIGHT" "$COMMIT" \
  --private-key "$PK0" --rpc-url "$RPC" >/dev/null
echo "   answerCommitHash=$COMMIT"

echo "== 4. three miners submit the committed answer (weights 3 / 2 / 2) =="
for pk in "$PK0" "$PK1" "$PK2"; do
  cast send "$MINING" "submitAnswer(uint256,bytes32)" "$HEIGHT" "$COMMIT" \
    --private-key "$pk" --rpc-url "$RPC" >/dev/null
done
echo "   submitted by $A0, $A1, $A2"

echo "== 5. sealing the block (rewards accrue, nothing is pushed) =="
before_mining_balance="$(cast call "$TOKEN" "balanceOf(address)(uint256)" "$MINING" --rpc-url "$RPC" | awk '{print $1}')"
cast send "$MINING" "closeBlock(uint256,bytes32,address,address[],uint256[])" \
  "$HEIGHT" "$REVEAL_SALT" "$A0" "[$A0,$A1,$A2]" "[3,2,2]" \
  --private-key "$PK0" --rpc-url "$RPC" >/dev/null
echo "   mining contract NEX before close: $before_mining_balance"

# Independent wei-exact expectation, mirroring NexusMining._splitReward + _creditMiners.
# Every name is prefixed EXP_ on purpose: the address block above already owns
# TOKEN / IMPACT / MINING / VESTING, and re-using IMPACT here used to overwrite
# the treasury address with a decimal amount.
eval "$(node -e '
const wei = (n) => n.toString();
const REWARD = 1051n * 10n ** 18n;                 // INITIAL_REWARD
const IMPACT_SHARE = (REWARD * 1000n) / 10000n;    // 10% first
const REMAINING = REWARD - IMPACT_SHARE;
const WINNER = (REMAINING * 4000n) / 10000n;       // 40% of the 90%
const POOL = REMAINING - WINNER;                   // 60% of the 90%
const w = [3n, 2n, 2n];
const total = w.reduce((a, b) => a + b, 0n);
const shares = w.map((x) => (POOL * x) / total);
const distributed = shares.reduce((a, b) => a + b, 0n);
const dust = POOL - distributed;
console.log(`EXP_REWARD=${wei(REWARD)}`);
console.log(`EXP_WINNER=${wei(WINNER)}`);
console.log(`EXP_A0=${wei(WINNER + shares[0])}`);
console.log(`EXP_A1=${wei(shares[1])}`);
console.log(`EXP_A2=${wei(shares[2])}`);
console.log(`EXP_TREASURY=${wei(IMPACT_SHARE + dust)}`);
console.log(`EXP_DUST=${wei(dust)}`);
// Claimable only ever covers the winner share plus what miners actually got:
// the rounded-away dust never becomes claimable, it goes to the treasury.
console.log(`EXP_TOTAL=${wei(WINNER + distributed)}`);
')"

claimable() {
  cast call "$MINING" "claimable(address)(uint256)" "$1" --rpc-url "$RPC" | awk '{print $1}'
}

fail=0
check() { # label expected actual
  if [[ "$2" != "$3" ]]; then
    echo "   FAIL $1: expected $2, got $3"
    fail=1
  else
    echo "   ok   $1 = $3 wei"
  fi
}

reward_first="$(cast call "$MINING" "blockReward(uint256)(uint256)" "$HEIGHT" --rpc-url "$RPC" | awk '{print $1}')"
check "block reward (halving table, height 1)" "$EXP_REWARD" "$reward_first"
check "winner claimable (40% + own pool share)" "$EXP_A0" "$(claimable "$A0")"
check "co-miner 1 claimable" "$EXP_A1" "$(claimable "$A1")"
check "co-miner 2 claimable" "$EXP_A2" "$(claimable "$A2")"
check "impact treasury balance (10% + rounding dust)" "$EXP_TREASURY" \
  "$(cast call "$TOKEN" "balanceOf(address)(uint256)" "$IMPACT" --rpc-url "$RPC" | awk '{print $1}')"
check "contract must hold every claimable wei" "$EXP_TOTAL" \
  "$(cast call "$MINING" "totalClaimable()(uint256)" --rpc-url "$RPC" | awk '{print $1}')"

echo "== 6. each miner pulls their own reward and pays their own gas =="
for pair in "$PK0:$A0:$EXP_A0" "$PK1:$A1:$EXP_A1" "$PK2:$A2:$EXP_A2"; do
  pk="${pair%%:*}"; rest="${pair#*:}"; who="${rest%%:*}"; expected="${rest##*:}"
  gas_used="$(cast send "$MINING" "claim()" --private-key "$pk" --rpc-url "$RPC" --json \
    | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>process.stdout.write(BigInt(JSON.parse(s).gasUsed).toString()))")"
  balance="$(cast call "$TOKEN" "balanceOf(address)(uint256)" "$who" --rpc-url "$RPC" | awk '{print $1}')"
  check "NEX received by $who (claim gas $gas_used)" "$expected" "$balance"
  check "claimable cleared for $who" "0" "$(claimable "$who")"
done

check "no claimable wei left in the contract" "0" \
  "$(cast call "$MINING" "totalClaimable()(uint256)" --rpc-url "$RPC" | awk '{print $1}')"
check "mining contract holds no NEX after every claim" "0" \
  "$(cast call "$TOKEN" "balanceOf(address)(uint256)" "$MINING" --rpc-url "$RPC" | awk '{print $1}')"

echo
if [[ "$fail" -ne 0 ]]; then
  echo "RESULT: FAILED — see the lines above"
  exit 1
fi
echo "RESULT: PASS — Genesis block $HEIGHT mined, split wei-exact, rewards pulled by their owners"
echo "        (block reward $EXP_REWARD wei · treasury $EXP_TREASURY wei · dust $EXP_DUST wei)"
