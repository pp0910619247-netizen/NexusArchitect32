$r = Invoke-RestMethod -Uri 'https://api.github.com/repos/foundry-rs/foundry/releases/latest'
$url = ($r.assets | Where-Object { $_.name -like 'foundryup*x86_64*windows*msvc*' }).browser_download_url
Write-Host $url