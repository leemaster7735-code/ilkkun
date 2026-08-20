# Pack server bundle for upload.
# Run: cd C:\ilkkun\mobile
#      powershell -ExecutionPolicy Bypass -File .\scripts\package-for-server.ps1

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..

if (-not (Test-Path "dist\index.html")) {
    Write-Host "dist not found. Run: npm run build (Vite dev must be stopped)" -ForegroundColor Yellow
    exit 1
}

$zipName = "ilkkun-server-upload.zip"
if (Test-Path $zipName) { Remove-Item $zipName -Force }

$temp = Join-Path $env:TEMP "ilkkun-upload-pack"
if (Test-Path $temp) { Remove-Item $temp -Recurse -Force }
New-Item -ItemType Directory -Path $temp | Out-Null

Copy-Item -Recurse "dist" (Join-Path $temp "dist")
Copy-Item -Recurse "deploy" (Join-Path $temp "deploy")
Copy-Item -Recurse "server" (Join-Path $temp "server")

$requiredServerLibs = @(
    "server\lib\recruitApplicantMatchPurge.mjs",
    "server\lib\purgeRecruitTestData.mjs",
    "server\lib\jobsListCacheGate.mjs",
    "server\lib\fiveMenuApiAliases.mjs",
    "server\lib\jobsListEtag.mjs",
    "server\lib\wrapAsyncRoute.mjs",
    "server\lib\redisShared.mjs",
    "services\jobs\listSigV1.mjs",
    "services\jobs\jobsListCacheKeys.mjs",
    "server\lib\recruitUiCanonical.mjs",
    "server\lib\jobsCounters.mjs"
)
foreach ($rel in $requiredServerLibs) {
    if (-not (Test-Path $rel)) {
        Write-Error "Missing required server file: $rel (Node will crash on start)"
    }
}

# server/index.mjs imports ../services/errand/... and server/lib imports ../services/jobs/...
# packages/@ilkkun/api 는 서버에 없을 수 있음 — server/lib 은 services/*.mjs 상대 경로 사용
if (Test-Path "services\errand") {
  $svcDest = Join-Path $temp "services"
  if (-not (Test-Path $svcDest)) { New-Item -ItemType Directory -Path $svcDest | Out-Null }
  Copy-Item -Recurse "services\errand" (Join-Path $svcDest "errand")
}
if (Test-Path "services\jobs") {
  $svcDest = Join-Path $temp "services"
  if (-not (Test-Path $svcDest)) { New-Item -ItemType Directory -Path $svcDest | Out-Null }
  Copy-Item -Recurse "services\jobs" (Join-Path $svcDest "jobs")
}
# server/lib/recruitUiCanonical.mjs ← services/recruitMenu 동기화 (server/ 번들에 항상 포함)
if (Test-Path "services\recruitMenu\recruitUiCanonical.mjs") {
  Copy-Item "services\recruitMenu\recruitUiCanonical.mjs" "server\lib\recruitUiCanonical.mjs" -Force
}

Copy-Item "package.json" $temp
Copy-Item "package-lock.json" $temp
Copy-Item "deploy\START-HERE-KO.txt" $temp

# Compress-Archive may embed backslash paths that confuse Linux unzip.
# tar -a builds a ZIP with forward-slash paths (same as package-dist-web-zip.ps1).
$out = Join-Path (Get-Location) $zipName
Write-Host ">>> $zipName (tar -a, Linux-friendly paths)" -ForegroundColor Cyan
& tar.exe -a -c -f $out -C $temp .
if ($LASTEXITCODE -ne 0) {
    Write-Error "tar.exe failed (exit $LASTEXITCODE). Windows 10+ built-in tar required."
}
Remove-Item $temp -Recurse -Force

Write-Host "Done: $out" -ForegroundColor Green
