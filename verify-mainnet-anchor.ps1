# Read-only checks of the deployed MilestoneAnchor on Polygon mainnet (137).
# Addresses and balances only - never key material.
param([string]$Contract = '')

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
if ([string]::IsNullOrWhiteSpace($Contract)) { $Contract = $envMap['ANCHOR_CONTRACT_ADDRESS'] }
if ([string]::IsNullOrWhiteSpace($Contract)) { Write-Output 'MISSING_CONTRACT_ADDRESS'; exit 1 }

$env:PATH = "$env:USERPROFILE\.foundry\bin;" + $env:PATH
$chainId = (& cast chain-id --rpc-url $rpc 2>$null).Trim()
$code = (& cast code $Contract --rpc-url $rpc 2>$null).Trim()
$owner = (& cast call $Contract 'owner():(address)' --rpc-url $rpc 2>$null).Trim()
Write-Output "rpc_chain_id=$chainId"
Write-Output "contract=$Contract"
Write-Output "code_len=$($code.Length)"
Write-Output "owner=$owner"
Write-Output "polygonscan=https://polygonscan.com/address/$Contract"
