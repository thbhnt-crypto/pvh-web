<#
.SYNOPSIS
    Preflight check for native PostgreSQL 17 + pgvector installation and connectivity.
.DESCRIPTION
    Verifies psql/pg_isready, Windows services, TCP connectivity, server version (major 17 required),
    and required extensions (uuid-ossp AND vector) for demo and test databases.
    Never prints credentials/secrets in outputs.
#>
[CmdletBinding()]
param(
    [string]$HostName = $(if ($env:POSTGRES_HOST) { $env:POSTGRES_HOST } else { "localhost" }),
    [int]$Port = $(if ($env:POSTGRES_PORT) { [int]$env:POSTGRES_PORT } else { 5432 }),
    [string]$User = $(if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "postgres" }),
    [string]$TestDb = $(if ($env:POSTGRES_TEST_DB) { $env:POSTGRES_TEST_DB } else { "thptphanvanhon_test" }),
    [string]$DemoDb = $(if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "thptphanvanhon" })
)

Write-Host "=================================================="
Write-Host "PostgreSQL Native Preflight Diagnostics (Revision R1)"
Write-Host "Target Host: $HostName, Port: $Port, User: $User"
Write-Host "Databases: Demo='$DemoDb', Test='$TestDb'"
Write-Host "=================================================="

$issues = @()

# 1. Check CLI tools in PATH or project portable path
Write-Host "[1/5] Checking CLI tools..."
$psqlCmd = Get-Command psql -ErrorAction SilentlyContinue
$pgDumpCmd = Get-Command pg_dump -ErrorAction SilentlyContinue

# If not in system PATH, check project-owned portable path at D:\pvh-native\postgres17\pgsql\bin
if (-not $psqlCmd -and (Test-Path "D:\pvh-native\postgres17\pgsql\bin\psql.exe")) {
    $psqlCmd = Get-Item "D:\pvh-native\postgres17\pgsql\bin\psql.exe"
    $env:PATH = "D:\pvh-native\postgres17\pgsql\bin;$env:PATH"
    Write-Host "  [OK] Found project-owned portable psql: $($psqlCmd.FullName)"
}

if (-not $pgDumpCmd -and (Test-Path "D:\pvh-native\postgres17\pgsql\bin\pg_dump.exe")) {
    $pgDumpCmd = Get-Item "D:\pvh-native\postgres17\pgsql\bin\pg_dump.exe"
}

if ($psqlCmd) {
    $psqlPath = if ($psqlCmd.Source) { $psqlCmd.Source } else { $psqlCmd.FullName }
    Write-Host "  [OK] psql found at: $psqlPath"
} else {
    Write-Host "  [WARN] psql not found in PATH or D:\pvh-native\postgres17\pgsql\bin."
    $issues += "psql CLI tool not found in PATH or project portable path."
}

if ($pgDumpCmd) {
    $pgDumpPath = if ($pgDumpCmd.Source) { $pgDumpCmd.Source } else { $pgDumpCmd.FullName }
    Write-Host "  [OK] pg_dump found at: $pgDumpPath"
} else {
    Write-Host "  [WARN] pg_dump not found in PATH or D:\pvh-native\postgres17\pgsql\bin."
    $issues += "pg_dump CLI tool not found in PATH or project portable path."
}

# 2. Check Windows Services / Portable Processes
Write-Host "[2/5] Checking database service / processes..."
$pgServices = Get-Service | Where-Object { $_.Name -match '^postgresql' -or $_.DisplayName -match 'PostgreSQL' }
$pgProcesses = Get-Process postgres -ErrorAction SilentlyContinue

if ($pgServices) {
    foreach ($svc in $pgServices) {
        Write-Host "  [OK] Windows Service: $($svc.Name) (Status: $($svc.Status))"
    }
} elseif ($pgProcesses) {
    Write-Host "  [OK] Project-owned / portable postgres processes running (PID count: $($pgProcesses.Count))"
} else {
    Write-Host "  [INFO] No Windows service or postgres process detected."
}

