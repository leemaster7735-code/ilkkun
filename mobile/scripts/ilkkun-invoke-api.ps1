# Windows PowerShell 5.1 + PowerShell 7 — HTTP 호출 (SkipHttpErrorCheck 미사용)
function Invoke-IlkkunApi {
  param(
    [Parameter(Mandatory = $true)][string]$Uri,
    [string]$Method = 'GET',
    [hashtable]$Headers = @{},
    [string]$Body = $null
  )
  $params = @{
    Uri             = $Uri
    Method          = $Method
    Headers         = $Headers
    UseBasicParsing = $true
  }
  if ($null -ne $Body) { $params['Body'] = $Body }
  if ($Headers['Content-Type']) { $params['ContentType'] = $Headers['Content-Type'] }

  try {
    $r = Invoke-WebRequest @params
    return [PSCustomObject]@{
      StatusCode = [int]$r.StatusCode
      Content    = [string]$r.Content
      Json       = $null
    }
  } catch {
    $resp = $_.Exception.Response
    if (-not $resp) { throw }
    $code = [int]$resp.StatusCode
    $stream = $resp.GetResponseStream()
    if (-not $stream) {
      return [PSCustomObject]@{ StatusCode = $code; Content = ''; Json = $null }
    }
    $reader = New-Object System.IO.StreamReader($stream)
    try { $text = $reader.ReadToEnd() } finally { $reader.Dispose() }
    return [PSCustomObject]@{
      StatusCode = $code
      Content    = [string]$text
      Json       = $null
    }
  }
}

function ConvertFrom-IlkkunApiJson {
  param([string]$Content)
  if (-not $Content -or -not $Content.Trim()) { return $null }
  try { return $Content | ConvertFrom-Json } catch { return $null }
}
