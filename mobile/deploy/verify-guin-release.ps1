# 구인 릴리즈 배포 후 검증 — Purge 응답·match-confirm 라우트 (PS 5.1 호환)
#
#   $env:ILKKUN_ADMIN_TOKEN = '<운영 토큰>'
#   .\deploy\verify-guin-release.ps1
#   .\deploy\verify-guin-release.ps1 -SkipPurge
#
# ※ -SkipHttpErrorCheck 는 이 스크립트 매개변수가 아닙니다. 붙이면 바인딩 에러 납니다.
#
param(
  [string]$Receipt = '20260522-L3PAVL',
  [string]$ApiBase = 'https://ilkkun.store/api',
  [string]$AdminToken = '',
  [switch]$SkipPurge,
  [switch]$PurgeApply
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
. (Join-Path $root 'scripts\ps-console-utf8.ps1')
Initialize-IlkkunConsoleUtf8
. (Join-Path $root 'scripts\ilkkun-invoke-api.ps1')

$base = $ApiBase.TrimEnd('/')
$token = [string]$AdminToken
if (-not $token.Trim()) { $token = [string]$env:ILKKUN_ADMIN_TOKEN }
$token = $token.Trim()

Write-Host "`n=== [1/2] Purge by listingReceiptNo ===" -ForegroundColor Cyan
if ($SkipPurge) {
  Write-Host '(SkipPurge)' -ForegroundColor DarkGray
} elseif (-not $token) {
  Write-Host 'SKIP: ILKKUN_ADMIN_TOKEN 없음' -ForegroundColor Yellow
} else {
  $purgeArgs = @{
    Receipt    = $Receipt
    ApiBase    = $ApiBase
    AdminToken = $token
  }
  if ($PurgeApply) { $purgeArgs['Apply'] = $true }
  & (Join-Path $PSScriptRoot 'purge-receipt-admin-api.ps1') @purgeArgs
  Write-Host ''
  Write-Host '※ 응답: ok, dryRun, listingReceiptNo, removed, sample[]' -ForegroundColor DarkGray
}

Write-Host "`n=== [2/2] POST /jobs/match-confirm (라우트 존재 여부) ===" -ForegroundColor Cyan
$mcUri = "$base/jobs/match-confirm"
$mc = Invoke-IlkkunApi -Uri $mcUri -Method POST -Headers @{ 'Content-Type' = 'application/json' } -Body '{}'
Write-Host "StatusCode: $($mc.StatusCode)"
if ($mc.StatusCode -eq 401) {
  Write-Host 'OK: 401 = 라우트 반영됨 (로그인 필요)' -ForegroundColor Green
} elseif ($mc.StatusCode -eq 404) {
  Write-Host 'FAIL: 404 = Node 번들 미반영 또는 재시작 필요' -ForegroundColor Red
  if ($mc.Content) { Write-Host $mc.Content }
  exit 2
} else {
  Write-Host "NOTE: 기대값 401, 실제 $($mc.StatusCode)" -ForegroundColor Yellow
  if ($mc.Content) { Write-Host $mc.Content }
}

Write-Host "`n=== [3/3] 실기기 QA (수동) ===" -ForegroundColor Cyan
Write-Host @"
  - 구인 목록: $Receipt 미노출
  - 매칭 확정: 1회 요청 → 매칭내역(구인) + 30분 타이머
  - 삭제: 목록에서 즉시 사라짐 (JSONB isDeleted)
"@

Write-Host "`n>>> 검증 종료. [1][2] 출력을 채팅에 붙여넣으세요.`n" -ForegroundColor Green
