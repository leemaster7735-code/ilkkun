#requires -Version 5.1
<#
  모노레포 루트(ilkkun)에서 관리자·모바일 순차 빌드.
  선행 검증: 기본 `npm run verify:all` (PR CI의 reusable-verify-all 과 동일).
  사용:  PS> .\deploy\build-all.ps1
         PS> .\deploy\build-all.ps1 -SkipVerify
  Unix: bash deploy/build-all.sh  |  bash deploy/build-all.sh --skip-verify
#>
param(
    [switch] $SkipVerify
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $root

if (-not $SkipVerify) {
    Write-Host '>> npm run verify:all' -ForegroundColor Cyan
    npm run verify:all
}

Write-Host '>> admin npm run build' -ForegroundColor Cyan
npm run build --prefix admin

Write-Host '>> mobile npm run build' -ForegroundColor Cyan
npm run build --prefix mobile

Write-Host 'Done.' -ForegroundColor Green
