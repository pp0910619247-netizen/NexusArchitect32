# Deploys MilestoneAnchor to Polygon mainnet (chainId 137) via forge script.
#
# DEFAULT = SIMULATION ONLY. Real deploy requires -Broadcast AND env
# APPROVED_MAINNET=YES (per-instance owner approval, AGENTS.md §9).
#
# Values are read from packages/backend/.env and never printed.
# Optional: ANCHOR_OWNER in .env hands ownership to a different address.
param([switch]$Broadcast)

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
$env:PRIVATE_KEY = $envMap['DEPLOYER_PRIVATE_KEY']
if ([string]::IsNullOrWhiteSpace($env:PRIVATE_KEY)) { Write-Output 'MISSING_DEPLOYER_KEY'; exit 1 }
if (-not [string]::IsNullOrWhiteSpace($envMap['ANCHOR_OWNER'])) { $env:ANCHOR_OWNER = $envMap['ANCHOR_OWNER'] }

$env:PATH = "$env:USERPROFILE\.foundry\bin;" + $env:PATH
Set-Location 'D:\nex3.2\packages\contracts'

$chainId = (& cast chain-id --rpc-url $rpc 2>$null).Trim()
$deployer = (& cast wallet address --private-key $env:PRIVATE_KEY 2>$null).Trim()
Write-Output "rpc_chain_id=$chainId deployer=$deployer"
if ($chainId -ne '137') { Write-Output 'REFUSED: RPC is not Polygon mainnet (137)'; exit 1 }

$forgeArgs = @('script', 'script/DeployMilestoneAnchor.s.sol', '--rpc-url', $rpc, '-vvvv')
if ($Broadcast) {
  if ($env:APPROVED_MAINNET -ne 'YES') {
    Write-Output 'REFUSED: set APPROVED_MAINNET=YES only after explicit owner approval (AGENTS.md §9)'
    exit 2
  }
  $forgeArgs += @('--broadcast', '--slow')
  $scan = $envMap['POLYGONSCAN_API_KEY']
  if (-not [string]::IsNullOrWhiteSpace($scan)) { $forgeArgs += @('--verify', '--etherscan-api-key', $scan) }
  Write-Output 'BROADCASTING TO MAINNET (owner-approved)'
} else {
  Write-Output 'SIMULATION ONLY - no transactions will be sent. Re-run with -Broadcast after approval.'
}

& "$env:USERPROFILE\.foundry\bin\forge.exe" @forgeArgs
