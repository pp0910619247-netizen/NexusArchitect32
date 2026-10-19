# ============================================================================
# Nexus Architect — MAINNET DRY-RUN E2E (anvil chain 137)
#
# Full-circle rehearsal of the mainnet launch on a local chain that reports
# chainId 137, so every deploy/guard/anchor path runs unchanged:
#   1. anvil --chain-id 137 (+ clean broadcast artifacts)
#   2. forge script Deploy.s.sol / DeployMilestoneAnchor.s.sol / DeployQuizQuestionSet.s.sol (broadcast)
#   3. backend build + quiz node (real scheduler, POW, persistence)
#   4. miners answer 4 blocks; block 1..4 verified (answers/winner)
#   5. injections: duplicate answer (409) + rate limit (429 + Retry-After)
#   6. node restart -> chain intact (/api/status, /api/verify)
#   7. anchor smoke: real recordMilestone tx on chain 137 + read-back
#   8. chain:export -> SIGNED snapshot (ed25519) + independent verify
#   9. bake -> next build -> web assertions from the baked signed snapshot
#  10. tamper negative: EXPLORER_RUNTIME_JSON (tampered) -> empty snapshot served
#
# Exit code 0 only when every assertion passes. Logs land in a temp dir
# printed at the end (kept for evidence).
# ============================================================================
param(
  [int]$AnvilPort = 8545,
  [int]$ApiPort = 4100,
  [int]$WebPort = 3100,
  [int]$Rounds = 4
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
Set-Location $root

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$logDir = Join-Path $env:TEMP "nexus-e2e-$stamp"
$chainDir = Join-Path $logDir 'chain-data'
New-Item -ItemType Directory -Force -Path $logDir, $chainDir | Out-Null

$foundry = Join-Path $env:USERPROFILE '.foundry\bin'
$anvilExe = Join-Path $foundry 'anvil.exe'
$forgeExe = Join-Path $foundry 'forge.exe'
$castExe = Join-Path $foundry 'cast.exe'
$nodeExe = (Get-Command node).Source
$rpc = "http://127.0.0.1:$AnvilPort"
$base = "http://127.0.0.1:$ApiPort"
$web = "http://127.0.0.1:$WebPort"

# Anvil's public development keys (never used with real funds).
$PK0 = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80' # deployer
$PK1 = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d' # anchor owner
$A0 = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'
$A1 = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8'
$A2 = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC'
$A3 = '0x90F79bf6EB2c4f870365E785982E1f101E93b906'

$script:failures = New-Object System.Collections.Generic.List[string]
$script:checks = 0
$procs = @{}
$envSaved = @{}

function Step([string]$msg) { Write-Host "`n=== $msg ===" }
function Ok([string]$msg) { $script:checks++; Write-Host "  ok   $msg" }
function Fail([string]$msg) { $script:failures.Add($msg); Write-Host "  FAIL $msg" }
function Assert([bool]$cond, [string]$label) { if ($cond) { Ok $label } else { Fail $label } }

function Set-Env([string]$name, [string]$value) {
  if (-not $envSaved.ContainsKey($name)) { $envSaved[$name] = [Environment]::GetEnvironmentVariable($name) }
  Set-Item -Path "Env:$name" -Value $value
}

function Run-Logged([string]$cmdline, [string]$logName) {
  $out = Join-Path $logDir "$logName.log"
  $line = "$cmdline > `"$out`" 2> `"$out.err`""
  & cmd.exe /c $line
  $code = $LASTEXITCODE
  if ($code -ne 0) { Fail "$logName (exit $code - see $out)" }
  return $code
}

function Start-Bg([string]$file, [string[]]$argList, [string]$logName) {
  $out = Join-Path $logDir "$logName.log"
  $p = Start-Process -FilePath $file -ArgumentList $argList -WorkingDirectory $root -PassThru -NoNewWindow `
    -RedirectStandardOutput $out -RedirectStandardError "$out.err"
  return $p
}

function Get-Json([string]$url) {
  try { return Invoke-RestMethod -Uri $url -Method Get -TimeoutSec 5 } catch { return $null }
}

function Wait-For([scriptblock]$probe, [int]$timeoutMs) {
  $sw = [Diagnostics.Stopwatch]::StartNew()
  while ($sw.ElapsedMilliseconds -lt $timeoutMs) {
    $r = & $probe
    if ($r) { return $r }
    Start-Sleep -Milliseconds 500
  }
  return $null
}

function Post-Json([string]$url, $body) {
  try {
    $resp = Invoke-WebRequest -Uri $url -Method Post -Body ($body | ConvertTo-Json -Depth 6) `
      -ContentType 'application/json' -UseBasicParsing -TimeoutSec 10
    return @{ code = [int]$resp.StatusCode; text = $resp.Content; retryAfter = $null }
  } catch {
    $r = $_.Exception.Response
    $code = 0; $text = ''; $ra = $null
    if ($r) {
      $code = [int]$r.StatusCode
      try { $ra = $r.Headers['Retry-After'] } catch {}
      try { $sr = New-Object IO.StreamReader($r.GetResponseStream()); $text = $sr.ReadToEnd() } catch {}
    }
    return @{ code = $code; text = $text; retryAfter = $ra }
  }
}

