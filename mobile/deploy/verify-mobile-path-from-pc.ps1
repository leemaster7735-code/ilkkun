# Run FROM YOUR PC (PowerShell). Runs server-verify-mobile-path.sh on the Linux host via base64 (no BOM/CRLF issues).
#
#   .\deploy\verify-mobile-path-from-pc.ps1 -Target root@175.126.82.222

param(
  [Parameter(Mandatory = $false)]
  [string]$Target = "root@175.126.82.222"
)

$ErrorActionPreference = "Stop"
if (-not $Target -or $Target.Trim() -eq "") {
  $Target = [string]$env:ILKKUN_DEPLOY_TARGET
}
if (-not $Target -or $Target.Trim() -eq "") {
  $Target = "root@175.126.82.222"
}

$here = $PSScriptRoot
$sh = Join-Path $here "server-verify-mobile-path.sh"
if (-not (Test-Path $sh)) {
  Write-Error "Missing: $sh"
}

$sr = New-Object System.IO.StreamReader($sh, [System.Text.UTF8Encoding]::new($false), $true)
$raw = $sr.ReadToEnd()
$sr.Close()
$raw = $raw.TrimStart([char]0xFEFF)
$raw = $raw -replace "`r`n", "`n" -replace "`r", "`n"

$utf8 = New-Object System.Text.UTF8Encoding $false
$b64 = [Convert]::ToBase64String($utf8.GetBytes($raw))

Write-Host ">>> ssh $Target (base64 | bash -s)`n" -ForegroundColor Cyan
ssh $Target "echo $b64 | base64 -d | bash -s"
