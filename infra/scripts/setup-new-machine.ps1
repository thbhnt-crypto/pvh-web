<#
.SYNOPSIS
    Thiết lập tự động trọn gói trên máy mới không cần sửa tay (NF-05):
    - Tự phát hiện PostgreSQL 17 + Mailpit + tạo/cập nhật .env (luôn đồng bộ POSTGRES_DB theo -Database)
    - Tự chạy initdb (UTF8, cổng 55432, mật khẩu từ .env) khi chưa có thư mục data/PG_VERSION
    - Tự khởi động PostgreSQL, tạo CSDL + extension vector
    - Chế độ 1 (mặc định): Tự tải bộ câu hỏi VNHSGE -> Build -> Chạy Flyway V1..V35 -> Seed trường thật ~500 HS (DL-01..18) -> Kiểm tra đăng nhập thật
    - Chế độ 2 (-FromBackup): Khôi phục nguyên trạng CSDL + tệp tải lên từ bản sao lưu của máy khác (backup.ps1) -> Kiểm tra đăng nhập thật
#>
[CmdletBinding()]
param(
    [string]$EnvFile = '',
    [string]$Database = '',
    [string]$VnhsgeDir = '',
    [string]$FromBackup = '',
    [string]$UploadsDir = '',
    [string]$PgDataDir = '',
    [int]$PgPort = 0,
    [int]$VerifyPort = 0,
    [switch]$BackendOnly,
    [switch]$SkipBuild,
    [switch]$ForceRecreateDb,
    [switch]$StopPostgresOnExit
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'native-env.ps1')

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
if (-not $EnvFile) { $EnvFile = Join-Path $projectRoot '.env' }
$createdEnv = $false
if (-not (Test-Path -LiteralPath $EnvFile)) {
    Copy-Item -LiteralPath (Join-Path $projectRoot '.env.example') -Destination $EnvFile
    $createdEnv = $true
}
Import-NativeEnv $EnvFile

function Find-FirstExistingPath([string[]]$Candidates) {
    foreach ($c in $Candidates) {
        if ($c -and (Test-Path -LiteralPath $c)) { return (Resolve-Path -LiteralPath $c).Path }
    }
    return ''
}

$pgBin = Find-FirstExistingPath @(
    (Get-NativeSetting 'NATIVE_PG_BIN' ''),
    'C:/pvh-native/postgres17/pgsql/bin',
    'D:/pvh-native/postgres17/pgsql/bin'
)
if (-not $pgBin) {
    $psqlCmd = Get-Command psql.exe -ErrorAction SilentlyContinue
    if ($psqlCmd) { $pgBin = Split-Path -Parent $psqlCmd.Source }
}
if (-not $pgBin) { throw 'Không tìm thấy PostgreSQL 17 (psql.exe). Hãy cài hoặc giải nén vào C:\pvh-native\postgres17.' }

if ($PgDataDir) {
    $pgData = [IO.Path]::GetFullPath($PgDataDir)
} else {
    $pgData = Find-FirstExistingPath @(
        (Get-NativeSetting 'NATIVE_PG_DATA' ''),
        'C:/pvh-native/postgres17/data',
        'D:/pvh-native/postgres17/data'
    )
    if (-not $pgData) {
        $cfgPgData = Get-NativeSetting 'NATIVE_PG_DATA' ''
        $cfgRoot = if ($cfgPgData) { [IO.Path]::GetPathRoot($cfgPgData) } else { '' }
        if ($cfgPgData -and $cfgRoot -and (Test-Path -LiteralPath $cfgRoot)) {
            $pgData = [IO.Path]::GetFullPath($cfgPgData)
        } elseif ($pgBin -match '[\\/]pgsql[\\/]bin$') {
            $pgData = Join-Path (Split-Path -Parent (Split-Path -Parent $pgBin)) 'data'
        } else {
            $pgData = Join-Path (Split-Path -Parent $pgBin) 'data'
        }
    }
}

$mailpitExe = Find-FirstExistingPath @(
    (Get-NativeSetting 'MAILPIT_EXE' ''),
    'C:/pvh-native/mailpit/mailpit.exe',
    'D:/pvh-native/mailpit/mailpit.exe'
)