function Stop-Bg([string]$name) {
  if ($procs.ContainsKey($name) -and $procs[$name]) {
    $p = $procs[$name]
    if (-not $p.HasExited) {
      # Tree kill: cmd -> pnpm -> node chains keep the real server (and the
      # inherited stdout handle) alive when only cmd.exe is stopped, which also
      # leaves the next instance unable to bind and previously hung the caller.
      & taskkill.exe /PID $p.Id /T /F 2>$null | Out-Null
    }
    $procs.Remove($name)
  }
}

function Kill-Port([int]$port) {
  try {
    Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
      Select-Object -ExpandProperty OwningProcess -Unique |
      ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
  } catch {}
}

# The generated baked snapshot is part of the repo tree: back it up and restore
# at the end so the E2E's 4-block data never lingers in the production build.
$genPath = Join-Path $root 'apps\nex32scan\src\generated\explorer-snapshot.json'
$genBackup = if (Test-Path $genPath) { Get-Content $genPath -Raw } else { $null }

# The nex32scan local .env files pin QUIZ_CHAIN_API_URL (PowerShell cannot set an
# env var to '' on Windows — it deletes it and .env fills it back in), so the
# file-mode step parks these files temporarily; teardown restores them byte-for-byte.
$envFilePaths = @('apps\nex32scan\.env', 'apps\nex32scan\.env.local')
$script:envFileBackups = @{}

$snapshotPath = Join-Path $chainDir 'explorer-snapshot.json'
$H_export = 0

