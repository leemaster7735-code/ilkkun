# Sets THIS process console to UTF-8 (65001). cmd.exe chcp in a child does NOT fix parent PowerShell.

function Initialize-IlkkunConsoleUtf8 {
  if ($env:OS -notmatch 'Windows') { return }

  try {
    if (-not ('IlkkunDeployConsoleCP' -as [type])) {
      Add-Type @'
using System.Runtime.InteropServices;
public static class IlkkunDeployConsoleCP {
  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern bool SetConsoleCP(uint wCodePageID);
  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern bool SetConsoleOutputCP(uint wCodePageID);
}
'@
    }
    [void][IlkkunDeployConsoleCP]::SetConsoleCP(65001)
    [void][IlkkunDeployConsoleCP]::SetConsoleOutputCP(65001)
  }
  catch {}

  try {
    $enc = New-Object System.Text.UTF8Encoding $false
    [Console]::OutputEncoding = $enc
    [Console]::InputEncoding = $enc
    $global:OutputEncoding = $enc
  }
  catch {}
}
