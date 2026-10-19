# Prints deployer/anchor addresses + POL balances only (never key material).
# RPC comes from packages/backend/.env (POLYGON_RPC_URL), default public mainnet RPC.
$ErrorActionPreference = 'Stop'
$envPath = 'D:\nex3.2\packages\backend\.env'
$envMap = @{}
foreach ($line in (Get-Content $envPath)) {
  $t = $line.Trim()
  if ($t -eq '' -or $t.StartsWith('#')) { continue }
  $i = $t.IndexOf('=')
  if ($i -gt 0) { $envMap[$t.Substring(0, $i).Trim()] = $t.Substring($i + 1).Trim() }
}
$rpc = $envMap['POLYGON_RPC_URL']
if ([string]::IsNullOrWhiteSpace($rpc)) { $rpc = 'https://polygon-bor-rpc.publicnode.com' }
$env:PATH = "$env:USERPROFILE\.foundry\bin;" + $env:PATH

$chainId = (& cast chain-id --rpc-url $rpc 2>$null).Trim()
Write-Output "rpc_chain_id=$chainId"
if ($chainId -ne '137') { Write-Output 'WARNING: RPC is NOT Polygon mainnet (137)' }

foreach ($keyName in @('DEPLOYER_PRIVATE_KEY', 'ANCHOR_PRIVATE_KEY')) {
  $key = $envMap[$keyName]
  if ([string]::IsNullOrWhiteSpace($key)) { Write-Output "$keyName=MISSING"; continue }
  $addr = (& cast wallet address --private-key $key 2>$null).Trim()
  $bal = (& cast balance $addr --rpc-url $rpc 2>$null).Trim()
  Write-Output "$keyName address=$addr balance_wei=$bal"
}

$anchor = $envMap['ANCHOR_CONTRACT_ADDRESS']
if (-not [string]::IsNullOrWhiteSpace($anchor)) {
  $code = (& cast code $anchor --rpc-url $rpc 2>$null).Trim()
  Write-Output "ANCHOR_CONTRACT_ADDRESS=$anchor code_len=$($code.Length)"
}
