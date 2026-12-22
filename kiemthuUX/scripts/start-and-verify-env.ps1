<#
.SYNOPSIS
    Tiền kiểm môi trường, bật web demo (nếu chưa chạy) và xác thực đăng nhập thực tế 16 tài khoản trên CSDL trước khi chạy Codex UX Audit.
.DESCRIPTION
    100% chỉ-đọc mã nguồn và không sửa dữ liệu DB. Ghi kết quả kiểm tra đăng nhập vào kiemthuUX/luu-vet/preflight-login-check.json
    và ghi mốc lưu vết vào kiemthuUX/luu-vet/NHAT-KY-THUC-HIEN.md.
#>
[CmdletBinding()]
param(
    [string]$BaseUrl = 'http://127.0.0.1:5173',
    [string]$DemoPassword = 'Demo@2026',
    [string]$StaffPassword = 'Staff@123',
    [string]$AdminPassword = 'Admin@123456',
    [switch]$NoAutoStart
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$kitRoot = Split-Path -Parent $scriptDir
$repoRoot = Split-Path -Parent $kitRoot
$luuVetDir = Join-Path $kitRoot 'luu-vet'
$preflightOut = Join-Path $luuVetDir 'preflight-login-check.json'
$timelinePath = Join-Path $luuVetDir 'NHAT-KY-THUC-HIEN.md'

Write-Host '=== 1. KIEM TRA CONG CU CODEX & PLAYWRIGHT MCP ===' -ForegroundColor Cyan
$chromeCandidates = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$chromePath = $chromeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
$npxCmd = Get-Command npx -ErrorAction SilentlyContinue
$codexConfig = Join-Path $env:USERPROFILE '.codex\config.toml'
$hasPlaywrightMcp = $false
if (Test-Path $codexConfig) {
    $cfgRaw = Get-Content -LiteralPath $codexConfig -Raw
    $hasPlaywrightMcp = ($cfgRaw -match '\[mcp_servers\.playwright\]') -and ($cfgRaw -match 'enabled\s*=\s*true')
}

Write-Host "  Chrome        : $(if ($chromePath) { $chromePath } else { 'KHONG TIM THAY' })"
Write-Host "  Node.js       : $(if ($nodeCmd) { $nodeCmd.Source } else { 'KHONG TIM THAY' })"
Write-Host "  npx           : $(if ($npxCmd) { $npxCmd.Source } else { 'KHONG TIM THAY' })"
Write-Host "  PlaywrightMCP : $(if ($hasPlaywrightMcp) { 'DA BAT trong ~/.codex/config.toml' } else { 'CHUA BAT / KIEM TRA LAI' })"

if (-not $chromePath -or -not $nodeCmd -or -not $npxCmd) {
    throw 'Thieu phu thuoc bat buoc (Chrome / Node / npx) cho Playwright MCP.'
}

Write-Host ''
Write-Host '=== 2. KHOI DONG / KIEM TRA WEB DEMO ===' -ForegroundColor Cyan
$feListening = [bool](Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue)
$beListening = [bool](Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue)

if (-not ($feListening -and $beListening)) {
    if ($NoAutoStart) {
        throw 'Web demo (5173/8080) chua chay va dang dat -NoAutoStart.'
    }
    Write-Host '  Dang khoi dong native-demo.ps1 -Action Start -SkipBuild ...'
    $nativeDemo = Join-Path $repoRoot 'infra\scripts\native-demo.ps1'
    & powershell.exe -ExecutionPolicy Bypass -NoProfile -File $nativeDemo -Action Start -SkipBuild
    if ($LASTEXITCODE -ne 0) {
        throw "native-demo.ps1 that bai (exit $LASTEXITCODE)."
    }
} else {
    Write-Host '  Web demo (5173 & 8080) da san sang.'
}

# Kiem tra HTTP 200 trang chu va /login
foreach ($route in @('/', '/login')) {
    $resp = Invoke-WebRequest -Uri "$BaseUrl$route" -UseBasicParsing -TimeoutSec 15
    Write-Host "  GET $route -> HTTP $($resp.StatusCode)"
    if ($resp.StatusCode -ne 200) {
        throw "GET $BaseUrl$route tra ve HTTP $($resp.StatusCode)."
    }
}

Write-Host ''
Write-Host '=== 3. XAC THUC DANG NHAP THUC TE 16 TAI KHOAN TREN DB ===' -ForegroundColor Cyan

$accounts = @(
    @{ role = 'Giao vu (Trong tam)';         username = 'cb0046';      password = $DemoPassword;  scenarios = 'S01..S11' },
    @{ role = 'Hieu truong (BGH)';           username = 'cb0043';      password = $DemoPassword;  scenarios = 'S12' },
    @{ role = 'Pho Hieu truong (BGH)';       username = 'cb0044';      password = $DemoPassword;  scenarios = 'Doi chieu BGH' },
    @{ role = 'GV Bo mon (thuan)';           username = 'cb0037';      password = $DemoPassword;  scenarios = 'S13' },
    @{ role = 'GV Chu nhiem 12A1';           username = 'cb0033';      password = $DemoPassword;  scenarios = 'S14' },
    @{ role = 'To truong Toan + TVTL';       username = 'cb0001';      password = $DemoPassword;  scenarios = 'S15' },
    @{ role = 'To pho chuyen mon';           username = 'cb0039';      password = $DemoPassword;  scenarios = 'Doi chieu to' },
    @{ role = 'Van phong';                   username = 'cb0047';      password = $DemoPassword;  scenarios = 'S16' },
    @{ role = 'Ke toan';                     username = 'cb0050';      password = $DemoPassword;  scenarios = 'S17' },
    @{ role = 'Nhan vien Y te';              username = 'cb0051';      password = $DemoPassword;  scenarios = 'S17' },
    @{ role = 'Thu thu';                     username = 'cb0049';      password = $DemoPassword;  scenarios = 'S18' },
    @{ role = 'Giam thi';                    username = 'cb0052';      password = $DemoPassword;  scenarios = 'S18' },
    @{ role = 'Bi thu Doan truong';          username = 'doan_truong'; password = $StaffPassword; scenarios = 'S18' },
    @{ role = 'Phu huynh (2 con)';           username = '0900033901';  password = $DemoPassword;  scenarios = 'S19' },
    @{ role = 'Hoc sinh (12A1)';             username = 'DS-HS-0350';  password = $DemoPassword;  scenarios = 'S19' },
    @{ role = 'Admin ky thuat';              username = 'admin';       password = $AdminPassword; scenarios = 'S20' }
)

$results = @()
$passCount = 0
$failCount = 0

foreach ($acc in $accounts) {
    $status = 'FAIL'
    $httpCode = 0
    $displayName = ''
    $rolesJoined = ''
    $errNote = ''

    try {
        $sess = New-Object Microsoft.PowerShell.Commands.WebRequestSession
        $csrfResp = Invoke-RestMethod -Uri "$BaseUrl/api/v1/auth/csrf" -Method GET -WebSession $sess -TimeoutSec 10
        $csrfHeader = if ($csrfResp.data.headerName) { $csrfResp.data.headerName } elseif ($csrfResp.headerName) { $csrfResp.headerName } else { 'X-XSRF-TOKEN' }
        $csrfToken = if ($csrfResp.data.token) { $csrfResp.data.token } elseif ($csrfResp.token) { $csrfResp.token } else { '' }
        $headers = @{ 'Accept' = 'application/json' }
        if ($csrfToken) { $headers[$csrfHeader] = $csrfToken }

        $body = (@{ username = $acc.username; password = $acc.password } | ConvertTo-Json -Compress)
        $loginWeb = Invoke-WebRequest -Uri "$BaseUrl/api/v1/auth/login" -Method POST -WebSession $sess -Headers $headers -ContentType 'application/json' -Body $body -UseBasicParsing -TimeoutSec 10
        $httpCode = [int]$loginWeb.StatusCode
        $json = $loginWeb.Content | ConvertFrom-Json
        $principal = if ($json.data) { $json.data } else { $json }
        $displayName = [string]$principal.fullName
        if ($principal.grants) {
            $rolesJoined = (@($principal.grants | ForEach-Object { $_.roleId } | Select-Object -Unique) -join ', ')
        }

        # Dang xuat sach session vua kiem tra
        try {
            $csrf2 = Invoke-RestMethod -Uri "$BaseUrl/api/v1/auth/csrf" -Method GET -WebSession $sess -TimeoutSec 5
            $tok2 = if ($csrf2.data.token) { $csrf2.data.token } elseif ($csrf2.token) { $csrf2.token } else { $csrfToken }
            $h2 = @{}
            if ($tok2) { $h2[$csrfHeader] = $tok2 }
            Invoke-WebRequest -Uri "$BaseUrl/api/v1/auth/logout" -Method POST -WebSession $sess -Headers $h2 -UseBasicParsing -TimeoutSec 5 | Out-Null
        } catch {
            # bo qua loi logout sau verify
        }

        $status = 'PASS'
        $passCount++
        Write-Host ("  [PASS] {0,-14} | {1,-24} | {2}" -f $acc.username, $acc.role, $displayName) -ForegroundColor Green
    } catch {
        $failCount++
        if ($_.Exception.Response -and $_.Exception.Response.StatusCode) {
            $httpCode = [int]$_.Exception.Response.StatusCode
        }
        $errNote = $_.Exception.Message
        Write-Host ("  [FAIL] {0,-14} | {1,-24} | HTTP {2} — {3}" -f $acc.username, $acc.role, $httpCode, $errNote) -ForegroundColor Red
    }

    $results += [pscustomobject]@{
        username    = $acc.username
        role        = $acc.role
        scenarios   = $acc.scenarios
        status      = $status
        httpCode    = $httpCode
        displayName = $displayName
        roles       = $rolesJoined
        note        = $errNote
    }
}

$report = [pscustomobject]@{
    checkedAt        = (Get-Date -Format 'yyyy-MM-ddTHH:mm:ssK')
    baseUrl          = $BaseUrl
    chromePath       = $chromePath
    playwrightMcpOk  = $hasPlaywrightMcp
    totalAccounts    = $accounts.Count
    passed           = $passCount
    failed           = $failCount
    accounts         = $results
}

$report | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $preflightOut -Encoding UTF8

# Chup baseline trang thai Git (SHA-256 cac tep ngoai kiemthuUX/) de verify-after-codex.ps1 doi chieu chinh xac
$baselinePath = Join-Path $luuVetDir 'baseline-git-status.json'
$gitRaw = @(git -C $repoRoot status --porcelain=v1)
$baselineEntries = @()
foreach ($gl in $gitRaw) {
    if (-not $gl) { continue }
    $rel = $gl.Substring(3).Trim().Trim('"')
    if ($rel -match '^kiemthuUX/') { continue }
    $full = Join-Path $repoRoot $rel
    $hash = ''
    if (Test-Path -LiteralPath $full -PathType Leaf) {
        $hash = (Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash
    }
    $baselineEntries += [pscustomobject]@{
        code = $gl.Substring(0, 2)
        path = $rel
        sha256 = $hash
    }
}
[pscustomobject]@{
    capturedAt = (Get-Date -Format 'yyyy-MM-ddTHH:mm:ssK')
    headCommit = (git -C $repoRoot rev-parse HEAD)
    entries = $baselineEntries
} | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $baselinePath -Encoding UTF8

# Ghi luu vet vao NHAT-KY-THUC-HIEN.md
if (Test-Path $timelinePath) {
    $ts = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
    $entry = "| ``$ts`` | Preflight & Verify Login | Script ``start-and-verify-env.ps1`` | PASS **$passCount/$($accounts.Count)** tài khoản (FAIL: $failCount); lưu tại ``luu-vet/preflight-login-check.json`` |"
    Add-Content -LiteralPath $timelinePath -Value $entry -Encoding UTF8
}

Write-Host ''
Write-Host "Ket qua xac thuc dang nhap: $passCount/$($accounts.Count) PASS, $failCount FAIL." -ForegroundColor $(if ($failCount -eq 0) { 'Green' } else { 'Yellow' })
Write-Host "Da luu ket qua tai: $preflightOut"
Write-Host "Prompt cho Codex  : $(Join-Path $kitRoot 'CODEX-PROMPT.md')"

if ($failCount -gt 0) {
    Write-Warning 'Co tai khoan chua dang nhap duoc voi mat khau mac dinh. Kiem tra lai mat khau trong CSDL va truyen tham so -DemoPassword / -AdminPassword / -StaffPassword neu da doi.'
    exit 1
}
