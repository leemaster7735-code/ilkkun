# 배포 SSH 대상: -Target > $env:ILKKUN_DEPLOY_TARGET > 운영 기본 호스트
$script:IlkkunDefaultDeployTarget = 'root@175.126.82.222'

function Get-IlkkunDeployTarget {
  param(
    [Parameter(Mandatory = $false)]
    [string]$ExplicitTarget = ''
  )
  $t = [string]$ExplicitTarget
  if ($t -and $t.Trim() -ne '') {
    return $t.Trim()
  }
  $envT = [string]$env:ILKKUN_DEPLOY_TARGET
  if ($envT -and $envT.Trim() -ne '') {
    Write-Host "[deploy] ILKKUN_DEPLOY_TARGET: $($envT.Trim())" -ForegroundColor DarkGray
    return $envT.Trim()
  }
  Write-Host "[deploy] default SSH: $script:IlkkunDefaultDeployTarget" -ForegroundColor DarkGray
  return $script:IlkkunDefaultDeployTarget
}
