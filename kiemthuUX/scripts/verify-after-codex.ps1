<#
.SYNOPSIS
    Hậu kiểm sau khi Codex hoàn thành phiên UX Audit.
.DESCRIPTION
    Kiểm tra:
    1. Git status không có bất kỳ thay đổi nào ngoài thư mục kiemthuUX/ (bảo đảm 0 sửa code sản phẩm).
    2. Đủ tệp lưu vết Pha 1 (nhat-ky-trai-nghiem-pha1.md, bang-tong-hop-diem-ux.csv).
    3. Đủ ảnh PNG thực (> 10 KB/ảnh) trong bang-chung-anh/.
    4. Báo cáo bao-cao/BAO-CAO-UX-AUDIT.md tồn tại và có đủ 4 phần theo cấu trúc bắt buộc.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$kitRoot = Split-Path -Parent $scriptDir
$repoRoot = Split-Path -Parent $kitRoot
$timelinePath = Join-Path $kitRoot 'luu-vet\NHAT-KY-THUC-HIEN.md'

$issues = @()

Write-Host '=== 1. KIEM TRA AN TOAN MA NGUON (KHONG SUA CODE SAN PHAM) ===' -ForegroundColor Cyan
$baselinePath = Join-Path $kitRoot 'luu-vet\baseline-git-status.json'
$gitLines = @(git -C $repoRoot status --porcelain=v1)
$currentMap = @{}
foreach ($gl in $gitLines) {
    if (-not $gl) { continue }
    $rel = $gl.Substring(3).Trim().Trim('"')
    if ($rel -match '^kiemthuUX/') { continue }
    $full = Join-Path $repoRoot $rel
    $hash = ''
    if (Test-Path -LiteralPath $full -PathType Leaf) {
        $hash = (Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash
    }
    $currentMap[$rel] = "$($gl.Substring(0,2))|$hash"
}

$outsideChanges = @()
if (Test-Path -LiteralPath $baselinePath) {
    $baseline = Get-Content -LiteralPath $baselinePath -Raw | ConvertFrom-Json
    $baseMap = @{}
    foreach ($e in @($baseline.entries)) {
        $baseMap[[string]$e.path] = "$($e.code)|$($e.sha256)"
    }
    foreach ($k in $currentMap.Keys) {
        if (-not $baseMap.ContainsKey($k)) {
            $outsideChanges += "MOI/THEM NGOAI kiemthuUX: $k"
        } elseif ($baseMap[$k] -ne $currentMap[$k]) {
            $outsideChanges += "BI SUA NOI DUNG NGOAI kiemthuUX: $k"
        }
    }
    foreach ($k in $baseMap.Keys) {
        if (-not $currentMap.ContainsKey($k)) {
            $outsideChanges += "BI XOA/REVERT NGOAI kiemthuUX: $k"
        }
    }
    Write-Host "  (Doi chieu theo baseline-git-status.json luc $($baseline.capturedAt))"
} else {
    foreach ($k in $currentMap.Keys) { $outsideChanges += $k }
}

if ($outsideChanges.Count -gt 0) {
    Write-Host '  [FAIL] Phat hien thay doi NGOAI thu muc kiemthuUX/:' -ForegroundColor Red
    $outsideChanges | ForEach-Object { Write-Host "    $_" -ForegroundColor Red }
    $issues += "Co $($outsideChanges.Count) thay doi ngoai thu muc kiemthuUX/"
} else {
    Write-Host '  [PASS] 0 thay doi moi/sua noi dung trong frontend/, backend/, infra/ so voi baseline.' -ForegroundColor Green
}

Write-Host ''
Write-Host '=== 2. KIEM TRA LUU VET PHA 1 (MU CODE) ===' -ForegroundColor Cyan
$pha1Log = Join-Path $kitRoot 'luu-vet\nhat-ky-trai-nghiem-pha1.md'
$scoreCsv = Join-Path $kitRoot 'luu-vet\bang-tong-hop-diem-ux.csv'
if (-not (Test-Path $pha1Log) -or ((Get-Content -LiteralPath $pha1Log -Raw) -match 'CHUA_CHAY_PHA_1')) {
    Write-Host '  [WARN/FAIL] nhat-ky-trai-nghiem-pha1.md chua duoc Codex dien.' -ForegroundColor Yellow
    $issues += 'Chua co du lieu Pha 1 trong luu-vet/nhat-ky-trai-nghiem-pha1.md'
} else {
    Write-Host '  [PASS] Da co nhat-ky-trai-nghiem-pha1.md.' -ForegroundColor Green
}

if (Test-Path $scoreCsv) {
    $csvRows = @(Import-Csv -LiteralPath $scoreCsv | Where-Object { $_.diem_de_dung -and $_.diem_de_dung.Trim() -ne '' })
    Write-Host "  So kich ban da cham diem trong bang-tong-hop-diem-ux.csv: $($csvRows.Count)"
    if ($csvRows.Count -lt 11) {
        $issues += "Moi cham diem $($csvRows.Count) kich ban (can it nhat 11 kich ban Giao vu S01..S11)"
    }
} else {
    $issues += 'Thieu luu-vet/bang-tong-hop-diem-ux.csv'
}

Write-Host ''
Write-Host '=== 3. KIEM TRA BANG CHUNG ANH (PNG > 10 KB) ===' -ForegroundColor Cyan
$imgDir = Join-Path $kitRoot 'bang-chung-anh'
$pngs = @(Get-ChildItem -Path $imgDir -Recurse -Filter '*.png' -File -ErrorAction SilentlyContinue)
$validPngs = @($pngs | Where-Object { $_.Length -gt 10240 })
$tinyPngs = @($pngs | Where-Object { $_.Length -le 10240 })
Write-Host "  Tong anh PNG: $($pngs.Count) | Hop le (>10 KB): $($validPngs.Count) | Qua nho (<=10 KB): $($tinyPngs.Count)"
if ($validPngs.Count -lt 10) {
    $issues += "So luong anh chup hop le qua it ($($validPngs.Count) anh)"
}
if ($tinyPngs.Count -gt 0) {
    $tinyPngs | ForEach-Object { Write-Host "    [WARN] Anh qua nho: $($_.FullName) ($($_.Length) bytes)" -ForegroundColor Yellow }
}

Write-Host ''
Write-Host '=== 4. KIEM TRA BAO CAO 4 PHAN ===' -ForegroundColor Cyan
$reportPath = Join-Path $kitRoot 'bao-cao\BAO-CAO-UX-AUDIT.md'
if (-not (Test-Path $reportPath)) {
    $issues += 'Thieu bao-cao/BAO-CAO-UX-AUDIT.md'
} else {
    $raw = Get-Content -LiteralPath $reportPath -Raw
    if ($raw -match 'CHUA_XUAT_BAO_CAO') {
        $issues += 'bao-cao/BAO-CAO-UX-AUDIT.md van con o trang thai khung mau chua dien'
    } else {
        $checks = @(
            @{ name = 'Phan 1 (Dieu huong)';    pat = '1\..*(Điều hướng|Navigation)' },
            @{ name = 'Phan 2 (UX Writing)';    pat = '2\..*(Ngôn ngữ|Thuật ngữ|UX Writing)' },
            @{ name = 'Phan 3 (Qua tai)';       pat = '3\..*(Quá tải|Cognitive Overload)' },
            @{ name = 'Phan 4 (Uu tien & Lo trinh)'; pat = '4\..*(Ưu tiên|Xếp hạng)' },
            @{ name = 'Muc [Nghiem trong]';     pat = 'Nghiêm trọng' },
            @{ name = 'Muc [Can cai thien]';    pat = 'Cần cải thiện' },
            @{ name = 'Muc [Toi uu them]';      pat = 'Tối ưu thêm' }
        )
        foreach ($c in $checks) {
            if ($raw -match $c.pat) {
                Write-Host "  [PASS] $($c.name)" -ForegroundColor Green
            } else {
                Write-Host "  [FAIL] Thieu $($c.name)" -ForegroundColor Red
                $issues += "Bao cao thieu $($c.name)"
            }
        }
    }
}

$statusLabel = if ($issues.Count -eq 0) { 'PASS' } else { "CAN BO SUNG ($($issues.Count) muc)" }
if (Test-Path $timelinePath) {
    $ts = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
    $entry = "| ``$ts`` | Hậu kiểm sau Codex | Script ``verify-after-codex.ps1`` | **$statusLabel** — Ảnh hợp lệ: $($validPngs.Count); Lỗi ngoài kiemthuUX: $($outsideChanges.Count) |"
    Add-Content -LiteralPath $timelinePath -Value $entry -Encoding UTF8
}

Write-Host ''
if ($issues.Count -eq 0) {
    Write-Host 'HAU KIEM DAT 100% — SAN SANG DOC BAO CAO VA DUYET LO TRINH SUA CODE!' -ForegroundColor Green
    exit 0
} else {
    Write-Host 'HAU KIEM PHAT HIEN CAC MUC CAN HOAN THIEN:' -ForegroundColor Yellow
    $issues | ForEach-Object { Write-Host "  - $_" -ForegroundColor Yellow }
    exit 1
}