if (-not $VnhsgeDir) {
    $VnhsgeDir = Get-NativeSetting 'EXAMBANK_VNHSGE_DIR' 'C:/pvh-native/datasets/vnhsge'
}
$vnhsgeNorm = $VnhsgeDir.Replace('\', '/')

# Tự động cập nhật đường dẫn máy hiện tại & POSTGRES_DB vào .env
$envLines = [IO.File]::ReadAllLines($EnvFile, [Text.Encoding]::UTF8)
$updates = [ordered]@{}
if ($createdEnv -or -not (Test-Path -LiteralPath (Get-NativeSetting 'NATIVE_PG_BIN' ''))) {
    $updates['NATIVE_PG_BIN'] = $pgBin.Replace('\', '/')
}
if ($pgData -and ($PgDataDir -or $createdEnv -or -not (Test-Path -LiteralPath (Get-NativeSetting 'NATIVE_PG_DATA' '')))) {
    $updates['NATIVE_PG_DATA'] = $pgData.Replace('\', '/')
}
if ($mailpitExe -and ($createdEnv -or -not (Test-Path -LiteralPath (Get-NativeSetting 'MAILPIT_EXE' '')))) {
    $updates['MAILPIT_EXE'] = $mailpitExe.Replace('\', '/')
}
if ($createdEnv -or -not (Get-NativeSetting 'EXAMBANK_VNHSGE_DIR' '')) {
    $updates['EXAMBANK_VNHSGE_DIR'] = $vnhsgeNorm
}
if ($Database) { $updates['POSTGRES_DB'] = $Database }
if ($PgPort -gt 0) { $updates['POSTGRES_PORT'] = "$PgPort" }

if ($updates.Count -gt 0) {
    $writtenKeys = @{}
    $newLines = [System.Collections.Generic.List[string]]::new()
    foreach ($ln in $envLines) {
        $replaced = $false
        foreach ($k in $updates.Keys) {
            if ($ln -match "^\s*$k\s*=") {
                $newLines.Add("$k=$($updates[$k])")
                $writtenKeys[$k] = $true
                $replaced = $true
                break
            }
        }
        if (-not $replaced) { $newLines.Add($ln) }
    }
    foreach ($k in $updates.Keys) {
        if (-not $writtenKeys.ContainsKey($k)) {
            $newLines.Add("$k=$($updates[$k])")
        }
    }
    [IO.File]::WriteAllLines($EnvFile, $newLines, (New-Object System.Text.UTF8Encoding($false)))
    Import-NativeEnv $EnvFile
}

$dbHost = Get-NativeSetting 'POSTGRES_HOST' '127.0.0.1'
$dbPort = if ($PgPort -gt 0) { "$PgPort" } else { Get-NativeSetting 'POSTGRES_PORT' '55432' }
$dbUser = Get-NativeSetting 'POSTGRES_USER' 'postgres'
$dbPass = Get-NativeSetting 'POSTGRES_PASSWORD' 'postgres'
$dbName = if ($Database) { $Database } else { Get-NativeSetting 'POSTGRES_DB' 'thptphanvanhon_demo' }

$env:POSTGRES_HOST = $dbHost
$env:POSTGRES_PORT = "$dbPort"
$env:POSTGRES_USER = $dbUser
$env:POSTGRES_PASSWORD = $dbPass
$env:PGPASSWORD = $dbPass
$env:PGCLIENTENCODING = 'UTF8'
$psqlExe = Join-Path $pgBin 'psql.exe'
$pgIsReady = Join-Path $pgBin 'pg_isready.exe'

$startedPgHere = $false
$initializedPgData = $false
$proc = $null

try {
    # 1. Tự chạy initdb khi thiếu PG_VERSION và đảm bảo PostgreSQL đang chạy
    & $pgIsReady -h $dbHost -p $dbPort -U $dbUser *> $null
    if ($LASTEXITCODE -ne 0) {
        if (-not $pgData) { throw "PostgreSQL chưa chạy trên ${dbHost}:${dbPort} và không tìm thấy NATIVE_PG_DATA." }
        $pgVersionFile = Join-Path $pgData 'PG_VERSION'
        if (-not (Test-Path -LiteralPath $pgVersionFile)) {
            Write-Host "[setup] Chưa có PG_VERSION tại $pgData — tự động khởi tạo cụm dữ liệu PostgreSQL (initdb UTF8, cổng $dbPort) ..."
            New-Item -ItemType Directory -Path (Split-Path -Parent $pgData) -Force | Out-Null
            $pwFile = Join-Path ([IO.Path]::GetTempPath()) ("pvh-initdb-pw-" + [Guid]::NewGuid().ToString('N') + ".tmp")
            try {
                [IO.File]::WriteAllText($pwFile, $dbPass + "`n", (New-Object System.Text.UTF8Encoding($false)))
                $initdbExe = Join-Path $pgBin 'initdb.exe'
                & $initdbExe -D $pgData -U $dbUser -A scram-sha-256 -E UTF8 --locale=C "--pwfile=$pwFile"
                if ($LASTEXITCODE -ne 0) { throw "initdb thất bại tại thư mục $pgData." }
                Add-Content -LiteralPath (Join-Path $pgData 'postgresql.conf') -Encoding Ascii -Value "`nport = $dbPort`nlisten_addresses = '$dbHost'`n"
                $initializedPgData = $true
            } finally {
                if (Test-Path -LiteralPath $pwFile) { Remove-Item -LiteralPath $pwFile -Force -ErrorAction SilentlyContinue }
            }
        }
        Start-NativePostgres $pgBin $pgData (Join-Path $pgData 'native-setup.log')
        $startedPgHere = $true
    }

    # 2. Tải tự động bộ dữ liệu VNHSGE nếu chưa có
    $vnhsgeJsonDir = Join-Path $VnhsgeDir 'Dataset/VNHSGE-V/JSON format'
    if (-not (Test-Path -LiteralPath $vnhsgeJsonDir)) {
        Write-Host "[setup] Đang tải bộ dữ liệu học thuật VNHSGE về $VnhsgeDir ..."
        New-Item -ItemType Directory -Path (Split-Path -Parent $VnhsgeDir) -Force | Out-Null
        & git clone --depth 1 https://github.com/Xdao85/VNHSGE.git $VnhsgeDir
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $vnhsgeJsonDir)) {
            throw "Không tải được VNHSGE từ https://github.com/Xdao85/VNHSGE.git."
        }
    }

    # 3. Build backend (+ frontend nếu không bật -BackendOnly)
    if (-not $SkipBuild) {
        $env:MAVEN_ARGS = '-Dmaven.compiler.proc=full'
        Push-Location (Join-Path $projectRoot 'backend')
        try {
            & .\mvnw.cmd package '-DskipTests'
            if ($LASTEXITCODE -ne 0) { throw 'Build backend thất bại.' }
        } finally { Pop-Location }

        if (-not $BackendOnly) {
            Push-Location $projectRoot
            try {
                if (-not (Test-Path -LiteralPath 'frontend/node_modules')) {
                    & npm.cmd --prefix frontend ci
                    if ($LASTEXITCODE -ne 0) { throw 'npm ci thất bại.' }
                }
                & npm.cmd --prefix frontend run build
                if ($LASTEXITCODE -ne 0) { throw 'Build frontend thất bại.' }
            } finally { Pop-Location }
        }
    }

    # 4. Tạo CSDL mới hoặc khôi phục từ bản sao lưu (-FromBackup)
    if ($FromBackup) {
        Write-Host "[setup] Khôi phục dữ liệu từ bản sao lưu: $FromBackup -> $dbName ..."
        $restoreArgs = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'restore.ps1'),
            '-BackupDir', $FromBackup, '-TargetDatabase', $dbName, '-EnvFile', $EnvFile, '-Force')
        if ($UploadsDir) { $restoreArgs += @('-TargetUploadsDir', $UploadsDir) }
        & powershell.exe @restoreArgs
        if ($LASTEXITCODE -ne 0) { throw 'Khôi phục từ bản sao lưu thất bại.' }
    } else {
        $exists = ("SELECT count(*) FROM pg_database WHERE datname = '$dbName';" | & $psqlExe -X -w -q -A -t -h $dbHost -p $dbPort -U $dbUser -d postgres).Trim()
        if ($exists -ne '0' -and $ForceRecreateDb) {
            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$dbName' AND pid <> pg_backend_pid();" | & $psqlExe -X -w -q -A -t -h $dbHost -p $dbPort -U $dbUser -d postgres | Out-Null
            & $psqlExe -X -w -q -v ON_ERROR_STOP=1 -h $dbHost -p $dbPort -U $dbUser -d postgres -c "DROP DATABASE IF EXISTS `"$dbName`";"
            $exists = '0'
        }
        if ($exists -eq '0') {
            & $psqlExe -X -w -q -v ON_ERROR_STOP=1 -h $dbHost -p $dbPort -U $dbUser -d postgres -c "CREATE DATABASE `"$dbName`" ENCODING 'UTF8';"
            if ($LASTEXITCODE -ne 0) { throw "Không tạo được database '$dbName'." }
        }
        & $psqlExe -X -w -q -h $dbHost -p $dbPort -U $dbUser -d $dbName -c "CREATE EXTENSION IF NOT EXISTS vector;" *> $null
    }

    # 5. Khởi chạy backend tạm thời để chạy Flyway V1..V35 + nạp danh mục + seed dữ liệu trường + thử đăng nhập thật
    $portToUse = if ($VerifyPort -gt 0) { $VerifyPort } else { 18180 }
    $jar = Get-ChildItem -LiteralPath (Join-Path $projectRoot 'backend/target') -Filter '*.jar' | Where-Object { $_.Name -notmatch '\.original$' } | Select-Object -First 1
    if (-not $jar) { throw 'Không tìm thấy file jar backend; hãy chạy không kèm -SkipBuild.' }

    $env:DATABASE_URL = "jdbc:postgresql://${dbHost}:${dbPort}/${dbName}"
    $env:POSTGRES_DB = $dbName
    $env:SPRING_PROFILES_ACTIVE = 'demo'
    $env:APP_DEMO_SEED_ENABLED = 'true'
    $env:SERVER_PORT = "$portToUse"
    $env:PORTAL_NEWS_SYNC_ENABLED = 'false'
    $env:LIBRARY_DAILY_JOB_ENABLED = 'false'
    $env:EXAMBANK_VNHSGE_DIR = $vnhsgeNorm
    $env:EXAMBANK_AUTO_IMPORT_ON_STARTUP = 'true'
    $env:PVH_PSQL = $psqlExe
    if ($UploadsDir) { $env:STORAGE_LOCAL_ROOT = $UploadsDir }

    $runtimeLogDir = Join-Path $projectRoot '.runtime'
    New-Item -ItemType Directory -Path $runtimeLogDir -Force | Out-Null
    $outLog = Join-Path $runtimeLogDir "setup-verify-$portToUse.out.log"
    $errLog = Join-Path $runtimeLogDir "setup-verify-$portToUse.err.log"

    $javaExe = (Get-Command java.exe -ErrorAction Stop).Source
    $proc = Start-Process -FilePath $javaExe -ArgumentList @('-Xmx512m', '-jar', ('target/' + $jar.Name)) `
        -WorkingDirectory (Join-Path $projectRoot 'backend') -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput $outLog -RedirectStandardError $errLog

    $deadline = [DateTime]::UtcNow.AddSeconds(180)
    $ready = $false
    while ([DateTime]::UtcNow -lt $deadline) {
        if ($proc.HasExited) { throw "Backend thoát sớm khi khởi tạo; xem log $errLog" }
        try {
            $resp = Invoke-WebRequest -Uri "http://127.0.0.1:$portToUse/api/v1/portal/home" -UseBasicParsing -TimeoutSec 3
            if ($resp.StatusCode -eq 200) { $ready = $true; break }
        } catch { }
        Start-Sleep -Seconds 2
    }
    if (-not $ready) { throw "Quá thời gian chờ backend khởi động trên cổng $portToUse." }

    if (-not $FromBackup) {
        # Chờ ApplicationRunner (DemoDataSeeder + VnhsgeCatalogImporter + DigitalLibraryCatalogImporter) hoàn tất
        $seedGuardDeadline = [DateTime]::UtcNow.AddSeconds(90)
        $baselineReady = $false
        while ([DateTime]::UtcNow -lt $seedGuardDeadline) {
            if ($proc.HasExited) { throw "Backend thoát sớm khi chạy ApplicationRunner; xem log $errLog" }
            $readyCheck = ("SELECT (SELECT count(*) FROM users WHERE username IN ('admin','student') AND email IN ('admin@demo.example.test','student@demo.example.test')) = 2 AND (SELECT count(*) FROM flyway_schema_history WHERE version='35' AND success) = 1 AND (SELECT count(*) FROM qb_questions WHERE source='VNHSGE' AND deleted_at IS NULL) >= 17054 AND (SELECT count(*) FROM lib_books WHERE deleted_at IS NULL) >= 190;" | & $psqlExe -X -w -q -A -t -h $dbHost -p $dbPort -U $dbUser -d $dbName).Trim()
            if ($readyCheck -eq 't') { $baselineReady = $true; break }
            Start-Sleep -Seconds 1
        }
        if (-not $baselineReady) { throw "DemoDataSeeder/CatalogImporter chưa hoàn tất khởi tạo trên '$dbName'." }

        $pyCmd = if (Get-Command py.exe -ErrorAction SilentlyContinue) { @('py', '-3.12', '-I') } else { @('python', '-I') }
        $seedScript = Join-Path $projectRoot 'infra/scripts/seed-demo-school/seed_demo_school.py'
        & $pyCmd[0] $pyCmd[1..($pyCmd.Length - 1)] $seedScript '--reset' '--database' $dbName '--host' $dbHost '--port' "$dbPort" '--user' $dbUser '--psql' $psqlExe
        if ($LASTEXITCODE -ne 0) { throw 'Seed dữ liệu demo-school thất bại.' }
        $verifyOut = & $pyCmd[0] $pyCmd[1..($pyCmd.Length - 1)] $seedScript '--verify' '--database' $dbName '--host' $dbHost '--port' "$dbPort" '--user' $dbUser '--psql' $psqlExe
        if ($LASTEXITCODE -ne 0) { throw 'Kiểm chứng verify-demo-school thất bại.' }
    }

    # Kiểm tra đăng nhập thật bằng tài khoản Hiệu trưởng demo-school
    $demoPwd = Get-NativeSetting 'DEMO_SCHOOL_PASSWORD' 'Demo@2026'
    $session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
    Invoke-WebRequest -Uri "http://127.0.0.1:$portToUse/api/v1/auth/csrf" -WebSession $session -UseBasicParsing | Out-Null
    $csrfCookie = $session.Cookies.GetCookies("http://127.0.0.1:$portToUse") | Where-Object { $_.Name -eq 'XSRF-TOKEN' } | Select-Object -First 1
    $headers = @{ 'Content-Type' = 'application/json' }
    if ($csrfCookie) { $headers['X-XSRF-TOKEN'] = [Uri]::UnescapeDataString($csrfCookie.Value) }
    $loginBody = (@{ username = 'demo_school_staff_0043'; password = $demoPwd } | ConvertTo-Json)
    $loginResp = Invoke-WebRequest -Uri "http://127.0.0.1:$portToUse/api/v1/auth/login" -Method POST -Headers $headers -Body $loginBody -WebSession $session -UseBasicParsing
    $meResp = Invoke-WebRequest -Uri "http://127.0.0.1:$portToUse/api/v1/auth/me" -WebSession $session -UseBasicParsing
    $meJson = $meResp.Content | ConvertFrom-Json

    $envDbMatch = Select-String -LiteralPath $EnvFile -Pattern '^\s*POSTGRES_DB\s*=\s*(.+)$' | Select-Object -Last 1
    $envDbVal = if ($envDbMatch) { $envDbMatch.Matches[0].Groups[1].Value.Trim() } else { '' }

    $summary = [ordered]@{
        status            = 'READY'
        mode              = $(if ($FromBackup) { 'RESTORED_FROM_BACKUP' } else { 'FRESH_FLYWAY_AND_SEED' })
        database          = $dbName
        pgPort            = [int]$dbPort
        pgDataInitialized = $initializedPgData
        envPostgresDb     = $envDbVal
        vnhsgeDir         = $VnhsgeDir
        verifiedLogin     = $meJson.data.username
        loginStatus       = $loginResp.StatusCode
        meStatus          = $meResp.StatusCode
    }
    Write-Output ($summary | ConvertTo-Json -Depth 4)
} finally {
    if ($proc -and -not $proc.HasExited) {
        & taskkill.exe /PID $proc.Id /T /F *> $null
    }
    if ($StopPostgresOnExit -and $startedPgHere -and $pgData) {
        & (Join-Path $pgBin 'pg_ctl.exe') -D $pgData -m fast -w stop *> $null
    }
}
