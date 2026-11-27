<#
.SYNOPSIS
    Applies pg-native-init-dbs.sql to create separate demo and test databases with required extensions.
.DESCRIPTION
    Requires psql in PATH or provided via parameter. Fails fast with ON_ERROR_STOP=1.
    Secrets are not printed in console outputs.
#>
[CmdletBinding()]
param(
    [string]$HostName = $(if ($env:POSTGRES_HOST) { $env:POSTGRES_HOST } else { "localhost" }),
    [int]$Port = $(if ($env:POSTGRES_PORT) { [int]$env:POSTGRES_PORT } else { 5432 }),
    [string]$User = $(if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "postgres" }),
    [string]$SqlFile = ""
)

if (-not $SqlFile) {
    $scriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { (Split-Path -Parent $MyInvocation.MyCommand.Path) }
    $SqlFile = Join-Path $scriptDir "pg-native-init-dbs.sql"
}

Write-Host "Applying database setup from $SqlFile..."
Write-Host "Target: $HostName`:$Port as user '$User'"

if (-not (Test-Path $SqlFile)) {
    Write-Error "SQL file not found at: $SqlFile"
    exit 1
}

$psql = Get-Command psql -ErrorAction SilentlyContinue
if (-not $psql -and (Test-Path "D:\pvh-native\postgres17\pgsql\bin\psql.exe")) {
    $psql = Get-Item "D:\pvh-native\postgres17\pgsql\bin\psql.exe"
    $env:PATH = "D:\pvh-native\postgres17\pgsql\bin;$env:PATH"
}

if (-not $psql) {
    Write-Error "psql CLI is not found in PATH or project portable path. Please ensure PostgreSQL 17 is available."
    exit 1
}

$origTimeout = $env:PGCONNECT_TIMEOUT
$env:PGCONNECT_TIMEOUT = "3"

try {
    # Fail immediately on any SQL error with ON_ERROR_STOP=1; non-interactive mode with -w
    # Pipe content via stdin to support Unicode paths on Windows
    Get-Content -Raw $SqlFile -Encoding UTF8 | & psql -h $HostName -p $Port -U $User -d postgres -v ON_ERROR_STOP=1 -w
    $setupExit = $LASTEXITCODE

    if ($setupExit -eq 0) {
        Write-Host "Databases and extensions initialized successfully (ON_ERROR_STOP passed)."
        exit 0
    } else {
        Write-Error "Failed to initialize databases. psql exited with code: $setupExit"
        exit $setupExit
    }
} finally {
    $env:PGCONNECT_TIMEOUT = $origTimeout
}