# 3. Check TCP Port connectivity with safe socket cleanup
Write-Host "[3/5] Testing TCP connection to $HostName`:$Port..."
$tcpConnected = $false
$tcpClient = $null
try {
    $tcpClient = New-Object System.Net.Sockets.TcpClient
    $connectTask = $tcpClient.ConnectAsync($HostName, $Port)
    $completed = $connectTask.Wait(3000)
    if ($completed -and $tcpClient.Connected) {
        $tcpConnected = $true
        Write-Host "  [OK] TCP port $Port is open and accepting connections."
    } else {
        Write-Host "  [FAIL] TCP connection to $HostName`:$Port timed out or was refused."
        $issues += "TCP port $Port is closed or unreachable on $HostName."
    }
} catch {
    Write-Host "  [FAIL] TCP connection error: $($_.Exception.Message)"
    $issues += "Cannot connect to $HostName`:$Port ($($_.Exception.Message))"
} finally {
    if ($tcpClient -ne $null) {
        $tcpClient.Close()
        $tcpClient.Dispose()
    }
}

# 4. If psql and TCP are available, verify server major version = 17 and extensions
Write-Host "[4/5] Checking server version and required extensions..."
if ($psqlCmd -and $tcpConnected) {
    $origTimeout = $env:PGCONNECT_TIMEOUT
    $env:PGCONNECT_TIMEOUT = "3"
    try {
        # Check major version
        $verRaw = & psql -h $HostName -p $Port -U $User -d postgres -w -t -A -c "SHOW server_version;" 2>&1
        if ($LASTEXITCODE -eq 0 -and $verRaw) {
            $verClean = $verRaw.ToString().Trim()
            Write-Host "  [OK] Reported server version: $verClean"
            if ($verClean -match '^17(\.|$|\s)') {
                Write-Host "  [OK] PostgreSQL major version 17 confirmed."
            } else {
                Write-Host "  [FAIL] PostgreSQL major version 17 is required, but found: $verClean"
                $issues += "PostgreSQL major version mismatch: expected 17, found '$verClean'."
            }
        } else {
            Write-Host "  [FAIL] Could not query server_version (exit code $LASTEXITCODE): $verRaw"
            $issues += "Failed to authenticate or query server_version on postgres database."
        }

        # Check required extensions: BOTH uuid-ossp AND vector must exist in each DB
        foreach ($db in @($DemoDb, $TestDb)) {
            $extRows = & psql -h $HostName -p $Port -U $User -d $db -w -t -A -c "SELECT extname FROM pg_extension WHERE extname IN ('vector', 'uuid-ossp');" 2>&1
            if ($LASTEXITCODE -eq 0) {
                $extList = @($extRows) | Where-Object { $_ -match '\S' } | ForEach-Object { $_.Trim() }
                $hasVector = $extList -contains "vector"
                $hasUuid = $extList -contains "uuid-ossp"
                if ($hasVector -and $hasUuid) {
                    Write-Host "  [OK] Database '$db': both 'vector' and 'uuid-ossp' extensions verified."
                } else {
                    $missing = @()
                    if (-not $hasVector) { $missing += "vector" }
                    if (-not $hasUuid) { $missing += "uuid-ossp" }
                    Write-Host "  [FAIL] Database '$db' is missing required extension(s): $($missing -join ', ')"
                    $issues += "Database '$db' missing required extensions: $($missing -join ', ')"
                }
            } else {
                Write-Host "  [FAIL] Database '$db' unreachable or does not exist: $extRows"
                $issues += "Database '$db' check failed or database does not exist."
            }
        }
    } catch {
        Write-Host "  [FAIL] Query exception: $($_.Exception.Message)"
        $issues += "Database query exception: $($_.Exception.Message)"
    } finally {
        $env:PGCONNECT_TIMEOUT = $origTimeout
    }
} else {
    Write-Host "  [SKIP] Skipping database queries (TCP closed or psql missing)."
}

# 5. Diagnostic Summary and exit code
Write-Host "[5/5] Diagnostic Summary:"
if ($issues.Count -eq 0) {
    Write-Host "  STATUS: READY_FOR_REVIEW - All preflight checks passed." -ForegroundColor Green
    exit 0
} else {
    Write-Host "  STATUS: BLOCKED - Native PostgreSQL is not ready." -ForegroundColor Red
    foreach ($issue in $issues) {
        Write-Host "    - $issue" -ForegroundColor Yellow
    }
    exit 1
}
