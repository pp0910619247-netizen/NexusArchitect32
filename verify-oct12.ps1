# Checks the Oct-12 Amoy deployment set (addresses only, never keys).
$ErrorActionPreference = 'Stop'
$rpc = 'https://polygon-amoy.g.alchemy.com/v2/A5344FXLhOt_zcs99k_tx'
$env:PATH = "$env:USERPROFILE\foundry;" + $env:PATH
$contracts = @(
  @('NexToken', '0x0892d2157e00924f9cc9ae8b94cc50018d4dc7f7'),
  @('ImpactTreasury', '0x0157d3bb64e379a5615b0259513ba7f940698c7a'),
  @('NexusMining', '0x62dcf14c9a1258b912657de7cacdd50d32769187'),
  @('TeamVesting', '0x614d5f95d7c5facd3cd2e297dcfaac57413fdef3'),
  @('MilestoneAnchor', '0x91e265e9b34bdc87af96013a17129a7d69948784'),
  @('QuizQuestionSet', '0x4bbd14c40e009e9dd328d84f3a081eb3575554df')
)
foreach ($c in $contracts) {
  $code = (cast code $c[1] --rpc-url $rpc 2>$null).Trim()
  Write-Output ("{0} code_len={1}" -f $c[0], $code.Length)
}
$supply = (cast call 0x0892d2157e00924f9cc9ae8b94cc50018d4dc7f7 'totalSupply():(uint256)' --rpc-url $rpc 2>$null).Trim()
Write-Output ("NexToken_totalSupply_wei=" + $supply)
$cap = (cast call 0x0892d2157e00924f9cc9ae8b94cc50018d4dc7f7 'CAP():(uint256)' --rpc-url $rpc 2>$null).Trim()
Write-Output ("NexToken_cap_wei=" + $cap)