try {
  # ---------------------------------------------------------------- preflight
  Step "0. preflight (tools, ports, clean broadcast artifacts)"
  foreach ($tool in @($anvilExe, $forgeExe, $castExe)) {
    Assert (Test-Path $tool) "tool present: $(Split-Path $tool -Leaf)"
  }
  foreach ($port in @($AnvilPort, $ApiPort, $WebPort)) { Kill-Port $port }
  Start-Sleep -Milliseconds 300
  # Fresh deploy: remove dry-run broadcast artifacts so forge cannot resume an old run.
  $bcast = Join-Path $root 'packages\contracts\broadcast'
  if (Test-Path $bcast) { Remove-Item $bcast -Recurse -Force }
  Ok "broadcast artifacts cleaned (fresh deploys only)"

  # -------------------------------------------------------------- anvil (137)
  Step "1. anvil --chain-id 137 on port $AnvilPort"
  $procs['anvil'] = Start-Bg $anvilExe @('--chain-id', '137', '--port', "$AnvilPort") 'anvil'
  $ready = Wait-For { & $castExe block-number --rpc-url $rpc 2>$null; if ($LASTEXITCODE -eq 0) { $true } else { $null } } 30000
  Assert ([bool]$ready) 'anvil became ready'
  $chainId = (& $castExe chain-id --rpc-url $rpc 2>$null | Select-Object -First 1).Trim()
  Assert ($chainId -eq '137') "rpc chain id = 137 (got '$chainId')"

  # ------------------------------------------------------------ deploy stack
  Step "2. deploys (core / milestone anchor / quiz set) via forge script --broadcast"
  Set-Env 'PRIVATE_KEY' $PK0
  Set-Env 'TEAM_ADDRESS' $A3
  Set-Env 'ANCHOR_OWNER' $A1
  Set-Env 'QUIZ_ANSWER_INDEX' '1'
  $salt = & $nodeExe -e "console.log(BigInt('0x' + require('crypto').randomBytes(31).toString('hex')).toString())"
  Set-Env 'QUIZ_ANSWER_SALT' (($salt | Select-Object -Last 1).Trim())

  $ps = Join-Path $root 'packages\contracts'
  Push-Location $ps
  try {
    Run-Logged "$forgeExe script script/Deploy.s.sol --rpc-url $rpc --broadcast" 'deploy-core' | Out-Null
    Run-Logged "$forgeExe script script/DeployMilestoneAnchor.s.sol --rpc-url $rpc --broadcast" 'deploy-anchor' | Out-Null
    Run-Logged "$forgeExe script script/DeployQuizQuestionSet.s.sol --rpc-url $rpc --broadcast" 'deploy-quizset' | Out-Null

    # Parse deployed addresses from the broadcast artifacts (node avoids PS JSON quirks).
    $deployInfo = & $nodeExe -e "const run=require('./broadcast/Deploy.s.sol/137/run-latest.json');const f=(n)=>{const t=run.transactions.find(x=>x.contractName===n);return t?t.contractAddress:null};console.log(JSON.stringify({token:f('NexToken'),impact:f('ImpactTreasury'),mining:f('NexusMining'),vesting:f('TeamVesting')}));" 2>&1
    $anchorInfo = & $nodeExe -e "const run=require('./broadcast/DeployMilestoneAnchor.s.sol/137/run-latest.json');const t=run.transactions.find(x=>x.contractName==='MilestoneAnchor');console.log(t?t.contractAddress:'MISSING');" 2>&1
    $quizInfo = & $nodeExe -e "const run=require('./broadcast/DeployQuizQuestionSet.s.sol/137/run-latest.json');const t=run.transactions.find(x=>x.contractName==='QuizQuestionSet');console.log(t?t.contractAddress:'MISSING');" 2>&1
  } finally { Pop-Location }
  Write-Host "   core: $deployInfo"
  Write-Host "   anchor: $anchorInfo"
  Write-Host "   quizset: $quizInfo"

  $core = $null
  try { $core = ($deployInfo | Select-Object -Last 1) | ConvertFrom-Json } catch {}
  $anchorAddr = (($anchorInfo | Select-Object -Last 1) -join '').Trim()
  $quizAddr = (($quizInfo | Select-Object -Last 1) -join '').Trim()
  Assert ($core -and $core.token -match '^0x[0-9a-fA-F]{40}$') 'NexToken deployed'
  Assert ($core -and $core.mining -match '^0x[0-9a-fA-F]{40}$') 'NexusMining deployed'
  Assert ($anchorAddr -match '^0x[0-9a-fA-F]{40}$') "MilestoneAnchor deployed ($anchorAddr)"
  Assert ($quizAddr -match '^0x[0-9a-fA-F]{40}$') "QuizQuestionSet deployed ($quizAddr)"

  # ------------------------------------------------------- builds (node+libs)
  Step "3. builds (backend dist + indexer dist) before running the node"
  Run-Logged "pnpm --filter @nexus/indexer build" 'build-indexer' | Out-Null
  Run-Logged "pnpm --filter @nexus/backend build" 'build-backend' | Out-Null

  # ------------------------------------------------------------ quiz node up
  Step "4. quiz node (real scheduler on chain 137 env)"
  Set-Env 'POLYGON_RPC_URL' $rpc
  Set-Env 'CHAIN_DATA_DIR' $chainDir
  Set-Env 'PORT' "$ApiPort"
  Set-Env 'HOST' '127.0.0.1'
  Set-Env 'BLOCK_INTERVAL_MS' '4000'
  Set-Env 'BLOCK_JITTER_MS' '0'
  Set-Env 'ANCHOR_CONTRACT_ADDRESS' $anchorAddr
  Set-Env 'ANCHOR_PRIVATE_KEY' $PK1
  Set-Env 'PEER_URLS' ''

  # Real mining node entry (README): dist/chain/node.js — it owns the scheduler
  # and opens block 1 at boot. dist/server.js is the problem-bank API and never
  # starts the chain, which is why the first rehearsal saw openHeight 0.
  $procs['node'] = Start-Bg $nodeExe @('--enable-source-maps', 'packages/backend/dist/chain/node.js') 'quiz-node'
  $status = Wait-For { Get-Json "$base/api/status" } 30000
  Assert ([bool]$status) 'node answered /api/status'
  Assert ($null -ne $status -and $null -ne $status.openHeight) 'status carries openHeight (chain started)'

  # ------------------------------------------------------------ answer rounds
  # Rate-limit budget: /api/answer allows 10 requests per IP per 60s window, so
  # a 16-answer rehearsal cannot run in one burst. Rounds 1-2 run first (8
  # answers), the injection burst consumes the last 2 tokens, and the restart
  # (step 7) resets the bucket for rounds 3-4. Four answered blocks total.
  Step "5. miners answer blocks (rounds 1-2 of $Rounds; 4 distinct choices -> winner guaranteed)"
  $miners = @(
    @{ addr = $A0; choice = 0 },
    @{ addr = $A1; choice = 1 },
    @{ addr = $A2; choice = 2 },
    @{ addr = $A3; choice = 3 }
  )
  $script:answeredHeights = New-Object System.Collections.Generic.List[int]

  function Invoke-Round([int]$round) {
    # /api/question/current can 404 for a few ms between a seal and the next
    # open block — retry instead of failing the round on that gap.
    $q = Wait-For { Get-Json "$base/api/question/current" } 15000
    if (-not $q) { Fail "round ${round}: no open question within 15s"; return }
    $h = [int]$q.blockHeight
    if ($h -le 0) { Fail "round ${round}: open question carries no block height"; return }
    $accepted = 0
    foreach ($m in $miners) {
      $res = Post-Json "$base/api/answer" @{ blockHeight = $h; miner = $m.addr; choice = $m.choice; secret = "e2e-dryrun-secret-r$round-c$($m.choice)-pad" }
      if ($res.code -eq 200) { $accepted++ } else { Fail "answer r$round h$h $($m.addr) -> HTTP $($res.code) $($res.text)" }
    }
    if ($accepted -eq 4) { $script:answeredHeights.Add($h) }
    $sealed = Wait-For { $s = Get-Json "$base/api/status"; if ($s -and [int]$s.height -ge $h) { $s } else { $null } } 30000
    if ($sealed) { Ok "block #$h sealed with 4 answers (height now $([int]$sealed.height))" } else { Fail "block #$h did not seal within 30s" }
  }

  Invoke-Round 1
  Invoke-Round 2

  # --------------------------------------------------- injections (dup / 429)
  Step "6. injections: duplicate answer -> 409, burst -> 429 + Retry-After"
  $s = Get-Json "$base/api/status"
  $openH = [int]$s.openHeight
  $burstMiner = '0x1111111111111111111111111111111111111111'
  $codes = @()
  for ($i = 1; $i -le 11; $i++) {
    # #1 accepted; #2 same miner + DIFFERENT choice -> 409 (an identical retry is
    # idempotent by design); #3..#11 -> 429 (bucket of 10 is spent).
    $choice = if ($i -eq 2) { 1 } else { 0 }
    $res = Post-Json "$base/api/answer" @{ blockHeight = $openH; miner = $burstMiner; choice = $choice; secret = 'e2e-ratelimit-secret-16chars' }
    $codes += ,@($res.code, $res.retryAfter)
  }
  $codeList = ($codes | ForEach-Object { $_[0] }) -join ','
  Write-Host "   codes: $codeList (block #$openH)"
  Assert ($codes[0][0] -eq 200) 'first burst answer accepted'
  Assert ($codes[1][0] -eq 409) "duplicate (different choice) rejected with 409 (got $($codes[1][0]))"
  Assert ($codes[10][0] -eq 429) "11th answer rate-limited with 429 (got $($codes[10][0]))"
  Assert ($null -ne $codes[10][1]) "429 carries Retry-After header ($($codes[10][1]))"

  # ------------------------------------------------------------ restart test
  Step "7. restart the node - chain must survive on disk (also resets the answer bucket)"
  $heightBefore = [int]$s.height
  Stop-Bg 'node'
  Start-Sleep -Milliseconds 800
  $procs['node'] = Start-Bg $nodeExe @('--enable-source-maps', 'packages/backend/dist/chain/node.js') 'quiz-node-2'
  $status2 = Wait-For { Get-Json "$base/api/status" } 30000
  Assert ([bool]$status2) 'node answered after restart'
  Assert ($null -ne $status2 -and [int]$status2.height -ge $heightBefore) "height survived restart ($heightBefore -> $([int]$status2.height))"
  $verify = Get-Json "$base/api/verify"
  Assert ($null -ne $verify -and $verify.valid -eq $true) "chain verifies after restart (valid=$($verify.valid))"

  Step "7b. miners answer blocks (rounds 3-4 of $Rounds after the restart)"
  Invoke-Round 3
  Invoke-Round 4

  Step "7c. sealed-block verification for every answered height"
  foreach ($h in $script:answeredHeights) {
    $b = Get-Json "$base/api/blocks/$h"
    if (-not $b) { Fail "block $h detail missing"; continue }
    $answers = @($b.answers)
    $correct = @($answers | Where-Object { $_.correct }).Count
    Assert ($answers.Count -eq 4) "block $h has 4 answers (got $($answers.Count))"
    Assert ($correct -ge 1) "block $h has a correct answer (got $correct)"
    Assert ([bool]$b.winnerMiner) "block $h winner recorded ($($b.winnerMiner))"
  }

  # ----------------------------------------------------------------- anchor
  Step "8. anchor smoke: real recordMilestone tx on chain 137 (anvil)"
  Run-Logged "$nodeExe --enable-source-maps packages/backend/dist/chain/anchor-smoke.js" 'anchor-smoke' | Out-Null
  $smokeLog = Get-Content (Join-Path $logDir 'anchor-smoke.log') -Raw
  Assert ($smokeLog -match '\[smoke\] ✅') 'anchor-smoke reported success'
  Assert ($smokeLog -match 'chainId 137') 'anchor wallet bound to chain 137'
  $readBack = (& $castExe call $anchorAddr 'isAnchored(uint256)(bool)' 949000 --rpc-url $rpc 2>$null | Select-Object -Last 1).Trim()
  Assert ($readBack -match 'true') "isAnchored(949000) read back true (got '$readBack')"

  # --------------------------------------------------------- export + verify
  # Stop the mining node first: the export must read a frozen chain (no appends
  # racing the snapshot) and the web phase below then replays the real
  # production failure mode — an explorer that reads a snapshot while the node
  # is offline. With the node down, even a pin to http://localhost:4100 cannot
  # serve live data, so the assertions below prove the snapshot really drives
  # the pages.
  Stop-Bg 'node'
  Start-Sleep -Milliseconds 500
  Ok 'quiz node stopped - chain frozen for export'

  Step "9. chain:export -> signed snapshot + independent verification"
  Run-Logged "$nodeExe --enable-source-maps packages/backend/dist/chain/export-explorer.js" 'export' | Out-Null
  Assert (Test-Path $snapshotPath) "snapshot written ($snapshotPath)"
  $snap = Get-Content $snapshotPath -Raw | ConvertFrom-Json
  $H_export = [int]$snap.latestBlockHeight
  Assert ($H_export -ge $Rounds) "snapshot height $H_export (>= $Rounds)"
  Assert ($snap.signature -match '^[0-9a-f]{128}$') 'snapshot carries a 64-byte ed25519 signature'
  Assert ($snap.publicKey -match '^[0-9a-f]{64}$') 'snapshot carries the signer public key'
  Assert ($null -ne $snap.signedAt) 'snapshot carries signedAt'

  Set-Env 'NEXT_PUBLIC_SNAPSHOT_VERIFY_KEY' $snap.publicKey
  # The verifier must live inside packages/backend so ESM can resolve
  # `@nexus/indexer` (a script in TEMP has no node_modules path to it).
  $verifyJs = Join-Path $root 'packages\backend\dist\.e2e-verify.mjs'
  $verifyScript = @'
import { readFile } from 'node:fs/promises';
import { verifySnapshot } from '@nexus/indexer';
const snap = JSON.parse(await readFile(process.argv[2], 'utf8'));
const out = await verifySnapshot(snap);
console.log(`VERIFY_OK height=${out.latestBlockHeight} quizBlocks=${(out.quizBlocks ?? []).length}`);
'@
  [System.IO.File]::WriteAllText($verifyJs, $verifyScript, [System.Text.Encoding]::ASCII)
  Push-Location (Join-Path $root 'packages\backend')
  try {
    Run-Logged "$nodeExe dist\.e2e-verify.mjs $snapshotPath" 'verify-snapshot' | Out-Null
  } finally { Pop-Location }
  $verifyOut = Get-Content (Join-Path $logDir 'verify-snapshot.log') -Raw -ErrorAction SilentlyContinue
  Assert ([string]$verifyOut -match 'VERIFY_OK') "independent verify passed ($([string]$verifyOut))"
  Remove-Item $verifyJs -ErrorAction SilentlyContinue

  # ----------------------------------------------------- bake + web (signed)
  Step "10. bake + next build + web checks from the baked signed snapshot"
  Run-Logged "$nodeExe apps\nex32scan\scripts\bake-explorer-snapshot.mjs $snapshotPath" 'bake' | Out-Null
  $baked = Get-Content $genPath -Raw | ConvertFrom-Json
  Assert ([int]$baked.latestBlockHeight -eq $H_export) "baked file mirrors the signed snapshot (height $H_export)"

  # Baked mode = production mode: the snapshot was inlined by the build. The
  # local .env files pin QUIZ_CHAIN_API_URL=http://localhost:4100; PowerShell
  # cannot set an env var to '' on Windows (it deletes it and .env refills it),
  # so point it at a dead port — with the node down the hybrid adapter must
  # fall back to the signed snapshot baked into the build.
  Set-Env 'QUIZ_CHAIN_API_URL' 'http://127.0.0.1:9'
  Set-Env 'INDEXER_SNAPSHOT_PATH' 'C:\nonexistent\e2e-no-file.json'
  Remove-Item "Env:EXPLORER_RUNTIME_JSON" -ErrorAction SilentlyContinue
  Run-Logged "pnpm --filter @nexus/nex32scan build" 'web-build' | Out-Null

  $procs['web'] = Start-Bg 'cmd.exe' @('/c', "pnpm --filter @nexus/nex32scan exec next start -p $WebPort") 'web'
  $page = Wait-For { try { $r = Invoke-WebRequest -Uri "$web/th" -UseBasicParsing -TimeoutSec 5; if ($r.StatusCode -eq 200) { $r } else { $null } } catch { $null } } 60000
  Assert ([bool]$page) '/th renders (200)'
  $expl = Wait-For { Get-Json "$web/api/explorer" } 30000
  Assert ([bool]$expl) '/api/explorer answers'
  if ($expl) {
    Assert ([int]$expl.quizBlocks.Count -eq $H_export) "node offline -> baked signed snapshot served ($($expl.quizBlocks.Count) blocks == $H_export)"
    $sumAnswers = ($expl.quizBlocks | Measure-Object -Property totalAnswers -Sum).Sum
    Assert ([int]$sumAnswers -ge ($Rounds * 4)) "answer totals visible in explorer ($sumAnswers >= $($Rounds * 4))"
  }

  # ----------------------------------------------------- tamper negative test
  Step "11. tamper negative: EXPLORER_RUNTIME_JSON (tampered) must yield an empty snapshot"
  Stop-Bg 'web'
  Start-Sleep -Milliseconds 500
  $tampered = Get-Content $snapshotPath -Raw | ConvertFrom-Json
  $tampered.latestBlockHeight = $tampered.latestBlockHeight + 1
  $tamperPath = Join-Path $logDir 'tampered-snapshot.json'
  # ASCII without BOM: JSON.parse must fail on the SIGNATURE, not on a BOM.
  [System.IO.File]::WriteAllText($tamperPath, ($tampered | ConvertTo-Json -Depth 20 -Compress), [System.Text.Encoding]::ASCII)
  Set-Env 'EXPLORER_RUNTIME_JSON' (Get-Content $tamperPath -Raw)
  $procs['web'] = Start-Bg 'cmd.exe' @('/c', "pnpm --filter @nexus/nex32scan exec next start -p $WebPort") 'web-tamper'
  $explT = Wait-For { Get-Json "$web/api/explorer" } 60000
  Assert ([bool]$explT) '/api/explorer answers with tampered override'
  if ($explT) {
    Assert ([int]$explT.quizBlocks.Count -eq 0) "tampered snapshot rejected -> 0 blocks served (got $($explT.quizBlocks.Count))"
  }
  $tamperLog = [string](Get-Content (Join-Path $logDir 'web-tamper.log') -Raw -ErrorAction SilentlyContinue)
  $tamperErr = [string](Get-Content (Join-Path $logDir 'web-tamper.log.err') -Raw -ErrorAction SilentlyContinue)
  Assert (($tamperLog + $tamperErr) -match 'invalid or tampered') 'server stderr shows the signature rejection warning'
  Stop-Bg 'web'

  # ------------------------------------------------- file-mode (sourceMode 'file')
  # sourceMode() only reaches 'file' when QUIZ_CHAIN_API_URL is truly absent and
  # the app's .env files pin it, so those files are parked for this step (restored
  # in teardown). The tampered-file probe DISCRIMINATES the branches:
  #   file branch reads the file we point at -> signature fails -> 0 blocks
  #   (if the branch were bypassed, the baked snapshot would serve 4+ blocks)
  Step "12. file mode: tamper discrimination + signed snapshot via INDEXER_SNAPSHOT_PATH"
  Stop-Bg 'web'
  Start-Sleep -Milliseconds 500
  foreach ($rel in $envFilePaths) {
    $full = Join-Path $root $rel
    if (Test-Path $full) { $script:envFileBackups[$rel] = Get-Content $full -Raw; Remove-Item $full -Force }
  }
  Remove-Item "Env:QUIZ_CHAIN_API_URL" -ErrorAction SilentlyContinue
  Remove-Item "Env:EXPLORER_RUNTIME_JSON" -ErrorAction SilentlyContinue
  Set-Env 'PROBLEM_BANK_ROOT' (Join-Path $root 'packages\backend')
  Set-Env 'INDEXER_SNAPSHOT_PATH' $tamperPath
  $procs['web'] = Start-Bg 'cmd.exe' @('/c', "pnpm --filter @nexus/nex32scan exec next start -p $WebPort") 'web-file-tamper'
  $explFT = Wait-For { Get-Json "$web/api/explorer" } 60000
  Assert ([bool]$explFT) '/api/explorer answers in file mode (tampered file)'
  if ($explFT) {
    Assert ([int]$explFT.quizBlocks.Count -eq 0) "file branch read the tampered file and rejected it (got $($explFT.quizBlocks.Count) blocks; 4+ would mean the branch was bypassed)"
  }
  $fileTamperErr = [string](Get-Content (Join-Path $logDir 'web-file-tamper.log.err') -Raw -ErrorAction SilentlyContinue)
  Assert ($fileTamperErr -match 'invalid or tampered') 'file-branch stderr shows the signature rejection warning'
  Stop-Bg 'web'
  Start-Sleep -Milliseconds 500
  Set-Env 'INDEXER_SNAPSHOT_PATH' $snapshotPath
  $procs['web'] = Start-Bg 'cmd.exe' @('/c', "pnpm --filter @nexus/nex32scan exec next start -p $WebPort") 'web-file'
  $explF = Wait-For { Get-Json "$web/api/explorer" } 60000
  Assert ([bool]$explF) '/api/explorer answers in file mode (signed snapshot)'
  if ($explF) {
    Assert ([int]$explF.quizBlocks.Count -eq $H_export) "file-mode signed snapshot served intact ($($explF.quizBlocks.Count) == $H_export)"
  }
  Stop-Bg 'web'
} catch {
  Fail "unhandled exception: $($_.Exception.Message)"
} finally {
  # --------------------------------------------------------------- teardown
  Step 'teardown'
  Stop-Bg 'web'; Stop-Bg 'node'; Stop-Bg 'anvil'
  foreach ($port in @($AnvilPort, $ApiPort, $WebPort)) { Kill-Port $port }
  if ($null -ne $genBackup) { Set-Content -Path $genPath -Value $genBackup -NoNewline } else { Remove-Item $genPath -ErrorAction SilentlyContinue }
  Ok 'generated snapshot restored to the pre-run state'
  foreach ($rel in @($script:envFileBackups.Keys)) {
    $full = Join-Path $root $rel
    [System.IO.File]::WriteAllText($full, $script:envFileBackups[$rel])
    Ok "web env file restored: $rel"
  }
  foreach ($name in $envSaved.Keys) {
    if ($null -eq $envSaved[$name]) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }
    else { Set-Item -Path "Env:$name" -Value $envSaved[$name] }
  }

  $summaryLines = @(
    "Nexus Architect mainnet dry-run (anvil chain 137)",
    "stamp: $stamp",
    "checks passed: $($script:checks)",
    "failures: $($script:failures.Count)"
  )
  foreach ($f in $script:failures) { $summaryLines += "FAIL: $f" }
  $summaryLines += "logs: $logDir"
  $summaryLines += "snapshot: $snapshotPath"
  $summary = $summaryLines -join "`n"
  $summary | Set-Content (Join-Path $logDir 'SUMMARY.txt')
  Write-Host ''
  Write-Host $summary
  if ($script:failures.Count -gt 0) { exit 1 } else { Write-Host "`nRESULT: PASS - full dry-run circle green on chain 137"; exit 0 }
}
