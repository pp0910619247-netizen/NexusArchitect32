# Deploys core contracts to Amoy using backend/.env (values never printed).
$ErrorActionPreference = 'Stop'
$envMap = @{}
foreach ($line in (Get-Content 'D:\nex3.2\packages\backend\.env')) {
  $t = $line.Trim()
  if ($t -eq '' -or $t.StartsWith('#')) { continue }
  $i = $t.IndexOf('=')
  if ($i -gt 0) { $envMap[$t.Substring(0, $i).Trim()] = $t.Substring($i + 1).Trim() }
}
$env:PRIVATE_KEY = $envMap['DEPLOYER_PRIVATE_KEY']
$env:TEAM_ADDRESS = $envMap['TEAM_VESTING_ADDRESS']
$env:AMOY_RPC = $envMap['AMOY_RPC_URL']
if ([string]::IsNullOrWhiteSpace($env:PRIVATE_KEY) -or [string]::IsNullOrWhiteSpace($env:TEAM_ADDRESS)) {
  Write-Output 'MISSING_DEPLOYER_OR_TEAM'
  exit 1
}
$env:PATH = "$env:USERPROFILE\foundry;" + $env:PATH
Set-Location 'D:\nex3.2\packages\contracts'
forge script script/Deploy.s.sol --rpc-url $env:AMOY_RPC --legacy --gas-price 30000000000 --broadcast -vvvv
