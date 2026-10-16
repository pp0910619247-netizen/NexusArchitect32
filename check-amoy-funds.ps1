# Prints deployer address + POL balance only (never key material).
$ErrorActionPreference = 'Stop'
$envMap = @{}
foreach ($line in (Get-Content 'D:\nex3.2\packages\backend\.env')) {
  $t = $line.Trim()
  if ($t -eq '' -or $t.StartsWith('#')) { continue }
  $i = $t.IndexOf('=')
  if ($i -gt 0) { $envMap[$t.Substring(0, $i).Trim()] = $t.Substring($i + 1).Trim() }
}
$rpc = $envMap['AMOY_RPC_URL']
$key = $envMap['DEPLOYER_PRIVATE_KEY']
if ([string]::IsNullOrWhiteSpace($rpc) -or [string]::IsNullOrWhiteSpace($key)) {
  Write-Output 'MISSING_RPC_OR_KEY'
  exit 1
}
$env:PATH = "$env:USERPROFILE\foundry;" + $env:PATH
$addr = (cast wallet address --private-key $key 2>$null).Trim()
Write-Output "address=$addr"
$bal = (cast balance $addr --rpc-url $rpc 2>$null).Trim()
Write-Output "balance_wei=$bal"
