# dev.ilkkun.local을 hosts에 추가하는 스크립트 (관리자 권한 필요)
# 실행: PowerShell을 관리자 권한으로 열고 .\scripts\add-hosts-dev-ilkkun.ps1

$hostsPath = "C:\Windows\System32\drivers\etc\hosts"
$entry = "127.0.0.1  dev.ilkkun.local"
$comment = "# ilkkun local map dev"

$content = Get-Content $hostsPath -Raw
if ($content -match "dev\.ilkkun\.local") {
    Write-Host "dev.ilkkun.local is already in hosts file." -ForegroundColor Yellow
    exit 0
}

Add-Content -Path $hostsPath -Value "`n$comment`n$entry"
Write-Host "Added dev.ilkkun.local to hosts. Restart browser and access http://dev.ilkkun.local:5173" -ForegroundColor Green
