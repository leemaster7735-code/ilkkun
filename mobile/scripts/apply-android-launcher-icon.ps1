# PNG 원본 → mipmap-* ic_launcher.png / ic_launcher_round.png / ic_launcher_foreground.png 생성
# 사용: powershell -ExecutionPolicy Bypass -File ./scripts/apply-android-launcher-icon.ps1 -Source "C:\path\to\icon.png"
param(
    [Parameter(Mandatory = $true)]
    [string]$Source,
    [string]$AndroidRes = ""
)

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $AndroidRes -or $AndroidRes.Trim() -eq "") {
    $AndroidRes = [System.IO.Path]::GetFullPath((Join-Path $here "..\android\app\src\main\res"))
}

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $Source)) {
    Write-Host "Source not found: $Source" -ForegroundColor Red
    exit 1
}

Add-Type -AssemblyName System.Drawing

function Write-FittedPng {
    param(
        [System.Drawing.Image]$Img,
        [int]$W,
        [int]$H,
        [string]$OutPath,
        [double]$ContentScale = 1.0
    )
    $bmp = New-Object System.Drawing.Bitmap $W, $H, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
        $g.Clear([System.Drawing.Color]::FromArgb(0, 0, 0, 0))
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality

        # 비율 유지(왜곡 없음) + 중앙 정렬 + 안전 여백
        $safeW = [double]$W * [Math]::Max(0.1, [Math]::Min(1.0, $ContentScale))
        $safeH = [double]$H * [Math]::Max(0.1, [Math]::Min(1.0, $ContentScale))
        $ratioX = $safeW / [double]$Img.Width
        $ratioY = $safeH / [double]$Img.Height
        $ratio = [Math]::Min($ratioX, $ratioY)
        $drawW = [Math]::Max(1.0, [double]$Img.Width * $ratio)
        $drawH = [Math]::Max(1.0, [double]$Img.Height * $ratio)
        $x = ([double]$W - $drawW) / 2.0
        $y = ([double]$H - $drawH) / 2.0
        $destRect = New-Object System.Drawing.RectangleF([float]$x, [float]$y, [float]$drawW, [float]$drawH)
        $srcRect = New-Object System.Drawing.RectangleF(0, 0, [float]$Img.Width, [float]$Img.Height)
        $g.DrawImage($Img, $destRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
        $dir = Split-Path -Parent $OutPath
        if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
        $bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
    }
    finally {
        $g.Dispose()
        $bmp.Dispose()
    }
}

# (폴더, 런처 dp 48 베이스, 포그라운드 108dp 베이스)
$rows = @(
    @{ Folder = "mipmap-mdpi"; L = 48; F = 108 }
    @{ Folder = "mipmap-hdpi"; L = 72; F = 162 }
    @{ Folder = "mipmap-xhdpi"; L = 96; F = 216 }
    @{ Folder = "mipmap-xxhdpi"; L = 144; F = 324 }
    @{ Folder = "mipmap-xxxhdpi"; L = 192; F = 432 }
)

$img = [System.Drawing.Image]::FromFile((Resolve-Path -LiteralPath $Source))

try {
    foreach ($row in $rows) {
        $dir = Join-Path $AndroidRes $row.Folder
        Write-FittedPng -Img $img -W $row.L -H $row.L -OutPath (Join-Path $dir "ic_launcher.png") -ContentScale 0.9
        Write-FittedPng -Img $img -W $row.L -H $row.L -OutPath (Join-Path $dir "ic_launcher_round.png") -ContentScale 0.9
        # Adaptive foreground는 마스크 안전영역 중심으로 더 여유 있게
        Write-FittedPng -Img $img -W $row.F -H $row.F -OutPath (Join-Path $dir "ic_launcher_foreground.png") -ContentScale 0.82
    }
}
finally {
    $img.Dispose()
}

Write-Host "Launcher icons updated under $AndroidRes\mipmap-*" -ForegroundColor Green
