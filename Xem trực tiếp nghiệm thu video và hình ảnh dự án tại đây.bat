@echo off
setlocal
chcp 65001 >nul 2>&1
pushd "%~dp0"

powershell.exe -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference = 'SilentlyContinue';" ^
  "$base = (Get-Location).Path;" ^
  "function Test-Url($u) { try { $r = Invoke-WebRequest -UseBasicParsing -Method Head -Uri $u -TimeoutSec 2; return ($r.StatusCode -eq 200) } catch { return $false } };" ^
  "$viteUrl = 'http://127.0.0.1:5173/nghiem-thu/gallery.html';" ^
  "if (Test-Url $viteUrl) { Write-Host 'Dang mo trang nghiem thu tren he thong web (port 5173)...' -ForegroundColor Green; Start-Process $viteUrl; exit 0 };" ^
  "$candidates = @(" ^
  "  (Join-Path $base 'docs\acceptance\2026-11-28')," ^
  "  (Join-Path (Split-Path $base -Parent) 'pvh-web\docs\acceptance\2026-11-28')," ^
  "  (Join-Path $base 'nghiem-thu')" ^
  ");" ^
  "$accDir = $candidates | Where-Object { Test-Path -LiteralPath (Join-Path $_ 'gallery.html') } | Select-Object -First 1;" ^
  "if (-not $accDir) {" ^
  "  Write-Host 'Chua tim thay he thong web dang chay (:5173) hoac thu muc pvh-web\docs\acceptance\2026-11-28.' -ForegroundColor Yellow;" ^
  "  Write-Host 'Hay chay CHAY-WEB-DEMO.bat trong thu muc pvh-web roi nhap lai nut nay.' -ForegroundColor Cyan;" ^
  "  if (Test-Path -LiteralPath (Join-Path $base 'DEMO-18-dang-nhap-16-vai-tro.webm')) { Start-Process $base };" ^
  "  Read-Host 'Nhan Enter de dong';" ^
  "  exit 1;" ^
  "};" ^
  "$localUrl = 'http://127.0.0.1:8099/gallery.html';" ^
  "if (Test-Url $localUrl) { Write-Host 'Dang mo trang nghiem thu (port 8099)...' -ForegroundColor Green; Start-Process $localUrl; exit 0 };" ^
  "$repoRoot = Split-Path (Split-Path (Split-Path $accDir -Parent) -Parent) -Parent;" ^
  "$pySrv = Join-Path $repoRoot 'infra\scripts\serve-acceptance-gallery.py';" ^
  "$pyExe = (Get-Command python -ErrorAction SilentlyContinue).Source;" ^
  "if (-not $pyExe) { $pyExe = (Get-Command py -ErrorAction SilentlyContinue).Source };" ^
  "if ($pyExe -and (Test-Path -LiteralPath $pySrv)) {" ^
  "  Write-Host 'Dang khoi dong may chu xem nhanh (ho tro tua video muot) tai http://127.0.0.1:8099/gallery.html ...' -ForegroundColor Cyan;" ^
  "  $argStr = '\"' + $pySrv + '\" \"' + $accDir + '\" 8099';" ^
  "  Start-Process -FilePath $pyExe -ArgumentList $argStr -WindowStyle Hidden;" ^
  "  for ($i = 0; $i -lt 15; $i++) { Start-Sleep -Milliseconds 250; if (Test-Url $localUrl) { break } };" ^
  "  if (Test-Url $localUrl) { Start-Process $localUrl; exit 0 };" ^
  "};" ^
  "$galleryFile = Join-Path $accDir 'gallery.html';" ^
  "Write-Host ('Mo truc tiep: ' + $galleryFile) -ForegroundColor Green;" ^
  "Start-Process $galleryFile;"

popd
endlocal
