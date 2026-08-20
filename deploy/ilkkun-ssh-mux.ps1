# Shared OpenSSH helpers for non-interactive-friendly deploys.
# Dot-source from ship/deploy scripts, then call Start-IlkkunSshMux once per target.
#
# Effect: first ssh/scp may ask for password/key once; later calls reuse ControlMaster
# so the pipeline does not stop mid-way waiting for Enter/password again.

function Get-IlkkunSshMuxSocket {
  param([Parameter(Mandatory = $true)][string]$Target)
  $safe = ($Target -replace '[^a-zA-Z0-9._@-]', '_')
  $dir = Join-Path $env:TEMP 'ilkkun-ssh-mux'
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  # OpenSSH ControlPath on Windows prefers forward slashes
  return ((Join-Path $dir $safe) -replace '\\', '/')
}

function Get-IlkkunSshExtraArgs {
  $sock = [string]$env:ILKKUN_SSH_MUX_PATH
  if ([string]::IsNullOrWhiteSpace($sock)) { return @() }
  return @(
    '-o', 'ControlMaster=auto',
    '-o', ("ControlPath={0}" -f $sock),
    '-o', 'ControlPersist=600',
    '-o', 'ServerAliveInterval=30'
  )
}

function Start-IlkkunSshMux {
  param([Parameter(Mandatory = $true)][string]$Target)
  $sock = Get-IlkkunSshMuxSocket $Target
  $env:ILKKUN_SSH_MUX_PATH = $sock
  $env:ILKKUN_SSH_MUX_TARGET = $Target.Trim()

  Write-Host '>>> SSH mux: opening shared session (password/key at most once; rest is automatic)' -ForegroundColor Cyan

  $args = @(
    '-o', 'ControlMaster=yes',
    '-o', ("ControlPath={0}" -f $sock),
    '-o', 'ControlPersist=600',
    '-o', 'ServerAliveInterval=30',
    '-o', 'StrictHostKeyChecking=accept-new',
    '-fnN',
    $Target.Trim()
  )
  & ssh @args
  if ($null -ne $LASTEXITCODE -and $LASTEXITCODE -ne 0) {
    Write-Host 'WARN: SSH ControlMaster start failed — falling back to per-command ssh/scp (may prompt again).' -ForegroundColor Yellow
    Remove-Item Env:\ILKKUN_SSH_MUX_PATH -ErrorAction SilentlyContinue
    Remove-Item Env:\ILKKUN_SSH_MUX_TARGET -ErrorAction SilentlyContinue
    return $false
  }
  return $true
}

function Stop-IlkkunSshMux {
  $sock = [string]$env:ILKKUN_SSH_MUX_PATH
  $target = [string]$env:ILKKUN_SSH_MUX_TARGET
  if (-not [string]::IsNullOrWhiteSpace($sock) -and -not [string]::IsNullOrWhiteSpace($target)) {
    & ssh -o ("ControlPath={0}" -f $sock) -O exit $target 2>$null | Out-Null
  }
  Remove-Item Env:\ILKKUN_SSH_MUX_PATH -ErrorAction SilentlyContinue
  Remove-Item Env:\ILKKUN_SSH_MUX_TARGET -ErrorAction SilentlyContinue
}

function Invoke-IlkkunSsh {
  param(
    [Parameter(Mandatory = $true)][string]$Target,
    [Parameter(Mandatory = $true)][string]$RemoteCommand
  )
  $extra = @(Get-IlkkunSshExtraArgs)
  & ssh @extra $Target $RemoteCommand
  return $LASTEXITCODE
}

function Invoke-IlkkunScp {
  param(
    [Parameter(Mandatory = $true)][object[]]$ScpArgs
  )
  $extra = @(Get-IlkkunSshExtraArgs)
  & scp @extra @ScpArgs
  return $LASTEXITCODE
}
