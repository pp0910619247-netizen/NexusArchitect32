# Verifies anchor deployment on Amoy (addresses only, never keys).
$ErrorActionPreference = 'Stop'
$envMap = @{}
foreach ($line in (Get-Content 'D:\nex3.2\packages\backend\.env')) {
  $t = $line.Trim()
  if ($t -eq '' -or $t.StartsWith('#')) { continue }
  $i = $t.IndexOf('=')
  if ($i -gt 0) { $envMap[$t.Substring(0, $i).Trim()] = $t.Substring($i + 1).Trim() }
}
$rpc = $envMap['AMOY_RPC_URL']
$env:PATH = "$env:USERPROFILE\foundry;" + $env:PATH
$addr = '0x54E1885C146dE4D517E10B2edC9eB41c92235372'
$code = (cast code $addr --rpc-url $rpc 2>$null).Trim()
Write-Output ("code_len=" + $code.Length)
$owner = (cast call $addr 'owner():(address)' --rpc-url $rpc 2>$null).Trim()
Write-Output ("owner=" + $owner)
$deployer = '0xc440a6d5a28eBF685E085ED6716dcFF17e074125'
$bal = (cast balance $deployer --rpc-url $rpc 2>$null).Trim()
Write-Output ("deployer_balance_wei=" + $bal)
