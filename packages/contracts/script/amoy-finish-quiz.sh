#!/usr/bin/env bash
# Finishes the Amoy quiz set: stores the item into the already-published
# QuizQuestionSet, reveals the committed answer, then proves both by reading
# the chain back over JSON-RPC (the read-back is the acceptance test — the
# script's own log is not).
#
#   bash packages/contracts/script/amoy-finish-quiz.sh
#
# Requires packages/contracts/.env (gitignored) with PRIVATE_KEY,
# QUIZ_ANSWER_INDEX, QUIZ_ANSWER_SALT, POLYGON_AMOY_RPC_URL — plus QUIZ_REGISTRY below.
# Testnet only: every forge script refuses a chainId other than 80002.
set -uo pipefail

cd "$(dirname "$0")/.." || exit 1

# Registry deployed 2026-10-12 (set 1 = world-v2, bankRoot already published).
QUIZ_REGISTRY="${QUIZ_REGISTRY:-0x4bbd14c40e009E9Dd328D84f3a081eb3575554Df}"
QUIZ_SET_ID="${QUIZ_SET_ID:-1}"
ITEM_ID="${ITEM_ID:-w2-000001}"
export QUIZ_REGISTRY QUIZ_SET_ID

# Amoy nodes reject a tip under 25 gwei, so forge's own estimate cannot be used.
TIP=25000000000          # 25 gwei — the network floor
MAXFEE=25000000063       # base fee (wei) + tip
GAS_FLAGS=(--priority-gas-price "$TIP" --with-gas-price "$MAXFEE" --gas-estimate-multiplier 105)

FORGE="${FORGE:-$HOME/.foundry/bin/forge}"
CAST="${CAST:-$HOME/.foundry/bin/cast}"

# Fill in only what the caller did not already provide. Anything exported in
# front of the command wins, so the whole flow can be aimed at a throwaway
# chain (see the local test in this package's README) without editing the file
# that holds the real deployment key.
while IFS= read -r line || [ -n "$line" ]; do
  line=${line%$'\r'}
  case "$line" in ''|'#'*) continue ;; esac
  key=${line%%=*}
  case "$key" in *[!A-Za-z0-9_]*) continue ;; esac
  if [ -z "${!key-}" ]; then export "$key=${line#*=}"; fi
done < .env

RPC="${POLYGON_AMOY_RPC_URL:?POLYGON_AMOY_RPC_URL missing in packages/contracts/.env}"
FUNDER=$("$CAST" wallet address --private-key "$PRIVATE_KEY")

# --- preflight: enough POL for the 2.3M-gas item plus the reveal? ------------
echo "== wallet $FUNDER"
BALANCE_WEI=$("$CAST" balance "$FUNDER" --rpc-url "$RPC")
NEEDED_WEI=$((2400000 * MAXFEE + 200000 * MAXFEE))   # item + reveal, gas-limit based
echo "== balance $(echo "$BALANCE_WEI" | awk '{printf "%.6f", $1/1e18}') POL · needed ≈ $(echo "$NEEDED_WEI" | awk '{printf "%.6f", $1/1e18}') POL"
# BigInt, not `[ -lt ]`: wei values overflow bash's 64-bit integers, and a
# failed comparison there once let the guard pass silently. Fail CLOSED — if the
# comparison itself cannot run, stop instead of broadcasting.
SHORTFALL=$(node -e '
  const [bal, need] = process.argv.slice(1).map(BigInt);
  if (bal >= need) process.exit(0);
  console.log(((need - bal) / 10n ** 12n).toString());
  process.exit(1);
' "$BALANCE_WEI" "$NEEDED_WEI") || {
  echo "STOP: fund $FUNDER with ≈$(awk -v s="$SHORTFALL" 'BEGIN{printf "%.4f", s/1e6}') more POL from an Amoy faucet, then re-run."
  exit 2
}

# --- 1. store the item (guards run before broadcasting) ---------------------
echo "== storeItem"
"$FORGE" script script/StoreQuizItem.s.sol:StoreQuizItem --rpc-url "$RPC" --broadcast "${GAS_FLAGS[@]}" \
  || { echo "STOP: storeItem failed"; exit 1; }

# --- 2. reveal the committed answer ----------------------------------------
echo "== revealAnswer"
"$FORGE" script script/RevealQuizAnswer.s.sol:RevealQuizAnswer --rpc-url "$RPC" --broadcast "${GAS_FLAGS[@]}" \
  || { echo "STOP: revealAnswer failed"; exit 1; }

# --- 3. read the chain back: the actual acceptance test ---------------------
echo "== read-back from $RPC"
STORED=$("$CAST" call "$QUIZ_REGISTRY" "isStored(uint256,string)(bool)" "$QUIZ_SET_ID" "$ITEM_ID" --rpc-url "$RPC")
REVEALED=$("$CAST" call "$QUIZ_REGISTRY" "isRevealed(uint256,string)(bool)" "$QUIZ_SET_ID" "$ITEM_ID" --rpc-url "$RPC")
ANSWER=$("$CAST" call "$QUIZ_REGISTRY" "revealedAnswer(uint256,string)(uint8)" "$QUIZ_SET_ID" "$ITEM_ID" --rpc-url "$RPC")
EXPECTED=$("$CAST" call "$QUIZ_REGISTRY" "commitFor(uint256,string,uint8,bytes32)(bytes32)" \
  "$QUIZ_SET_ID" "$ITEM_ID" "$QUIZ_ANSWER_INDEX" "$QUIZ_ANSWER_SALT" --rpc-url "$RPC")
echo "isStored   = $STORED"
echo "isRevealed = $REVEALED"
echo "revealedAnswer = $ANSWER (expected index $QUIZ_ANSWER_INDEX)"
echo "commitFor  = $EXPECTED"

ITEM_JSON=$("$CAST" call "$QUIZ_REGISTRY" \
  "getItem(uint256,string)((string,string,string,string[4],string[4],bytes32,bytes32,bool,bool,uint8))" \
  "$QUIZ_SET_ID" "$ITEM_ID" --rpc-url "$RPC")
echo "getItem    = $ITEM_JSON"

FILE_HASH=$(node -e 'const j=require("./data/quiz-set-1.json");process.stdout.write(j.item.sourceHash)')
if echo "$ITEM_JSON" | grep -qi "${FILE_HASH#0x}"; then
  echo "sourceHash  = $FILE_HASH (matches the data file)"
else
  echo "FAIL: on-chain sourceHash does not match the data file ($FILE_HASH)"
  exit 1
fi

# cast prints booleans as true/false; compare against the committed index too.
if [ "$STORED" != "true" ] || [ "$REVEALED" != "true" ]; then
  echo "FAIL: item not stored+revealed"; exit 1
fi
if [ "$ANSWER" != "$QUIZ_ANSWER_INDEX" ]; then
  echo "FAIL: revealed answer $ANSWER != committed $QUIZ_ANSWER_INDEX"; exit 1
fi
# Name the chain and the RPC in the verdict: the same script also runs against a
# local chain (chainId 80002) for rehearsal, and the log must not make that look
# like a real Amoy deployment.
CHAIN_ID=$("$CAST" chain-id --rpc-url "$RPC")
echo "PASS: item $ITEM_ID stored and revealed on chain $CHAIN_ID via $RPC, answer index $ANSWER"
