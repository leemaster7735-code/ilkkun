# 관리자 SPA + 모바일 Web(dist) 빌드·배포·(선택) nginx / Node 재시작 한 번에
#
# 사용 (PowerShell):
#   cd C:\ilkkun\admin
#   $env:DEPLOY_SSH_TARGET = "root@175.126.82.222"
#   $env:ILKKUN_DEPLOY_TARGET = $env:DEPLOY_SSH_TARGET   # 모바일 zip 업로드 동일 호스트
#   npm run ship:all
#
# 선택 환경 변수:
#   DEPLOY_REMOTE_PATH     기본 /var/www/ilkkun-admin
#   ILKKUN_MOBILE_ROOT     모바일 레포 경로 (기본: 관리자 상위 폴더의 ..\mobile)
#   ILKKUN_NODE_SERVICE    systemctl 서비스명 (기본 ilkkun-node, -RestartNode 일 때만)
#
# 매개변수:
#   -SshTarget root@175.126.82.222
#   -ReloadNginx:$false   모바일 배포 단계에서 nginx reload 끔(관리자 쪽은 build-deploy-restart 가 기본 reload)
#   -RestartNode          배포 후 sudo systemctl restart ilkkun-node
#   -MobileRoot D:\path\to\mobile

param(
  [string] $SshTarget = "",
  [switch] $ReloadNginx,
  [switch] $RestartNode,
  [string] $MobileRoot = ""
)

$ErrorActionPreference = "Stop"

function Resolve-SshTarget {
  $t = $SshTarget.Trim()
  if ($t) { return $t }
  $e = [string]$env:DEPLOY_SSH_TARGET
  if ($e.Trim()) { return $e.Trim() }
  $m = [string]$env:ILKKUN_DEPLOY_TARGET
  if ($m.Trim()) { return $m.Trim() }
  return "root@175.126.82.222"
}

$target = Resolve-SshTarget

$adminRoot = Split-Path -Parent $PSScriptRoot
$ilkkunRoot = Split-Path -Parent $adminRoot
$mobileRepo = if ($MobileRoot.Trim()) { $MobileRoot.Trim() } else { Join-Path $ilkkunRoot "mobile" }

if (-not (Test-Path (Join-Path $mobileRepo "package.json"))) {
  Write-Host "모바일 프로젝트를 찾을 수 없습니다: $mobileRepo" -ForegroundColor Red
  Write-Host "  -MobileRoot 로 경로를 지정하거나 ILKKUN_MOBILE_ROOT 를 설정하세요." -ForegroundColor Yellow
  exit 3
}

$env:DEPLOY_SSH_TARGET = $target
if ([string]::IsNullOrWhiteSpace($env:ILKKUN_DEPLOY_TARGET)) {
  $env:ILKKUN_DEPLOY_TARGET = $target
}

Write-Host "`n========== [1/2] PC 관리자: 빌드 + dist 업로드 + nginx reload ==========`n" -ForegroundColor Cyan
Set-Location $adminRoot
& (Join-Path $adminRoot "scripts\build-deploy-restart.ps1")
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`n========== [2/2] 모바일 Web: 빌드 + zip 업로드 ==========`n" -ForegroundColor Cyan
Set-Location $mobileRepo

$bdw = Join-Path $mobileRepo "scripts\build-deploy-web.ps1"
if (-not (Test-Path $bdw)) {
  Write-Host "없음: $bdw" -ForegroundColor Red
  exit 4
}

$bdwArgs = @{
  Target = $target
}
if ($ReloadNginx) { $bdwArgs['ReloadNginx'] = $true }
& $bdw @bdwArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if ($RestartNode) {
  $svc = [string]$env:ILKKUN_NODE_SERVICE
  if ([string]::IsNullOrWhiteSpace($svc)) { $svc = "ilkkun-node" }
  Write-Host "`n>>> ssh: sudo systemctl restart $svc`n" -ForegroundColor Cyan
  ssh $target "sudo systemctl restart $svc"
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Node 재시작 실패(서비스명·sudo 권한 확인). 수동: ssh $target sudo systemctl restart $svc" -ForegroundColor Yellow
    exit $LASTEXITCODE
  }
}
else {
  Write-Host "`n>>> Node API 재시작은 건너뜀. server/index.mjs 반영 후 필요하면:" -ForegroundColor DarkGray
  Write-Host "    ssh $target sudo systemctl restart ilkkun-node" -ForegroundColor DarkGray
}

Write-Host "`n>>> 전체 완료 (관리자 dist + 모바일 Web zip)" -ForegroundColor Green
Write-Host "    API(server/index.mjs)는 서버에 별도 반영 후 -RestartNode 로 재시작하세요.`n" -ForegroundColor DarkGray
