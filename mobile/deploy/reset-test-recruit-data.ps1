# Windows PowerShell — 구인·4메뉴·매칭내역 DB 초기화 (로컬 PC에서 node 실행)
#
#   cd C:\ilkkun\mobile
#   .\deploy\reset-test-recruit-data.ps1              # 미리보기
#   .\deploy\reset-test-recruit-data.ps1 -Apply       # 실제 삭제
#   .\deploy\reset-test-recruit-data.ps1 -Apply -Scope mh
#
# .env 에 ILKKUN_DATABASE_URL 이 있으면 운영 PG 에 연결합니다.
# ※ C:\var\www\ilkkun-mobile 은 서버 Linux 경로 복사본이 아닙니다. 반드시 C:\ilkkun\mobile 에서 실행하세요.

param(
  [switch]$Apply,
  [ValidateSet('recruit', 'mh', 'all-jobs')]
  [string]$Scope = 'recruit'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
. (Join-Path $root 'scripts\ps-console-utf8.ps1')
Initialize-IlkkunConsoleUtf8

$env:SCOPE = $Scope
if ($Apply) {
  $env:DRY_RUN = '0'
  $env:CONFIRM_RESET = 'test-recruit'
} else {
  $env:DRY_RUN = '1'
  Remove-Item Env:CONFIRM_RESET -ErrorAction SilentlyContinue
}

$script = Join-Path $root 'server\scripts\reset-test-recruit-data.mjs'
if (-not (Test-Path $script)) {
  Write-Error "스크립트 없음: $script — C:\ilkkun\mobile 에서 실행했는지 확인하세요."
}

Write-Host ">>> node $script (DRY_RUN=$($env:DRY_RUN), SCOPE=$Scope)`n" -ForegroundColor Cyan
$out = node $script 2>&1 | Out-String
Write-Host $out
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if ($out -match 'pg:\s*false' -or $out -match 'DATABASE_URL 없음') {
  Write-Host ""
  Write-Host "[WARN] PC .env has no ILKKUN_DATABASE_URL / DATABASE_URL." -ForegroundColor Yellow
  Write-Host "       Only server/data/jobs.json was touched — NOT production PostgreSQL." -ForegroundColor Yellow
  Write-Host "       Use: .\deploy\reset-test-recruit-data-from-pc.ps1  (after ship -SkipWeb)" -ForegroundColor Yellow
  if ($Apply) { exit 2 }
}

if (-not $Apply) {
  Write-Host ""
  Write-Host "Apply (local file only unless .env has DB URL):" -ForegroundColor Yellow
  Write-Host "  .\deploy\reset-test-recruit-data.ps1 -Apply" -ForegroundColor Yellow
  Write-Host "Production DB purge from PC:" -ForegroundColor Yellow
  Write-Host "  .\deploy\reset-test-recruit-data-from-pc.ps1 -Apply" -ForegroundColor Yellow
}
